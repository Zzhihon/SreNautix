import { randomUUID } from 'node:crypto';
import type { Incident } from '@srenautix/contract';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { TelegramAdapter } from '../../src/channels/telegram/adapter.js';
import { TelegramClient } from '../../src/channels/telegram/client.js';
import { ServerMetrics } from '../../src/kernel/metrics.js';
import { NotifyEngine } from '../../src/notify/engine.js';
import { Interactions } from '../../src/notify/interactions.js';
import { NO_LINKS } from '../../src/notify/links.js';
import { PgMessageSource, ReportSource } from '../../src/notify/source.js';
import { NotifyStore } from '../../src/notify/store.js';
import { FeedbackService } from '../../src/proposals/feedback.js';
import type { ProposalService } from '../../src/proposals/service.js';
import { serverTracks } from '../../src/roles/server-schema.js';
import { migrateExpand } from '../../src/kernel/store/migrate.js';
import { TopologyStore } from '../../src/topology/store.js';
import { newTestDb, type TestDb } from '../support/db.js';
import { fixture, FixtureServer } from '../support/fixture-server.js';
import { incident as baseIncident, stageA } from '../support/scenario.js';
import { NoActions } from '../support/notify-actions.js';

// 首条消息时延（ADR 0159、0165）：到这个事件第一条事件消息送达，两个口径：clock=onset 从事件的计时起点（新事件为
// 首个告警触发，拆分出的事件为拆分时刻）算，clock=alertmanager 从成员告警第一次出现在 Alertmanager 算（拆分出的事件
// 同样从拆分时刻算）；两个渠道目标只记第一条；business_impact 按 notify.business_impact_alerts 判定。
// 原事件开始 57 分钟后拆出的事件继承原事件的首个告警时刻，从首个告警计时会记成 57 分钟。规则引擎把开始时刻回溯
// 约 30 秒，告警出现在 Alertmanager 时已经比开始时刻晚 30 秒以上。

const TOKEN = 'test-token';
const CHATS = ['-1001234567890', '-1001234567891'];
const CLUSTER = 'east';
const send = `/bot${TOKEN}/sendMessage`;
const T0 = Date.parse('2026-10-25T10:25:00Z');
const sec = (s: number) => new Date(T0 + s * 1000);

let db: TestDb;
let fs: FixtureServer;
let now = T0;
let engine: NotifyEngine;
const metrics = new ServerMetrics('server', false);

async function seed(
  o: {
    root: string;
    alertname: string;
    labels: Record<string, string>;
    severity: 'critical' | 'warning';
    firstFiring: Date;
    /** 告警第一次在 Alertmanager 中被看到的时刻；不来自 Alertmanager 时为 null */
    seen: Date | null;
    created: Date;
    splitFrom: string | null;
  },
  target = db,
  cluster = CLUSTER,
): Promise<string> {
  const fp = randomUUID().replace(/-/g, '').slice(0, 16);
  const alertId = `${fp}@${Math.floor(o.firstFiring.getTime() / 1000)}`;
  await target.server.query(
    `INSERT INTO server.alert_state (alert_id, cluster_id, fingerprint, source, alertname, labels, annotations, severity, status,
       suppressed, starts_at, ends_at, classification, entity_resolution, component, received_at, last_seen_at, updated_at,
       alertmanager_seen_at)
     VALUES ($1, $2, $3, $9, $4, $5, '{}', $6, 'firing', 'none', $7, NULL,
       '{"role":"symptom","source":"label","confidence":1,"catalog_entry":null,"chronic":false}', 'labels', $8, now(), now(), now(), $10)`,
    [
      alertId,
      cluster,
      fp,
      o.alertname,
      JSON.stringify({ alertname: o.alertname, severity: o.severity, ...o.labels }),
      o.severity,
      o.firstFiring,
      o.root,
      o.seen ? 'reconcile' : 'detector',
      o.seen,
    ],
  );
  const id = randomUUID();
  const inc: Incident = {
    ...baseIncident(),
    incident_id: id,
    cluster_id: cluster,
    label: `${o.root}:${o.firstFiring.toISOString()}`,
    incident_version: 1,
    state: 'firing',
    severity: o.severity,
    first_firing_at: o.firstFiring.toISOString(),
    ended_at: null,
    root: { component: o.root, entity: null, ambiguous: false, margin: 0.5, silent_root: false },
    candidates: [],
    members: [
      {
        alert_id: alertId,
        alertname: o.alertname,
        role: 'symptom',
        component: o.root,
        severity: o.severity,
        status: 'firing',
        starts_at: o.firstFiring.toISOString(),
        ends_at: null,
        joined_version: 1,
        left_version: null,
      },
    ],
    components: [o.root],
    changes: [],
    split_from: o.splitFrom,
    created_at: o.created.toISOString(),
    updated_at: o.created.toISOString(),
  };
  await target.server.query(
    `INSERT INTO server.incidents (incident_id, cluster_id, label, version, state, severity, first_firing_at, root_component,
       split_from, body, created_at)
     VALUES ($1, $2, $3, 1, 'firing', $4, $5, $6, $7, $8, $9)`,
    [id, cluster, inc.label, o.severity, o.firstFiring, o.root, o.splitFrom, JSON.stringify(inc), o.created],
  );
  await target.server.query(
    'INSERT INTO server.incident_members (incident_id, alert_id, joined_version, left_version) VALUES ($1, $2, 1, NULL)',
    [id, alertId],
  );
  const report = { ...stageA([]), incident_id: id, incident_version: 1, rendered_at: o.created.toISOString() };
  await target.server.query(
    `INSERT INTO server.stage_a_reports (report_id, incident_id, incident_version, disposition, evidence_fingerprint, degraded, body,
       first_firing_at, rendered_at)
     VALUES ($1, $2, 1, $3, $4, false, $5, $6, $7)`,
    [
      randomUUID(),
      id,
      report.disposition,
      report.evidence_fingerprint,
      JSON.stringify(report),
      o.firstFiring,
      o.created,
    ],
  );
  return id;
}

/** 首条消息时延直方图中某组标签的样本数与总和 */
async function observed(labels: Record<string, string>): Promise<{ count: number; sum: number }> {
  const m = await metrics.firstMessageLatency.get();
  const match = (l: Partial<Record<string, string | number>>) => Object.entries(labels).every(([k, v]) => l[k] === v);
  const count =
    m.values.find((v) => v.metricName === 'srenautix_first_message_latency_seconds_count' && match(v.labels))?.value ??
    0;
  const sum =
    m.values.find((v) => v.metricName === 'srenautix_first_message_latency_seconds_sum' && match(v.labels))?.value ?? 0;
  return { count, sum };
}

function reportSource(target: TestDb) {
  return new ReportSource(
    target.server,
    new FeedbackService(target.server, metrics),
    new TopologyStore(target.server),
    { alertTitle: () => null, actionVerify: () => null, links: NO_LINKS },
    { prefix: '', consoleUrl: 'https://srenautix.example.test' },
  );
}

beforeAll(async () => {
  db = await newTestDb();
  await migrateExpand(db.server, 'server', serverTracks);
  fs = new FixtureServer();
  await fs.start();
  fs.on('POST', send, [fixture('telegram', 'send-message.ok')]);
  const store = new NotifyStore(db.server);
  const reports = reportSource(db);
  const source = new PgMessageSource(
    db.server,
    {
      prefix: '',
      consoleUrl: 'https://srenautix.example.test',
      severities: ['critical', 'warning'],
      resolvedRetentionMs: 6 * 3_600_000,
      businessImpactAlerts: [
        {
          labels: { severity: ['critical'], layer: ['L0', 'L1', 'L2', 'L3', 'L4'] },
          exclude_labels: { component: ['provider'] },
        },
        { labels: { component: ['release'] }, exclude_labels: {} },
      ],
    },
    { delivered: async () => undefined } as unknown as ProposalService,
    reports,
    null,
  );
  const adapter = new TelegramAdapter(
    new TelegramClient(fs.url, TOKEN),
    CHATS.map((chat) => ({ channel: 'telegram' as const, chat, language: 'zh' as const })),
    { perChatPerMinute: 20, perAppPerMinute: null, perAppPerSecond: null, editGapMs: 3_000 },
    '',
  );
  engine = new NotifyEngine(
    store,
    [adapter],
    source,
    new Interactions(store, new NoActions(), metrics, () => undefined),
    metrics,
    { prefix: '', consoleUrl: 'https://srenautix.example.test', digestRetentionMs: 6 * 3_600_000, now: () => now },
  );
}, 120_000);

afterAll(async () => {
  await fs.stop();
  await db.close();
});

describe('首条消息时延', () => {
  it('新事件从首个告警触发计时，拆分出的事件从拆分时刻计时；每个事件只记第一条消息；业务影响类按成员告警判定', async () => {
    const parent = await seed({
      root: 'Cluster:data/postgres',
      alertname: 'CNPGInstanceRestarted',
      labels: { layer: 'L3' },
      severity: 'critical',
      firstFiring: sec(0),
      seen: sec(31),
      created: sec(42),
      splitFrom: null,
    });
    await seed({
      root: 'Node:storage-03',
      alertname: 'NodeMemoryRequestsNearAllocatable',
      labels: {},
      severity: 'warning',
      firstFiring: sec(0),
      seen: sec(58),
      created: sec(66),
      splitFrom: null,
    });
    now = sec(68).getTime();
    await engine.syncOnce();
    await engine.deliverOnce();
    // 两个渠道目标都发出了消息，每个事件只记一次
    expect(fs.calls('POST', send).length).toBe(4);
    expect(await observed({ business_impact: 'true', origin: 'new', clock: 'onset' })).toEqual({ count: 1, sum: 68 });
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'onset' })).toEqual({ count: 1, sum: 68 });
    // 从告警出现在 Alertmanager 算：不含规则引擎的回溯
    expect(await observed({ business_impact: 'true', origin: 'new', clock: 'alertmanager' })).toEqual({
      count: 1,
      sum: 37,
    });
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'alertmanager' })).toEqual({
      count: 1,
      sum: 10,
    });

    // L2 的 critical，但组件是 provider：按 exclude_labels 不算业务影响告警（在风暴窗口之外发出）
    await seed({
      root: 'component:provider',
      alertname: 'ProviderErrorRateHigh',
      labels: { layer: 'L2', component: 'provider' },
      severity: 'critical',
      firstFiring: sec(380),
      seen: sec(395),
      created: sec(400),
      splitFrom: null,
    });
    now = sec(402).getTime();
    await engine.syncOnce();
    await engine.deliverOnce();
    expect(fs.calls('POST', send).length).toBe(6);
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'onset' })).toEqual({ count: 2, sum: 90 });
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'alertmanager' })).toEqual({
      count: 2,
      sum: 17,
    });

    // 57 分钟后从原事件拆分出来，成员告警的首个触发时刻仍是 10:25：两个口径都从拆分时刻算
    await seed({
      root: 'component:release',
      alertname: 'ReleaseRollbackFailed',
      labels: { component: 'release' },
      severity: 'critical',
      firstFiring: sec(0),
      seen: sec(30),
      created: sec(57 * 60 + 12),
      splitFrom: parent,
    });
    now = sec(57 * 60 + 15).getTime();
    await engine.syncOnce();
    await engine.deliverOnce();
    expect(fs.calls('POST', send).length).toBe(8);
    expect(await observed({ business_impact: 'true', origin: 'split', clock: 'onset' })).toEqual({ count: 1, sum: 3 });
    expect(await observed({ business_impact: 'true', origin: 'split', clock: 'alertmanager' })).toEqual({
      count: 1,
      sum: 3,
    });
    // 已有消息的事件之后的编辑与另一个渠道目标的消息不再计入
    expect(await observed({ business_impact: 'true', origin: 'new', clock: 'onset' })).toEqual({ count: 1, sum: 68 });
    expect(await observed({ business_impact: 'true', origin: 'new', clock: 'alertmanager' })).toEqual({
      count: 1,
      sum: 37,
    });

    // 集群状态检测器发现的事件：成员告警不来自 Alertmanager，只记 clock=onset
    await seed({
      root: 'Deployment:shop/api',
      alertname: 'SreNautixPodInitStuck',
      labels: {},
      severity: 'warning',
      firstFiring: sec(64 * 60),
      seen: null,
      created: sec(64 * 60 + 2),
      splitFrom: null,
    });
    now = sec(64 * 60 + 4).getTime();
    await engine.syncOnce();
    await engine.deliverOnce();
    expect(fs.calls('POST', send).length).toBe(10);
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'onset' })).toEqual({ count: 3, sum: 94 });
    expect(await observed({ business_impact: 'false', origin: 'new', clock: 'alertmanager' })).toEqual({
      count: 2,
      sum: 17,
    });
  });
});

it('批量准备通知按集群区分同名组件，告警按事件归属，研判按历史版本引用证据', async () => {
  const isolated = await newTestDb();
  try {
    await migrateExpand(isolated.server, 'server', serverTracks);
    const root = 'Deployment:shop/api';
    const rows = [];
    for (const cluster of ['east', 'west']) {
      const id = await seed(
        {
          root,
          alertname: 'KubeDeploymentReplicasMismatch',
          labels: {},
          severity: 'warning',
          firstFiring: sec(0),
          seen: sec(1),
          created: sec(2),
          splitFrom: null,
        },
        isolated,
        cluster,
      );
      await isolated.server.query(
        'INSERT INTO server.component_names (cluster_id, component, display_name) VALUES ($1,$2,$3)',
        [cluster, root, cluster],
      );
      const {
        rows: [record],
      } = await isolated.server.query<{ body: Incident }>('SELECT body FROM server.incidents WHERE incident_id=$1', [
        id,
      ]);
      rows.push({
        body: { ...record!.body, incident_version: 2 },
        report: { ...stageA([]), incident_id: id, incident_version: 2 },
      });
    }
    const east = rows[0]!.body;
    await isolated.server.query(
      `INSERT INTO server.research_runs (run_id,incident_id,incident_version,reason,state,started_at)
      VALUES ($1,$2,1,'created','completed',now())`,
      [randomUUID(), east.incident_id],
    );
    const inputs = await reportSource(isolated).inputs(rows, 'zh');
    expect(inputs.map((x) => x.incident.component_names)).toEqual([{ [root]: 'east' }, { [root]: 'west' }]);
    expect(inputs.map((x) => x.alerts.map((a) => a.alert_id))).toEqual(rows.map((r) => [r.body.members[0]!.alert_id]));
    expect(inputs[0]!.stageA?.incident_version).toBe(2);
    expect(inputs[0]!.researchStageA).toMatchObject({ incident_id: east.incident_id, incident_version: 1 });
    expect(inputs[1]!.researchStageA).toBeNull();
  } finally {
    await isolated.close();
  }
});
