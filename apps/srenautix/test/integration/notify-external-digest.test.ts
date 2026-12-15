import { randomUUID } from 'node:crypto';
import type { EvidenceResult, Incident, TopologyEdge, TopologyNode } from '@srenautix/contract';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { TelegramAdapter } from '../../src/channels/telegram/adapter.js';
import { TelegramClient } from '../../src/channels/telegram/client.js';
import { parseDuration } from '../../src/kernel/files.js';
import { NOTIFY_RULES_DEFAULT } from '../../src/notify/config.js';
import { ServerMetrics } from '../../src/kernel/metrics.js';
import { NotifyEngine } from '../../src/notify/engine.js';
import { ExternalRoots, externalTypeLookup, pgImpactAlerts, topologyPaths } from '../../src/notify/external.js';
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
import { parseTelegramHtml } from '../support/telegram-html.js';
import { NoActions } from '../support/notify-actions.js';

// 外部上游的周期汇总（ADR 0147）与业务影响的相关性（ADR 0150）：真实 PostgreSQL 上的事件、阶段 A 报告、告警与拓扑，
// 经 PgMessageSource 分类，由投递引擎发到本地回放的 Bot API

const TOKEN = 'test-token';
const CHAT = '-1001234567890';
const CLUSTER = 'cchp';
const send = `/bot${TOKEN}/sendMessage`;
const edit = `/bot${TOKEN}/editMessageText`;
const H10 = Date.parse('2026-10-24T10:00:00Z');
const min = (m: number) => new Date(H10 + m * 60_000);
// 周期结束后的等待取 server 配置的默认值（notify.digest.external_roots.grace）
const GRACE_MS = parseDuration('grace', NOTIFY_RULES_DEFAULT.digest.external_roots.grace);

let db: TestDb;
let fs: FixtureServer;
let now: number;
let engine: NotifyEngine;
let source: PgMessageSource;
let metrics: ServerMetrics;

const TYPES = [
  { id: 'cchp.provider', external: true, match: { kind: 'provider' } },
  { id: 'cchp.component-provider', match: { kind: 'component', name_pattern: '^(provider|business)$' } },
  // 拓扑里的外部上游：集群外的支付服务经 ExternalName Service 访问
  { id: 'shop.payments', external: true, match: { kind: 'Service', name_pattern: '^payments-api$' } },
];

const PAYMENTS = 'Service:shop/payments-api';
const CHECKOUT = 'Deployment:shop/checkout';

const topoNode = (key: string): TopologyNode => {
  const [kind, rest] = key.split(':') as [string, string];
  const [ns, name] = rest.split('/') as [string, string];
  return { key, kind, namespace: ns, name, uid: null, labels: {}, component_type: null, hub: false };
};
const topoEdge = (
  from: string,
  to: string,
  relation: string,
  provenance: TopologyEdge['provenance'],
): TopologyEdge => ({
  from,
  to,
  relation,
  provenance,
  confidence: provenance === 'runtime' ? 0.9 : 1,
  scope: 'service',
  evidence: 't',
});

/** checkout 的 Pod 经服务图调用外部的 payments-api：checkout → payments-api 是一条依赖路径 */
async function seedTopology(): Promise<void> {
  const at = new Date(H10 - 3_600_000);
  const nodes = [CHECKOUT, 'ReplicaSet:shop/checkout-1', 'Pod:shop/checkout-1-a', PAYMENTS];
  const edges = [
    topoEdge('ReplicaSet:shop/checkout-1', CHECKOUT, 'owned_by', 'structural'),
    topoEdge('Pod:shop/checkout-1-a', 'ReplicaSet:shop/checkout-1', 'owned_by', 'structural'),
    topoEdge('Pod:shop/checkout-1-a', PAYMENTS, 'calls', 'runtime'),
  ];
  await new TopologyStore(db.server).apply(CLUSTER, [
    ...nodes.map((k) => ({ op: 'node_upsert' as const, at, source: 'informer' as const, node: topoNode(k) })),
    ...edges.map((e) => ({ op: 'edge_upsert' as const, at, source: 'informer' as const, edge: e })),
  ]);
}

async function insertAlert(a: {
  alertname: string;
  labels: Record<string, string>;
  severity: 'critical' | 'warning';
  startsAt: Date;
  endsAt: Date | null;
  component: string | null;
}): Promise<string> {
  const fp = randomUUID().replace(/-/g, '').slice(0, 16);
  const id = `${fp}@${Math.floor(a.startsAt.getTime() / 1000)}`;
  await db.server.query(
    `INSERT INTO server.alert_state (alert_id, cluster_id, fingerprint, source, alertname, labels, annotations, severity, status,
       suppressed, starts_at, ends_at, classification, entity_resolution, component, received_at, last_seen_at, updated_at)
     VALUES ($1, $2, $3, 'alertmanager', $4, $5, '{}', $6, $7, 'none', $8, $9,
       '{"role":"symptom","source":"label","confidence":1,"catalog_entry":null,"chronic":false}', 'labels', $10, now(), now(), now())`,
    [
      id,
      CLUSTER,
      fp,
      a.alertname,
      JSON.stringify({ alertname: a.alertname, severity: a.severity, ...a.labels }),
      a.severity,
      a.endsAt ? 'resolved' : 'firing',
      a.startsAt,
      a.endsAt,
      a.component,
    ],
  );
  return id;
}

/** 一个外部上游的事件：一条成员告警、根因上的一张卡（provider 故障率）与可读名称 */
async function seedIncident(o: {
  root: string;
  name: string | null;
  alertname: string;
  labels?: Record<string, string>;
  at: Date;
  ended: Date | null;
  value?: string;
  severity?: 'critical' | 'warning';
}): Promise<string> {
  const severity = o.severity ?? 'warning';
  const alertId = await insertAlert({
    alertname: o.alertname,
    labels: o.labels ?? {},
    severity,
    startsAt: o.at,
    endsAt: o.ended,
    component: o.root,
  });
  const base = baseIncident();
  const id = randomUUID();
  const [kind, name] = o.root.split(':') as [string, string];
  const inc: Incident = {
    ...base,
    incident_id: id,
    cluster_id: CLUSTER,
    label: `${o.root}:${o.at.toISOString()}`,
    incident_version: 1,
    state: o.ended ? 'resolved' : 'firing',
    severity,
    first_firing_at: o.at.toISOString(),
    ended_at: o.ended ? o.ended.toISOString() : null,
    root: { component: o.root, entity: null, ambiguous: false, margin: 0.5, silent_root: false },
    candidates: [],
    members: [
      {
        alert_id: alertId,
        alertname: o.alertname,
        role: 'symptom',
        component: o.root,
        severity,
        status: o.ended ? 'resolved' : 'firing',
        starts_at: o.at.toISOString(),
        ends_at: o.ended ? o.ended.toISOString() : null,
        joined_version: 1,
        left_version: null,
      },
    ],
    components: [o.root],
    changes: [],
    created_at: o.at.toISOString(),
    updated_at: (o.ended ?? o.at).toISOString(),
  };
  await db.server.query(
    `INSERT INTO server.incidents (incident_id, cluster_id, label, version, state, severity, first_firing_at, ended_at, root_component, body)
     VALUES ($1, $2, $3, 1, $4, $5, $6, $7, $8, $9)`,
    [id, CLUSTER, inc.label, inc.state, severity, o.at, o.ended, o.root, JSON.stringify(inc)],
  );
  const cards: EvidenceResult[] = o.value
    ? [
        {
          ...stageA().cards[0]!,
          ref: 'card:1',
          card_id: 'cchp/provider/error-ratio',
          title: { 'zh-CN': 'provider 故障率', en: 'Provider fault ratio' },
          entity: { cluster_id: CLUSTER, kind, namespace: null, name, uid: null },
          verdict: 'abnormal',
          display_state: 'abnormal',
          value: o.value,
          threshold: 0.2,
          unit: 'percent',
        },
      ]
    : [];
  const report = { ...stageA(cards), incident_id: id, incident_version: 1, rendered_at: o.at.toISOString() };
  await db.server.query(
    `INSERT INTO server.stage_a_reports (report_id, incident_id, incident_version, disposition, evidence_fingerprint, degraded, body,
       first_firing_at, rendered_at)
     VALUES ($1, $2, 1, $3, $4, false, $5, $6, $6)`,
    [randomUUID(), id, report.disposition, report.evidence_fingerprint, JSON.stringify(report), o.at],
  );
  if (o.name) {
    await db.server.query(
      'INSERT INTO server.component_names (cluster_id, component, display_name) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
      [CLUSTER, o.root, o.name],
    );
  }
  return id;
}

beforeAll(async () => {
  db = await newTestDb();
  await migrateExpand(db.server, 'server', serverTracks);
  fs = new FixtureServer();
  await fs.start();
});

afterAll(async () => {
  await fs.stop();
  await db.close();
});

beforeEach(async () => {
  await db.admin.query(
    `TRUNCATE server.notify_messages, server.notify_storm_members, server.notify_storms, server.notify_buttons,
       server.notify_external_windows, server.incidents, server.stage_a_reports, server.alert_state, server.component_names,
       server.topology_events CASCADE`,
  );
  fs.requests.length = 0;
  fs.reset('POST', send).reset('POST', edit);
  fs.on('POST', send, [fixture('telegram', 'send-message.ok')]);
  fs.on('POST', edit, [fixture('telegram', 'edit-message-text.ok')]);
  build(false);
});

/** 外部上游的分类、消息来源与投递引擎；handoff 为 true 时外部上游交给其他系统通知（ADR 0210） */
function build(handoff: boolean): void {
  now = min(50).getTime();
  metrics = new ServerMetrics('server', false);
  const store = new NotifyStore(db.server);
  const reports = new ReportSource(
    db.server,
    new FeedbackService(db.server, metrics),
    new TopologyStore(db.server),
    { alertTitle: () => null, actionVerify: () => null, links: NO_LINKS },
    { prefix: '[影子]', consoleUrl: 'https://srenautix.example.test' },
  );
  const topology = new TopologyStore(db.server);
  const external = new ExternalRoots(
    pgImpactAlerts(db.server),
    {
      enabled: true,
      handoff,
      periodMs: 3_600_000,
      components: ['component:provider'],
      alertLabels: { theme: ['provider'] },
      impact: {
        // 业务影响告警：L0–L2 的 critical，排除 provider 组件（ADR 0166）
        alerts: [
          {
            labels: { layer: ['L0', 'L1', 'L2'], severity: ['critical'] },
            exclude_labels: { component: ['provider'] },
          },
        ],
        impactCards: true,
        withinMs: 30 * 60_000,
        topologyHops: 6,
      },
    },
    externalTypeLookup(
      () => TYPES,
      async () => null,
    ),
    topologyPaths(
      (clusterId, seeds, t, hops) => topology.subgraph(clusterId, seeds, t, null, hops),
      6,
      () => now,
    ),
    () => now,
  );
  source = new PgMessageSource(
    db.server,
    {
      prefix: '[影子]',
      consoleUrl: 'https://srenautix.example.test',
      severities: ['critical', 'warning'],
      resolvedRetentionMs: 6 * 3_600_000,
    },
    { delivered: async () => undefined } as unknown as ProposalService,
    reports,
    external,
  );
  const adapter = new TelegramAdapter(
    new TelegramClient(fs.url, TOKEN),
    [{ channel: 'telegram', chat: CHAT, language: 'zh' }],
    { perChatPerMinute: 20, perAppPerMinute: null, perAppPerSecond: null, editGapMs: 3_000 },
    '[影子]',
  );
  engine = new NotifyEngine(
    store,
    [adapter],
    source,
    new Interactions(store, new NoActions(), metrics, () => undefined),
    metrics,
    {
      prefix: '[影子]',
      consoleUrl: 'https://srenautix.example.test',
      digestRetentionMs: 6 * 3_600_000,
      // 交给其他系统通知时不发周期汇总（ADR 0210），与 NotifyService 的装配相同
      externalDigest: handoff ? null : { periodMs: 3_600_000, graceMs: GRACE_MS },
      now: () => now,
    },
  );
}

const sent = () => fs.calls('POST', send).map((r) => r.body as Record<string, unknown>);

async function round(at: Date): Promise<void> {
  now = at.getTime();
  await engine.syncOnce();
  await engine.deliverOnce();
}

const KIMI = 'provider:01a13f9e-132d-7803-9a7e-5c8730c4f01e';
const LCODEX = 'provider:01a13502-db15-7da2-a26d-87d84d75b634';
const YUZI = 'provider:01a154f6-c1dd-710e-b7b2-14352afe477d';

async function seedHour(): Promise<{ kimi: string; lcodex: string; theme: string }> {
  const kimi = await seedIncident({
    root: KIMI,
    name: 'Kimi',
    alertname: 'CCHPProviderErrorRatioCollapse',
    at: min(5),
    ended: null,
    value: '35.2%',
    severity: 'critical',
  });
  const lcodex = await seedIncident({
    root: LCODEX,
    name: 'lcodex',
    alertname: 'CCHPProviderTTFTSlowHigh',
    at: min(20),
    ended: min(42),
    value: '22.0%',
  });
  await seedIncident({ root: YUZI, name: '柚子', alertname: 'CCHPProviderErrorRatioHigh', at: min(31), ended: null });
  // 按主题聚合的升级告警：根因是逻辑组件 component:provider，成员告警带 theme=provider
  const theme = await seedIncident({
    root: 'component:provider',
    name: null,
    alertname: 'AlertThemeEscalated',
    labels: { theme: 'provider', component: 'provider' },
    at: min(40),
    ended: null,
  });
  return { kimi, lcodex, theme };
}

describe('外部上游的周期汇总', () => {
  it('迁移放宽 notify_messages 的 kind 与风暴约束，保留 lane 等其他约束', async () => {
    const r = await db.server.query<{ conname: string; def: string }>(
      `SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
        WHERE conrelid = 'server.notify_messages'::regclass AND contype = 'c' ORDER BY conname`,
    );
    const names = r.rows.map((x) => x.conname);
    expect(names).toEqual(expect.arrayContaining(['notify_messages_kind_check', 'notify_messages_storm_check']));
    expect(r.rows.find((x) => x.conname === 'notify_messages_kind_check')!.def).toContain('external_digest');
    expect(r.rows.some((x) => x.def.includes('lane'))).toBe(true);
    expect(r.rows.some((x) => x.def.includes('incident_id IS NOT NULL'))).toBe(true);
  });

  it('一小时内多个 provider 的事件不逐条推送，整点后等待 30 秒只发 1 条摘要，之后不再重发；记下发送延迟', async () => {
    expect(GRACE_MS).toBe(30_000);
    await seedHour();
    await round(min(50));
    expect(sent()).toHaveLength(0);
    // 周期结束后等待 30 秒再统计与发送
    await round(new Date(min(60).getTime() + 29_000));
    expect(sent()).toHaveLength(0);
    await round(new Date(min(60).getTime() + 30_000));
    expect(sent()).toHaveLength(1);
    // 汇总的发送延迟：送达时刻相对周期结束 30 秒（测试时钟在一轮之内不走）
    const delay = (await metrics.registry.metrics())
      .split('\n')
      .filter((l) => l.startsWith('srenautix_notify_external_digest_delay_seconds_'));
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_sum{channel="telegram"} 30');
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_count{channel="telegram"} 1');
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_bucket{le="30",channel="telegram"} 1');
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_bucket{le="20",channel="telegram"} 0');
    const body = sent()[0]!;
    expect(body.disable_notification).toBe(true);
    const { text } = parseTelegramHtml(String(body.text));
    const lines = text.split('\n');
    expect(lines[0]).toBe('[影子] 外部上游汇总 10:00–11:00 UTC');
    expect(text).toContain('本时段 4 个上游有问题（上一时段 0 个）：新增 4、持续 0；未恢复 3、已恢复 1。');
    expect(text).toContain(
      '业务影响：无（与上游事件相关的业务告警 layer=L0|L1|L2,severity=critical,component!=provider 0 条，相关的影响卡无异常）',
    );
    const items = lines.filter((l) => l.startsWith('- '));
    expect(items).toHaveLength(4);
    expect(items[0]).toBe('- [严重] Kimi provider 故障率 35.2% · 触发 1 次 · 新增 · 未恢复');
    expect(items).toContain('- lcodex provider 故障率 22.0% · 触发 1 次 · 新增 · 10:42 恢复');
    expect(items).toContain('- 柚子 告警 CCHPProviderErrorRatioHigh · 触发 1 次 · 新增 · 未恢复');
    expect(items).toContain('- component:provider 告警 AlertThemeEscalated · 触发 1 次 · 新增 · 未恢复');
    await round(min(65));
    await round(min(90));
    expect(sent()).toHaveLength(1);
    // 不推送的决定（ADR 0172）：每个进入汇总的上游事件记一次
    const withheld = await db.server.query<{ code: string; n: number }>(
      `SELECT code, count(*)::int AS n FROM server.incident_reasons WHERE stage = 'notify' AND code LIKE 'withheld_%'
        GROUP BY code`,
    );
    expect(withheld.rows).toEqual([{ code: 'withheld_external_digest', n: 4 }]);
    // 统计存了一份：下一时段与它对比
    const w = await db.server.query('SELECT window_start FROM server.notify_external_windows ORDER BY window_start');
    expect(w.rows.map((x) => (x.window_start as Date).toISOString())).toEqual([
      '2026-10-24T09:00:00.000Z',
      '2026-10-24T10:00:00.000Z',
    ]);
  });

  it('业务告警在上游事件开始后 30 分钟内开始时即时推送这些上游事件，横幅写明依据；更早开始的上游事件不算；issue 照常判定', async () => {
    const { kimi, lcodex, theme } = await seedHour();
    await round(min(50));
    expect(sent()).toHaveLength(0);
    expect(await source.externalState(kimi)).toBe('firing');
    expect(await source.externalState(lcodex)).toBe('ended');
    await insertAlert({
      alertname: 'CCHPErrorBudgetBurnFast',
      labels: { layer: 'L0', component: 'edge-envoy' },
      severity: 'critical',
      startsAt: min(52),
      endsAt: null,
      component: 'component:edge-envoy',
    });
    await round(min(53));
    // 10:52 开始的 L0 告警在柚子（10:31）与主题升级（10:40）开始后 30 分钟内，即时推送这两个；Kimi 10:05 开始，
    // 相隔 47 分钟，留在汇总里；已经恢复的 lcodex 不推送
    const texts = sent().map((b) => parseTelegramHtml(String(b.text)).text);
    const incidents = texts.filter((t) => t.includes('上游故障已影响业务：CCHPErrorBudgetBurnFast'));
    expect(incidents).toHaveLength(2);
    expect(incidents.some((t) => t.includes('CCHPErrorBudgetBurnFast（在上游事件开始后 21 分钟开始）'))).toBe(true);
    expect(incidents.some((t) => t.includes('CCHPErrorBudgetBurnFast（在上游事件开始后 12 分钟开始）'))).toBe(true);
    expect(texts.some((t) => t.includes('Kimi') || t.includes('lcodex'))).toBe(false);
    expect(await source.externalState(kimi)).toBe('firing');
    expect(await source.externalState(theme)).toBeNull();
    // 整点的摘要仍然发出，写明业务影响、相关的上游与已即时推送
    fs.requests.length = 0;
    await round(min(60.5));
    const digest = sent()
      .map((b) => parseTelegramHtml(String(b.text)).text)
      .find((t) => t.includes('外部上游汇总'));
    expect(digest).toContain(
      '业务影响：CCHPErrorBudgetBurnFast（10:52 起，未恢复；在上游 柚子 的事件开始后 21 分钟开始），相关事件已即时推送',
    );
    expect(digest).toContain('- [严重] Kimi provider 故障率 35.2% · 触发 1 次 · 新增 · 未恢复');
    expect(digest).not.toContain('Kimi provider 故障率 35.2% · 触发 1 次 · 新增 · 未恢复 · 波及业务');
    expect(digest).toContain(
      '- 柚子 告警 CCHPProviderErrorRatioHigh · 触发 1 次 · 新增 · 未恢复 · 波及业务，已即时推送',
    );
  });

  it('provider 组件的 L1 critical 告警按 exclude_labels 不算业务影响：不即时推送，汇总写明没有相关的业务告警', async () => {
    const { kimi, theme } = await seedHour();
    await insertAlert({
      alertname: 'CCHPProviderPoolExhausted',
      labels: { layer: 'L1', component: 'provider' },
      severity: 'critical',
      startsAt: min(52),
      endsAt: null,
      component: 'component:provider',
    });
    await round(min(53));
    expect(sent()).toHaveLength(0);
    expect(await source.externalState(kimi)).toBe('firing');
    expect(await source.externalState(theme)).toBe('firing');
    await round(min(60.5));
    expect(sent()).toHaveLength(1);
    const { text } = parseTelegramHtml(String(sent()[0]!.text));
    expect(text).toContain(
      '业务影响：无（与上游事件相关的业务告警 layer=L0|L1|L2,severity=critical,component!=provider 0 条，相关的影响卡无异常）',
    );
    expect(text).not.toContain('波及业务');
  });

  it('上游事件开始之前就在触发的业务告警（长期的 L0 critical）不算业务影响：不即时推送，汇总写明没有相关的业务告警', async () => {
    const { kimi, theme } = await seedHour();
    await insertAlert({
      alertname: 'CCHPErrorBudgetBurnSteady',
      labels: { layer: 'L0', component: 'edge-envoy' },
      severity: 'critical',
      startsAt: new Date(H10 - 18 * 3_600_000),
      endsAt: null,
      component: 'component:edge-envoy',
    });
    await round(min(53));
    expect(sent()).toHaveLength(0);
    expect(await source.externalState(kimi)).toBe('firing');
    expect(await source.externalState(theme)).toBe('firing');
    await round(min(60.5));
    expect(sent()).toHaveLength(1);
    const { text } = parseTelegramHtml(String(sent()[0]!.text));
    expect(text).toContain(
      '业务影响：无（与上游事件相关的业务告警 layer=L0|L1|L2,severity=critical,component!=provider 0 条，相关的影响卡无异常）',
    );
    expect(text).not.toContain('波及业务');
  });

  it('业务告警的组件沿依赖边到达上游根因时，开始得再晚也算相关，横幅写明拓扑路径', async () => {
    await seedTopology();
    const payments = await seedIncident({
      root: PAYMENTS,
      name: 'payments',
      alertname: 'PaymentsUpstreamErrors',
      at: min(5),
      ended: null,
    });
    // 同一时段另一个上游（不在拓扑里）的事件：时间窗与拓扑都不成立，留在汇总里
    const kimi = await seedIncident({
      root: KIMI,
      name: 'Kimi',
      alertname: 'CCHPProviderErrorRatioCollapse',
      at: min(6),
      ended: null,
    });
    await insertAlert({
      alertname: 'ShopCheckoutErrorBudgetBurn',
      labels: { layer: 'L0', component: 'checkout' },
      severity: 'critical',
      startsAt: min(55),
      endsAt: null,
      component: CHECKOUT,
    });
    await round(min(56));
    const texts = sent().map((b) => parseTelegramHtml(String(b.text)).text);
    expect(texts).toHaveLength(1);
    expect(texts[0]).toContain(
      '上游故障已影响业务：ShopCheckoutErrorBudgetBurn（拓扑路径 Deployment:shop/checkout → payments）',
    );
    expect(await source.externalState(payments)).toBeNull();
    expect(await source.externalState(kimi)).toBe('firing');
    fs.requests.length = 0;
    await round(min(60.5));
    const digest = parseTelegramHtml(String(sent()[0]!.text)).text;
    expect(digest).toContain(
      '业务影响：ShopCheckoutErrorBudgetBurn（10:55 起，未恢复；拓扑路径 Deployment:shop/checkout → payments），相关事件已即时推送',
    );
  });

  it('在时段末尾开始、等待 30 秒之后才入库的上游事件进入下一条汇总，写明所属的时段与开始时间，不丢', async () => {
    await seedHour();
    await round(min(60.5));
    expect(sent()).toHaveLength(1);
    // 10:59:48 与 10:59:54 开始的两个上游事件在 11:00:30 统计之后才入库：一个 10:59:54 已恢复，一个仍在触发
    const xinghe = await seedIncident({
      root: 'provider:01a16b20-0c3e-7a51-9f4d-2b8e6a1c7d90',
      name: '星河',
      alertname: 'UpstreamErrorRatioHigh',
      at: min(59.8),
      ended: min(59.9),
    });
    const yunshan = await seedIncident({
      root: 'provider:01a16b21-5d7f-7b62-8e1a-3c9f7b2d8ea1',
      name: '云杉',
      alertname: 'UpstreamErrorRatioHigh',
      at: min(59.9),
      ended: null,
    });
    fs.requests.length = 0;
    await round(min(120.5));
    expect(sent()).toHaveLength(1);
    const { text } = parseTelegramHtml(String(sent()[0]!.text));
    const lines = text.split('\n');
    expect(lines[0]).toBe('[影子] 外部上游汇总 11:00–12:00 UTC');
    // 迟到的两个属于上一时段：与上一时段的 4 个合在一起作为对比的基准
    expect(text).toContain('本时段 4 个上游有问题（上一时段 6 个）：新增 0、持续 4；未恢复 4、已恢复 0。');
    expect(lines).toContain('- 云杉 告警 UpstreamErrorRatioHigh · 触发 0 次（上一时段 1 次） · 未恢复');
    const heading = lines.indexOf('在上一时段 10:00–11:00 开始、那一时段统计之后才入库的上游：');
    expect(heading).toBeGreaterThan(0);
    expect(lines.slice(heading + 1, heading + 3)).toEqual([
      '- 云杉 告警 UpstreamErrorRatioHigh · 触发 1 次 · 10:59 开始 · 未恢复',
      '- 星河 告警 UpstreamErrorRatioHigh · 触发 1 次 · 10:59 开始 · 10:59 恢复',
    ]);
    expect(text).toContain('上一时段有问题、本时段没有告警：lcodex');
    // 统计里记下了计入的事件与迟到的事件：重发与重新渲染用同一份
    const late = await db.server.query<{ stats: { late: { roots: Array<{ root: string }> } | null } }>(
      `SELECT stats FROM server.notify_external_windows WHERE window_start = '2026-10-24T11:00:00Z'`,
    );
    expect(late.rows[0]!.stats.late!.roots.map((r) => r.root)).toEqual([
      'provider:01a16b21-5d7f-7b62-8e1a-3c9f7b2d8ea1',
      'provider:01a16b20-0c3e-7a51-9f4d-2b8e6a1c7d90',
    ]);
    const prior = await db.server.query<{ stats: { considered: string[] } }>(
      `SELECT stats FROM server.notify_external_windows WHERE window_start = '2026-10-24T10:00:00Z'`,
    );
    expect(prior.rows[0]!.stats.considered).toHaveLength(4);
    expect(prior.rows[0]!.stats.considered).not.toContain(xinghe);
    expect(prior.rows[0]!.stats.considered).not.toContain(yunshan);
    const delay = (await metrics.registry.metrics())
      .split('\n')
      .filter((l) => l.startsWith('srenautix_notify_external_digest_delay_seconds_'));
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_sum{channel="telegram"} 60');
    expect(delay).toContain('srenautix_notify_external_digest_delay_seconds_count{channel="telegram"} 2');
    await round(min(125));
    expect(sent()).toHaveLength(1);
  });

  it('关闭外部上游汇总时照常逐条推送', async () => {
    const off = new PgMessageSource(
      db.server,
      {
        prefix: '[影子]',
        consoleUrl: 'https://srenautix.example.test',
        severities: ['critical', 'warning'],
        resolvedRetentionMs: 6 * 3_600_000,
      },
      { delivered: async () => undefined } as unknown as ProposalService,
      new ReportSource(
        db.server,
        new FeedbackService(db.server, new ServerMetrics('server', false)),
        new TopologyStore(db.server),
        { alertTitle: () => null, actionVerify: () => null, links: NO_LINKS },
        { prefix: '[影子]', consoleUrl: 'https://srenautix.example.test' },
      ),
      null,
    );
    await seedIncident({
      root: KIMI,
      name: 'Kimi',
      alertname: 'CCHPProviderErrorRatioCollapse',
      at: min(5),
      ended: null,
    });
    const d = await off.desired('zh');
    expect(d).toHaveLength(1);
    expect(d[0]!.digest).toBeUndefined();
    expect(off.externalWindow).toBeUndefined();
    expect(await off.externalState(d[0]!.incidentId)).toBeNull();
  });

  it('交给其他系统通知时（ADR 0210）：有业务影响也不推送、不发周期汇总、不开 issue，每个事件记一次 withheld_external_handoff', async () => {
    build(true);
    const { kimi, lcodex } = await seedHour();
    // 与上一个用例相同的 L0 业务告警：digest 模式下会即时推送柚子与主题升级，handoff 模式下不推送
    await insertAlert({
      alertname: 'CCHPErrorBudgetBurnFast',
      labels: { layer: 'L0', component: 'edge-envoy' },
      severity: 'critical',
      startsAt: min(52),
      endsAt: null,
      component: 'component:edge-envoy',
    });
    await round(min(53));
    await round(new Date(min(60).getTime() + 30_000));
    await round(min(90));
    expect(sent()).toHaveLength(0);
    const w = await db.server.query('SELECT 1 FROM server.notify_external_windows');
    expect(w.rows).toHaveLength(0);
    expect(await source.externalState(kimi)).toBe('firing');
    expect(await source.externalState(lcodex)).toBe('ended');
    const withheld = await db.server.query<{ code: string; n: number }>(
      // incident_reasons 不随 beforeEach 清空，只看本用例的事件
      `SELECT code, count(*)::int AS n FROM server.incident_reasons
        WHERE stage = 'notify' AND code LIKE 'withheld_%' AND incident_id IN (SELECT incident_id FROM server.incidents)
        GROUP BY code`,
    );
    expect(withheld.rows).toEqual([{ code: 'withheld_external_handoff', n: 4 }]);
  });
});
