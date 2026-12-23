import type { Alert, ChangeEvent, Incident, TopologyEdge, TopologyNode } from '@srenautix/contract';
import {
  changeInputFrom,
  computedLabel,
  computedSeriesKey,
  computeIncidents,
  incidentSeriesKey,
  reconcileIncidents,
  TopologyGraph,
  type ComputedIncident,
  type IncidentChange,
  type ProbeResult,
  type ResolvedRcaParams,
} from '@srenautix/core';
import type pg from 'pg';
import { activeAlerts } from '../ingest/store.js';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { appendEvents, type NewEvent } from '../kernel/store/outbox.js';
import { tx, type Queryable } from '../kernel/store/pool.js';
import type { TopologyStore } from '../topology/store.js';
import { currentBinding } from './read.js';
import { countReasons, writeReason, type ReasonRecord } from './reasons.js';

export const SCHEMA_VERSION = '2.2.0';

/** 事件的类别列（ADR 0183）：packages/core 重算出的事件（含合并掉的事件）总是带类别，没有时立即失败 */
function categoriesOf(inc: Incident): { categories: string[]; primary_category: string } {
  if (!inc.categories || !inc.primary_category) {
    throw new Error(`事件 ${inc.incident_id} 没有类别，不能写入 server.incidents`);
  }
  return { categories: inc.categories, primary_category: inc.primary_category };
}

/** 事件的服务列（ADR 0193）：packages/core 重算出的事件总是带服务字段（没有服务时为空数组与 null） */
function servicesOf(inc: Incident): [string[], string | null, string | null, string | null] {
  return [
    inc.services ?? [],
    inc.primary_service ?? null,
    inc.primary_service_source ?? null,
    inc.business_domain ?? null,
  ];
}

/** 版本变化时同一事务内调用：把绑定失效的提议标为 stale（由提议服务实现）。 */
export interface StaleMarker {
  markStale(c: Queryable, b: NonNullable<Awaited<ReturnType<typeof currentBinding>>>): Promise<number>;
}

export interface EngineDeps {
  pool: pg.Pool;
  topology: TopologyStore;
  params: () => ResolvedRcaParams;
  /** 窗口内的变更事件（changes 集成）；没有变更源时返回空数组。 */
  changes(clusterId: string, from: Date, to: Date): Promise<ChangeEvent[]>;
  /** 沉默根因探测卡的结果（阶段 A 的探测卡）；没有时返回空数组。 */
  probes(clusterId: string): Promise<ProbeResult[]>;
  stale: StaleMarker;
  metrics: ServerMetrics;
  /**
   * 被抑制的成员告警（SreNautix 自己的抑制规则，DESIGN §2.1；Alertmanager 的静默）：命中的 alert_id → 抑制的原因
   * （抑制规则的 reason，或 Alertmanager 静默）。事件变为被抑制时原因写进 incident_state 记录（ADR 0172）
   */
  suppressedAlerts(c: Queryable, clusterId: string, alertIds: string[]): Promise<Map<string, string>>;
  /**
   * 同一系列复发时重开原事件（ADR 0184，server 配置 incidents.reopen）：窗口是复发的告警开始时距上一次结束的最长间隔。
   * 不给出时不按系列重开
   */
  reopen?: { windowMs: number };
}

export interface RecomputeResult {
  changes: IncidentChange[];
  /** 新建或版本变化、需要重新出阶段 A 的事件。 */
  toReport: Incident[];
  /** toReport 里新版本原因为 reopened（从 resolved 回到 firing）的事件 id：与新事件一样进入阶段 B（ADR 0135） */
  reopened: Set<string>;
  /** 本轮的输入与对账后的全部未合并事件，降级通道在状态库不可用时以它为起点。 */
  state: {
    alerts: Alert[];
    nodes: TopologyNode[];
    edges: TopologyEdge[];
    topologyVersion: number;
    incidents: Incident[];
  };
}

/**
 * 事件引擎（DESIGN §2.2）：唯一写入方。每次对账按确定性规则重算（packages/core 的收敛与根因排序），
 * 再与已持久化的事件对账（合并写别名、拆分记 split_from），在一个事务里写入事件、版本、成员、别名与 outbox。
 * 超出回看窗口、与本轮分组共享成员或标签的事件也参与对账（重开或占用标签），重开窗口内结束、与本轮分组系列键相同的
 * resolved 事件按系列重开（ADR 0184）；每组事件在自己的保存点里写入，一组失败不影响其余（ADR 0132）。
 */
export class IncidentEngine {
  constructor(private readonly d: EngineDeps) {}

  async recompute(clusterId: string): Promise<RecomputeResult> {
    const end = this.d.metrics.incidentRecomputeDuration.startTimer();
    try {
      const params = this.d.params();
      const nowRow = await this.d.pool.query<{ now: Date }>('SELECT now() AS now');
      const now = (nowRow.rows[0] as { now: Date }).now;
      const lookback = params.adjacencyMs;
      const alerts = await activeAlerts(this.d.pool, clusterId, lookback);
      const topo = await this.d.topology.at(clusterId, now);
      const graph = new TopologyGraph(topo.nodes, topo.edges, topo.version);
      // 仍在触发或回看窗口内的告警可以关联到它开始之前一个窗口内的变更：输入从最早的告警往前算（ADR 0104）
      const changes = await this.d.changes(clusterId, new Date(changeInputFrom(alerts, now.getTime(), params)), now);
      const computed = computeIncidents({
        alerts,
        changes,
        graph,
        params,
        now: now.getTime(),
        probes: await this.d.probes(clusterId),
      });
      // 事件状态的终态记录（ADR 0172）：随事件在同一事务里写入，提交后计数
      const written: ReasonRecord[] = [];
      const out = await tx(this.d.pool, async (c) => {
        await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`srenautix.incident-engine.${clusterId}`]);
        const prevRows = await c.query<{ body: Incident }>(
          `SELECT body FROM server.incidents WHERE cluster_id = $1 AND state <> 'merged'
             AND (state = 'firing' OR ended_at > $2::timestamptz - make_interval(secs => $3))`,
          [clusterId, now, lookback / 1000],
        );
        const previous = prevRows.rows.map((r) => r.body);
        const reopenWindowMs = this.d.reopen?.windowMs;
        const dormant = await dormantIncidents(c, clusterId, previous, computed, now, reopenWindowMs);
        const result = reconcileIncidents({
          clusterId,
          previous,
          dormant,
          reopenWindowMs,
          computed,
          topologyVersion: topo.version,
          now: now.getTime(),
        });
        const before = new Map([...dormant, ...previous].map((p) => [p.incident_id, p]));
        const sources = new Map(alerts.map((a) => [a.alert_id, a.source]));
        const toReport: Incident[] = [];
        const reopenedIds = new Set<string>();
        const failed = new Set<string>();
        // 每组（合并、拆分牵连的事件为一组）在自己的保存点里写入：一组失败只回滚这一组，其余照常写入（ADR 0132）
        for (const unit of persistUnits(result.incidents)) {
          const reported: Incident[] = [];
          const detected: Incident[] = [];
          const reopened: string[] = [];
          const states: ReasonRecord[] = [];
          await c.query('SAVEPOINT incident_persist');
          try {
            for (const inc of unit) {
              const firing = inc.members.filter((m) => m.left_version === null && m.status === 'firing');
              const suppressed = await this.d.suppressedAlerts(
                c,
                clusterId,
                firing.map((m) => m.alert_id),
              );
              const prev = before.get(inc.incident_id);
              if (firing.length > 0 && firing.every((m) => suppressed.has(m.alert_id))) {
                inc.suppressed = true;
              } else if (firing.length === 0 && prev) {
                // 没有触发中的成员（事件恢复，或成员都已离开）时保持最后的抑制状态：被抑制期间没有发出消息的事件，
                // 恢复时也不补发一条"已恢复"
                inc.suppressed = prev.suppressed;
              }
              const reason = await this.persist(c, inc, prev);
              for (const s of stateChanges(inc, prev, reason, suppressed)) {
                if (await writeReason(c, s)) {
                  states.push(s);
                }
              }
              // 拆分出的事件的告警已经在原事件里被发现，不计入检测延迟（ADR 0159）
              if (!prev && inc.state === 'firing' && inc.split_from === null) {
                detected.push(inc);
              }
              if (inc.state !== 'merged' && (!prev || prev.incident_version !== inc.incident_version)) {
                reported.push(inc);
                if (reason === 'reopened') {
                  reopened.push(inc.incident_id);
                }
                const b = await currentBinding(c, inc.incident_id);
                if (b) {
                  await this.d.stale.markStale(c, b);
                }
              }
            }
            await c.query('RELEASE SAVEPOINT incident_persist');
          } catch (e) {
            await c.query('ROLLBACK TO SAVEPOINT incident_persist');
            await c.query('RELEASE SAVEPOINT incident_persist');
            for (const inc of unit) {
              failed.add(inc.incident_id);
            }
            this.d.metrics.incidentPersistErrors.inc({ cluster_id: clusterId });
            logger.error('事件写入失败，本组回滚，其余事件照常写入，下一轮重试', {
              cluster_id: clusterId,
              incidents: unit.map((i) => ({ incident_id: i.incident_id, label: i.label, version: i.incident_version })),
              error: e,
            });
            // 写入失败记在组内每个事件上（同一个要写入的版本只记一次），控制台的时间线可以看到
            const detail = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
            for (const inc of unit) {
              const r: ReasonRecord = {
                incidentId: inc.incident_id,
                incidentVersion: inc.incident_version,
                stage: 'incident',
                code: 'persist_failed',
                detail,
                once: `v${inc.incident_version}`,
              };
              if (await writeReason(c, r)) {
                written.push(r);
              }
            }
            continue;
          }
          written.push(...states);
          toReport.push(...reported);
          for (const id of reopened) {
            reopenedIds.add(id);
          }
          for (const inc of detected) {
            // 检测延迟：首个症状到事件创建（验收 p95 ≤ 2 分钟）；最早的成员是检测器发现时记为 detector
            const first = [...inc.members].sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
            if (first) {
              const source = sources.get(first.alert_id) === 'detector' ? 'detector' : 'alert';
              this.d.metrics.incidentDetection.observe(
                { source },
                Math.max(0, (now.getTime() - Date.parse(first.starts_at)) / 1000),
              );
            }
          }
        }
        // 没有写入的事件不发事件流，也不进本轮状态（保持写入前的样子）
        const changes = result.changes
          .map((ch) => writtenChange(ch, failed))
          .filter((ch): ch is IncidentChange => ch !== null);
        const events: NewEvent[] = changes.map((ch) => toEvent(clusterId, ch));
        await appendEvents(c, 'server', 'server', SCHEMA_VERSION, events);
        const current = new Map(previous.map((p) => [p.incident_id, p]));
        for (const inc of result.incidents) {
          if (!failed.has(inc.incident_id)) {
            current.set(inc.incident_id, inc);
          }
        }
        return {
          changes,
          toReport,
          reopened: reopenedIds,
          state: {
            alerts,
            nodes: topo.nodes,
            edges: topo.edges,
            topologyVersion: topo.version,
            incidents: [...current.values()].filter((x) => x.state !== 'merged'),
          },
        };
      });
      countReasons(this.d.metrics, written);
      return out;
    } finally {
      end();
    }
  }

  /** 写入事件；版本变化时返回写入 incident_versions 的版本原因，否则返回 null */
  private async persist(c: Queryable, inc: Incident, prev: Incident | undefined): Promise<VersionReason | null> {
    await c.query(
      `INSERT INTO server.incidents (incident_id, cluster_id, label, version, state, severity, first_firing_at, ended_at, root_component,
         suppressed, observability_blind, split_from, merged_into, body, created_at, updated_at, categories, primary_category,
         series_key, services, primary_service, primary_service_source, business_domain)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23)
       ON CONFLICT (incident_id) DO UPDATE SET version = excluded.version, state = excluded.state, severity = excluded.severity,
         first_firing_at = excluded.first_firing_at, ended_at = excluded.ended_at, root_component = excluded.root_component,
         suppressed = excluded.suppressed, observability_blind = excluded.observability_blind, split_from = excluded.split_from,
         merged_into = excluded.merged_into, body = excluded.body, updated_at = excluded.updated_at,
         categories = excluded.categories, primary_category = excluded.primary_category, series_key = excluded.series_key,
         services = excluded.services, primary_service = excluded.primary_service,
         primary_service_source = excluded.primary_service_source, business_domain = excluded.business_domain`,
      [
        inc.incident_id,
        inc.cluster_id,
        inc.label,
        inc.incident_version,
        inc.state,
        inc.severity,
        inc.first_firing_at,
        inc.ended_at,
        inc.root.component,
        inc.suppressed,
        inc.observability_blind,
        inc.split_from,
        inc.merged_into,
        JSON.stringify(inc),
        inc.created_at,
        inc.updated_at,
        categoriesOf(inc).categories,
        categoriesOf(inc).primary_category,
        incidentSeriesKey(inc),
        ...servicesOf(inc),
      ],
    );
    if (!prev && !inc.primary_service) {
      this.d.metrics.incidentsUnassigned.inc({ cluster_id: inc.cluster_id });
    }
    let reason: VersionReason | null = null;
    if (!prev || prev.incident_version !== inc.incident_version) {
      reason = !prev ? 'created' : prev.state === 'resolved' && inc.state === 'firing' ? 'reopened' : 'updated';
      await c.query(
        'INSERT INTO server.incident_versions (incident_id, version, body, reason) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
        [inc.incident_id, inc.incident_version, JSON.stringify(inc), reason],
      );
    }
    // 只比较成员表实际存储的字段；同一告警离开后重入会产生新的 joined_version。
    const unchanged =
      prev &&
      prev.members.length === inc.members.length &&
      inc.members.every((m, i) => {
        const old = prev.members[i]!;
        return (
          old.alert_id === m.alert_id && old.joined_version === m.joined_version && old.left_version === m.left_version
        );
      });
    if (!unchanged) {
      if (prev) {
        await c.query('DELETE FROM server.incident_members WHERE incident_id = $1', [inc.incident_id]);
      }
      if (inc.members.length) {
        await c.query(
          `INSERT INTO server.incident_members (incident_id, alert_id, joined_version, left_version)
           SELECT $1, alert_id, joined_version, left_version FROM unnest($2::text[], $3::int[], $4::int[])
             AS m(alert_id, joined_version, left_version) ON CONFLICT DO NOTHING`,
          [
            inc.incident_id,
            inc.members.map((m) => m.alert_id),
            inc.members.map((m) => m.joined_version),
            inc.members.map((m) => m.left_version),
          ],
        );
      }
    }
    for (const a of inc.aliases) {
      await c.query(
        `INSERT INTO server.incident_aliases (from_incident_id, from_label, cluster_id, into_incident_id, at_version, merged_at)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (from_incident_id) DO UPDATE SET into_incident_id = excluded.into_incident_id`,
        [a.from_incident_id, a.from_label, inc.cluster_id, inc.incident_id, a.at_version, a.merged_at],
      );
    }
    return reason;
  }
}

/** incident_versions.reason：新建、更新，或从 resolved 回到 firing（重开，ADR 0132） */
type VersionReason = 'created' | 'updated' | 'reopened';

/**
 * 这次写入带来的事件状态变化（ADR 0172）：重开、恢复、变为被抑制（说明写抑制的原因）。同一版本的同一种变化只记一次
 */
function stateChanges(
  inc: Incident,
  prev: Incident | undefined,
  reason: VersionReason | null,
  suppressed: ReadonlyMap<string, string>,
): ReasonRecord[] {
  const base = {
    incidentId: inc.incident_id,
    incidentVersion: inc.incident_version,
    at: new Date(inc.updated_at),
    once: `v${inc.incident_version}`,
  };
  const out: ReasonRecord[] = [];
  if (reason === 'reopened') {
    out.push({ ...base, stage: 'incident', code: 'reopened' });
  }
  if (inc.state === 'resolved' && prev?.state !== 'resolved') {
    out.push({ ...base, stage: 'incident', code: 'resolved' });
  }
  if (inc.suppressed && !prev?.suppressed) {
    const why = [...new Set(suppressed.values())];
    out.push({ ...base, stage: 'incident', code: 'suppressed', detail: why.join('；') || null });
  }
  return out;
}

/**
 * 不在 previous 里、但与本轮分组相关的已持久化事件（超出回看窗口的 resolved 与 merged）：共享仍在的成员告警，
 * 或标签是某个分组的标签（含去重后缀）（ADR 0132）；给出重开窗口时，还有重开窗口内结束、系列键是某个分组的系列键的
 * resolved 事件（ADR 0184）。对账据此重开事件、避开已占用的标签
 */
async function dormantIncidents(
  c: Queryable,
  clusterId: string,
  previous: readonly Incident[],
  computed: readonly ComputedIncident[],
  now: Date,
  reopenWindowMs: number | undefined,
): Promise<Incident[]> {
  if (computed.length === 0) {
    return [];
  }
  const labels = [...new Set(computed.map(computedLabel))];
  const alertIds = [...new Set(computed.flatMap((x) => x.group.alerts.map((a) => a.alert.alert_id)))];
  const series =
    reopenWindowMs === undefined
      ? []
      : [...new Set(computed.map(computedSeriesKey).filter((k): k is string => k !== null))];
  const r = await c.query<{ body: Incident }>(
    `SELECT i.body FROM server.incidents i
      WHERE i.cluster_id = $1 AND NOT (i.incident_id = ANY($2::uuid[]))
        AND (i.label = ANY($3::text[])
             OR EXISTS (SELECT 1 FROM unnest($3::text[]) b WHERE starts_with(i.label, b || '~'))
             OR i.incident_id IN (SELECT m.incident_id FROM server.incident_members m
                                   WHERE m.alert_id = ANY($4::text[]) AND m.left_version IS NULL)
             OR (i.series_key = ANY($5::text[]) AND i.state = 'resolved'
                 AND i.ended_at >= $6::timestamptz - make_interval(secs => $7)))
      ORDER BY i.created_at, i.incident_id`,
    [clusterId, previous.map((p) => p.incident_id), labels, alertIds, series, now, (reopenWindowMs ?? 0) / 1000],
  );
  return r.rows.map((x) => x.body);
}

/** 写入的分组：合并（merged_into、别名）与拆分（split_from）牵连的事件在同一组，保持按 incident_id 的顺序 */
export function persistUnits(incidents: readonly Incident[]): Incident[][] {
  const parent = new Map(incidents.map((i) => [i.incident_id, i.incident_id]));
  const find = (id: string): string => {
    let r = id;
    while (parent.get(r) !== r) {
      r = parent.get(r)!;
    }
    parent.set(id, r);
    return r;
  };
  const union = (a: string, b: string | null) => {
    if (b !== null && parent.has(b)) {
      const ra = find(a);
      const rb = find(b);
      if (ra !== rb) {
        parent.set(rb, ra);
      }
    }
  };
  for (const i of incidents) {
    union(i.incident_id, i.merged_into);
    union(i.incident_id, i.split_from);
    for (const a of i.aliases) {
      union(i.incident_id, a.from_incident_id);
    }
  }
  const units = new Map<string, Incident[]>();
  for (const i of incidents) {
    const root = find(i.incident_id);
    units.set(root, [...(units.get(root) ?? []), i]);
  }
  return [...units.values()];
}

/** 去掉牵涉没有写入的事件的变化；拆分只去掉没有写入的新事件 */
function writtenChange(ch: IncidentChange, failed: ReadonlySet<string>): IncidentChange | null {
  switch (ch.type) {
    case 'incident.created':
    case 'incident.updated':
    case 'incident.resolved':
      return failed.has(ch.incident.incident_id) ? null : ch;
    case 'incident.merged':
      return failed.has(ch.from_incident_id) || failed.has(ch.into_incident_id) ? null : ch;
    case 'incident.split': {
      const ids = ch.new_incident_ids.filter((id) => !failed.has(id));
      return failed.has(ch.from_incident_id) || ids.length === 0 ? null : { ...ch, new_incident_ids: ids };
    }
  }
}

function toEvent(clusterId: string, ch: IncidentChange): NewEvent {
  switch (ch.type) {
    case 'incident.created':
    case 'incident.updated':
    case 'incident.resolved':
      return { type: ch.type, clusterId, payload: ch.incident };
    case 'incident.merged':
      return {
        type: ch.type,
        clusterId,
        payload: {
          from_incident_id: ch.from_incident_id,
          into_incident_id: ch.into_incident_id,
          into_version: ch.into_version,
        },
      };
    case 'incident.split':
      return {
        type: ch.type,
        clusterId,
        payload: {
          from_incident_id: ch.from_incident_id,
          from_version: ch.from_version,
          new_incident_ids: ch.new_incident_ids,
        },
      };
  }
}
