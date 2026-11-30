import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { ChangeEvent, Condition, HubComponents, Proposal } from '@srenautix/contract';
import { clusterMap, mapPlacer, type ClusterMapStructure } from '@srenautix/core';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import { badRequest, HttpError, notFound } from '../kernel/errors.js';
import { logger } from '../kernel/log.js';
import type { ServerConfig } from '../config/server.js';
import type { Auth } from '../identity/auth.js';
import { ROLE_PERMISSIONS, scopeMatches, tierCeiling } from '../identity/bindings.js';
import { parseDuration } from '../kernel/files.js';
import { checkBody, openapiValidator } from '../kernel/openapi.js';
import type { ServiceCaller } from '../identity/callers.js';
import type { Catalog } from '../proposals/catalog.js';
import type { Policies } from '../proposals/policy.js';
import type { ProposalService, TargetResolver } from '../proposals/service.js';
import type { PackRuntime } from '../stage-a/packs.js';
import type { GitHubApp } from '../github/app.js';
import type { IssueService } from '../github/issues.js';
import { approverFromSession } from '../proposals/approver.js';
import { currentBinding, type IncidentRow } from '../incident/read.js';
import { componentTarget, incidentTarget, visible } from '../incident/target.js';
import { planOverridePr } from '../topology/override-pr.js';
import { overrideSchema } from '../topology/overrides.js';
import type { IntegrationRegistry } from './integrations.js';
import { appendAudit, readAudit, verifyRecords, GENESIS_HASH } from '../kernel/store/audit.js';
import type { AuditExporter } from '../kernel/store/audit-export.js';
import { tx } from '../kernel/store/pool.js';
import type { TopologyStore } from '../topology/store.js';
import { incidentHeadlines, subgraphOf } from './routes-incidents.js';
import { registerOntologyRoutes } from './routes-ontology.js';
import { isHealthy } from '../kernel/store/spoke-conditions.js';

export interface SystemRouteDeps {
  pool: pg.Pool;
  auth: Auth;
  config: ServerConfig;
  catalog: Catalog;
  policies: () => Policies;
  proposals: ProposalService;
  targets: TargetResolver;
  topology: TopologyStore;
  exporter: AuditExporter;
  worker: { url: string; token: string } | null;
  packs: PackRuntime;
  integrations: IntegrationRegistry;
  /** GitHub App（github_app）；没有配置时为 null */
  github: GitHubApp | null;
  /** 事件 issue（issues.enabled）；关闭时为 null */
  issues: IssueService | null;
  /** 时间窗口里的变更：与事件引擎关联变更用同一个定义（变更源、拓扑推导的发布、退役与待同步的提交） */
  changesIn: (clusterId: string, from: Date, to: Date) => Promise<ChangeEvent[]>;
}

/** contract/openapi.yaml 的 createTopologyOverridePr 请求体 */
const overridePrBody = overrideSchema
  .omit({ match_labels: true })
  .extend({ incident_id: z.string().uuid().optional() })
  .strict();

const fmt = (d: Date | null | undefined) => (d ? d.toISOString() : null);

/** 地图回放时间轴（ADR 0205）的区间上限与事件数上限：拓扑历史保留 14 天（topology.history_retention），回放看最近 7 天以内 */
const TIMELINE_MAX_SPAN_MS = 7 * 24 * 3600_000;
const TIMELINE_MAX_INCIDENTS = 2000;
/** 时间轴上的变更数上限；同一 (集群, 区间) 的变更缓存 60 秒，控制台每分钟取一次时间轴 */
const TIMELINE_MAX_CHANGES = 2000;
const TIMELINE_CHANGES_TTL_MS = 60_000;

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

/** 控制台的系统与治理页面（contract/openapi.yaml 的 health、system、governance 部分）。 */
export function registerSystemRoutes(app: FastifyInstance, d: SystemRouteDeps): void {
  app.get('/v1/conditions', async (req) => {
    await d.auth.reader(req);
    const q = req.query as { cluster_id?: string };
    const r = await d.pool.query<{
      role: Condition['role'];
      cluster_id: string;
      type: Condition['type'];
      subject: string;
      status: 'true' | 'false';
      reason: string;
      message: string;
      since: Date;
    }>(
      "SELECT * FROM server.conditions WHERE ($1::text IS NULL OR cluster_id = $1 OR cluster_id = '') ORDER BY role, type, subject",
      [q.cluster_id ?? null],
    );
    return r.rows.map((c) => ({
      type: c.type,
      status: c.status,
      role: c.role,
      cluster_id: c.cluster_id || null,
      subject: c.subject || null,
      reason: c.reason,
      message: c.message,
      since: c.since.toISOString(),
    }));
  });

  const clusterOf = async (id: string) => {
    const gw = await d.pool.query<{
      version: string;
      propose_only: boolean;
      conditions: Array<{ type: string; status: string }>;
      received_at: Date;
      stale: boolean;
    }>("SELECT *, received_at < now() - interval '2 minutes' AS stale FROM server.spoke_status WHERE cluster_id = $1", [
      id,
    ]);
    const rd = await d.pool.query<{
      version: string;
      received_at: Date;
      stale: boolean;
      conditions: Array<{ type: string; status: string }>;
    }>(
      "SELECT version, received_at, received_at < now() - interval '2 minutes' AS stale, conditions FROM server.reader_status WHERE cluster_id = $1",
      [id],
    );
    const conds = await d.pool.query<{
      role: Condition['role'];
      type: Condition['type'];
      subject: string;
      status: 'true' | 'false';
      reason: string;
      message: string;
      since: Date;
    }>('SELECT * FROM server.conditions WHERE cluster_id = $1', [id]);
    const topo = await d.pool.query<{ last: Date | null }>(
      "SELECT max(valid_from) AS last FROM server.topology_events WHERE cluster_id = $1 AND source = 'informer'",
      [id],
    );
    const g = gw.rows[0];
    const r = rd.rows[0];
    const selfCheck = g?.conditions.find((c) => c.type === 'AdmissionSelfCheck');
    // 方向按契约的方向表（contract/conditions.json）
    const gwHealthy = (type: string) => {
      const x = g?.conditions.find((c) => c.type === type);
      return x ? isHealthy('gateway', type, x.status) : null;
    };
    const frozen = gwHealthy('Freeze') === false;
    const singleCluster = id === d.config.cluster_id && d.config.topology.source === 'informer';
    return {
      cluster_id: id,
      display_name: id,
      reader: singleCluster
        ? { connected: true, version: null, last_seen_at: fmt(topo.rows[0]?.last), admission_selfcheck: null }
        : {
            connected: !!r && !r.stale,
            version: r?.version ?? null,
            last_seen_at: fmt(r?.received_at),
            admission_selfcheck: null,
          },
      gateway: g
        ? {
            connected: !g.stale,
            version: g.version,
            last_seen_at: g.received_at.toISOString(),
            admission_selfcheck:
              !selfCheck || selfCheck.status === 'Unknown'
                ? 'unknown'
                : isHealthy('gateway', 'AdmissionSelfCheck', selfCheck.status)
                  ? 'passed'
                  : 'failed',
          }
        : null,
      freeze: { frozen, observed_at: (g?.received_at ?? new Date()).toISOString() },
      // 多集群：reader 心跳报告 informer 新鲜（InformersFresh=True）时以心跳时间为准
      informer_synced_at: singleCluster
        ? fmt(topo.rows[0]?.last)
        : r?.conditions.some((c) => c.type === 'InformersFresh' && isHealthy('reader', c.type, c.status))
          ? fmt(r.received_at)
          : null,
      proposal_only: !g || g.propose_only || g.stale || frozen || gwHealthy('AdmissionSelfCheck') !== true,
      conditions: conds.rows.map((c) => ({
        type: c.type,
        status: c.status,
        role: c.role,
        cluster_id: id,
        subject: c.subject || null,
        reason: c.reason,
        message: c.message,
        since: c.since.toISOString(),
      })),
    };
  };

  const clusterIds = async (): Promise<string[]> => {
    const r = await d.pool.query<{ cluster_id: string }>(
      `SELECT cluster_id FROM server.spoke_status UNION SELECT DISTINCT cluster_id FROM server.incidents UNION SELECT $1`,
      [d.config.cluster_id],
    );
    return r.rows.map((x) => x.cluster_id).sort();
  };

  app.get('/v1/clusters', async (req) => {
    await d.auth.reader(req);
    return Promise.all((await clusterIds()).map(clusterOf));
  });

  app.get('/v1/clusters/:id', async (req) => {
    await d.auth.reader(req);
    const id = (req.params as { id: string }).id;
    if (!(await clusterIds()).includes(id)) {
      throw notFound(`没有集群 ${id}`);
    }
    return clusterOf(id);
  });

  app.get('/v1/search', async (req) => {
    await d.auth.reader(req);
    const q = (req.query as { q?: string; limit?: string }).q ?? '';
    if (!q.trim()) {
      throw badRequest('q 不能为空');
    }
    const limit = Math.min(50, Math.max(1, Number((req.query as { limit?: string }).limit ?? 20)));
    const inc = await d.pool.query<{ incident_id: string; label: string; cluster_id: string }>(
      "SELECT incident_id, label, cluster_id FROM server.incidents WHERE label ILIKE '%' || $1 || '%' OR root_component ILIKE '%' || $1 || '%' ORDER BY first_firing_at DESC LIMIT $2",
      [q, limit],
    );
    const comp = await d.pool.query<{ key: string; cluster_id: string }>(
      "SELECT DISTINCT key, cluster_id FROM server.topology_events WHERE item = 'node' AND valid_to IS NULL AND key ILIKE '%' || $1 || '%' LIMIT $2",
      [q, limit],
    );
    const prop = await d.pool.query<{ proposal_id: string; body: Proposal }>(
      "SELECT proposal_id, body FROM server.proposals WHERE action ILIKE '%' || $1 || '%' OR body->'target'->>'display' ILIKE '%' || $1 || '%' ORDER BY created_at DESC LIMIT $2",
      [q, limit],
    );
    return [
      ...inc.rows.map((x) => ({
        kind: 'incident' as const,
        id: x.incident_id,
        title: x.label,
        cluster_id: x.cluster_id,
      })),
      ...comp.rows.map((x) => ({ kind: 'component' as const, id: x.key, title: x.key, cluster_id: x.cluster_id })),
      ...prop.rows.map((x) => ({
        kind: 'proposal' as const,
        id: x.proposal_id,
        title: `${x.body.action} → ${x.body.target.display}`,
        cluster_id: x.body.cluster_id,
      })),
    ].slice(0, limit);
  });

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

  app.get('/v1/topology/neighborhood', async (req) => {
    await d.auth.reader(req);
    const q = req.query as { cluster_id?: string; component?: string; at?: string; hops?: string };
    if (!q.component) {
      throw badRequest('需要 component');
    }
    const cluster = q.cluster_id ?? d.config.cluster_id;
    const at = q.at ? new Date(q.at) : new Date();
    const hops = Math.min(2, Math.max(1, Number(q.hops ?? 2)));
    const pseudo = {
      cluster_id: cluster,
      root: { component: q.component, entity: null, ambiguous: false, margin: null, silent_root: false },
      candidates: [],
      members: [],
      components: [q.component],
      updated_at: at.toISOString(),
      topology_version: 0,
    } as unknown as Parameters<typeof subgraphOf>[1];
    return subgraphOf(d.topology, pseudo, hops, {
      services: d.packs.set.services,
      componentTypes: d.packs.componentTypes(),
    });
  });

  // 全集群地图（ADR 0199）：结构只随拓扑版本与领域包变化，现在时刻的结构按集群缓存一份；
  // 事件每次重新读取：那一刻正在触发、没有被抑制、调用方读取作用域内的事件，根因经内存里的拓扑放到地图的组件或节点上（mapPlacer，ADR 0203）
  type Built = { value: ClusterMapStructure; place: ReturnType<typeof mapPlacer> };
  const maps = new Map<string, { version: number; packs: object; built: Built }>();
  /** 某一刻的地图结构与落点函数；at 为 null 时是现在，按集群缓存 */
  const mapAt = async (cluster: string, at: Date | null): Promise<Built> => {
    const snapshot = await d.topology.at(cluster, at ?? new Date());
    const packs = d.packs.set;
    const cached = at ? undefined : maps.get(cluster);
    if (cached?.version === snapshot.version && cached.packs === packs) {
      return cached.built;
    }
    const value = clusterMap(snapshot, packs.services, d.packs.componentTypes());
    const built = { value, place: mapPlacer(snapshot, value) };
    if (!at) {
      maps.set(cluster, { version: snapshot.version, packs, built });
    }
    return built;
  };
  app.get('/v1/topology/map', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const q = req.query as { cluster_id?: string; at?: string };
    const cluster = q.cluster_id ?? d.config.cluster_id;
    const at = q.at ? new Date(q.at) : new Date();
    if (Number.isNaN(at.getTime())) {
      throw badRequest('at 不是合法的时刻');
    }
    const { value: structure, place } = await mapAt(cluster, q.at ? at : null);
    const rows = await d.pool.query<IncidentRow>(
      `SELECT * FROM server.incidents
        WHERE cluster_id = $1 AND state <> 'merged' AND NOT suppressed
          AND first_firing_at <= $2 AND (ended_at IS NULL OR ended_at > $2)
        ORDER BY first_firing_at DESC LIMIT 500`,
      [cluster, at],
    );
    const shown = rows.rows.filter((r) => visible(scopes, incidentTarget(r.body)));
    const headlines = await incidentHeadlines(d.pool, shown, new Map());
    const incidents: HubComponents['schemas']['ClusterMap']['incidents'] = [];
    for (const r of shown) {
      const root = r.root_component;
      const service = r.body.primary_service ?? null;
      const at = place(root, service);
      incidents.push({
        incident_id: r.incident_id,
        label: r.label,
        severity: r.body.severity,
        headline: headlines.get(r.incident_id) ?? null,
        first_firing_at: r.first_firing_at.toISOString(),
        root,
        component: at?.component ?? null,
        placement: at?.placement ?? null,
        service,
      });
    }
    return { ...structure, at: at.toISOString(), incidents };
  });

  // 时间轴上的变更（ADR 0206）：同一 (集群, 区间) 60 秒内只算一次；24 小时的发布推导要扫当天的拓扑事件
  const timelineChanges = new Map<string, { expires: number; value: Promise<ChangeEvent[]> }>();
  const changesFor = (cluster: string, from: Date, to: Date) => {
    const key = `${cluster}|${from.getTime()}|${Math.floor(to.getTime() / 60_000)}`;
    const now = Date.now();
    for (const [k, v] of timelineChanges) {
      if (v.expires <= now) {
        timelineChanges.delete(k);
      }
    }
    let hit = timelineChanges.get(key);
    if (!hit) {
      hit = { expires: now + TIMELINE_CHANGES_TTL_MS, value: d.changesIn(cluster, from, to) };
      hit.value.catch(() => timelineChanges.delete(key));
      timelineChanges.set(key, hit);
    }
    return hit.value;
  };

  // 地图回放的时间轴（ADR 0205）：区间里触发过的事件与触发区间，过滤与地图相同；某一刻的地图由 /v1/topology/map?at 取。
  // 变更（ADR 0206）：区间里的变更与它触及的地图组件（按现在的地图放置），调用方读取作用域内至少一个目标的变更
  app.get('/v1/topology/map/timeline', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const q = req.query as { cluster_id?: string; from?: string; to?: string };
    const cluster = q.cluster_id ?? d.config.cluster_id;
    const to = q.to ? new Date(q.to) : new Date();
    const from = q.from ? new Date(q.from) : new Date(Number.NaN);
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime()) || from >= to) {
      throw badRequest('from、to 是合法的时刻，from 早于 to');
    }
    if (to.getTime() - from.getTime() > TIMELINE_MAX_SPAN_MS) {
      throw badRequest('区间不超过 7 天');
    }
    const rows = await d.pool.query<IncidentRow>(
      `SELECT * FROM server.incidents
        WHERE cluster_id = $1 AND state <> 'merged' AND NOT suppressed
          AND first_firing_at < $3 AND (ended_at IS NULL OR ended_at > $2)
        ORDER BY first_firing_at LIMIT $4`,
      [cluster, from, to, TIMELINE_MAX_INCIDENTS + 1],
    );
    const shown = rows.rows.filter((r) => visible(scopes, incidentTarget(r.body)));
    let changes: HubComponents['schemas']['ClusterMapTimeline']['changes'] = [];
    let changesStatus: HubComponents['schemas']['ClusterMapTimeline']['changes_status'];
    try {
      const [all, { place }] = await Promise.all([changesFor(cluster, from, to), mapAt(cluster, null)]);
      const seen = all.filter((c) => c.targets.some((k) => visible(scopes, componentTarget(cluster, k))));
      changesStatus = seen.length > TIMELINE_MAX_CHANGES ? 'truncated' : 'ok';
      changes = seen.slice(-TIMELINE_MAX_CHANGES).map((c) => ({
        change_id: c.change_id,
        kind: c.kind,
        source: c.source,
        time: c.time,
        summary: c.summary,
        link: c.link,
        revision: c.revision,
        actor: c.actor,
        components: [
          ...new Set(c.targets.map((k) => place(k, null)?.component).filter((k): k is string => Boolean(k))),
        ].sort(),
      }));
    } catch (e) {
      logger.warn('时间轴读取变更失败', { error: e instanceof Error ? e.message : e });
      changesStatus = 'unavailable';
    }
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      truncated: rows.rows.length > TIMELINE_MAX_INCIDENTS,
      changes_status: changesStatus,
      changes,
      incidents: shown.slice(0, TIMELINE_MAX_INCIDENTS).map((r) => ({
        incident_id: r.incident_id,
        label: r.label,
        severity: r.body.severity,
        first_firing_at: r.first_firing_at.toISOString(),
        ended_at: fmt(r.ended_at),
        service: r.body.primary_service ?? null,
      })),
    };
  });

  app.get('/v1/topology/diff', async (req) => {
    await d.auth.reader(req);
    const q = req.query as { cluster_id?: string; from?: string; to?: string };
    const cluster = q.cluster_id ?? d.config.cluster_id;
    const from = Number(q.from);
    const to = Number(q.to);
    if (!Number.isInteger(from) || !Number.isInteger(to) || from > to) {
      throw badRequest('from、to 是拓扑版本号，from ≤ to');
    }
    const now = new Date();
    const a = await d.topology.at(cluster, now, from);
    const b = await d.topology.at(cluster, now, to);
    const nk = (x: { key: string }) => x.key;
    const ek = (x: { from: string; relation: string; to: string }) => `${x.from}|${x.relation}|${x.to}`;
    const aN = new Set(a.nodes.map(nk));
    const bN = new Set(b.nodes.map(nk));
    const aE = new Set(a.edges.map(ek));
    const bE = new Set(b.edges.map(ek));
    return {
      added_nodes: b.nodes.filter((x) => !aN.has(nk(x))),
      removed_nodes: a.nodes.filter((x) => !bN.has(nk(x))),
      added_edges: b.edges.filter((x) => !aE.has(ek(x))),
      removed_edges: a.edges.filter((x) => !bE.has(ek(x))),
    };
  });

  app.get('/v1/topology/coverage', async (req) => {
    await d.auth.reader(req);
    const cluster = (req.query as { cluster_id?: string }).cluster_id ?? d.config.cluster_id;
    const topo = await d.topology.at(cluster, new Date());
    const nodes = await d.pool.query<{ key: string; source: string; component_type: string | null }>(
      "SELECT DISTINCT ON (key) key, source, body->>'component_type' AS component_type FROM server.topology_events WHERE cluster_id = $1 AND item = 'node' AND valid_to IS NULL ORDER BY key, seq DESC",
      [cluster],
    );
    const mapped = await d.pool.query<{ component: string; names: string[] }>(
      "SELECT component, array_agg(DISTINCT alertname) AS names FROM server.alert_state WHERE cluster_id = $1 AND component IS NOT NULL AND starts_at > now() - interval '14 days' GROUP BY component",
      [cluster],
    );
    const unmapped = await d.pool.query<{ alertname: string; n: number; role: string; confidence: number }>(
      `SELECT alertname, count(*)::int AS n, (array_agg(classification->>'role'))[1] AS role, max((classification->>'confidence')::float8) AS confidence
         FROM server.alert_state WHERE cluster_id = $1 AND starts_at > now() - interval '14 days' AND (component IS NULL OR component LIKE 'Namespace:%')
        GROUP BY alertname ORDER BY n DESC LIMIT 200`,
      [cluster],
    );
    const byComp = new Map(mapped.rows.map((x) => [x.component, x.names]));
    const comps = nodes.rows.filter((n) => n.component_type !== null || byComp.has(n.key));
    return {
      topology_version: topo.version,
      components: comps.map((n) => ({
        component: n.key,
        type: n.component_type,
        discovered_by: n.source as 'informer',
        chains: [],
        mapped_alerts: byComp.get(n.key) ?? [],
      })),
      unmapped_alerts: unmapped.rows.map((u) => ({
        alertname: u.alertname,
        count_14d: u.n,
        suggested_role: (u.role ?? 'symptom') as 'symptom',
        confidence: u.confidence ?? 0,
        suggested_component: null,
        expr: null,
      })),
      components_without_chains: comps.map((n) => n.key),
      suggestions: [],
    };
  });

  app.post('/v1/topology/overrides/pr', async (req, reply) => {
    const c = await d.auth.user(req, 'settings.write');
    const parsed = overridePrBody.safeParse(req.body);
    if (!parsed.success) {
      throw badRequest(parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('；'));
    }
    const target = d.config.topology.override_pr;
    if (!d.github || !target) {
      throw new HttpError(
        503,
        'unavailable',
        '没有配置 github_app 与 topology.override_pr，不能发起覆盖规则的 PR；在 Git 中直接修改拓扑覆盖文件' +
          (d.config.topology.overrides_dir ? `（server 从 ${d.config.topology.overrides_dir} 加载）` : ''),
      );
    }
    const { incident_id: given, ...o } = parsed.data;
    // gitops_pr 提议绑定事件（ADR 0025、0108）：给出 incident_id 时用它，否则取这条告警所在的最近一个事件
    let incidentId = given ?? null;
    if (incidentId) {
      const inc = await d.pool.query('SELECT 1 FROM server.incidents WHERE incident_id = $1', [incidentId]);
      if (!inc.rowCount) {
        throw notFound(`没有事件 ${incidentId}`);
      }
    } else {
      const r = await d.pool.query<{ incident_id: string }>(
        `SELECT incident_id FROM server.incidents
          WHERE cluster_id = $1 AND state <> 'merged' AND root_component IS NOT NULL
            AND EXISTS (SELECT 1 FROM jsonb_array_elements(body->'members') m WHERE m->>'alertname' = $2)
          ORDER BY first_firing_at DESC LIMIT 1`,
        [o.cluster_id, o.alertname],
      );
      incidentId = r.rows[0]?.incident_id ?? null;
    }
    if (!incidentId) {
      throw new HttpError(
        409,
        'no_incident',
        `覆盖规则的 PR 经 gitops_pr 提议开出，提议需要绑定事件；集群 ${o.cluster_id} 没有包含告警 ${o.alertname} 的事件，给出 incident_id 或在 Git 中直接修改覆盖文件`,
      );
    }
    const b = await currentBinding(d.pool, incidentId);
    const fingerprint = b ? [...b.fingerprints][0] : undefined;
    if (!b || b.state === 'merged' || !b.rootComponent || !fingerprint) {
      throw new HttpError(
        409,
        'binding_unavailable',
        `事件 ${incidentId} 没有根因组件或当前版本的阶段 A 报告，提议无法绑定`,
      );
    }
    const plan = await planOverridePr(
      d.github,
      { repo: target.repo, baseBranch: target.base_branch, dir: target.dir },
      o,
      c.subject.id,
    );
    // 提议的来源是控制台的发起人；需要改仓库的提议由 ProposalService 确保事件 issue 并在描述里写 Refs（ADR 0095）
    const created = await d.proposals.create(
      { source: 'human', callerId: c.subject.id, subject: c.subject },
      {
        incident_id: incidentId,
        binding: { incident_version: b.version, root_component: b.rootComponent, evidence_fingerprint: fingerprint },
        action: 'gitops_pr',
        params: {
          repository: target.repo,
          base: target.base_branch,
          title: plan.title,
          body: plan.body,
          patch: plan.patch,
          branch: plan.branch,
        },
        research_run_id: null,
        rule_id: null,
        hypothesis_id: null,
        evidence_refs: [],
        expected_effect: `告警 ${o.alertname} 归属 ${o.component}（${o.role}）`.slice(0, 300),
      },
    );
    let p = created.proposal;
    // 发起人能审批时直接批准（控制台会话；L 档）；不能审批时（权限、合规配置下不能批自己的提议、观察模式）留待审批
    if (p.state === 'awaiting_approval' && c.kind === 'user') {
      try {
        p = (await d.proposals.approve(approverFromSession(c), p.proposal_id, null)).proposal;
      } catch (e) {
        if (!(e instanceof HttpError)) {
          throw e;
        }
      }
    }
    const issue = d.issues ? await d.issues.issueOf(incidentId) : null;
    const r = {
      proposal_id: p.proposal_id,
      state: p.state,
      branch: plan.branch,
      base_sha: plan.base,
      incident_id: incidentId,
      approval_url: `${d.config.public_url.replace(/\/+$/, '')}/actions/${p.proposal_id}`,
      issue_url: issue?.url ?? null,
    };
    if (created.status === 201) {
      await tx(d.pool, (cl) => appendAudit(cl, 'topology.override_pr', c.subject.id, { ...o, ...r }));
    }
    return reply.code(created.status).send(r);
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
      return r.rows[0] as {
        id: string;
        name: string;
        created_by: string;
        created_at: Date;
        last_used_at: Date | null;
        expires_at: Date | null;
      };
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

  app.get('/v1/packs', async (req) => {
    await d.auth.reader(req);
    // pack_lock 为实际加载内容的锁（配置了 lock_file 时，不一致的情况下任何包都不加载）
    return { pack_lock: d.packs.set.lock, packs: d.packs.statuses() };
  });

  app.get('/v1/integrations', async (req) => {
    await d.auth.reader(req);
    return d.integrations.list();
  });

  app.post('/v1/integrations/:id/test', async (req) => {
    const c = await d.auth.user(req, 'settings.write');
    const id = (req.params as { id: string }).id;
    if (!d.integrations.has(id)) {
      throw notFound(`没有集成实例 ${id}`);
    }
    const r = await d.integrations.test(id);
    await tx(d.pool, (cl) =>
      appendAudit(cl, 'integration.test', c.subject.id, {
        instance_id: id,
        ok: r.ok,
        failed: r.results.filter((x) => !x.ok).map((x) => x.capability),
      }),
    );
    return r;
  });

  /** worker 持有的页面数据：研判明细、评测、Agent 健康与成本、出境账本、模型路由。server 按角色授权后转发。 */
  const proxy = async (req: FastifyRequest, path: string, method: 'GET' | 'POST') => {
    if (!d.worker) {
      throw new HttpError(503, 'unavailable', '没有配置 worker');
    }
    const res = await fetch(`${d.worker.url}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${d.worker.token}`,
        accept: 'application/json',
        ...(method === 'POST' ? { 'content-type': 'application/json' } : {}),
      },
      body: method === 'POST' ? JSON.stringify(req.body ?? {}) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
    return { status: res.status, body: await res.text() };
  };
  const forward = (method: 'GET' | 'POST', route: string, check: (req: FastifyRequest) => Promise<unknown>) =>
    app.route({
      method,
      url: route,
      handler: async (req, reply) => {
        await check(req);
        const r = await proxy(req, req.url, method);
        return reply.code(r.status).type('application/json').send(r.body);
      },
    });
  const read = (req: FastifyRequest) => d.auth.reader(req);
  forward('GET', '/v1/eval/reports', read);
  forward('GET', '/v1/eval/reports/:report_id', read);
  forward('GET', '/v1/eval/cases', read);
  forward('GET', '/v1/eval/trend', read);
  forward('POST', '/v1/eval/estimate', (req) => d.auth.user(req, 'research.request'));
  forward('GET', '/v1/agent/health', read);
  forward('GET', '/v1/agent/cost', read);
  forward('GET', '/v1/egress/ledger', (req) => d.auth.user(req, 'audit.read'));
  forward('GET', '/v1/models/routes', read);
  registerOntologyRoutes(app, { auth: d.auth, packs: d.packs });
}

function assertValidSettings(v: unknown) {
  return checkBody(openapiValidator<Record<string, unknown>>('openapi.yaml', 'Settings'), v);
}
