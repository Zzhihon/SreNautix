import type { ComponentType, EvidenceResult, FeedbackCreate, HubComponents, Incident } from '@srenautix/contract';
import { validatorFor } from '@srenautix/contract';
import type { ServiceCatalog } from '@srenautix/packs-sdk/business';
import type { FastifyInstance } from 'fastify';
import type pg from 'pg';
import type { AlertMatcher } from '../alerts/business-impact.js';
import type { Auth } from '../identity/auth.js';
import type { RoleBinding } from '../identity/bindings.js';
import { claimIncident, currentClaims, releaseIncident } from '../incident/claims.js';
import {
  decodeCursor,
  encodeCursor,
  incidentConditions,
  parseClassificationFilters,
  sortCards,
} from '../incident/filters.js';
import { withComponentNames } from '../incident/names.js';
import {
  incidentVersion,
  latestStageA,
  resolveIncidentRef,
  runEvidence,
  type IncidentRow,
  type RunEvidenceSource,
} from '../incident/read.js';
import { researchRoots } from '../incident/research-root.js';
import { subgraphOf } from '../incident/subgraph.js';
import { incidentHeadlines, incidentSummaries, type IncidentSummary } from '../incident/summaries.js';
import { incidentTarget, visible } from '../incident/target.js';
import { timelineOf } from '../incident/timeline.js';
import { badRequest, notFound } from '../kernel/errors.js';
import type { FeedbackService } from '../proposals/feedback.js';
import type { EvidenceRunner } from '../stage-a/ports.js';
import type { TopologyStore } from '../topology/store.js';

export { decodeCursor, encodeCursor, sortCards, type Cursor } from '../incident/filters.js';
export { subgraphOf } from '../incident/subgraph.js';
export { incidentHeadlines } from '../incident/summaries.js';
export { timelineOf } from '../incident/timeline.js';

export interface IncidentRouteDeps {
  pool: pg.Pool;
  auth: Auth;
  feedback: FeedbackService;
  topology: TopologyStore;
  evidence: EvidenceRunner;
  worker: { url: string; token: string } | null;
  /** 领域包 business.yaml 的服务目录（ADR 0193） */
  services: () => ServiceCatalog;
  /** 领域包 components.yaml 的组件类型（ADR 0208） */
  componentTypes?: () => readonly ComponentType[];
  /** 业务影响告警的定义（notify.business_impact_alerts，ADR 0166） */
  businessImpactAlerts: () => readonly AlertMatcher[];
}

type BusinessDomainStatus = HubComponents['schemas']['BusinessDomainStatus'];

/** GET /v1/incidents 一次从状态库取的事件数上限：筛选、可见性与抑制在这些事件里执行，total 也只统计它们 */
const LIST_SCAN_LIMIT = 2000;

/** 事件收件箱与事件详情（contract/openapi.yaml 的 incidents、evidence、feedback 标签）。 */
export function registerIncidentRoutes(app: FastifyInstance, d: IncidentRouteDeps): void {
  const fbBody = validatorFor<FeedbackCreate>('schemas/feedback.schema.json#/$defs/FeedbackCreate');
  const summaryDeps = {
    pool: d.pool,
    topology: d.topology,
    latestFeedback: (pool: pg.Pool, ids: string[]) => d.feedback.latest(pool, ids),
    businessImpactAlerts: d.businessImpactAlerts,
  };

  const load = async (scopes: RoleBinding[] | 'all', ref: string): Promise<IncidentRow> => {
    const row = await resolveIncidentRef(d.pool, decodeURIComponent(ref));
    if (!row || !visible(scopes, incidentTarget(row.body))) {
      throw notFound('没有这个事件');
    }
    return row;
  };

  // 业务领域与服务，每个服务带读取作用域内正在触发、没有被抑制的事件数（按主服务计，ADR 0193）。正在触发的事件
  // 数量有限，按与收件箱相同的可见性在内存里过滤
  app.get('/v1/business-domains', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const q = req.query as Record<string, string | undefined>;
    const rows = await d.pool.query<{ primary_service: string | null; body: Incident }>(
      `SELECT primary_service, body FROM server.incidents
        WHERE state = 'firing' AND NOT suppressed AND ($1::text IS NULL OR cluster_id = $1)`,
      [q.cluster_id ?? null],
    );
    const firing = new Map<string, number>();
    let unassigned = 0;
    for (const r of rows.rows) {
      if (!visible(scopes, incidentTarget(r.body))) {
        continue;
      }
      const s = r.primary_service ?? r.body.primary_service ?? null;
      if (s === null) {
        unassigned++;
      } else {
        firing.set(s, (firing.get(s) ?? 0) + 1);
      }
    }
    const domains = new Map<string, BusinessDomainStatus>();
    for (const s of d.services().services()) {
      const dom = domains.get(s.business_domain) ?? {
        id: s.business_domain,
        title: s.business_domain_title,
        tier: s.tier,
        services: [],
      };
      dom.services.push({ id: s.id, title: s.title, firing: firing.get(s.id) ?? 0 });
      domains.set(s.business_domain, dom);
    }
    return { items: [...domains.values()], unassigned_firing: unassigned };
  });

  app.get('/v1/incidents', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const q = req.query as Record<string, string | undefined>;
    const state = q.state ?? 'firing';
    if (!['firing', 'resolved', 'all'].includes(state)) {
      throw badRequest('state 只能是 firing、resolved 或 all');
    }
    const limit = Math.min(500, Math.max(1, Number(q.limit ?? 100)));
    const cursor = q.cursor ? decodeCursor(q.cursor) : null;
    const params: unknown[] = [];
    const where: string[] = [];
    // 条件里用 :p 表示本条件的参数（可以出现多次）
    const add = (sql: string, v: unknown) => {
      params.push(v);
      where.push(sql.replaceAll(':p', `$${params.length}`));
    };
    if (state === 'all') {
      where.push("state <> 'merged'");
    } else {
      add('state = :p', state);
    }
    const filters = incidentConditions({
      ...parseClassificationFilters(req.query as Record<string, unknown>),
      clusterId: q.cluster_id ?? null,
      severity: q.severity ?? null,
      from: q.from ?? null,
      to: q.to ?? null,
      component: q.component ?? null,
    });
    for (const c of filters) {
      add(c.sql, c.value);
    }
    if (q.q)
      add(
        "(label ILIKE '%' || :p || '%' OR root_component ILIKE '%' || :p || '%' OR body::text ILIKE '%' || :p || '%')",
        q.q,
      );
    const suppressedWanted = q.suppressed === 'true';
    const r = await d.pool.query<IncidentRow>(
      `SELECT * FROM server.incidents ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY first_firing_at DESC, incident_id DESC LIMIT ${LIST_SCAN_LIMIT}`,
      params,
    );
    let matched = r.rows.filter((x) => visible(scopes, incidentTarget(x.body)));
    const suppressedCount = matched.filter((x) => x.suppressed).length;
    if (!suppressedWanted) {
      matched = matched.filter((x) => !x.suppressed);
    }
    const afterCursor = <T extends { first_firing_at: string | Date; incident_id: string }>(xs: T[]): T[] =>
      cursor
        ? xs.filter((x) => {
            const t = typeof x.first_firing_at === 'string' ? x.first_firing_at : x.first_firing_at.toISOString();
            return t < cursor.t || (t === cursor.t && x.incident_id < cursor.id);
          })
        : xs;
    const rows = afterCursor(matched);
    // 处置与反馈是摘要里求出的字段：按它们筛选时要先求全部摘要；不按它们筛选时只求这一页的摘要
    const bySummary = Boolean(q.disposition) || q.feedback === 'pending' || q.feedback === 'given';
    let total: number;
    let page: IncidentSummary[];
    let more: boolean;
    if (bySummary) {
      let items = await incidentSummaries(summaryDeps, matched);
      if (q.disposition) {
        items = items.filter((x) => x.disposition === q.disposition);
      }
      if (q.feedback === 'pending') {
        items = items.filter((x) => x.feedback === null || x.feedback.stale);
      } else if (q.feedback === 'given') {
        items = items.filter((x) => x.feedback !== null && !x.feedback.stale);
      }
      total = items.length;
      const rest = afterCursor(items);
      page = rest.slice(0, limit);
      more = rest.length > limit;
    } else {
      total = matched.length;
      page = await incidentSummaries(summaryDeps, rows.slice(0, limit));
      more = rows.length > limit;
    }
    const last = page[page.length - 1];
    const spans = await d.pool.query<{
      cluster_id: string;
      type: string;
      started_at: Date;
      ended_at: Date | null;
      reason: string;
      subject: string;
    }>(
      `SELECT cluster_id, type, started_at, ended_at, reason, subject FROM server.condition_spans
        WHERE type IN ('IngestSilent', 'StateStoreDegraded') AND ($1::text IS NULL OR cluster_id = $1)
          AND coalesce(ended_at, now()) >= coalesce($2::timestamptz, now() - interval '7 days') AND started_at <= coalesce($3::timestamptz, now())
        ORDER BY started_at`,
      [q.cluster_id ?? null, q.from ?? null, q.to ?? null],
    );
    const blind = rows.filter((x) => x.observability_blind);
    return {
      items: page,
      suppressed_count: suppressedWanted ? 0 : suppressedCount,
      blind_spans: [
        ...spans.rows.map((s) => ({
          cluster_id: s.cluster_id,
          kind: s.type === 'IngestSilent' ? ('ingest_silent' as const) : ('state_store_degraded' as const),
          from: s.started_at.toISOString(),
          to: s.ended_at?.toISOString() ?? null,
          reason: s.subject ? `${s.reason}: ${s.subject}` : s.reason,
        })),
        ...blind.map((x) => ({
          cluster_id: x.cluster_id,
          kind: 'observability_blind' as const,
          from: x.first_firing_at.toISOString(),
          to: x.ended_at?.toISOString() ?? null,
          reason: x.label,
        })),
      ],
      next_cursor: more && last ? encodeCursor({ t: last.first_firing_at, id: last.incident_id }) : null,
      total,
      total_truncated: r.rows.length >= LIST_SCAN_LIMIT,
    };
  });

  app.get('/v1/incidents/:ref', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const v = (req.query as { version?: string }).version;
    if (v !== undefined) {
      const body = await incidentVersion(d.pool, row.incident_id, Number(v));
      if (!body) {
        throw notFound(`事件没有版本 ${v}`);
      }
      return withComponentNames(d.pool, body);
    }
    // 最新版本附上研判根因与是否不一致（ADR 0104 §14）与问题陈述（ADR 0190）；历史版本不附
    const rr = (await researchRoots(d.pool, (c, k, at) => d.topology.ownerOf(c, k, at), [row])).get(row.incident_id);
    const run = await d.pool.query<{ summary: string | null }>(
      `SELECT summary FROM server.research_runs WHERE incident_id = $1 AND state = 'completed'
        ORDER BY started_at DESC LIMIT 1`,
      [row.incident_id],
    );
    const headline =
      (await incidentHeadlines(d.pool, [row], new Map([[row.incident_id, run.rows[0]?.summary ?? null]]))).get(
        row.incident_id,
      ) ?? null;
    const named = await withComponentNames(d.pool, row.body);
    const claim = (await currentClaims(d.pool, [row.incident_id])).get(row.incident_id) ?? null;
    return { ...named, headline, claim, ...(rr ? { research_root: rr } : {}) };
  });

  app.get('/v1/incidents/:ref/stage-a', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const r = await latestStageA(d.pool, row.incident_id);
    if (!r) {
      throw notFound('事件还没有阶段 A 报告');
    }
    return r;
  });

  /** 一次研判的全部证据（模型所见）：阶段 A 的卡加区分性检查产生的卡；研判必须属于这个事件 */
  const runCards = async (row: IncidentRow, runId: string): Promise<EvidenceResult[]> => {
    if (!d.worker) {
      throw notFound('研判明细不可用（没有配置 worker）');
    }
    const res = await fetch(`${d.worker.url}/v1/runs/${encodeURIComponent(runId)}`, {
      headers: { authorization: `Bearer ${d.worker.token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 404) {
      throw notFound(`没有研判 ${runId}`);
    }
    const run = (await res.json()) as RunEvidenceSource;
    if (run.incident_id !== row.incident_id) {
      throw notFound(`研判 ${runId} 不属于这个事件`);
    }
    return runEvidence(d.pool, run);
  };

  app.get('/v1/incidents/:ref/evidence', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const runId = (req.query as { run_id?: string }).run_id;
    if (!runId) {
      const r = await latestStageA(d.pool, row.incident_id);
      if (!r) {
        throw notFound('事件还没有阶段 A 报告');
      }
      return sortCards(r.cards);
    }
    return sortCards(await runCards(row, runId));
  });

  app.post('/v1/incidents/:ref/evidence/rerun', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    await d.auth.user(req, 'evidence.rerun', incidentTarget(row.body));
    const body = (req.body ?? {}) as { run_id?: string | null; refs?: string[]; window_to?: string };
    if (!Array.isArray(body.refs) || !body.refs.length || body.refs.length > 50 || !body.window_to) {
      throw badRequest('需要 refs（1–50 个）与 window_to');
    }
    const windowTo = new Date(body.window_to);
    if (Number.isNaN(windowTo.getTime()) || windowTo.getTime() > Date.now()) {
      throw badRequest('window_to 不得晚于当前时间');
    }
    let declared: EvidenceResult[];
    if (body.run_id) {
      declared = await runCards(row, body.run_id);
    } else {
      declared = (await latestStageA(d.pool, row.incident_id))?.cards ?? [];
    }
    const wanted = declared.filter((x) => body.refs?.includes(x.ref));
    if (wanted.length !== body.refs.length) {
      throw badRequest('refs 中有本次研判没有声明过的卡');
    }
    return d.evidence.rerun(row.body, wanted, windowTo, AbortSignal.timeout(30_000));
  });

  app.get('/v1/incidents/:ref/timeline', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    return timelineOf(d.pool, row);
  });

  app.get('/v1/incidents/:ref/subgraph', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const q = req.query as { hops?: string; version?: string };
    const inc = q.version ? await incidentVersion(d.pool, row.incident_id, Number(q.version)) : row.body;
    if (!inc) {
      throw notFound('没有这个版本');
    }
    const hops = Math.min(2, Math.max(1, Number(q.hops ?? 2)));
    return subgraphOf(d.topology, inc, hops, {
      services: d.services(),
      componentTypes: d.componentTypes?.(),
    });
  });

  app.get('/v1/incidents/:ref/feedback', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    return d.feedback.list(row.incident_id);
  });

  // 认领与放下（ADR 0195）：有 claim 权限的人都可以认领（已有处理人时接手）或放下，每次都记录
  app.post('/v1/incidents/:ref/claim', async (req) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const c = await d.auth.user(req, 'claim', incidentTarget(row.body));
    return claimIncident(d.pool, row.incident_id, c.subject.id, c.channel);
  });

  app.delete('/v1/incidents/:ref/claim', async (req, reply) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const c = await d.auth.user(req, 'claim', incidentTarget(row.body));
    await releaseIncident(d.pool, row.incident_id, c.subject.id, c.channel);
    return reply.code(204).send();
  });

  app.post('/v1/incidents/:ref/feedback', async (req, reply) => {
    const { scopes } = await d.auth.reader(req);
    const row = await load(scopes, (req.params as { ref: string }).ref);
    const c = await d.auth.user(req, 'feedback', incidentTarget(row.body));
    if (!fbBody(req.body)) {
      throw badRequest(
        (fbBody.errors ?? []).map((e) => `${e.instancePath || '/'} ${e.message ?? e.keyword}`).join('；'),
      );
    }
    const fb = await d.feedback.create(
      { principalId: c.subject.id, channel: c.channel, linked: true },
      row.body,
      req.body,
    );
    return reply.code(201).send(fb);
  });
}
