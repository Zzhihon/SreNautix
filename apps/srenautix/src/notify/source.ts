import type {
  Alert,
  BusinessTier,
  Feedback,
  Incident,
  NotifyMessage,
  Proposal,
  StageAReport,
} from '@srenautix/contract';
import type pg from 'pg';
import { isBusinessImpact, type AlertMatcher } from '../alerts/business-impact.js';
import { subgraphOf } from '../console-bff/routes-incidents.js';
import { alertsById } from '../ingest/store.js';
import type { FeedbackService } from '../proposals/feedback.js';
import type { ProposalService } from '../proposals/service.js';
import { pullsOf } from '../remediation/pulls.js';
import type { TopologyStore } from '../topology/store.js';
import {
  composeMessage,
  laneOf,
  type ActionVerify,
  type ComposeInput,
  type ResearchMirror,
  type StageAMissing,
} from './compose.js';
import { impactLine, type Classification, type ExternalRoots, type ExternalWindowStats } from './external.js';
import type { LinkSettings } from './links.js';
import type {
  DesiredIncidentMessage,
  FirstMessage,
  MessageSource,
  Urgency,
  UrgencyLevel,
  WithheldIncident,
} from './ports.js';
import { currentClaims } from '../incident/claims.js';
import { componentNames, incidentComponentKeys } from '../incident/names.js';
import { incidentOnsetMs, incidentOrigin } from '../incident/onset.js';
import { researchRoots, type OwnerLookup } from '../incident/research-root.js';

/** 事件的紧急程度（ADR 0218）：有触发中的 P0 告警时为 p0，否则看 P1 */
export function urgencyOf(
  alerts: readonly Pick<Alert, 'alertname' | 'annotations' | 'labels' | 'starts_at' | 'status'>[],
  lists: Partial<Record<UrgencyLevel, readonly AlertMatcher[]>>,
): Urgency | null {
  for (const level of ['p0', 'p1'] as const) {
    const urgent = alerts
      .filter((a) => a.status === 'firing' && isBusinessImpact(a.labels, lists[level] ?? []))
      .map((a) => ({ text: a.annotations.summary?.trim() || a.alertname, since: new Date(a.starts_at) }))
      .sort((a, b) => a.since.getTime() - b.since.getTime());
    if (urgent.length) {
      return { level, alerts: urgent };
    }
  }
  return null;
}

export interface SourceSettings {
  prefix: string;
  consoleUrl: string;
  severities: string[];
  resolvedRetentionMs: number;
  /** 业务影响告警（notify.business_impact_alerts，ADR 0159、0166）；不给出时不记录首条消息时延 */
  businessImpactAlerts?: readonly AlertMatcher[];
  /** 各级紧急告警的名单（ADR 0218）；没有启用提醒时为空 */
  urgencyAlerts?: Record<UrgencyLevel, readonly AlertMatcher[]>;
}

/** 一个事件与它最新的阶段 A 报告；还没有报告时 report 为 null，missing 为阶段 A 没有生成的原因 */
export interface ReportRow {
  body: Incident;
  report: StageAReport | null;
  missing?: StageAMissing | null;
}

/**
 * critical 事件的首个成员告警进入 Alertmanager（成员告警都不来自 Alertmanager 时取事件创建时刻）这么久之后仍没有阶段 A
 * 报告时，先发出不带证据卡的消息（ADR 0173）
 */
export const STAGE_A_MISSING_NOTIFY_MS = 60_000;

/**
 * 期望消息的事件与报告（ADR 0173）：外连接最新的阶段 A 报告。没有报告的事件只有两种进入：critical、仍在触发、首个成员
 * 告警进入 Alertmanager 超过 STAGE_A_MISSING_NOTIFY_MS 的；已经有消息的（继续编辑）。没有报告时带上当前版本最近一条
 * 阶段 A 失败或缺失的记录
 */
const DESIRED_ROWS = `
  SELECT i.body, s.body AS report, m.code AS missing_code, m.detail AS missing_detail
    FROM server.incidents i
    LEFT JOIN LATERAL (SELECT body FROM server.stage_a_reports WHERE incident_id = i.incident_id ORDER BY incident_version DESC LIMIT 1) s ON true
    LEFT JOIN LATERAL (SELECT r.code, r.detail FROM server.incident_reasons r
                        WHERE r.incident_id = i.incident_id AND r.incident_version = i.version AND r.stage = 'stage_a'
                        ORDER BY r.id DESC LIMIT 1) m ON s.body IS NULL`;

const DESIRED_REPORTED = `(s.body IS NOT NULL
    OR EXISTS (SELECT 1 FROM server.notify_messages n WHERE n.kind = 'incident' AND n.incident_id = i.incident_id)
    OR (i.severity = 'critical' AND i.state = 'firing'
        AND coalesce((SELECT min(a.alertmanager_seen_at) FROM server.incident_members im
                        JOIN server.alert_state a USING (alert_id) WHERE im.incident_id = i.incident_id), i.created_at)
            <= now() - make_interval(secs => ${STAGE_A_MISSING_NOTIFY_MS / 1000})))`;

interface DesiredDbRow {
  body: Incident;
  report: StageAReport | null;
  missing_code: 'stage_a_failed' | 'stage_a_missing' | null;
  missing_detail: string | null;
}

const toReportRow = (r: DesiredDbRow): ReportRow => ({
  body: r.body,
  report: r.report,
  missing: r.report ? null : { code: r.missing_code, detail: r.missing_detail },
});

/** 报告需要的领域数据：告警目录的可读标题、动作目录的执行后校验、链接模板 */
export interface ReportDomain {
  alertTitle: (a: Alert, language: 'zh' | 'en') => string | null;
  actionVerify: (actionId: string) => ActionVerify | null;
  links: Omit<LinkSettings, 'consoleUrl'>;
  /** 服务与它所属业务领域的名称（ADR 0193）；服务没有声明时为 null。不提供时消息标题不带业务领域 */
  serviceTitle?: (service: string, language: 'zh' | 'en') => { domain: string; service: string } | null;
  /** 对象所属的业务服务的名称与层级（ADR 0211，影响行的“若持续，波及”）；不提供时不写 */
  objectService?: (
    o: { kind: string; namespace: string | null; name: string },
    language: 'zh' | 'en',
  ) => { title: string; tier: BusinessTier } | null;
}

/**
 * 事件报告的输入（ADR 0125）：事件、最新与研判所用版本的阶段 A 报告、研判镜像、提议、反馈、成员告警与研判子图。
 * 通知（Telegram、飞书）与事件 issue 共用。
 */
export class ReportSource {
  constructor(
    private readonly pool: pg.Pool,
    private readonly feedback: FeedbackService,
    private readonly topology: TopologyStore,
    private readonly domain: ReportDomain,
    private readonly s: { prefix: string; consoleUrl: string; timeZone?: string },
    /** 研判根因与事件根因按属主粒度比较时取顶层属主（ADR 0104 §14）；不提供时只按键比较 */
    private readonly ownerOf: OwnerLookup = async () => null,
  ) {}

  /** 若干事件的报告输入，顺序与 rows 相同；report 为 null 的事件还没有阶段 A 报告（ADR 0173） */
  async inputs(rows: readonly ReportRow[], language: 'zh' | 'en'): Promise<ComposeInput[]> {
    if (!rows.length) {
      return [];
    }
    const ids = rows.map((x) => x.body.incident_id);
    const props = await this.pool.query<{ incident_id: string; body: Proposal }>(
      'SELECT incident_id, body FROM server.proposals WHERE incident_id = ANY($1::uuid[])',
      [ids],
    );
    const runs = await this.pool.query<ResearchMirror & { incident_id: string; research_report: StageAReport | null }>(
      `SELECT r.*, s.body AS research_report FROM (
         SELECT DISTINCT ON (incident_id) incident_id, run_id, state, disposition, conclusion_level, root_component, output, error,
              incident_version, started_at::text AS started_at, finished_at::text AS finished_at
         FROM server.research_runs WHERE incident_id = ANY($1::uuid[]) ORDER BY incident_id, started_at DESC
       ) r LEFT JOIN server.stage_a_reports s ON r.state = 'completed'
         AND s.incident_id = r.incident_id AND s.incident_version = r.incident_version`,
      [ids],
    );
    const queue = await this.pool.query<{ incident_id: string; state: string; skip_reason: string | null }>(
      `SELECT DISTINCT ON (incident_id) incident_id, state, skip_reason FROM server.research_queue
        WHERE incident_id = ANY($1::uuid[]) ORDER BY incident_id, enqueued_at DESC`,
      [ids],
    );
    const fbs: Map<string, Feedback> = await this.feedback.latest(this.pool, ids);
    const roots = await researchRoots(
      this.pool,
      this.ownerOf,
      rows.map((x) => ({
        incident_id: x.body.incident_id,
        cluster_id: x.body.cluster_id,
        root_component: x.body.root.component,
      })),
    );
    const pulls = await pullsOf(this.pool, ids);
    const claims = await currentClaims(this.pool, ids);
    const propMap = new Map<string, Proposal[]>();
    for (const x of props.rows) {
      propMap.set(x.incident_id, [...(propMap.get(x.incident_id) ?? []), x.body]);
    }
    const runMap = new Map(
      runs.rows.map(({ research_report, ...run }) => [
        run.incident_id,
        {
          report: research_report,
          research: {
            ...run,
            started_at: run.started_at ? new Date(run.started_at).toISOString() : null,
            finished_at: run.finished_at ? new Date(run.finished_at).toISOString() : null,
          },
        },
      ]),
    );
    const queueMap = new Map(queue.rows.map((x) => [x.incident_id, x]));
    // 保留 alertsById 的排序；每个事件只拿自己的当前成员，同一告警可出现在多个事件中。
    const buckets = new Map<string, Alert[][]>();
    const byCluster = new Map<string, Set<string>>();
    const prepared = rows.map((row) => {
      const inc = row.body;
      const keys = incidentComponentKeys(inc);
      const wanted = byCluster.get(inc.cluster_id) ?? new Set<string>();
      for (const key of keys) {
        wanted.add(key);
      }
      byCluster.set(inc.cluster_id, wanted);
      const alerts: Alert[] = [];
      for (const id of new Set(inc.members.filter((m) => m.left_version === null).map((m) => m.alert_id))) {
        const targets = buckets.get(id) ?? [];
        targets.push(alerts);
        buckets.set(id, targets);
      }
      return { row, keys, alerts };
    });
    for (const alert of await alertsById(this.pool, [...buckets.keys()])) {
      for (const group of buckets.get(alert.alert_id) ?? []) {
        group.push(alert);
      }
    }
    const names = new Map<string, Record<string, string>>();
    for (const [cluster, keys] of byCluster) {
      names.set(cluster, await componentNames(this.pool, cluster, keys));
    }
    const out: ComposeInput[] = [];
    for (const {
      row: { body: raw, report, missing },
      keys,
      alerts,
    } of prepared) {
      const labels = names.get(raw.cluster_id)!;
      const inc = {
        ...raw,
        component_names: Object.fromEntries(keys.filter((k) => Object.hasOwn(labels, k)).map((k) => [k, labels[k]!])),
      };
      const q = queueMap.get(inc.incident_id);
      // card:<n> 以本次研判使用的版本为准，不能直接使用最新报告。
      const latest = runMap.get(inc.incident_id);
      out.push({
        incident: inc,
        stageA: report,
        stageAMissing: report ? null : (missing ?? null),
        researchStageA: latest?.report ?? null,
        alerts,
        research: latest?.research ?? null,
        researchRootMismatch: roots.get(inc.incident_id)?.mismatch ?? false,
        researchPending: q?.state === 'queued' || q?.state === 'leased',
        stageAOnlyReason: q?.state === 'skipped' ? q.skip_reason : null,
        proposals: propMap.get(inc.incident_id) ?? [],
        pulls,
        feedback: fbs.get(inc.incident_id) ?? null,
        claim: claims.get(inc.incident_id) ?? null,
        prefix: this.s.prefix,
        consoleUrl: this.s.consoleUrl,
        timeZone: this.s.timeZone,
        language,
        subgraph: await subgraphOf(this.topology, inc, 2),
        alertTitle: (a) => this.domain.alertTitle(a, language),
        service: inc.primary_service ? (this.domain.serviceTitle?.(inc.primary_service, language) ?? null) : null,
        actionVerify: this.domain.actionVerify,
        links: this.domain.links,
        objectService: this.domain.objectService ? (o) => this.domain.objectService!(o, language) : undefined,
      });
    }
    return out;
  }

  /** 一个事件的消息（最新阶段 A 报告）；事件或报告不存在时为 null */
  async message(incidentId: string, language: 'zh' | 'en'): Promise<NotifyMessage | null> {
    const r = await this.pool.query<{ body: Incident; report: StageAReport }>(
      `SELECT i.body, s.body AS report FROM server.incidents i
         JOIN LATERAL (SELECT body FROM server.stage_a_reports WHERE incident_id = i.incident_id ORDER BY incident_version DESC LIMIT 1) s ON true
        WHERE i.incident_id = $1`,
      [incidentId],
    );
    const [input] = await this.inputs(r.rows, language);
    return input ? composeMessage(input).message : null;
  }
}

/**
 * 期望消息的来源：已有阶段 A 报告、严重度在推送范围内、没有被 SreNautix 抑制的事件；恢复或合并后在保留期内继续编辑。
 */
export class PgMessageSource implements MessageSource {
  /** 外部上游汇总时实现（ADR 0147） */
  readonly externalWindow?: (from: Date, to: Date, prev: ExternalWindowStats | null) => Promise<ExternalWindowStats>;
  /** 给出业务影响类条件时实现（ADR 0159） */
  readonly firstMessage?: (incidentId: string, messageId: number, at: Date) => Promise<FirstMessage | null>;

  constructor(
    private readonly pool: pg.Pool,
    private readonly s: SourceSettings,
    private readonly proposals: ProposalService,
    private readonly reports: ReportSource,
    /** 外部上游的分类（ADR 0147）；没有或没有启用时照常推送全部事件 */
    private readonly external: ExternalRoots | null = null,
  ) {
    if (external?.s.enabled) {
      this.externalWindow = (from, to, prev) => this.window(from, to, prev);
    }
    const matchers = s.businessImpactAlerts;
    if (matchers) {
      this.firstMessage = (incidentId, messageId, at) => this.first(incidentId, messageId, at, matchers);
    }
  }

  /**
   * 事件第一条消息的口径（ADR 0159、0165）：所有渠道目标上更早送达过这个事件的消息时返回 null（同一时刻送达的按消息 id
   * 取小的）；否则返回两个计时起点，以及送达时已加入事件的成员告警中是否有满足业务影响类条件的
   */
  private async first(
    incidentId: string,
    messageId: number,
    at: Date,
    matchers: readonly AlertMatcher[],
  ): Promise<FirstMessage | null> {
    const r = await this.pool.query<{
      body: Incident;
      earlier: boolean;
      labels: Array<Record<string, string>>;
      alertmanager_seen_at: Date | null;
    }>(
      `SELECT i.body,
              EXISTS (SELECT 1 FROM server.notify_messages n
                       WHERE n.incident_id = i.incident_id AND n.kind = 'incident' AND n.id <> $2
                         AND (n.first_delivered_at < $3 OR (n.first_delivered_at = $3 AND n.id < $2))) AS earlier,
              (SELECT coalesce(jsonb_agg(a.labels), '[]'::jsonb) FROM server.incident_members m
                 JOIN server.alert_state a USING (alert_id) WHERE m.incident_id = i.incident_id) AS labels,
              (SELECT min(a.alertmanager_seen_at) FROM server.incident_members m
                 JOIN server.alert_state a USING (alert_id) WHERE m.incident_id = i.incident_id) AS alertmanager_seen_at
         FROM server.incidents i WHERE i.incident_id = $1`,
      [incidentId, messageId, at],
    );
    const row = r.rows[0];
    if (!row || row.earlier) {
      return null;
    }
    const origin = incidentOrigin(row.body);
    const onsetMs = incidentOnsetMs(row.body);
    return {
      onsetMs,
      // 拆分出的事件两个口径都从拆分时刻算：拆分前这些告警已经随原事件发出过消息
      alertmanagerMs: origin === 'split' ? onsetMs : (row.alertmanager_seen_at?.getTime() ?? null),
      origin,
      businessImpact: row.labels.some((l) => isBusinessImpact(l, matchers)),
    };
  }

  async desired(language: 'zh' | 'en'): Promise<DesiredIncidentMessage[]> {
    const r = await this.pool.query<DesiredDbRow>(
      `${DESIRED_ROWS}
        WHERE i.severity = ANY($1::text[]) AND NOT i.suppressed
          AND (i.state = 'firing' OR i.updated_at > now() - make_interval(secs => $2))
          AND ${DESIRED_REPORTED}
        ORDER BY i.first_firing_at`,
      [this.s.severities, this.s.resolvedRetentionMs / 1000],
    );
    return this.compose(r.rows.map(toReportRow), language);
  }

  async byIds(incidentIds: readonly string[], language: 'zh' | 'en'): Promise<DesiredIncidentMessage[]> {
    if (!incidentIds.length) {
      return [];
    }
    const r = await this.pool.query<DesiredDbRow>(
      `${DESIRED_ROWS}
        WHERE i.incident_id = ANY($1::uuid[]) AND ${DESIRED_REPORTED}
        ORDER BY i.first_firing_at`,
      [incidentIds],
    );
    return this.compose(r.rows.map(toReportRow), language);
  }

  /**
   * 触发中、但严重度不在推送范围内或被抑制的事件（ADR 0172），每个事件一种原因；已经记过这种原因的不返回。
   * 严重度不在范围内时记 withheld_severity，否则记 withheld_suppressed
   */
  async withheld(): Promise<WithheldIncident[]> {
    const r = await this.pool.query<{
      incident_id: string;
      version: number;
      code: 'withheld_severity' | 'withheld_suppressed';
    }>(
      `SELECT i.incident_id, i.version, w.code FROM server.incidents i
         CROSS JOIN LATERAL (SELECT CASE WHEN NOT (i.severity = ANY($1::text[])) THEN 'withheld_severity'
                                          ELSE 'withheld_suppressed' END AS code) w
        WHERE i.state = 'firing' AND (i.suppressed OR NOT (i.severity = ANY($1::text[])))
          AND NOT EXISTS (SELECT 1 FROM server.incident_reasons x
                           WHERE x.incident_id = i.incident_id AND x.stage = 'notify' AND x.code = w.code)`,
      [this.s.severities],
    );
    return r.rows.map((x) => ({ incidentId: x.incident_id, version: x.version, code: x.code }));
  }

  private async compose(rows: readonly ReportRow[], language: 'zh' | 'en'): Promise<DesiredIncidentMessage[]> {
    const inputs = await this.reports.inputs(rows, language);
    const cls = this.external ? await this.external.classify(inputs) : new Map<string, Classification>();
    return inputs.map((input) => {
      const inc = input.incident;
      const c = cls.get(inc.incident_id);
      // 外部上游伴随相关的业务影响时即时推送，横幅写明“上游故障已影响业务”与每个信号的依据（ADR 0150）；
      // 没有业务影响时进入周期汇总
      const { message, targets } = composeMessage(
        c?.external && c.impact.length
          ? { ...input, upstreamImpact: c.impact.map((x) => impactLine(x, input.language, inc.component_names)) }
          : input,
      );
      const handoff = !!c?.external && !!this.external?.s.handoff;
      return {
        ...(c?.external && !c.impact.length && !handoff ? { digest: 'external' as const } : {}),
        // 全部告警由计划内的退役解释（ADR 0167），或外部上游交给其他系统通知（ADR 0210）：不推送新消息
        ...(handoff
          ? { withheld: 'external_handoff' as const }
          : input.stageA?.disposition_reason === 'planned_retirement'
            ? { withheld: 'planned_retirement' as const }
            : {}),
        incidentId: inc.incident_id,
        clusterId: inc.cluster_id,
        label: inc.label,
        severity: inc.severity,
        state: inc.state,
        firstFiringAt: new Date(inc.first_firing_at),
        endedAt: inc.ended_at ? new Date(inc.ended_at) : null,
        lane: laneOf(inc, input.proposals),
        message,
        targets,
        language,
        timeZone: input.timeZone,
        urgency: urgencyOf(input.alerts, this.s.urgencyAlerts ?? {}),
        claimed: input.claim !== null,
      };
    });
  }

  async delivered(_incidentId: string, proposalIds: string[], at: Date): Promise<void> {
    await this.proposals.delivered(proposalIds, at);
  }

  /**
   * [from, to) 内触发过的事件（推送范围内的严重度、没有被抑制、没有合并）的外部上游统计。prev 记有统计时已入库的事件时，
   * 另外取在 prev 时段开始、不在其中的事件（上一时段统计之后才入库），它们进入 late
   */
  private async window(from: Date, to: Date, prev: ExternalWindowStats | null): Promise<ExternalWindowStats> {
    const considered = prev?.considered ?? null;
    const r = await this.pool.query<{ body: Incident; report: StageAReport }>(
      `SELECT i.body, s.body AS report FROM server.incidents i
         JOIN LATERAL (SELECT body FROM server.stage_a_reports WHERE incident_id = i.incident_id ORDER BY incident_version DESC LIMIT 1) s ON true
        WHERE i.severity = ANY($1::text[]) AND NOT i.suppressed AND i.state <> 'merged'
          AND ((i.first_firing_at < $3 AND (i.ended_at IS NULL OR i.ended_at >= $2))
            OR ($4::uuid[] IS NOT NULL AND i.first_firing_at >= $5 AND i.first_firing_at < $2
                AND NOT (i.incident_id = ANY($4::uuid[]))))
        ORDER BY i.first_firing_at`,
      [this.s.severities, from, to, considered, prev ? new Date(prev.from) : null],
    );
    const inputs = await this.reports.inputs(r.rows, 'zh');
    return (this.external as ExternalRoots).window(
      inputs,
      from,
      to,
      considered && prev ? { from: new Date(prev.from), considered: new Set(considered) } : null,
    );
  }

  /**
   * 事件 issue 用（ADR 0147）：根因是外部上游且没有业务影响时返回事件状态（firing 或 ended），issue 不开；
   * 其余事件、没有启用汇总时为 null，照常处理
   */
  async externalState(incidentId: string): Promise<'firing' | 'ended' | null> {
    if (!this.external?.s.enabled) {
      return null;
    }
    const r = await this.pool.query<{ body: Incident; report: StageAReport }>(
      `SELECT i.body, s.body AS report FROM server.incidents i
         JOIN LATERAL (SELECT body FROM server.stage_a_reports WHERE incident_id = i.incident_id ORDER BY incident_version DESC LIMIT 1) s ON true
        WHERE i.incident_id = $1`,
      [incidentId],
    );
    if (!r.rows.length) {
      return null;
    }
    // 其他触发中的事件只用于判定业务影响；交给其他系统通知时（ADR 0210）不判定业务影响，不读
    const firing = this.external.s.handoff
      ? { rows: [] }
      : await this.pool.query<{ body: Incident; report: StageAReport }>(
          `SELECT i.body, s.body AS report FROM server.incidents i
             JOIN LATERAL (SELECT body FROM server.stage_a_reports WHERE incident_id = i.incident_id ORDER BY incident_version DESC LIMIT 1) s ON true
            WHERE i.cluster_id = $1 AND i.state = 'firing' AND NOT i.suppressed AND i.incident_id <> $2`,
          [r.rows[0]!.body.cluster_id, incidentId],
        );
    const inputs = await this.reports.inputs([...r.rows, ...firing.rows], 'zh');
    const c = (await this.external.classify(inputs)).get(incidentId);
    if (!c?.external || c.impact.length) {
      return null;
    }
    return r.rows[0]!.body.state === 'firing' ? 'firing' : 'ended';
  }
}
