import type { Feedback, HubComponents } from '@srenautix/contract';
import type pg from 'pg';
import { isBusinessImpact, type AlertMatcher } from '../alerts/business-impact.js';
import { alertsById } from '../ingest/store.js';
import type { TopologyStore } from '../topology/store.js';
import { currentClaims } from './claims.js';
import { rowCategories, rowServices } from './filters.js';
import { alertStatement, headlineMember } from './headline.js';
import type { IncidentRow } from './read.js';
import { researchRoots } from './research-root.js';

type IncidentHeadline = HubComponents['schemas']['IncidentHeadline'];

export interface IncidentSummaryDeps {
  pool: pg.Pool;
  topology: TopologyStore;
  latestFeedback: (pool: pg.Pool, ids: string[]) => Promise<ReadonlyMap<string, Feedback>>;
  businessImpactAlerts: () => readonly AlertMatcher[];
}

export type IncidentSummary = Awaited<ReturnType<typeof incidentSummaries>>[number];

export async function incidentSummaries(d: IncidentSummaryDeps, rows: IncidentRow[]) {
  const { pool, topology } = d;
  const ids = rows.map((r) => r.incident_id);
  if (!ids.length) {
    return [];
  }
  const roots = await researchRoots(pool, (c, k, at) => topology.ownerOf(c, k, at), rows);
  const stage = await pool.query<{ incident_id: string; disposition: string; rendered_at: Date }>(
    'SELECT DISTINCT ON (incident_id) incident_id, disposition, rendered_at FROM server.stage_a_reports WHERE incident_id = ANY($1::uuid[]) ORDER BY incident_id, incident_version DESC',
    [ids],
  );
  const runs = await pool.query<{
    incident_id: string;
    state: string;
    disposition: string | null;
    conclusion_level: string | null;
    summary: string | null;
    started_at: Date;
    finished_at: Date | null;
  }>(
    `SELECT DISTINCT ON (incident_id) incident_id, state, disposition, conclusion_level, summary, started_at, finished_at FROM server.research_runs
      WHERE incident_id = ANY($1::uuid[]) AND state = 'completed' ORDER BY incident_id, started_at DESC`,
    [ids],
  );
  const headlines = await incidentHeadlines(pool, rows, new Map(runs.rows.map((x) => [x.incident_id, x.summary])));
  const pending = await pool.query<{ incident_id: string; n: number }>(
    "SELECT incident_id, count(*)::int AS n FROM server.proposals WHERE incident_id = ANY($1::uuid[]) AND state = 'awaiting_approval' GROUP BY incident_id",
    [ids],
  );
  const aliases = await pool.query<{ into_incident_id: string; n: number }>(
    'SELECT into_incident_id, count(*)::int AS n FROM server.incident_aliases WHERE into_incident_id = ANY($1::uuid[]) GROUP BY into_incident_id',
    [ids],
  );
  const fbs = await d.latestFeedback(pool, ids);
  const impact = await businessImpactOf(pool, rows, d.businessImpactAlerts());
  const claims = await currentClaims(pool, ids);
  const names = await pool.query<{ cluster_id: string; component: string; display_name: string }>(
    `SELECT n.cluster_id, n.component, n.display_name FROM server.component_names n
      JOIN unnest($1::text[], $2::text[]) AS w(cluster_id, component) USING (cluster_id, component)`,
    [rows.map((r) => r.cluster_id), rows.map((r) => r.root_component ?? '')],
  );
  const nm = new Map(names.rows.map((x) => [`${x.cluster_id}\0${x.component}`, x.display_name]));
  const st = new Map(stage.rows.map((x) => [x.incident_id, x]));
  const rr = new Map(runs.rows.map((x) => [x.incident_id, x]));
  const pc = new Map(pending.rows.map((x) => [x.incident_id, x.n]));
  const al = new Map(aliases.rows.map((x) => [x.into_incident_id, x.n]));
  return rows.map((r) => {
    const s = st.get(r.incident_id);
    const run = rr.get(r.incident_id);
    const fresh = [s?.rendered_at, run?.finished_at ?? undefined]
      .filter((x): x is Date => !!x)
      .sort((a, b) => b.getTime() - a.getTime())[0];
    const fb: Feedback | undefined = fbs.get(r.incident_id);
    return {
      incident_id: r.incident_id,
      cluster_id: r.cluster_id,
      label: r.label,
      incident_version: r.version,
      headline: headlines.get(r.incident_id) ?? null,
      state: r.state,
      severity: r.body.severity,
      ...rowCategories(r),
      ...rowServices(r),
      root_component: r.root_component,
      ambiguous: r.body.root.ambiguous,
      first_firing_at: r.first_firing_at.toISOString(),
      ended_at: r.ended_at?.toISOString() ?? null,
      disposition: run?.disposition ?? s?.disposition ?? null,
      conclusion_level: run?.conclusion_level ?? null,
      research_fresh_at: fresh?.toISOString() ?? null,
      pending_approvals: pc.get(r.incident_id) ?? 0,
      feedback: fb ?? null,
      merged_from_count: al.get(r.incident_id) ?? 0,
      split_from: r.split_from,
      suppressed: r.suppressed,
      observability_blind: r.observability_blind,
      updated_at: r.updated_at.toISOString(),
      component_names: ((name) => (name && r.root_component ? { [r.root_component]: name } : {}))(
        nm.get(`${r.cluster_id}\0${r.root_component ?? ''}`),
      ),
      research_root: roots.get(r.incident_id) ?? null,
      business_impact: impact.get(r.incident_id) ?? [],
      claim: claims.get(r.incident_id) ?? null,
    };
  });
}

/**
 * 每个事件仍在其中的成员告警里属于业务影响告警（ADR 0166）的告警名，去重排序。告警已经不在告警状态表时按不上标签，不计
 */
export async function businessImpactOf(
  pool: pg.Pool,
  rows: readonly IncidentRow[],
  matchers: readonly AlertMatcher[],
): Promise<Map<string, string[]>> {
  if (!matchers.length) {
    return new Map();
  }
  const current = rows.flatMap((r) =>
    r.body.members.filter((m) => m.left_version === null).map((m) => ({ id: r.incident_id, alertId: m.alert_id })),
  );
  const impacting = new Set(
    (await alertsById(pool, [...new Set(current.map((c) => c.alertId))]))
      .filter((a) => isBusinessImpact(a.labels, matchers))
      .map((a) => a.alert_id),
  );
  const out = new Map<string, Set<string>>();
  for (const r of rows) {
    for (const m of r.body.members) {
      if (m.left_version === null && impacting.has(m.alert_id)) {
        out.set(r.incident_id, (out.get(r.incident_id) ?? new Set()).add(m.alertname));
      }
    }
  }
  return new Map([...out].map(([k, v]) => [k, [...v].sort()]));
}

/**
 * 事件的问题陈述（ADR 0190），收件箱与事件详情共用：头条告警、它的注解（告警已不在告警状态表时没有注解）与最近一次完成的
 * 研判的一句话结论（research 以 incident_id 为键）
 */
export async function incidentHeadlines(
  pool: pg.Pool,
  rows: ReadonlyArray<Pick<IncidentRow, 'incident_id' | 'cluster_id' | 'body'>>,
  research: ReadonlyMap<string, string | null>,
): Promise<Map<string, IncidentHeadline | null>> {
  const heads = new Map(rows.map((r) => [r.incident_id, headlineMember(r.body)]));
  const headAlerts = await alertsById(
    pool,
    [...heads.values()].flatMap((m) => (m ? [m.alert_id] : [])),
  );
  const ha = new Map(headAlerts.map((a) => [`${a.cluster_id}\0${a.alert_id}`, a]));
  return new Map(
    rows.map((r) => {
      const head = heads.get(r.incident_id) ?? null;
      const a = head ? ha.get(`${r.cluster_id}\0${head.alert_id}`) : undefined;
      return [
        r.incident_id,
        head
          ? {
              alert_id: head.alert_id,
              alertname: head.alertname,
              summary: a ? alertStatement(a) : null,
              started_at: head.starts_at,
              research_summary: research.get(r.incident_id) || null,
            }
          : null,
      ];
    }),
  );
}
