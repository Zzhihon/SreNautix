import type { Alert, ChangeEvent, TopologyEdge, TopologyNode } from '@srenautix/contract';
import { computeIncidents, DEFAULT_RCA_PARAMS, TopologyGraph } from '@srenautix/core';
import { startPrometheus, type FixtureMetricSeries, type TsdbInstance } from '@srenautix/integration-sdk';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { LiveDataSource } from '@srenautix/packs-sdk';
import { sharePendingMetrics } from '../../src/stage-a/pending-metrics.js';
import { changesTrack } from '../../src/changes/migrations.js';
import { RETIRE_QUERIES } from '../../src/changes/retire.js';
import { MetricsChanges } from '../../src/changes/metrics-changes.js';
import { mergeChanges } from '../../src/changes/pending-sync.js';
import { EvidenceSource } from '../../src/stage-a/packs.js';
import { migrateExpand } from '../../src/kernel/store/migrate.js';
import { storeTrack } from '../../src/kernel/store/migrations.js';
import { topologyTrack } from '../../src/topology/migrations.js';
import { TopologyStore } from '../../src/topology/store.js';
import { newTestDb, type TestDb } from '../support/db.js';

/**
 * server 从指标推导的退役与已合并、尚未同步的提交（ADR 0161），真实 Prometheus 与 PostgreSQL：
 * - store-master 30 分钟前删除，它的 Pod 是抓取 job store 的唯一目标；管理应用 store 的上层应用 platform；
 *   35 分钟前合并的提交触及 platform，是退役的计划依据。worker 20 分钟前缩到 0 并保持；gateway 一直在；
 * - 应用 metrics 50 分钟前之后一直 OutOfSync；45 分钟前与 2 小时前的提交触及它，只有前者在最后一次 Synced 之后；
 * - 事件引擎的输入：抓取 job 消失的告警归到退役变更，根因是管理应用；漂移告警所在的事件列出未同步的提交。
 */
const C = 'east';
const MIN = 60_000;
const NOW = Math.floor(Date.now() / MIN) * MIN;
const T0 = NOW - 180 * MIN;
const APP = 'Application.argoproj.io:argocd/store';
const PARENT = 'Application.argoproj.io:argocd/platform';
const METRICS = 'Application.argoproj.io:argocd/metrics';
const STS = 'StatefulSet:shop-data/store-master';
const POD = 'Pod:shop-data/store-master-0';

let db: TestDb;
let prom: TsdbInstance;
let source: EvidenceSource;

/** [from, to] 内每分钟一个值为 v 的样本 */
const during = (labels: Record<string, string>, from: number, to: number, v = 1): FixtureMetricSeries => ({
  labels,
  points: Array.from({ length: (NOW - T0) / MIN + 1 }, (_, i) => T0 + i * MIN)
    .filter((t) => t >= from && t <= to)
    .map((t) => ({ t, v })),
});

const node = (key: string): TopologyNode => {
  const kind = key.slice(0, key.indexOf(':'));
  const rest = key.slice(key.indexOf(':') + 1);
  const [ns, name] = rest.split('/') as [string, string];
  return { key, kind, namespace: ns, name, uid: null, labels: {}, component_type: null, hub: false };
};
const edge = (from: string, to: string, relation: string): TopologyEdge =>
  ({ from, to, relation, confidence: 1, provenance: 'structural', scope: 'service', evidence: 'test' }) as TopologyEdge;

const commit = (sha: string, at: number, targets: string[]): ChangeEvent => ({
  change_id: `ops:${sha}`,
  source: 'ops',
  kind: 'config',
  refs: [sha],
  revision: sha,
  actor: null,
  time: new Date(at).toISOString(),
  link: `https://example.com/ops/commit/${sha}`,
  targets,
  summary: `commit ${sha}`,
});

beforeAll(async () => {
  prom = await startPrometheus([
    during(
      { __name__: 'kube_statefulset_replicas', namespace: 'shop-data', statefulset: 'store-master' },
      T0,
      NOW - 30 * MIN,
      3,
    ),
    during({ __name__: 'kube_statefulset_replicas', namespace: 'shop', statefulset: 'gateway' }, T0, NOW, 4),
    during(
      { __name__: 'kube_deployment_spec_replicas', namespace: 'shop', deployment: 'worker' },
      T0,
      NOW - 21 * MIN,
      2,
    ),
    during(
      { __name__: 'kube_deployment_spec_replicas', namespace: 'shop', deployment: 'worker' },
      NOW - 20 * MIN,
      NOW,
      0,
    ),
    during({ __name__: 'up', job: 'store', namespace: 'shop-data', pod: 'store-master-0' }, T0, NOW - 30 * MIN),
    during({ __name__: 'up', job: 'gateway', namespace: 'shop', pod: 'gateway-0' }, T0, NOW),
    during(
      { __name__: 'argocd_app_info', namespace: 'argocd', name: 'metrics', sync_status: 'Synced' },
      T0,
      NOW - 50 * MIN,
    ),
    during(
      { __name__: 'argocd_app_info', namespace: 'argocd', name: 'metrics', sync_status: 'OutOfSync' },
      NOW - 49 * MIN,
      NOW,
    ),
    during({ __name__: 'argocd_app_info', namespace: 'argocd', name: 'fine', sync_status: 'Synced' }, T0, NOW),
  ]);
  source = await EvidenceSource.create({
    id: 'prometheus',
    url: prom.url,
    dialect: 'promql',
    bearerTokenFile: null,
    timeoutMs: 30_000,
  });
  db = await newTestDb();
  await migrateExpand(db.server, 'server', [storeTrack, topologyTrack, changesTrack]);
  const at = new Date(T0);
  await new TopologyStore(db.server).apply(C, [
    { op: 'node_upsert', at, source: 'informer', node: node(STS) },
    { op: 'node_upsert', at, source: 'informer', node: node(POD) },
    { op: 'node_upsert', at, source: 'informer', node: node(APP) },
    { op: 'edge_upsert', at, source: 'informer', edge: edge(POD, STS, 'owned_by') },
    { op: 'edge_upsert', at, source: 'informer', edge: edge(STS, APP, 'managed_by') },
    { op: 'edge_upsert', at, source: 'informer', edge: edge(APP, PARENT, 'managed_by') },
  ]);
  for (const c of [
    commit('plan000', NOW - 35 * MIN, [PARENT]),
    commit('synced0', NOW - 120 * MIN, [METRICS]),
    commit('pending', NOW - 45 * MIN, [METRICS, APP]),
  ]) {
    await db.server.query(
      'INSERT INTO server.change_events (change_id, cluster_id, source, time, targets, body) VALUES ($1, $2, $3, $4, $5, $6)',
      [c.change_id, C, c.source, c.time, c.targets, JSON.stringify(c)],
    );
  }
}, 180_000);

afterAll(async () => {
  await prom?.stop();
  await db?.close();
});

class CountedSource extends LiveDataSource {
  readonly expressions: string[] = [];
  get reads() {
    return this.expressions.length;
  }
  override queryRange(req: Parameters<LiveDataSource['queryRange']>[0]) {
    this.expressions.push(req.expr);
    return super.queryRange(req);
  }
}

const changes = (live?: CountedSource) =>
  new MetricsChanges({
    pool: db.server,
    topology: new TopologyStore(db.server),
    clusterId: C,
    dataSource: async (at) => live ?? source.dataSource(at),
    retirements: true,
    pendingSync: { enabled: true, lookbackMs: 72 * 3600_000 },
    groupWithinMs: 2 * MIN,
  });

it('同一计划只合并在途的相同指标请求，独立返回结果并保留查询边界', async () => {
  const live = new CountedSource({ metrics: await source.metrics(NOW) });
  const plan = () => sharePendingMetrics(live, AbortSignal.timeout(10_000));
  const ds = plan();
  const window = { from: new Date(NOW - 60 * MIN).toISOString(), to: new Date(NOW).toISOString() };
  const req = {
    expr: 'up',
    dialect: 'promql' as const,
    window,
    clock_window: { ...window, from: new Date(T0).toISOString() },
    step_seconds: 60,
    timeout_ms: 5000,
    max_series: 200,
  };
  const [first, second, limited] = await Promise.all([
    ds.queryRange(req),
    ds.queryRange({ ...req }),
    ds.queryRange({ ...req, max_series: 1 }),
    plan().queryRange(req),
  ]);
  expect(live.reads).toBe(3);
  expect(first.series.length).toBeGreaterThan(1);
  expect(second).toEqual(first);
  expect(second.series[0]!.values).not.toBe(first.series[0]!.values);
  expect(limited.truncated).toBe(true);
  await ds.queryRange(req);
  expect(live.reads).toBe(4);
  const abort = new AbortController();
  const short = sharePendingMetrics(live, abort.signal);
  const invalid = { ...req, clock_window: { from: window.to, to: window.to } };
  const both = [short.queryRange(invalid), short.queryRange(invalid)];
  abort.abort();
  expect((await Promise.allSettled(both)).map((x) => x.status)).toEqual(['rejected', 'rejected']);
  expect(live.reads).toBe(5);
  await expect(ds.queryRange(invalid)).rejects.toThrow();
  expect(live.reads).toBe(6);
});

describe('server 从指标推导的变更（ADR 0161）', () => {
  it('没有退役时只读副本数，空结果可缓存，窗口变化后仍能关联抓取目标', async () => {
    const live = new CountedSource({ metrics: await source.metrics(NOW) });
    const reader = changes(live);
    const start = new Date(NOW - 120 * MIN);
    const early = new Date(NOW - 60 * MIN);
    expect(await reader.retirements(start, early)).toEqual([]);
    expect(await reader.retirements(start, early)).toEqual([]);
    expect(live.expressions).toHaveLength(3);
    expect(live.expressions).not.toContain(RETIRE_QUERIES.targets);
    const out = await reader.retirements(start, new Date(NOW));
    expect(out.find((x) => x.targets.includes(STS))?.scrape_jobs).toEqual(['store']);
    expect(live.expressions.filter((q) => q === RETIRE_QUERIES.targets)).toHaveLength(1);
  });

  it('删除与缩到 0 的工作负载是退役：带上失去目标的抓取 job、管理应用与计划依据', async () => {
    const out = await changes().retirements(new Date(NOW - 120 * MIN), new Date(NOW));
    const store = out.find((c) => c.targets.includes(STS))!;
    expect(store).toMatchObject({
      source: 'kubernetes',
      kind: 'retire',
      refs: [APP],
      targets: [APP, STS],
      scrape_jobs: ['store'],
      planned_by: [expect.objectContaining({ change_id: 'ops:plan000', revision: 'plan000' })],
    });
    // Prometheus 的回填数据没有过期标记，序列在最后一个样本之后还会按默认回看（5 分钟）出现
    const t = Date.parse(store.time);
    expect(t).toBeGreaterThan(NOW - 30 * MIN);
    expect(t).toBeLessThanOrEqual(NOW - 23 * MIN);
    const worker = out.find((c) => c.targets.includes('Deployment:shop/worker'))!;
    expect(worker).toMatchObject({ refs: [], time: new Date(NOW - 20 * MIN).toISOString() });
    expect(worker.scrape_jobs).toBeUndefined();
    expect(out.some((c) => c.targets.includes('StatefulSet:shop/gateway'))).toBe(false);
  });

  it('OutOfSync 的应用：最后一次 Synced 之后合并的提交标上 pending_sync', async () => {
    const out = await changes().pendingSync(new Date(NOW));
    expect(out.map((c) => c.change_id)).toEqual(['ops:pending']);
    expect(out[0]!.pending_sync).toHaveLength(1);
    const p = out[0]!.pending_sync![0]!;
    expect(p.application).toBe(METRICS);
    // 回填数据没有过期标记：Synced 序列在最后一个样本之后按默认回看还会出现最多 5 分钟
    const since = Date.parse(p.out_of_sync_since!);
    expect(since).toBeGreaterThanOrEqual(NOW - 49 * MIN);
    expect(since).toBeLessThanOrEqual(NOW - 44 * MIN);
  });

  it('事件引擎的输入：抓取 job 消失的告警归到退役变更，漂移告警所在的事件列出未同步的提交', async () => {
    const mc = changes();
    const input = mergeChanges(
      [...(await mc.retirements(new Date(NOW - 120 * MIN), new Date(NOW)))],
      await mc.pendingSync(new Date(NOW)),
    );
    const alert = (alertname: string, start: number, component: string, labels: Record<string, string>): Alert => ({
      alert_id: `${alertname}@${start / 1000}`,
      cluster_id: C,
      source: 'reconcile',
      fingerprint: alertname.padEnd(16, '0').slice(0, 16),
      alertname,
      labels: { alertname, ...labels },
      annotations: {},
      severity: 'warning',
      status: 'firing',
      suppressed: 'none',
      starts_at: new Date(start).toISOString(),
      ends_at: null,
      generator_url: null,
      classification: {
        role: alertname === 'ScrapeJobVanished' ? 'meta' : 'cause',
        source: 'label',
        confidence: 1,
        catalog_entry: null,
        chronic: false,
      },
      entity: null,
      entity_resolution: 'labels',
      component,
      received_at: new Date(start).toISOString(),
    });
    const graph = new TopologyGraph([node(STS), node(METRICS)], [], 1);
    const inc = computeIncidents({
      alerts: [
        alert('ScrapeJobVanished', NOW - 15 * MIN, 'Job:store', { job: 'store' }),
        alert('AppDrift', NOW - 5 * MIN, METRICS, { name: 'metrics' }),
      ],
      changes: input,
      graph,
      params: DEFAULT_RCA_PARAMS,
      now: NOW,
    });
    const scrape = inc.find((x) => x.group.alerts.some((a) => a.alert.alertname === 'ScrapeJobVanished'))!;
    expect(scrape.ranking.root.component).toBe(APP);
    expect(scrape.group.changes.map((c) => c.kind)).toEqual(['retire']);
    const drift = inc.find((x) => x.group.alerts.some((a) => a.alert.alertname === 'AppDrift'))!;
    expect(drift.ranking.root.component).toBe(METRICS);
    expect([...drift.group.changes, ...drift.group.pendingChanges].map((c) => c.change_id)).toEqual(['ops:pending']);
  });
});
