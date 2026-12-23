import type { Incident } from '@srenautix/contract';
import { AlertCatalog, DEFAULT_RCA_PARAMS, labelsFingerprint } from '@srenautix/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ObjectHealth } from '../../src/detectors/health.js';
import { DEFAULT_EQUIVALENTS, DetectorService, type DetectorSettings } from '../../src/detectors/service.js';
import { IncidentEngine } from '../../src/incident/engine.js';
import { IncidentPipeline } from '../../src/incident/pipeline.js';
import type { RawAlert } from '../../src/ingest/normalize.js';
import { IngestService } from '../../src/ingest/service.js';
import { ServerMetrics } from '../../src/kernel/metrics.js';
import { serverTracks } from '../../src/roles/server-schema.js';
import { Scheduler } from '../../src/scheduler/admission.js';
import type { StageAService } from '../../src/stage-a/service.js';
import { migrateExpand } from '../../src/kernel/store/migrate.js';
import { TopologyStore } from '../../src/topology/store.js';
import { newTestDb, type TestDb } from '../support/db.js';

// 事件引擎经真实 PG（ADR 0132）：
// - CCHP 7c23d70 的时序：检测器事件 resolved → 超出回看窗口 → 检测器以原来的开始时间重新触发 → 重算重开原事件，
//   不撞 (cluster_id, label) 唯一约束；
// - 一组事件写入失败只回滚这一组，其余照常写入；
// - 重开的事件与新事件一样进入阶段 B 队列，受每事件上限约束（ADR 0135）；
// - 同一系列在重开窗口内复发时重开原事件，HPA 告警归到它伸缩的 Deployment（ADR 0184）。

let db: TestDb;
let topology: TopologyStore;
let detectors: DetectorService;
let engine: IncidentEngine;
const metrics = new ServerMetrics('server', false);
const CCHP = 'cchp';
const WEST = 'west';
const DAY = 24 * 3600_000;

const settings: DetectorSettings = {
  namespaces: ['*'],
  excludeNamespaces: [],
  thresholdsMs: { pdb_blocking: 10 * 60_000 },
  severity: 'warning',
  equivalentAlerts: DEFAULT_EQUIVALENTS,
};

const pdb = (ns: string, name: string, since: number): ObjectHealth => ({
  key: `PodDisruptionBudget:${ns}/${name}`,
  kind: 'PodDisruptionBudget',
  namespace: ns,
  name,
  uid: `uid-${ns}-${name}`,
  state: 'pdb_blocking',
  since: new Date(since).toISOString(),
  reason: 'DisruptionsNotAllowed',
  message: '',
  owner: null,
});

const pdbNode = (ns: string, name: string) => ({
  op: 'node_upsert',
  at: new Date(Date.now() - 30 * DAY),
  source: 'informer',
  node: {
    key: `PodDisruptionBudget:${ns}/${name}`,
    kind: 'PodDisruptionBudget',
    namespace: ns,
    name,
    uid: `uid-${ns}-${name}`,
    labels: {},
    component_type: null,
    hub: false,
  },
});

const rows = async (clusterId: string) =>
  (
    await db.server.query<{ incident_id: string; label: string; state: string; version: number }>(
      'SELECT incident_id, label, state, version FROM server.incidents WHERE cluster_id = $1 ORDER BY label',
      [clusterId],
    )
  ).rows;

const persistErrors = async (clusterId: string) =>
  (await metrics.incidentPersistErrors.get()).values.find((v) => v.labels.cluster_id === clusterId)?.value ?? 0;

beforeAll(async () => {
  db = await newTestDb();
  await migrateExpand(db.server, 'server', serverTracks);
  topology = new TopologyStore(db.server);
  const ingest = new IngestService(
    db.server,
    [],
    { clusterId: CCHP, selfLabel: 'srenautix_self', watchdogAlertname: 'Watchdog' },
    { catalog: new AlertCatalog([]), nodes: topology, ksm: null, ruleExpr: () => undefined, chronic: () => false },
    metrics,
    () => {
      throw new Error('测试中状态库一直可用');
    },
  );
  detectors = new DetectorService(
    db.server,
    settings,
    async (cl, alerts) => {
      await ingest.write(cl, 'detector', 'detector', alerts, { detector: alerts.length });
    },
    metrics,
  );
  engine = new IncidentEngine({
    pool: db.server,
    topology,
    params: () => DEFAULT_RCA_PARAMS,
    changes: async () => [],
    probes: async () => [],
    stale: { markStale: async () => 0 },
    metrics,
    suppressedAlerts: async () => new Map<string, string>(),
  });
}, 120_000);

afterAll(async () => {
  await db?.close();
});

describe('事件引擎', () => {
  it('CCHP 时序：resolved 事件超出回看窗口后，检测器以原来的开始时间重新触发，重算重开原事件而不是撞唯一约束', async () => {
    const names = ['cchp-postgres-primary', 'cchp-postgres-replica', 'cchp-dragonfly'];
    await topology.apply(CCHP, names.map((n) => pdbNode('cchp-data', n)) as Parameters<TopologyStore['apply']>[1]);
    // 发现从 11 天前开始（CCHP 上 starts_at 是 2026-10-11）
    const since = Date.now() - 11 * DAY;
    const findings = names.map((n) => pdb('cchp-data', n, since));
    await detectors.report(CCHP, findings, true, new Date());
    expect((await detectors.scan(Date.now()))[CCHP]?.firing).toHaveLength(names.length);
    const created = await engine.recompute(CCHP);
    expect(created.changes.map((c) => c.type)).toEqual(names.map(() => 'incident.created'));
    const before = await rows(CCHP);
    expect(before.map((r) => [r.label.split(':').slice(0, 2).join(':'), r.state, r.version])).toEqual(
      [...names].sort().map((n) => [`PodDisruptionBudget:cchp-data/${n}`, 'firing', 1]),
    );

    // 旧 server Pod 把检测器告警标成 resolved（CCHP 上是 15:18:39），下一轮重算事件随之 resolved
    await db.server.query(
      "UPDATE server.alert_state SET status = 'resolved', ends_at = now() WHERE cluster_id = $1 AND source = 'detector'",
      [CCHP],
    );
    const resolved = await engine.recompute(CCHP);
    expect(resolved.changes.map((c) => c.type)).toEqual(names.map(() => 'incident.resolved'));
    expect((await rows(CCHP)).map((r) => r.state)).toEqual(names.map(() => 'resolved'));

    // 七个小时过去（数据库的 now() 拨不动，把结束时间往前挪）：告警与事件都在 30 分钟的回看窗口之外
    await db.server.query(
      "UPDATE server.alert_state SET ends_at = ends_at - interval '7 hours' WHERE cluster_id = $1",
      [CCHP],
    );
    await db.server.query(
      `UPDATE server.incidents SET ended_at = ended_at - interval '7 hours',
         body = jsonb_set(body, '{ended_at}', to_jsonb(to_char((ended_at - interval '7 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
       WHERE cluster_id = $1`,
      [CCHP],
    );
    expect((await engine.recompute(CCHP)).changes).toEqual([]);

    // 发现表里它们仍是活跃的：检测器以同一个告警（指纹与开始时间不变）重新触发（ADR 0128）
    expect((await detectors.scan(Date.now()))[CCHP]?.refired).toHaveLength(names.length);
    const reopened = await engine.recompute(CCHP);
    expect(reopened.changes.map((c) => c.type)).toEqual(names.map(() => 'incident.updated'));
    // incident_id 与标签不变，状态回到 firing，版本加一；没有新建事件
    const after = await rows(CCHP);
    expect(after).toEqual(before.map((r) => ({ ...r, state: 'firing', version: 2 })));
    expect(reopened.toReport.map((i) => i.incident_id).sort()).toEqual(before.map((r) => r.incident_id).sort());
    expect([...reopened.reopened].sort()).toEqual(before.map((r) => r.incident_id).sort());
    const versions = await db.server.query<{ version: number; reason: string }>(
      'SELECT version, reason FROM server.incident_versions WHERE incident_id = ANY($1::uuid[]) ORDER BY incident_id, version',
      [before.map((r) => r.incident_id)],
    );
    expect(versions.rows).toEqual(
      names.flatMap(() => [
        { version: 1, reason: 'created' },
        { version: 2, reason: 'reopened' },
      ]),
    );
    const body = await db.server.query<{ body: Incident }>('SELECT body FROM server.incidents WHERE incident_id = $1', [
      before[0]!.incident_id,
    ]);
    expect(body.rows[0]!.body).toMatchObject({ state: 'firing', ended_at: null, incident_version: 2 });
    expect(await persistErrors(CCHP)).toBe(0);
    // 再算一次：仍是这三个事件，版本不再变化
    expect((await engine.recompute(CCHP)).toReport).toEqual([]);
    expect(await rows(CCHP)).toEqual(after);
  });

  it('一组事件写入失败：这一组回滚、记指标，其余事件照常更新；故障消失后下一轮补上', async () => {
    await topology.apply(WEST, [pdbNode('shop-a', 'api'), pdbNode('shop-b', 'web')] as Parameters<
      TopologyStore['apply']
    >[1]);
    const since = Date.now() - 2 * 3600_000;
    await detectors.report(WEST, [pdb('shop-a', 'api', since), pdb('shop-b', 'web', since)], true, new Date());
    expect((await detectors.scan(Date.now()))[WEST]?.firing).toHaveLength(2);
    await engine.recompute(WEST);
    const before = await rows(WEST);
    expect(before.map((r) => [r.label.split(':').slice(0, 2).join(':'), r.state])).toEqual([
      ['PodDisruptionBudget:shop-a/api', 'firing'],
      ['PodDisruptionBudget:shop-b/web', 'firing'],
    ]);
    const [a, b] = before as [(typeof before)[0], (typeof before)[0]];

    // shop-a 的事件写入时出错（以触发器注入）
    await db.admin.query(`CREATE FUNCTION public.fail_incident_write() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF NEW.cluster_id = '${WEST}' AND NEW.label LIKE 'PodDisruptionBudget:shop-a/%' THEN
          RAISE EXCEPTION 'injected failure for %', NEW.label;
        END IF;
        RETURN NEW;
      END $$`);
    await db.admin.query(
      'CREATE TRIGGER fail_incident_write BEFORE INSERT OR UPDATE ON server.incidents FOR EACH ROW EXECUTE FUNCTION public.fail_incident_write()',
    );
    const outbox = async () =>
      (
        await db.server.query<{ type: string; incident_id: string }>(
          "SELECT type, payload->>'incident_id' AS incident_id FROM server.outbox WHERE cluster_id = $1 ORDER BY seq",
          [WEST],
        )
      ).rows;
    const outboxBefore = (await outbox()).length;
    try {
      // 两个对象都恢复了
      await detectors.report(WEST, [], true, new Date());
      expect((await detectors.scan(Date.now()))[WEST]?.resolved).toHaveLength(2);
      const r = await engine.recompute(WEST);
      expect(r.changes.map((c) => [c.type, 'incident' in c ? c.incident.incident_id : null])).toEqual([
        ['incident.resolved', b.incident_id],
      ]);
      expect((await rows(WEST)).map((x) => [x.incident_id, x.state])).toEqual([
        [a.incident_id, 'firing'],
        [b.incident_id, 'resolved'],
      ]);
      expect((await outbox()).slice(outboxBefore)).toEqual([{ type: 'incident.resolved', incident_id: b.incident_id }]);
      expect(r.state.incidents.find((i) => i.incident_id === a.incident_id)?.state).toBe('firing');
      expect(await persistErrors(WEST)).toBe(1);
    } finally {
      await db.admin.query('DROP TRIGGER fail_incident_write ON server.incidents');
      await db.admin.query('DROP FUNCTION public.fail_incident_write()');
    }
    const healed = await engine.recompute(WEST);
    expect(
      healed.changes
        .filter((c) => c.type === 'incident.resolved')
        .map((c) => 'incident' in c && c.incident.incident_id),
    ).toEqual([a.incident_id]);
    expect((await rows(WEST)).map((x) => x.state)).toEqual(['resolved', 'resolved']);
    expect(await persistErrors(WEST)).toBe(1);
  });

  it('事件没有变化时重算不发 incident.updated：outbox 不写，updated_at 不变（jsonb 读回的键顺序不同，Zzhihon/SreNautix#8）', async () => {
    const NORTH = 'north';
    await topology.apply(NORTH, [pdbNode('ops', 'etcd'), pdbNode('ops', 'vault')] as Parameters<
      TopologyStore['apply']
    >[1]);
    const since = Date.now() - 3600_000;
    await detectors.report(NORTH, [pdb('ops', 'etcd', since), pdb('ops', 'vault', since)], true, new Date());
    expect((await detectors.scan(Date.now()))[NORTH]?.firing).toHaveLength(2);
    expect((await engine.recompute(NORTH)).changes.map((c) => c.type)).toEqual([
      'incident.created',
      'incident.created',
    ]);
    const snapshot = async () => ({
      outbox: (
        await db.server.query<{ n: number }>('SELECT count(*)::int AS n FROM server.outbox WHERE cluster_id = $1', [
          NORTH,
        ])
      ).rows[0]!.n,
      incidents: (
        await db.server.query<{ incident_id: string; version: number; updated_at: Date }>(
          'SELECT incident_id, version, updated_at FROM server.incidents WHERE cluster_id = $1 ORDER BY incident_id',
          [NORTH],
        )
      ).rows,
    });
    const before = await snapshot();
    for (let i = 0; i < 3; i++) {
      const r = await engine.recompute(NORTH);
      expect(r.changes).toEqual([]);
      expect(r.toReport).toEqual([]);
    }
    expect(await snapshot()).toEqual(before);
  });

  it('srenautix_incident_persist_errors_total 在流水线启动时按集群初始化为 0（Zzhihon/SreNautix#8）', async () => {
    const fresh = new ServerMetrics('server', false);
    const exported = async () => (await fresh.registry.metrics()).split('\n');
    expect((await exported()).filter((l) => l.startsWith('srenautix_incident_persist_errors_total{'))).toEqual([]);
    new IncidentPipeline('south', engine, {} as StageAService, {} as Scheduler, db.server, fresh, {
      changed: () => undefined,
      degraded: () => undefined,
      recovered: () => undefined,
    });
    expect(await exported()).toContain('srenautix_incident_persist_errors_total{cluster_id="south"} 0');
  });

  it('重开的事件与新事件一样进入阶段 B 队列（reason reopened），每事件上限照常生效', async () => {
    const EAST = 'east';
    const names = ['pg-primary', 'pg-replica', 'dragonfly'];
    await topology.apply(EAST, names.map((n) => pdbNode('data', n)) as Parameters<TopologyStore['apply']>[1]);
    const scheduler = new Scheduler(
      db.server,
      {
        slots: 4,
        criticalReserved: 1,
        maxRunsPerIncident: 3,
        runWindowMs: 6 * 3600_000,
        stageTimeoutMs: 120_000,
        stormActiveAlerts: 200,
        stormNewIncidents: 20,
        stormWindowMs: 5 * 60_000,
        stormTopRoots: 3,
        maxRecoveries: 2,
      },
      metrics,
    );
    // 阶段 A 不是这里要测的：证据指纹不变
    const stageA = { run: async () => ({ fingerprintChanged: false }) } as unknown as StageAService;
    const pipeline = new IncidentPipeline(EAST, engine, stageA, scheduler, db.server, metrics, {
      changed: () => undefined,
      degraded: () => undefined,
      recovered: () => undefined,
    });
    const queue = async () =>
      (
        await db.server.query<{
          label: string;
          version: number;
          reason: string;
          state: string;
          is_new: boolean;
          skip_reason: string | null;
        }>(
          `SELECT i.label, q.incident_version AS version, q.reason, q.state, q.is_new, q.skip_reason
             FROM server.research_queue q JOIN server.incidents i USING (incident_id)
            WHERE i.cluster_id = $1 ORDER BY i.label, q.enqueued_at, q.reason`,
          [EAST],
        )
      ).rows.map((r) => ({ ...r, label: r.label.split(':').slice(0, 2).join(':') }));

    await detectors.report(
      EAST,
      names.map((n) => pdb('data', n, Date.now() - 2 * DAY)),
      true,
      new Date(),
    );
    expect((await detectors.scan(Date.now()))[EAST]?.firing).toHaveLength(names.length);
    await pipeline.kick();
    const sorted = [...names].sort();
    expect(await queue()).toEqual(
      sorted.map((n) => ({
        label: `PodDisruptionBudget:data/${n}`,
        version: 1,
        reason: 'new_incident',
        state: 'queued',
        is_new: true,
        skip_reason: null,
      })),
    );
    const ids = await rows(EAST);

    // dragonfly 的事件在 6 小时内已经研判过 3 次（含刚才这次）：重开时到达每事件上限
    const capped = ids.find((r) => r.label.startsWith('PodDisruptionBudget:data/dragonfly:'))!;
    await db.server.query(
      "UPDATE server.research_queue SET state = 'done', finished_at = now() WHERE incident_id = $1",
      [capped.incident_id],
    );
    for (const reason of ['manual', 'feedback']) {
      await db.server.query(
        `INSERT INTO server.research_queue (run_id, incident_id, incident_version, reason, severity, is_new, state, finished_at)
         VALUES (gen_random_uuid(), $1, 1, $2, 'warning', false, 'done', now())`,
        [capped.incident_id, reason],
      );
    }

    // 告警 resolved，事件随之 resolved；超出回看窗口后检测器以原来的告警重新触发，事件重开（ADR 0132）
    await db.server.query(
      "UPDATE server.alert_state SET status = 'resolved', ends_at = now() WHERE cluster_id = $1 AND source = 'detector'",
      [EAST],
    );
    await pipeline.kick();
    expect((await rows(EAST)).map((r) => r.state)).toEqual(names.map(() => 'resolved'));
    await db.server.query(
      "UPDATE server.alert_state SET ends_at = ends_at - interval '7 hours' WHERE cluster_id = $1",
      [EAST],
    );
    await db.server.query(
      `UPDATE server.incidents SET ended_at = ended_at - interval '7 hours',
         body = jsonb_set(body, '{ended_at}', to_jsonb(to_char((ended_at - interval '7 hours') AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
       WHERE cluster_id = $1`,
      [EAST],
    );
    expect((await detectors.scan(Date.now()))[EAST]?.refired).toHaveLength(names.length);
    await pipeline.kick();
    expect((await rows(EAST)).map((r) => [r.state, r.version])).toEqual(names.map(() => ['firing', 2]));

    const q = await queue();
    // 重开的版本以 reopened 入队，排队中的旧触发被取代，优先级与新事件相同（is_new）
    const row = (label: string, version: number, reason: string, state: string, skip: string | null = null) => ({
      label,
      version,
      reason,
      state,
      is_new: true,
      skip_reason: skip,
    });
    for (const n of ['pg-primary', 'pg-replica']) {
      const label = `PodDisruptionBudget:data/${n}`;
      expect(q.filter((r) => r.label === label)).toEqual([
        row(label, 1, 'new_incident', 'superseded'),
        row(label, 2, 'reopened', 'queued'),
      ]);
    }
    // 到达上限的事件只出阶段 A：记为 skipped（capped），不入队
    const dragonfly = 'PodDisruptionBudget:data/dragonfly';
    expect(q.filter((r) => r.label === dragonfly && r.version === 2)).toEqual([
      row(dragonfly, 2, 'reopened', 'skipped', 'capped'),
    ]);
    const queued = await db.server.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM server.outbox WHERE cluster_id = $1 AND type = 'research.queued' AND payload->>'reason' = 'reopened'",
      [EAST],
    );
    expect(queued.rows[0]!.n).toBe(2);
  });

  it('同一系列复发（ADR 0184）：HPA 到顶 firing/resolved 10 次、实体交替 → 1 个事件 10 个版本；窗口外复发与不同组件是新事件', async () => {
    const SHOP = 'shop-hpa';
    const at = new Date(Date.now() - 30 * DAY);
    const node = (kind: string, name: string) => ({
      op: 'node_upsert' as const,
      at,
      source: 'informer' as const,
      node: {
        key: `${kind}:shop/${name}`,
        kind,
        namespace: 'shop',
        name,
        uid: `uid-${kind}-${name}`,
        labels: {},
        component_type: null,
        hub: false,
      },
    });
    const scales = (name: string) => ({
      op: 'edge_upsert' as const,
      at,
      source: 'informer' as const,
      edge: {
        from: `HorizontalPodAutoscaler:shop/${name}`,
        to: `Deployment:shop/${name}`,
        relation: 'scales',
        provenance: 'structural' as const,
        confidence: 1,
        scope: 'service' as const,
        evidence: `spec.scaleTargetRef Deployment/${name}`,
      },
    });
    await topology.apply(SHOP, [
      ...['api', 'web'].flatMap((n) => [node('Deployment', n), node('HorizontalPodAutoscaler', n)]),
      scales('api'),
      scales('web'),
    ]);
    const ingest = new IngestService(
      db.server,
      [],
      { clusterId: SHOP, selfLabel: 'srenautix_self', watchdogAlertname: 'Watchdog' },
      {
        catalog: new AlertCatalog([
          {
            pack: 'test',
            entries: [
              {
                id: 'kube-hpa-maxed-out',
                alertname: 'KubeHpaMaxedOut',
                role: 'symptom',
                entity: { kind: 'HorizontalPodAutoscaler', name_labels: ['horizontalpodautoscaler'] },
              },
            ],
          },
        ]),
        nodes: topology,
        ksm: null,
        ruleExpr: () => undefined,
        chronic: () => false,
      },
      metrics,
      () => {
        throw new Error('测试中状态库一直可用');
      },
    );
    const reopening = new IncidentEngine({
      pool: db.server,
      topology,
      params: () => DEFAULT_RCA_PARAMS,
      changes: async () => [],
      probes: async () => [],
      stale: { markStale: async () => 0 },
      metrics,
      suppressedAlerts: async () => new Map<string, string>(),
      reopen: { windowMs: 7 * DAY },
    });
    // via 为 deployment 时告警自带实体标签，指向被伸缩的 Deployment；为 hpa 时实体按目录条目取 HPA
    const raw = (name: string, via: 'hpa' | 'deployment', startsAt: Date, endsAt: Date | null): RawAlert => {
      const labels: Record<string, string> = {
        alertname: 'KubeHpaMaxedOut',
        namespace: 'shop',
        horizontalpodautoscaler: name,
        severity: 'warning',
        ...(via === 'deployment' ? { entity_kind: 'Deployment', entity: name } : {}),
      };
      return {
        source: 'alertmanager',
        labels,
        annotations: {},
        severity: 'warning',
        status: endsAt ? 'resolved' : 'firing',
        suppressed: 'none',
        startsAt,
        endsAt,
        generatorUrl: null,
        fingerprint: labelsFingerprint(labels),
        alertname: 'KubeHpaMaxedOut',
        alertmanagerSeenAt: null,
      };
    };
    // 告警与事件的时间整体往前挪（数据库的 now() 拨不动）：上一次发生落到回看窗口之外
    const shift = async (hours: number) => {
      await db.server.query(
        `UPDATE server.alert_state SET starts_at = starts_at - make_interval(hours => $2),
           ends_at = ends_at - make_interval(hours => $2) WHERE cluster_id = $1`,
        [SHOP, hours],
      );
      await db.server.query(
        `UPDATE server.incidents SET ended_at = ended_at - make_interval(hours => $2),
           body = jsonb_set(body, '{ended_at}', to_jsonb(to_char((ended_at - make_interval(hours => $2)) AT TIME ZONE 'UTC',
             'YYYY-MM-DD"T"HH24:MI:SS"Z"')))
         WHERE cluster_id = $1 AND ended_at IS NOT NULL`,
        [SHOP, hours],
      );
    };
    // 每次的开始时间相差 11 分钟，落在不同的 10 分钟桶里：稳定标签各不相同，只能按系列认领
    const occur = async (name: string, via: 'hpa' | 'deployment', k: number) => {
      const start = new Date(Date.now() - 31 * 60_000 - k * 11 * 60_000);
      await ingest.write(SHOP, 'am', 'alertmanager', [raw(name, via, start, null)], {});
      const fired = await reopening.recompute(SHOP);
      await ingest.write(SHOP, 'am', 'alertmanager', [raw(name, via, start, new Date())], {});
      const resolved = await reopening.recompute(SHOP);
      return { fired, resolved };
    };
    const incidents = async () =>
      (
        await db.server.query<{ incident_id: string; state: string; version: number; series_key: string | null }>(
          'SELECT incident_id, state, version, series_key FROM server.incidents WHERE cluster_id = $1 ORDER BY created_at',
          [SHOP],
        )
      ).rows;

    for (let k = 0; k < 10; k++) {
      const o = await occur('api', k % 2 === 0 ? 'hpa' : 'deployment', k);
      expect(o.fired.changes.map((c) => c.type)).toEqual([k === 0 ? 'incident.created' : 'incident.updated']);
      expect(o.resolved.changes.map((c) => c.type)).toEqual(['incident.resolved']);
      if (k > 0) {
        expect([...o.fired.reopened]).toEqual([o.fired.toReport[0]!.incident_id]);
      }
      await shift(7);
    }
    const one = await incidents();
    expect(one).toEqual([
      expect.objectContaining({ state: 'resolved', version: 10, series_key: 'Deployment:shop/api|KubeHpaMaxedOut' }),
    ]);
    const versions = await db.server.query<{ version: number; reason: string }>(
      'SELECT version, reason FROM server.incident_versions WHERE incident_id = $1 ORDER BY version',
      [one[0]!.incident_id],
    );
    expect(versions.rows).toEqual([
      { version: 1, reason: 'created' },
      ...Array.from({ length: 9 }, (_, k) => ({ version: k + 2, reason: 'reopened' })),
    ]);
    const body = (
      await db.server.query<{ body: Incident }>('SELECT body FROM server.incidents WHERE incident_id = $1', [
        one[0]!.incident_id,
      ])
    ).rows[0]!.body;
    expect(body.root.component).toBe('Deployment:shop/api');
    expect(body.members).toHaveLength(10);
    const projection = await db.server.query(
      `SELECT alert_id, joined_version, left_version FROM server.incident_members
       WHERE incident_id = $1 ORDER BY joined_version`,
      [body.incident_id],
    );
    expect(projection.rows).toEqual(
      body.members
        .map(({ alert_id, joined_version, left_version }) => ({ alert_id, joined_version, left_version }))
        .sort((a, b) => a.joined_version - b.joined_version),
    );

    // web 到顶：系列键不同，另一个事件
    const web = await occur('web', 'hpa', 20);
    expect(web.fired.changes.map((c) => c.type)).toEqual(['incident.created']);
    // api 上一次结束已过 8 天：超出重开窗口，新事件
    await shift(8 * 24);
    const late = await occur('api', 'hpa', 21);
    expect(late.fired.changes.map((c) => c.type)).toEqual(['incident.created']);
    const all = await incidents();
    expect(all.map((r) => r.series_key)).toEqual([
      'Deployment:shop/api|KubeHpaMaxedOut',
      'Deployment:shop/web|KubeHpaMaxedOut',
      'Deployment:shop/api|KubeHpaMaxedOut',
    ]);
    expect(await persistErrors(SHOP)).toBe(0);
  });
});
