import type { ChangeEvent, HubComponents } from '@srenautix/contract';
import { clusterMap, mapPlacer, type ClusterMapStructure } from '@srenautix/core';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import { z } from 'zod';
import type { ServerConfig } from '../config/server.js';
import type { GitHubApp } from '../github/app.js';
import type { IssueService } from '../github/issues.js';
import type { Auth } from '../identity/auth.js';
import { currentBinding, type IncidentRow } from '../incident/read.js';
import { subgraphOf } from '../incident/subgraph.js';
import { incidentHeadlines } from '../incident/summaries.js';
import { componentTarget, incidentTarget, visible } from '../incident/target.js';
import { badRequest, HttpError, notFound } from '../kernel/errors.js';
import { logger } from '../kernel/log.js';
import { appendAudit } from '../kernel/store/audit.js';
import { tx } from '../kernel/store/pool.js';
import { approverFromSession } from '../proposals/approver.js';
import type { ProposalService } from '../proposals/service.js';
import type { PackRuntime } from '../stage-a/packs.js';
import { planOverridePr } from '../topology/override-pr.js';
import { overrideSchema } from '../topology/overrides.js';
import type { TopologyStore } from '../topology/store.js';

export interface TopologyRouteDeps {
  pool: pg.Pool;
  auth: Auth;
  config: ServerConfig;
  proposals: ProposalService;
  topology: TopologyStore;
  packs: PackRuntime;
  github: GitHubApp | null;
  issues: IssueService | null;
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

/** 控制台的拓扑、全集群地图、时间轴回放、覆盖统计与覆盖规则 PR 接口。 */
export function registerTopologyRoutes(app: FastifyInstance, d: TopologyRouteDeps): void {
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
      const placed = place(root, service);
      incidents.push({
        incident_id: r.incident_id,
        label: r.label,
        severity: r.body.severity,
        headline: headlines.get(r.incident_id) ?? null,
        first_firing_at: r.first_firing_at.toISOString(),
        root,
        component: placed?.component ?? null,
        placement: placed?.placement ?? null,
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
}
