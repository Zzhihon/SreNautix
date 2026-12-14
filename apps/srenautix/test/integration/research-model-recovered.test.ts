import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ServerMetrics } from '../../src/kernel/metrics.js';
import { migrateExpand } from '../../src/kernel/store/migrate.js';
import { serverTracks } from '../../src/roles/server-schema.js';
import { Scheduler } from '../../src/scheduler/admission.js';
import { newTestDb, type TestDb } from '../support/db.js';
import { seedFiringIncident } from '../support/incidents.js';

// 模型恢复与额度耗尽后定期补研判（触发原因 model_recovered，ADR 0209）：
// 按单事件冷却间隔（默认 2 小时）定期重试，放宽 model_recovered 唯一约束支持同版本多次重试，
// 补齐 worker 侧日/兜底预算耗尽与 breaker_open（仍排除单次研判输入超限），且 0-token 失败运行不挤占每事件上限。

const CLUSTER = 'recover';
let db: TestDb;
let scheduler: Scheduler;
let n = 0;

const settings = {
  slots: 4,
  criticalReserved: 1,
  maxRunsPerIncident: 2,
  runWindowMs: 6 * 3600_000,
  stageTimeoutMs: 120_000,
  stormActiveAlerts: 200,
  stormNewIncidents: 20,
  stormWindowMs: 5 * 60_000,
  stormTopRoots: 3,
  maxRecoveries: 2,
  recoveryRetryIntervalMs: 2 * 3600_000,
  recoveryMaxAttempts: 3,
};

const routes = (enabled: boolean) =>
  scheduler.reportRoutes({
    workerId: 'w1',
    at: Date.now(),
    routes: [{ id: 'primary', enabled, reason: null, message: null }],
  });

/**
 * 一个未恢复事件与它的一次研判，状态、失败类型、错误文案与发生距今时长按参数。
 */
async function incidentWithRun(
  state: 'failed' | 'stage_a_only' | 'completed',
  kind: string | null,
  opts?: { runVersion?: number; ageMinutes?: number; message?: string; queueState?: 'done' | null },
): Promise<{ incidentId: string; runId: string }> {
  const id = await seedFiringIncident(db.server, CLUSTER, ++n);
  const runId = randomUUID();
  const runVersion = opts?.runVersion ?? 1;
  const ageMinutes = opts?.ageMinutes ?? 130;
  const message = opts?.message ?? 'primary：模型服务返回 HTTP 402：402 billing/reserve: insufficient balance';
  await db.server.query(
    `INSERT INTO server.research_runs (run_id, incident_id, incident_version, reason, state, error, started_at, finished_at)
     VALUES ($1, $2, $3, 'new_incident', $4, $5, now() - make_interval(mins => $6), now() - make_interval(mins => $6))`,
    [runId, id, runVersion, state, kind ? JSON.stringify({ kind, message }) : null, ageMinutes],
  );
  if (opts?.queueState === 'done') {
    await db.server.query(
      `INSERT INTO server.research_queue (run_id, incident_id, incident_version, reason, severity, is_new, state, skip_reason, enqueued_at, finished_at)
       VALUES ($1, $2, $3, 'new_incident', 'warning', true, 'done', $4, now() - make_interval(mins => $5), now() - make_interval(mins => $5))`,
      [runId, id, runVersion, state === 'completed' ? null : state, ageMinutes],
    );
  }
  return { incidentId: id, runId };
}

const queued = async (id: string) =>
  (
    await db.admin.query<{ reason: string; state: string }>(
      'SELECT reason, state FROM server.research_queue WHERE incident_id = $1 ORDER BY enqueued_at',
      [id],
    )
  ).rows;

beforeAll(async () => {
  db = await newTestDb();
  await migrateExpand(db.server, 'server', serverTracks);
});

beforeEach(async () => {
  scheduler = new Scheduler(db.server, settings, new ServerMetrics('server', false));
  await db.admin.query('DELETE FROM server.research_queue');
  await db.admin.query('DELETE FROM server.research_runs');
});

afterAll(async () => {
  await db?.close();
});

describe('模型恢复与额度耗尽后定期补研判（ADR 0209）', () => {
  it('冷却期（2 小时）内不补；满 2 小时后补模型不可用、熔断、日/兜底预算耗尽与输出无效，不补单次超限与内部错误', async () => {
    routes(true);
    const { incidentId: fresh402 } = await incidentWithRun('failed', 'model_unavailable', { ageMinutes: 60 });
    const { incidentId: unavailable } = await incidentWithRun('failed', 'model_unavailable');
    const { incidentId: invalid } = await incidentWithRun('failed', 'invalid_output');
    const { incidentId: stageAOnly } = await incidentWithRun('stage_a_only', 'model_unavailable');
    const { incidentId: breakerOpen } = await incidentWithRun('stage_a_only', 'breaker_open');
    const { incidentId: dailyBudget } = await incidentWithRun('stage_a_only', 'budget_exhausted', {
      message: '当日模型 token 已用 5000000，达到上限 5000000',
    });
    const { incidentId: lastResortBudget } = await incidentWithRun('stage_a_only', 'budget_exhausted', {
      message: '兜底路由当日已用 2000000 token，再发送约 5000 token 输入（输出上限 6000）会超过每日上限 2000000',
    });
    const { incidentId: perResearchOver } = await incidentWithRun('stage_a_only', 'budget_exhausted', {
      message: '本次研判已用输入 140000 token，再发送约 20000 token 会超过上限 150000',
    });
    const { incidentId: done } = await incidentWithRun('completed', null);
    const { incidentId: other } = await incidentWithRun('failed', 'internal');

    const r = await scheduler.recoverModelFailures(20);
    expect(r.map((x) => [x.incidentId, x.outcome]).sort()).toEqual(
      [
        [unavailable, 'queued'],
        [invalid, 'queued'],
        [stageAOnly, 'queued'],
        [breakerOpen, 'queued'],
        [dailyBudget, 'queued'],
        [lastResortBudget, 'queued'],
      ].sort(),
    );
    expect(await queued(fresh402)).toEqual([]);
    expect(await queued(perResearchOver)).toEqual([]);
    expect(await queued(done)).toEqual([]);
    expect(await queued(other)).toEqual([]);

    // 已有排队中的研判：不再重复入队
    expect(await scheduler.recoverModelFailures(20)).toEqual([]);
  });

  it('同版本重试失败后满 2 小时可再次触发，不受 max_runs_per_incident 误伤，且遵守 recoveryMaxAttempts 上限', async () => {
    routes(true);
    const { incidentId: id } = await incidentWithRun('failed', 'model_unavailable', {
      ageMinutes: 300,
      queueState: 'done',
    });

    // 模拟 3 次（等于 recoveryMaxAttempts=3）每 2 小时自动重试，均因 402 失败；
    // 注意 maxRunsPerIncident=2，因 402 属于无结论失败，不应触发 capped
    for (let attempt = 1; attempt <= 3; attempt++) {
      const res = await scheduler.recoverModelFailures(10);
      expect(res).toEqual([{ incidentId: id, outcome: 'queued' }]);

      // 刚入队在队列里，立刻再扫不会重复入队
      expect(await scheduler.recoverModelFailures(10)).toEqual([]);

      // 模拟 worker 认领后再次因 402 失败结束
      const latest = await db.admin.query<{ run_id: string }>(
        "SELECT run_id FROM server.research_queue WHERE incident_id = $1 AND state = 'queued' ORDER BY enqueued_at DESC LIMIT 1",
        [id],
      );
      const runId = latest.rows[0]!.run_id;
      await db.admin.query(
        "UPDATE server.research_queue SET state = 'done', skip_reason = 'failed', finished_at = now() WHERE run_id = $1",
        [runId],
      );
      await db.admin.query(
        `INSERT INTO server.research_runs (run_id, incident_id, incident_version, reason, state, error, started_at, finished_at)
         VALUES ($1, $2, 1, 'model_recovered', 'failed', $3, now(), now())`,
        [runId, id, JSON.stringify({ kind: 'model_unavailable', message: 'HTTP 402 Insufficient Balance' })],
      );

      // 刚失败不足 2 小时：处于冷却期，不触发下一次
      expect(await scheduler.recoverModelFailures(10)).toEqual([]);

      // 把刚才那轮的时间拨回 2 小时 10 分钟前，模拟过了 2 小时冷却
      await db.admin.query(
        "UPDATE server.research_queue SET enqueued_at = now() - interval '130 minutes', finished_at = now() - interval '130 minutes' WHERE run_id = $1",
        [runId],
      );
      await db.admin.query(
        "UPDATE server.research_runs SET started_at = now() - interval '130 minutes', finished_at = now() - interval '130 minutes' WHERE run_id = $1",
        [runId],
      );
    }

    // 已达到 recoveryMaxAttempts=3，第 4 次不再重试
    expect(await scheduler.recoverModelFailures(10)).toEqual([]);
  });

  it('研判失败之后事件版本变了（成员进出）、新版本没有研判：满冷却后按当前版本补', async () => {
    routes(true);
    const { incidentId: id } = await incidentWithRun('failed', 'model_unavailable');
    await db.server.query(
      "UPDATE server.incidents SET version = 3, body = jsonb_set(body, '{incident_version}', '3') WHERE incident_id = $1",
      [id],
    );
    expect(await scheduler.recoverModelFailures(10)).toContainEqual({ incidentId: id, outcome: 'queued' });
    const q = await db.admin.query<{ incident_version: number }>(
      "SELECT incident_version FROM server.research_queue WHERE incident_id = $1 AND reason = 'model_recovered'",
      [id],
    );
    expect(q.rows).toEqual([{ incident_version: 3 }]);
  });

  it('准入时因没有可用路由或预算不足而跳过的事件，满 2 小时冷却且预算恢复后补研判', async () => {
    const noRouteId = await seedFiringIncident(db.server, CLUSTER, ++n);
    const budgetSkipId = await seedFiringIncident(db.server, CLUSTER, ++n);
    const freshBudgetSkipId = await seedFiringIncident(db.server, CLUSTER, ++n);
    for (const [id, skipReason, ageMins] of [
      [noRouteId, 'no_model_route', 130],
      [budgetSkipId, 'budget', 130],
      [freshBudgetSkipId, 'budget', 30],
    ] as const) {
      await db.server.query(
        `INSERT INTO server.research_queue (run_id, incident_id, incident_version, reason, severity, is_new, state, skip_reason, enqueued_at, finished_at)
         VALUES ($1, $2, 1, 'new_incident', 'warning', true, 'skipped', $3, now() - make_interval(mins => $4), now() - make_interval(mins => $4))`,
        [randomUUID(), id, skipReason, ageMins],
      );
    }
    routes(true);
    // 预算仍 >= 80% 时不补
    scheduler.budgetRatio = 0.85;
    expect(await scheduler.recoverModelFailures(10)).toEqual([]);

    // 预算恢复后补满冷却的两条，未满冷却的不补
    scheduler.budgetRatio = 0;
    const r = await scheduler.recoverModelFailures(10);
    expect(r.map((x) => [x.incidentId, x.outcome]).sort()).toEqual(
      [
        [noRouteId, 'queued'],
        [budgetSkipId, 'queued'],
      ].sort(),
    );
    expect(await queued(freshBudgetSkipId)).toEqual([{ reason: 'new_incident', state: 'skipped' }]);
  });

  it('没有可用路由时不做任何事', async () => {
    await incidentWithRun('failed', 'model_unavailable');
    routes(false);
    expect(await scheduler.recoverModelFailures(10)).toEqual([]);
    expect((await db.admin.query('SELECT 1 FROM server.research_queue')).rowCount).toBe(0);
  });
});
