import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/server.js';
import type { Auth } from '../identity/auth.js';
import { ROLE_PERMISSIONS, scopeMatches, tierCeiling } from '../identity/bindings.js';
import type { ServiceCaller } from '../identity/callers.js';
import { badRequest, notFound } from '../kernel/errors.js';
import { parseDuration } from '../kernel/files.js';
import { checkBody, openapiValidator } from '../kernel/openapi.js';
import type { AuditExporter } from '../kernel/store/audit-export.js';
import { appendAudit, GENESIS_HASH, readAudit, verifyRecords } from '../kernel/store/audit.js';
import { tx } from '../kernel/store/pool.js';
import { isHealthy } from '../kernel/store/spoke-conditions.js';
import type { Catalog } from '../proposals/catalog.js';
import type { Policies } from '../proposals/policy.js';
import type { ProposalService, TargetResolver } from '../proposals/service.js';

export interface GovernanceRouteDeps {
  pool: pg.Pool;
  auth: Auth;
  config: ServerConfig;
  catalog: Catalog;
  policies: () => Policies;
  proposals: ProposalService;
  targets: TargetResolver;
  exporter: AuditExporter;
}

const fmt = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** 控制台创建的 API token：外部调用方，只能提议（DESIGN §9.3），动作与命名空间不限，每小时 60 个提议。 */
export async function apiTokenCaller(pool: pg.Pool, token: string): Promise<ServiceCaller | null> {
  const sha = createHash('sha256').update(token).digest('hex');
  const r = await pool.query<{ id: string; name: string }>(
    `UPDATE server.api_tokens SET last_used_at = now()
      WHERE token_sha256 = $1 AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at > now()) RETURNING id, name`,
    [sha],
  );
  const row = r.rows[0];
  if (!row) {
    return null;
  }
  return {
    id: `api-token:${row.id}`,
    kind: 'external',
    channel: 'api',
    actions: ['*'],
    namespaces: ['*'],
    proposals_per_hour: 60,
    token_sha256: sha,
  };
}

/** 控制台的治理接口：软暂停、冻结状态、策略模拟、治理审计链、系统设置与 API Token。 */
export function registerGovernanceRoutes(app: FastifyInstance, d: GovernanceRouteDeps): void {
  const pauseState = async () => {
    const r = await d.pool.query<{
      value: {
        paused: boolean;
        reason: string | null;
        by: string | null;
        since: string | null;
        expires_at: string | null;
      };
    }>("SELECT value FROM server.system_state WHERE key = 'soft_pause'");
    const v = r.rows[0]?.value ?? { paused: false, reason: null, by: null, since: null, expires_at: null };
    const expired = v.paused && v.expires_at !== null && new Date(v.expires_at).getTime() <= Date.now();
    const held = await d.pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM server.approval_assertions a JOIN server.proposals p USING (proposal_id) WHERE a.pulled_at IS NULL AND p.state = 'approved'",
    );
    return {
      paused: v.paused && !expired,
      reason: v.reason,
      by: v.by,
      since: v.since,
      expires_at: v.expires_at,
      held_count: v.paused && !expired ? (held.rows[0]?.n ?? 0) : 0,
    };
  };

  app.get('/v1/pause', async (req) => {
    await d.auth.reader(req);
    return pauseState();
  });

  app.put('/v1/pause', async (req) => {
    const c = await d.auth.user(req, 'pause.write');
    const b = (req.body ?? {}) as { paused?: boolean; reason?: string | null; expires_at?: string | null };
    if (typeof b.paused !== 'boolean') {
      throw badRequest('paused 必须是布尔值');
    }
    await tx(d.pool, async (cl) => {
      await cl.query(
        `INSERT INTO server.system_state (key, value, updated_at) VALUES ('soft_pause', $1, now())
         ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`,
        [
          JSON.stringify({
            paused: b.paused,
            reason: b.reason ?? null,
            by: c.subject.id,
            since: new Date().toISOString(),
            expires_at: b.expires_at ?? null,
          }),
        ],
      );
      await appendAudit(cl, 'pause.set', c.subject.id, {
        paused: b.paused,
        reason: b.reason ?? null,
        expires_at: b.expires_at ?? null,
      });
    });
    return pauseState();
  });

  app.get('/v1/freeze', async (req) => {
    await d.auth.reader(req);
    const id = (req.query as { cluster_id?: string }).cluster_id ?? d.config.cluster_id;
    const g = await d.pool.query<{ conditions: Array<{ type: string; status: string }>; received_at: Date }>(
      'SELECT conditions, received_at FROM server.spoke_status WHERE cluster_id = $1',
      [id],
    );
    const row = g.rows[0];
    return {
      cluster_id: id,
      frozen: (() => {
        const f = row?.conditions.find((c) => c.type === 'Freeze');
        return f ? !isHealthy('gateway', 'Freeze', f.status) : false;
      })(),
      configmap: 'srenautix-freeze',
      observed_at: (row?.received_at ?? new Date()).toISOString(),
      instructions: {
        kubectl:
          'kubectl -n <srenautix 命名空间> patch configmap srenautix-freeze --type merge -p \'{"data":{"frozen":"true"}}\'',
        gitops_path: 'deploy/helm/srenautix 的 values 中 freeze.frozen',
      },
    };
  });

  app.get('/v1/policies', async (req) => {
    await d.auth.reader(req);
    const id = (req.query as { cluster_id?: string }).cluster_id ?? d.config.cluster_id;
    const p = d.policies().get(id);
    if (!p) {
      throw notFound(`集群 ${id} 没有 gateway 策略`);
    }
    return {
      repo: d.config.policies_dir ?? '',
      sha: d.policies().revision,
      drift: { in_sync: true, live_sha: d.policies().revision, detail: null },
      rendered: p,
    };
  });

  app.post('/v1/policies/simulate', async (req) => {
    await d.auth.reader(req);
    const b = (req.body ?? {}) as {
      cluster_id?: string;
      action?: string;
      target?: { kind: string; namespace: string | null; name: string };
      params?: Record<string, unknown>;
    };
    if (!b.cluster_id || !b.action || !b.target) {
      throw badRequest('需要 cluster_id、action、target');
    }
    const a = d.catalog.get(b.action);
    const reasons: string[] = [];
    if (!a) {
      return {
        allowed: false,
        level: null,
        tier: null,
        auto: false,
        approvers: [],
        rules: [],
        reasons: [`动作 ${b.action} 不在目录中`],
      };
    }
    const pol = d.policies().check(b.cluster_id, a.id, b.target.namespace);
    if (pol) {
      reasons.push(pol);
    }
    const info = await d.targets.resolve(b.cluster_id, b.target.kind, b.target.namespace, b.target.name);
    if (!info.uid) {
      reasons.push('拓扑中没有目标对象');
    }
    const self = d.policies().selfDependency(b.cluster_id, b.target.kind, b.target.namespace, b.target.name);
    const { level, tier } = d.proposals.levelAndTier(a, self, info);
    const rules =
      d
        .policies()
        .get(b.cluster_id)
        ?.actions.find((x) => x.id === a.id)?.auto_execution?.rules ?? [];
    const target = { cluster: b.cluster_id, namespace: b.target.namespace, labels: {} };
    // 能审批的绑定：角色含 approve、风险上限覆盖档位、作用域覆盖目标
    const approvers = d.auth.currentBindings.entries
      .filter((e) => {
        const ceil = tierCeiling(e.binding);
        return (
          ROLE_PERMISSIONS[e.binding.role].includes('approve') &&
          ceil !== null &&
          (ceil === 'H' || tier === 'L') &&
          scopeMatches(e.binding, target)
        );
      })
      .map((e) => ({ subject: `${e.binding.subject.kind}:${e.binding.subject.name}`, role: e.binding.role }));
    const auto =
      !self &&
      a.auto_execution === 'allowed' &&
      (level === 'reversible' || level === 'reversible_recreatable') &&
      rules.length > 0;
    return { allowed: reasons.length === 0, level, tier, auto, approvers, rules, reasons };
  });

  app.get('/v1/audit/chains', async (req) => {
    await d.auth.user(req, 'audit.read');
    const head = await d.pool.query<{ seq: number; hash: string }>(
      'SELECT seq, hash FROM server.governance_audit ORDER BY seq DESC LIMIT 1',
    );
    const recent = await readAudit(d.pool, Math.max(0, (head.rows[0]?.seq ?? 0) - 1000), 1000);
    const anchor = recent.length
      ? { seq: (recent[0]?.seq ?? 1) - 1, hash: recent[0]?.prev_hash ?? GENESIS_HASH }
      : { seq: 0, hash: GENESIS_HASH };
    const err = verifyRecords(recent, anchor);
    const st = await d.exporter.status();
    const s3 = d.config.audit.s3;
    return [
      {
        chain: 'governance' as const,
        cluster_id: null,
        sink: s3
          ? {
              kind: s3.endpoint.includes('amazonaws.com') ? ('s3' as const) : ('minio' as const),
              location: `${s3.bucket}/${s3.prefix}`,
              worm: d.config.profile === 'compliance',
              retention_days: d.config.profile === 'compliance' ? 180 : null,
            }
          : { kind: 'pg' as const, location: 'server.governance_audit', worm: false, retention_days: null },
        head_seq: head.rows[0]?.seq ?? 0,
        head_hash: head.rows[0]?.hash ?? null,
        verified: { ok: err === null, at: new Date().toISOString(), error: err },
        export_lag_seconds: s3 ? st.lagSeconds : null,
        lag_threshold_seconds: parseDuration('audit.export_lag_threshold', d.config.audit.export_lag_threshold) / 1000,
      },
    ];
  });

  app.get('/v1/audit/records', async (req) => {
    await d.auth.user(req, 'audit.read');
    const q = req.query as { chain?: string; cursor?: string; limit?: string };
    if (q.chain && q.chain !== 'governance') {
      throw notFound('执行链由各集群的 gateway 写入审计汇，中心只保存治理链');
    }
    const after = q.cursor ? Number(q.cursor) : 0;
    const limit = Math.min(1000, Math.max(1, Number(q.limit ?? 100)));
    const items = await readAudit(d.pool, after, limit);
    return { items, next_cursor: items.length === limit ? String(items[items.length - 1]?.seq) : null };
  });

  const defaultSettings = () => ({
    channels: [
      ...(d.config.notify.telegram?.enabled
        ? d.config.notify.telegram.chats.map((c) => ({
            id: `telegram:${c.id}`,
            kind: 'telegram' as const,
            target: String(c.id),
            enabled: true,
            rate_per_min: d.config.notify.telegram?.messages_per_minute ?? 20,
          }))
        : []),
      ...(d.config.notify.feishu?.enabled
        ? d.config.notify.feishu.chats.map((c) => ({
            id: `feishu:${c.chat_id}`,
            kind: 'feishu' as const,
            target: c.chat_id,
            enabled: true,
            rate_per_min: d.config.notify.feishu?.messages_per_minute ?? 100,
          }))
        : []),
    ],
    retention: { incidents_days: 365, research_days: 180, raw_prompt_days: 30 },
    locale: d.config.stage_a.language === 'en' ? ('en' as const) : ('zh-CN' as const),
    time_zone: 'UTC',
    subscriptions: [],
  });

  app.get('/v1/settings', async (req) => {
    await d.auth.reader(req);
    const r = await d.pool.query<{ value: unknown }>("SELECT value FROM server.system_state WHERE key = 'settings'");
    return r.rows[0]?.value ?? defaultSettings();
  });

  app.put('/v1/settings', async (req) => {
    const c = await d.auth.user(req, 'settings.write');
    const v = assertValidSettings(req.body);
    await tx(d.pool, async (cl) => {
      await cl.query(
        `INSERT INTO server.system_state (key, value, updated_at) VALUES ('settings', $1, now()) ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`,
        [JSON.stringify(v)],
      );
      await appendAudit(cl, 'settings.update', c.subject.id, v);
    });
    return v;
  });

  const tokenView = (r: {
    id: string;
    name: string;
    created_by: string;
    created_at: Date;
    last_used_at: Date | null;
    expires_at: Date | null;
  }) => ({
    id: r.id,
    name: r.name,
    scopes: ['propose' as const],
    created_by: r.created_by,
    created_at: r.created_at.toISOString(),
    last_used_at: fmt(r.last_used_at),
    expires_at: fmt(r.expires_at),
  });

  app.get('/v1/api-tokens', async (req) => {
    await d.auth.user(req, 'api_tokens.write');
    const r = await d.pool.query<{
      id: string;
      name: string;
      created_by: string;
      created_at: Date;
      last_used_at: Date | null;
      expires_at: Date | null;
    }>('SELECT * FROM server.api_tokens WHERE revoked_at IS NULL ORDER BY created_at DESC');
    return r.rows.map(tokenView);
  });

  app.post('/v1/api-tokens', async (req, reply) => {
    const c = await d.auth.user(req, 'api_tokens.write');
    const b = (req.body ?? {}) as { name?: string; expires_at?: string | null };
    if (!b.name || b.name.length > 100) {
      throw badRequest('name 必须是 1–100 个字符');
    }
    const token = `srn_${randomBytes(32).toString('base64url')}`;
    const id = randomUUID();
    const row = await tx(d.pool, async (cl) => {
      const r = await cl.query<{
        id: string;
        name: string;
        created_by: string;
        created_at: Date;
        last_used_at: Date | null;
        expires_at: Date | null;
      }>(
        'INSERT INTO server.api_tokens (id, name, token_sha256, created_by, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING *',
        [id, b.name, createHash('sha256').update(token).digest('hex'), c.subject.id, b.expires_at ?? null],
      );
      await appendAudit(cl, 'api_token.create', c.subject.id, { id, name: b.name, expires_at: b.expires_at ?? null });
      return r.rows[0]!;
    });
    return reply.code(201).send({ token, api_token: tokenView(row) });
  });

  app.delete('/v1/api-tokens/:id', async (req, reply) => {
    const c = await d.auth.user(req, 'api_tokens.write');
    const id = (req.params as { id: string }).id;
    const n = await tx(d.pool, async (cl) => {
      const r = await cl.query('UPDATE server.api_tokens SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [
        id,
      ]);
      await appendAudit(cl, 'api_token.revoke', c.subject.id, { id });
      return r.rowCount ?? 0;
    });
    if (!n) {
      throw notFound('没有这个 API token');
    }
    return reply.code(204).send();
  });
}

function assertValidSettings(v: unknown) {
  return checkBody(openapiValidator<Record<string, unknown>>('openapi.yaml', 'Settings'), v);
}
