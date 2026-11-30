import type pg from 'pg';
import type { ChangesService, ChangeSourceStatus } from '../changes/service.js';
import type { ServerConfig } from '../config/server.js';
import type { IssueService } from '../github/issues.js';
import { issueFailures } from '../github/wire.js';
import type { IngestService } from '../ingest/service.js';
import type { IngestReconcileState } from '../ingest/wire.js';
import { parseDuration } from '../kernel/files.js';
import type { Loops } from '../kernel/loops.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import { ConditionPublisher, type Observed } from '../kernel/store/conditions.js';
import { expireSpokeConditions } from '../kernel/store/spoke-conditions.js';
import type { Scheduler } from '../scheduler/admission.js';
import type { SkillService } from '../skills/service.js';
import type { EvidenceSource, PackRuntime } from '../stage-a/packs.js';

export interface ServerObservations {
  ingestSources: Array<{ id: string; lastReceivedAt: Date | null }>;
  silenceThresholdMs: number;
  lastWatchdogAt: Date | null;
  /** 告警对账（Alertmanager、规则引擎或 reader 的快照）：是否配置，最近一次完整读取成功的时间 */
  reconcile?: { enabled: boolean; lastAt: Date | null };
  startedAt: Date;
  reconcileOk: boolean | null;
  /** 证据卡指标数据源最近一次标签档案探测的错误；可达时为 null。 */
  evidenceDatasourceError: string | null;
  /** 变更源最近一次同步的结果。 */
  changeSources: ChangeSourceStatus[];
  /** 校验不通过（或 pack.lock 不一致）没有加载的包。 */
  packFailures: Array<{ name: string; error: string }>;
  /** 必须的能力缺失或依赖的包被禁用而禁用的包。 */
  packsDisabled: Array<{ name: string; reason: string }>;
  degraded: boolean;
  storm: boolean;
  budgetRatio: number;
  audit: { sink: 's3' | 'pg'; lagSeconds: number; thresholdSeconds: number };
  channelFailures: Array<{ channel: string; error: string }>;
  /** 最近 1 小时内放弃投递的消息内容，按渠道（ADR 0173） */
  notifyAbandoned: Array<{ channel: string; messages: number; reasons: string[] }>;
  restoredAt: Date | null;
  frozenClusters: string[];
  now: Date;
}

/** server 角色观察到的条件。 */
export function serverConditions(o: ServerObservations): Observed[] {
  const out: Observed[] = [];
  const fresh = (t: Date | null | undefined) => !!t && o.now.getTime() - t.getTime() <= o.silenceThresholdMs;
  // 对账也是接入路径：webhook 没有推送、但对账在阈值内读取成功时告警链路仍然通畅
  const reconciling = !!o.reconcile?.enabled && fresh(o.reconcile.lastAt);
  for (const s of o.ingestSources) {
    const since = s.lastReceivedAt ?? o.startedAt;
    const webhookSilent = o.now.getTime() - since.getTime() > o.silenceThresholdMs;
    const silent = webhookSilent && !reconciling;
    out.push({
      type: 'IngestSilent',
      subject: s.id,
      active: silent,
      reason: silent ? 'NoPayload' : webhookSilent ? 'ReconcileOnly' : 'Receiving',
      message: silent
        ? `接入源 ${s.id} 自 ${since.toISOString()} 起没有收到告警${o.reconcile?.enabled ? '，告警对账也没有成功' : ''}`
        : webhookSilent
          ? `接入源 ${s.id} 没有收到 webhook 推送，告警经对账接入（最近一次 ${o.reconcile!.lastAt!.toISOString()}）`
          : '',
    });
  }
  if (o.ingestSources.length === 0 && o.reconcile?.enabled) {
    const since = o.reconcile.lastAt ?? o.startedAt;
    out.push({
      type: 'IngestSilent',
      subject: 'reconcile',
      active: !reconciling,
      reason: reconciling ? 'Receiving' : 'NoPayload',
      message: reconciling ? '' : `告警对账自 ${since.toISOString()} 起没有成功读取告警源`,
    });
  }
  const wd = o.lastWatchdogAt ?? o.startedAt;
  const ingestConfigured = o.ingestSources.length > 0 || !!o.reconcile?.enabled;
  const wdMissing = ingestConfigured && o.now.getTime() - wd.getTime() > o.silenceThresholdMs;
  out.push({
    type: 'WatchdogMissing',
    subject: null,
    active: wdMissing,
    reason: wdMissing ? 'NoWatchdog' : 'Present',
    message: wdMissing ? `Watchdog 告警自 ${wd.toISOString()} 起缺失` : '',
  });
  if (o.reconcileOk !== null) {
    out.push({
      type: 'DatasourceUnavailable',
      subject: 'alert-reconcile',
      active: !o.reconcileOk,
      reason: o.reconcileOk ? 'Reachable' : 'ReconcileFailed',
      message: o.reconcileOk ? '' : '告警对账读取 Alertmanager 或 Prometheus 失败',
    });
  }
  out.push({
    type: 'DatasourceUnavailable',
    subject: 'evidence-metrics',
    active: o.evidenceDatasourceError !== null,
    reason: o.evidenceDatasourceError !== null ? 'ProbeFailed' : 'Reachable',
    message: o.evidenceDatasourceError !== null ? `证据卡的指标数据源不可用：${o.evidenceDatasourceError}` : '',
  });
  for (const s of o.changeSources) {
    // 最近一次同步失败（晚于最近一次成功）时成立；从未同步成功也算
    const failing = s.lastError !== null && (s.lastSyncedAt === null || (s.lastErrorAt ?? 0) > s.lastSyncedAt);
    out.push({
      type: 'DatasourceUnavailable',
      subject: `changes:${s.id}`,
      active: failing,
      reason: failing ? 'SyncFailed' : 'Reachable',
      message: failing ? `变更源 ${s.id} 同步失败：${s.lastError}` : '',
    });
  }
  for (const f of o.packFailures) {
    out.push({ type: 'PackLoadFailed', subject: f.name, active: true, reason: 'LintFailed', message: f.error });
  }
  for (const d of o.packsDisabled) {
    out.push({ type: 'PackLoadFailed', subject: d.name, active: true, reason: 'Disabled', message: d.reason });
  }
  out.push({
    type: 'StateStoreDegraded',
    subject: null,
    active: o.degraded,
    reason: o.degraded ? 'PostgresUnavailable' : 'Available',
    message: o.degraded ? '状态库不可用，阶段 A 在内存中归并并直接发送' : '',
  });
  out.push({
    type: 'StormMode',
    subject: null,
    active: o.storm,
    reason: o.storm ? 'Storm' : 'Normal',
    message: o.storm ? '风暴模式：只有排名前几的根因进入阶段 B' : '',
  });
  const budget = o.budgetRatio >= 0.8;
  out.push({
    type: 'BudgetCutoffHigh',
    subject: null,
    active: budget,
    reason: budget ? (o.budgetRatio >= 1 ? 'Exhausted' : 'Above80Percent') : 'Normal',
    message: budget ? `当日模型预算已用 ${(o.budgetRatio * 100).toFixed(0)}%` : '',
  });
  const pgSink = o.audit.sink === 'pg';
  const lag = o.audit.lagSeconds > o.audit.thresholdSeconds;
  out.push({
    type: 'AuditExportLagging',
    subject: 'governance',
    active: pgSink || lag,
    reason: pgSink ? 'NoObjectStore' : lag ? 'Lagging' : 'Exported',
    message: pgSink
      ? '治理审计只写在 PostgreSQL 中，没有导出到对象存储'
      : lag
        ? `治理审计导出延迟 ${o.audit.lagSeconds.toFixed(0)} 秒`
        : '',
  });
  const byChannel = new Map<string, string>();
  for (const f of o.channelFailures) {
    byChannel.set(f.channel, f.error);
  }
  for (const ch of ['telegram', 'feishu']) {
    const err = byChannel.get(ch);
    out.push({
      type: 'ChannelDeliveryFailed',
      subject: ch,
      active: err !== undefined,
      reason: err ? 'DeliveryFailed' : 'Delivering',
      message: err ?? '',
    });
    // 放弃的内容不重试，不算投递失败，单独成立 NotifyAbandoned：群里的这些消息停在旧内容
    const ab = o.notifyAbandoned.find((x) => x.channel === ch);
    out.push({
      type: 'NotifyAbandoned',
      subject: ch,
      active: ab !== undefined,
      reason: ab ? 'Abandoned' : 'Delivering',
      message: ab
        ? `最近 1 小时 ${ch} 放弃投递了 ${ab.messages} 条消息的内容（原因：${ab.reasons.join('、')}），群里的这些消息停在旧内容`
        : '',
    });
  }
  const restored = o.restoredAt !== null;
  out.push({
    type: 'Restored',
    subject: null,
    active: restored,
    reason: restored ? 'RestoredFromBackup' : 'Normal',
    message: restored ? `状态库于 ${o.restoredAt?.toISOString()} 从备份恢复` : '',
  });
  for (const c of o.frozenClusters) {
    out.push({
      type: 'Frozen',
      subject: c,
      active: true,
      reason: 'FreezeConfigMap',
      message: `集群 ${c} 的 srenautix-freeze 处于冻结`,
    });
  }
  return out;
}

/**
 * worker 上报的模型路由可用情况转成的条件（由 server 代为发布，role 为 worker）：
 * 被出站策略禁用的路由记为 ModelRouteBreakerOpen（原因 EgressPolicy，相当于一直打开的熔断器）；
 * 一条可用路由都没有时，消息中说明阶段 B 不运行、只出阶段 A。
 */
export function workerRouteConditions(r: {
  usable: boolean | null;
  disabled: Array<{ id: string; reason: string; message: string }>;
}): Observed[] {
  const tail = r.usable === false ? '。没有可用的模型路由，阶段 B 不运行，只出阶段 A' : '';
  return r.disabled.map((d) => ({
    type: 'ModelRouteBreakerOpen',
    subject: d.id,
    active: true,
    reason: r.usable === false ? 'EgressPolicyNoRoute' : 'EgressPolicy',
    message: `${d.message || `路由 ${d.id} 被出站策略禁用（${d.reason}）`}，该路由不会被调用${tail}`,
  }));
}

export interface ServerConditionLoopDeps {
  pool: pg.Pool;
  config: ServerConfig;
  startedAt: Date;
  ingest: IngestService;
  reconcile: IngestReconcileState;
  evidenceSource: EvidenceSource;
  changes: ChangesService;
  packs: PackRuntime;
  skills: SkillService;
  scheduler: Scheduler;
  issues: IssueService | null;
  degraded: () => boolean;
  auditStatus: () => { sink: 's3' | 'pg'; lagSeconds: number };
  metrics: ServerMetrics;
  loops: Loops;
}

/** 启动 server 与代管 worker 路由的状态条件定期评估发布循环。 */
export function wireServerConditionLoop(d: ServerConditionLoopDeps): void {
  const { pool, config: c } = d;
  const conditions = new ConditionPublisher(pool, 'server', c.cluster_id, d.metrics);
  const workerConditions = new ConditionPublisher(pool, 'worker', c.cluster_id, d.metrics);

  d.loops.every(
    15_000,
    async () => {
      const srcs = await pool.query<{ source_id: string; last_received_at: Date }>(
        'SELECT source_id, last_received_at FROM server.ingest_sources',
      );
      const fails = await pool.query<{ channel: string; last_error: string }>(
        // 放弃的消息内容（ADR 0145）不再重试，不算投递失败
        'SELECT channel, max(last_error) AS last_error FROM server.notify_messages WHERE last_error IS NOT NULL AND delivered_hash IS DISTINCT FROM desired_hash AND abandoned_at IS NULL AND attempts >= 3 GROUP BY channel',
      );
      // 放弃投递的消息内容（ADR 0173）：最近 1 小时内放弃的，按渠道
      const abandoned = await pool.query<{ channel: string; messages: number; reasons: string[] }>(
        `SELECT channel, count(*)::int AS messages, array_agg(DISTINCT abandoned_reason ORDER BY abandoned_reason) AS reasons
           FROM server.notify_messages WHERE abandoned_at > now() - interval '1 hour' GROUP BY channel`,
      );
      const restored = await pool.query<{ v: string | null }>(
        "SELECT value #>> '{}' AS v FROM server.system_state WHERE key = 'restored_at'",
      );
      const frozen = await pool.query<{ cluster_id: string }>(
        'SELECT cluster_id FROM server.spoke_status WHERE conditions @> \'[{"type":"Freeze","status":"True"}]\'',
      );
      await conditions.publish([
        ...d.skills.conditions(),
        ...serverConditions({
          ingestSources: c.ingest.sources.map((s) => ({
            id: s.id,
            lastReceivedAt: srcs.rows.find((x) => x.source_id === s.id)?.last_received_at ?? null,
          })),
          silenceThresholdMs: parseDuration('ingest.silence_threshold', c.ingest.silence_threshold),
          lastWatchdogAt: d.ingest.lastWatchdogAt,
          reconcile: {
            enabled: d.reconcile.enabled,
            lastAt: srcs.rows.find((x) => x.source_id === 'reconcile')?.last_received_at ?? d.ingest.lastReconcileAt,
          },
          startedAt: d.startedAt,
          reconcileOk: d.reconcile.ok(),
          // 标签档案按需重新探测（失败时每 60 秒、成功时每小时）
          evidenceDatasourceError: await d.evidenceSource.dataSource(Date.now()).then(() => d.evidenceSource.error),
          changeSources: await d.changes.statuses(),
          packFailures: d.packs.failures,
          packsDisabled: d.packs.set.disabled,
          degraded: d.degraded(),
          storm: d.scheduler.stormMode,
          budgetRatio: d.scheduler.budgetRatio,
          audit: {
            ...d.auditStatus(),
            thresholdSeconds: parseDuration('audit.export_lag_threshold', c.audit.export_lag_threshold) / 1000,
          },
          channelFailures: [
            ...fails.rows.map((f) => ({ channel: f.channel, error: f.last_error })),
            ...(d.issues ? await issueFailures(pool) : []),
          ],
          notifyAbandoned: abandoned.rows,
          restoredAt: restored.rows[0]?.v ? new Date(restored.rows[0].v) : null,
          frozenClusters: frozen.rows.map((x) => x.cluster_id),
          now: new Date(),
        }),
      ]);
      await workerConditions.publish(workerRouteConditions(d.scheduler.modelRoutes()));
      await expireSpokeConditions(
        pool,
        parseDuration('topology.reader_offline_after', c.topology.reader_offline_after),
        { clusterId: c.cluster_id, usesReader: c.topology.source === 'reader' },
      );
    },
    '状态条件',
  );
}
