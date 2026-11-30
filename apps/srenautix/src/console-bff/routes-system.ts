import type { ChangeEvent, Condition, Proposal } from '@srenautix/contract';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type pg from 'pg';
import type { ServerConfig } from '../config/server.js';
import type { GitHubApp } from '../github/app.js';
import type { IssueService } from '../github/issues.js';
import type { Auth } from '../identity/auth.js';
import { badRequest, HttpError, notFound } from '../kernel/errors.js';
import type { AuditExporter } from '../kernel/store/audit-export.js';
import { appendAudit } from '../kernel/store/audit.js';
import { tx } from '../kernel/store/pool.js';
import { isHealthy } from '../kernel/store/spoke-conditions.js';
import type { Catalog } from '../proposals/catalog.js';
import type { Policies } from '../proposals/policy.js';
import type { ProposalService, TargetResolver } from '../proposals/service.js';
import type { PackRuntime } from '../stage-a/packs.js';
import type { TopologyStore } from '../topology/store.js';
import type { IntegrationRegistry } from './integrations.js';
import { registerGovernanceRoutes } from './routes-governance.js';
import { registerOntologyRoutes } from './routes-ontology.js';
import { registerTopologyRoutes } from './routes-topology.js';

export { apiTokenCaller } from './routes-governance.js';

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

const fmt = (d: Date | null | undefined) => (d ? d.toISOString() : null);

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

  registerGovernanceRoutes(app, d);
  registerTopologyRoutes(app, d);
  registerOntologyRoutes(app, { auth: d.auth, packs: d.packs });
}
