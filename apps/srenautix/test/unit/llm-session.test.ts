import type { ModelRoute } from '@srenautix/contract';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_BUDGET, ResearchLedger, type BudgetConfig } from '../../src/llm/budget.js';
import { declaredProfile } from '../../src/llm/dialect.js';
import { Egress, EgressBlocked } from '../../src/llm/egress.js';
import { buildRuntimes, partitionRoutes } from '../../src/llm/routes.js';
import { classifyError, DOMAIN_PROBE, ModelLayer, type LlmCallRecord } from '../../src/llm/session.js';
import { resolveTimeouts, type RouteTimeouts } from '../../src/llm/timeouts.js';
import type { LlmRequest, Segment } from '../../src/llm/types.js';
import { WorkerMetrics } from '../../src/research/metrics.js';
import { fixture, ReplayServer } from '../support/llm-fixtures.js';

const P = 'llamacpp-qwen3-1.7b';
const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['component', 'verdict', 'refs'],
  properties: {
    component: { type: 'string', enum: ['Deployment:shop/api', 'StatefulSet:shop/postgres'] },
    verdict: { type: 'string', enum: ['abnormal', 'normal'] },
    refs: { type: 'array', items: { type: 'string', enum: ['card:1', 'card:2'] } },
  },
};
const OUTPUT = { name: 'verdict', schema: SCHEMA, full: SCHEMA };
const HONEYTOKEN = 'srx-honey-7f3a9c1e5b2d4f60';

function route(id: string, baseUrl: string, over: Partial<ModelRoute> = {}): ModelRoute {
  return {
    id,
    base_url: baseUrl,
    api: 'chat_completions',
    model: 'qwen3-1.7b',
    dialect_profile: 'llamacpp',
    price: { currency: 'CNY', input_per_mtok: 1, output_per_mtok: 2, cached_input_per_mtok: 0.1 },
    failure_domain: [],
    in_domain: true,
    tier: 'large',
    retention_terms: 'local',
    ...over,
  };
}

const base = (text: string, egress: 'allow' | 'redact' = 'redact'): Omit<LlmRequest, 'output'> => ({
  items: [
    { type: 'system', segments: [{ text: 'You are an SRE assistant.', categories: [], egress: 'allow' }] },
    { type: 'user', segments: [{ text, categories: ['metrics'], egress }] },
  ],
  maxOutputTokens: 4096,
});

let a: ReplayServer;
let b: ReplayServer;
let halted: string[];
let records: LlmCallRecord[];

beforeEach(async () => {
  a = new ReplayServer();
  b = new ReplayServer();
  await a.start();
  await b.start();
  halted = [];
  records = [];
});

afterEach(async () => {
  await a.stop();
  await b.stop();
});

function layer(
  routes: ModelRoute[],
  opts: {
    budget?: BudgetConfig;
    timeouts?: Partial<RouteTimeouts>;
    allowCrossBorder?: boolean;
    domainProbeTtlMs?: number;
  } = {},
) {
  const egress = new Egress({ allowCrossBorder: opts.allowCrossBorder ?? false, honeytokens: [HONEYTOKEN] }, (r) =>
    halted.push(r),
  );
  const runtimes = buildRuntimes(
    routes.map((r) => {
      const t = resolveTimeouts(r, {});
      return {
        route: r,
        apiKey: 'local',
        state: { profile: null, calibration: null, fingerprint: null },
        timeouts: { ...t, timeouts: { ...t.timeouts, ...opts.timeouts } },
      };
    }),
    egress,
  );
  return new ModelLayer({
    routes: runtimes,
    egress,
    budget: opts.budget ?? DEFAULT_BUDGET,
    metrics: new WorkerMetrics('worker', false),
    language: 'en',
    onCalibration: async () => undefined,
    onDrift: async () => undefined,
    ...(opts.domainProbeTtlMs === undefined ? {} : { domainProbeTtlMs: opts.domainProbeTtlMs }),
  });
}

/** 服务端收到的请求里哪些是故障域探测调用（ADR 0202） */
const probes = (srv: ReplayServer) => srv.received.filter((x) => x.body.includes(DOMAIN_PROBE.prompt));
/** 探测调用的应答：一次很短的普通回答 */
const PROBE_OK = fixture('openai-docs', 'chat-default');
const SKIPPED = (id: string) =>
  new RegExp(
    `^${id}：事件涉及该路由的故障域组件 Deployment:llm-gateway/gateway，探测调用失败（模型服务返回 HTTP 599.*），提前熔断$`,
  );

function session(l: ModelLayer, components: string[] = [], deadlineMs = 480_000) {
  return l.session({
    runId: null,
    incidentComponents: components,
    deadline: Date.now() + deadlineMs,
    signal: new AbortController().signal,
    ledger: new ResearchLedger(l.opts.budget),
    record: async (r) => {
      records.push(r);
    },
  });
}

describe('结构化调用', () => {
  it('录制的合格输出：一次成功，按 usage 记账，写出路由使用与出境清单', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    const s = session(layer([route('a', a.baseUrl)]));
    const r = await s.structured('conclude', base('card:1 says api errors'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'a', step: 'validate', value: { component: 'Deployment:shop/api' } });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      outcome: 'succeeded',
      repairStep: 'validate',
      usage: { input_tokens: 62, output_tokens: 1249 },
    });
    expect(records[0]?.fingerprint).toMatch(/^fp:/);
    expect(s.routeUses[0]).toMatchObject({ phase: 'conclude', route_id: 'a', dialect_profile: 'llamacpp' });
    expect(s.egress[0]).toMatchObject({ route_id: 'a', in_domain: true, categories: ['metrics'] });
    expect(s.egress[0]?.bytes).toBeGreaterThan(0);
    const sent = JSON.parse(a.received[0]?.body as string) as Record<string, unknown>;
    expect(sent.response_format).toMatchObject({ type: 'json_schema' });
  });

  it('输出不完整时带上错误重新请求一次', async () => {
    a.enqueue(fixture(P, 'chat-length'), fixture(P, 'chat-json-schema'));
    const r = await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, step: 'reask' });
    expect(records.map((x) => x.outcome)).toEqual(['retried', 'succeeded']);
    const second = JSON.parse(a.received[1]?.body as string) as { messages: Array<{ role: string; content: string }> };
    expect(second.messages.at(-1)?.content).toMatch(/could not be used/);
  });

  it('请求被服务方拒绝（录制的 400）时换下一条路由', async () => {
    a.enqueue(fixture(P, 'chat-bad-request'));
    b.enqueue(fixture(P, 'chat-json-object'));
    const r = await session(layer([route('a', a.baseUrl), route('b', b.baseUrl)])).structured(
      'conclude',
      base('x'),
      OUTPUT,
    );
    expect(r).toMatchObject({ ok: true, routeId: 'b' });
    expect(records.map((x) => [x.routeId, x.outcome, x.httpStatus])).toEqual([
      ['a', 'switched', 400],
      ['b', 'succeeded', null],
    ]);
  });

  it('两次输出都被截断、没有其他路由：失败原因写模型输出被截断', async () => {
    a.enqueue(fixture(P, 'chat-length'), fixture(P, 'chat-length'));
    const r = await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_output_truncated' });
    expect(records.map((x) => x.outcome)).toEqual(['retried', 'failed']);
  });

  it('一次截断、一次不是 JSON：失败原因写模型输出无效', async () => {
    a.enqueue(fixture(P, 'chat-length'), fixture(P, 'chat-chinese'));
    const r = await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_output_invalid' });
  });

  it('首 token 超时计入失败型熔断', async () => {
    a.enqueue('hang');
    const l = layer([route('a', a.baseUrl)], { timeouts: { firstTokenMs: 300 } });
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records[0]).toMatchObject({ errorKind: 'llm_timeout', outcome: 'failed' });
    expect(records[0]?.note).toMatch(/首 token超过/);
  });

  it('流开始后停住：空闲超时，记为超时失败', async () => {
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), stallAfter: 3 });
    const l = layer([route('a', a.baseUrl)], { timeouts: { firstTokenMs: 5_000, idleMs: 300 } });
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records[0]).toMatchObject({ errorKind: 'llm_timeout', outcome: 'failed' });
    expect(records[0]?.note).toMatch(/流空闲超过/);
  });

  it('流读到一半连接中断：记为网络失败，不抛出；有其他路由时换路由并成功', async () => {
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), cutAfter: 3 });
    const only = await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(only).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records[0]).toMatchObject({ errorKind: 'llm_network', outcome: 'failed' });
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), cutAfter: 3 });
    b.enqueue(fixture(P, 'chat-json-schema'));
    records = [];
    const switched = await session(layer([route('a', a.baseUrl), route('b', b.baseUrl)])).structured(
      'conclude',
      base('x'),
      OUTPUT,
    );
    expect(switched).toMatchObject({ ok: true, routeId: 'b' });
    expect(records.map((r) => [r.routeId, r.outcome, r.errorKind])).toEqual([
      ['a', 'switched', 'llm_network'],
      ['b', 'succeeded', null],
    ]);
  });

  it('流读到一半送来坏的 SSE 帧（SDK 的 SyntaxError）：记为网络失败，不抛出；有其他路由时换路由并成功', async () => {
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), malformedAfter: 3 });
    const only = await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(only).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records[0]).toMatchObject({
      errorKind: 'llm_network',
      outcome: 'failed',
      note: expect.stringContaining('malformed server-sent event JSON'),
    });
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), malformedAfter: 3 });
    b.enqueue(fixture(P, 'chat-json-schema'));
    records = [];
    const switched = await session(layer([route('a', a.baseUrl), route('b', b.baseUrl)])).structured(
      'conclude',
      base('x'),
      OUTPUT,
    );
    expect(switched).toMatchObject({ ok: true, routeId: 'b' });
    expect(records.map((r) => [r.routeId, r.outcome, r.errorKind])).toEqual([
      ['a', 'switched', 'llm_network'],
      ['b', 'succeeded', null],
    ]);
  });

  it('流读到一半调用方中止：仍以中止原因结束，不归为网络失败', async () => {
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), paceMs: 20 });
    const ac = new AbortController();
    const s = layer([route('a', a.baseUrl)]).session({
      runId: null,
      incidentComponents: [],
      deadline: Date.now() + 480_000,
      signal: ac.signal,
      ledger: new ResearchLedger(DEFAULT_BUDGET),
      record: async (r) => {
        records.push(r);
      },
    });
    const reason = new Error('caller aborted');
    setTimeout(() => ac.abort(reason), 100);
    await expect(s.structured('conclude', base('x'), OUTPUT)).rejects.toBe(reason);
    expect(records.some((r) => r.errorKind === 'llm_network')).toBe(false);
  });

  it('慢但一直在输出的调用不受总时长限制：总耗时超过首 token 与空闲超时之和照样成功，也不打开延迟型熔断', async () => {
    // 每个流事件间隔 20 毫秒，事件数上百，总耗时远超 300 + 200 毫秒
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), paceMs: 20 });
    const l = layer([route('a', a.baseUrl)], { timeouts: { firstTokenMs: 300, idleMs: 200 } });
    const started = Date.now();
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, step: 'validate' });
    expect(Date.now() - started).toBeGreaterThan(500);
    expect(records[0]).toMatchObject({ outcome: 'succeeded', usage: { input_tokens: 62, output_tokens: 1249 } });
    const rt = l.route('a');
    expect(rt.breaker.openReason).toBeNull();
    expect(rt.breaker.p50(Date.now())).toBeNull();
  });

  it('路由声明的总时长仍然生效', async () => {
    a.enqueue({ fixture: fixture(P, 'chat-json-schema'), paceMs: 20 });
    const l = layer([route('a', a.baseUrl)], { timeouts: { firstTokenMs: 300, idleMs: 200, totalMs: 400 } });
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records[0]?.note).toMatch(/总时长超过/);
  });

  it('请求以流式发出：Responses 与 Chat 都带 stream，Chat 要求 usage', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    await session(layer([route('a', a.baseUrl)])).structured('conclude', base('x'), OUTPUT);
    expect(JSON.parse(a.received[0]?.body as string)).toMatchObject({
      stream: true,
      stream_options: { include_usage: true },
    });
    b.enqueue(fixture(P, 'responses-json-schema'));
    await session(layer([route('b', b.baseUrl, { api: 'responses' })])).structured('conclude', base('x'), OUTPUT);
    const sent = JSON.parse(b.received[0]?.body as string) as Record<string, unknown>;
    expect(sent.stream).toBe(true);
    expect(sent.stream_options).toBeUndefined();
    // 录制的 llama.cpp 输出本身不符合 schema（rootCause）：流被完整拼回，进入修复阶梯而不是超时或网络错误
    expect(records[1]).toMatchObject({ outcome: 'retried', errorKind: 'llm_output_invalid' });
    expect(records[1]?.response).toContain('rootCause');
    expect(records[1]?.usage.output_tokens).toBeGreaterThan(0);
  });

  it('连接被拒绝 5 次后熔断，之后的调用不再发出', async () => {
    await a.stop();
    const l = layer([route('a', a.baseUrl)]);
    for (let i = 0; i < 5; i++) {
      await session(l).structured('conclude', base('x'), OUTPUT);
    }
    expect(records.every((x) => x.errorKind === 'llm_network')).toBe(true);
    await session(l).structured('conclude', base('x'), OUTPUT);
    expect(records.at(-1)?.errorKind).toBe('llm_breaker_open');
    await a.start();
  });

  it('事件涉及路由的故障域、探测调用失败：这条路由对本次会话提前熔断，只收到探测调用', async () => {
    b.enqueue(fixture(P, 'chat-json-schema'));
    const l = layer([route('a', a.baseUrl, { failure_domain: ['Namespace:llm-gateway'] }), route('b', b.baseUrl)]);
    const s = session(l, ['Deployment:llm-gateway/gateway']);
    await s.plan();
    expect(s.preOpened()).toEqual([
      { routeId: 'a', component: 'Deployment:llm-gateway/gateway', probe: expect.stringContaining('HTTP 599') },
    ]);
    const r = await s.structured('conclude', base('card:1 says api errors'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'b' });
    // a 只收到一次探测调用：固定文本、16 个输出 token，不含事件数据
    expect(a.received).toHaveLength(1);
    const probe = JSON.parse(a.received[0]?.body as string) as Record<string, unknown>;
    expect(probe).toMatchObject({
      stream: true,
      max_completion_tokens: DOMAIN_PROBE.maxOutputTokens,
      messages: [{ role: 'user', content: DOMAIN_PROBE.prompt }],
    });
    expect(probes(b)).toHaveLength(0);
    const metrics = await l.opts.metrics.registry.metrics();
    expect(metrics).toMatch(/srenautix_llm_failure_domain_probes_total\{route="a",outcome="failed"\} 1/);
    expect(metrics).toMatch(/srenautix_llm_failure_domain_skips_total\{route="a"\} 1/);
  });

  it('事件涉及路由的故障域、探测调用成功：照常在这条路由上研判，探测用量计入研判与出境清单', async () => {
    a.enqueue(PROBE_OK, fixture(P, 'chat-json-schema'));
    const l = layer([route('a', a.baseUrl, { failure_domain: ['Namespace:llm-gateway'] }), route('b', b.baseUrl)]);
    const ledger = new ResearchLedger(l.opts.budget);
    const s = l.session({
      runId: null,
      incidentComponents: ['Deployment:llm-gateway/gateway'],
      deadline: Date.now() + 480_000,
      signal: new AbortController().signal,
      ledger,
      record: async (r) => {
        records.push(r);
      },
    });
    const r = await s.structured('conclude', base('card:1 says api errors'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'a' });
    expect(s.preOpened()).toEqual([]);
    expect(a.received).toHaveLength(2);
    expect(probes(a)).toHaveLength(1);
    expect(b.received).toHaveLength(0);
    // 调用记录只有研判调用；探测的 19 + 10 token 计入研判用量，出境清单多一条没有数据类别的记录
    expect(records.map((x) => [x.routeId, x.outcome])).toEqual([['a', 'succeeded']]);
    expect(ledger.input).toBe(19 + 62);
    expect(ledger.output).toBe(10 + 1249);
    expect(s.egress.map((e) => [e.route_id, e.categories])).toEqual([
      ['a', []],
      ['a', ['metrics']],
    ]);
    const metrics = await l.opts.metrics.registry.metrics();
    expect(metrics).toMatch(/srenautix_llm_failure_domain_probes_total\{route="a",outcome="ok"\} 1/);
    expect(metrics).not.toMatch(/srenautix_llm_failure_domain_skips_total\{route="a"\}/);
  });

  it('探测结论按路由缓存：有效期内的其他会话不再探测，过期后重新探测', async () => {
    const routes = [route('a', a.baseUrl, { failure_domain: ['Namespace:llm-gateway'] })];
    const cached = layer(routes);
    a.enqueue(PROBE_OK, fixture(P, 'chat-json-schema'), fixture(P, 'chat-json-schema'));
    const first = session(cached, ['Deployment:llm-gateway/gateway']);
    const second = session(cached, ['Deployment:llm-gateway/gateway']);
    // 两个会话同时开始：共用一次进行中的探测
    await Promise.all([first.plan(), second.plan()]);
    expect(await first.structured('conclude', base('x'), OUTPUT)).toMatchObject({ ok: true, routeId: 'a' });
    expect(await second.structured('conclude', base('x'), OUTPUT)).toMatchObject({ ok: true, routeId: 'a' });
    expect(probes(a)).toHaveLength(1);

    const expiring = layer(routes, { domainProbeTtlMs: 0 });
    a.enqueue(PROBE_OK, PROBE_OK);
    await session(expiring, ['Deployment:llm-gateway/gateway']).plan();
    await session(expiring, ['Deployment:llm-gateway/gateway']).plan();
    expect(probes(a)).toHaveLength(3);
  });

  it('事件不涉及路由的故障域：不发探测调用', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    const l = layer([route('a', a.baseUrl, { failure_domain: ['Namespace:llm-gateway'] })]);
    const r = await session(l, ['Deployment:shop/api']).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'a' });
    expect(probes(a)).toHaveLength(0);
  });

  it('所有路由都落在故障域内、探测调用都失败：跳过阶段 B，尝试记录写明探测失败的原因', async () => {
    const l = layer([route('a', a.baseUrl, { failure_domain: ['Deployment:llm-gateway/gateway'] })]);
    const r = await session(l, ['Deployment:llm-gateway/gateway']).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({
      ok: false,
      reason: 'failure_domain',
      detail: '所有路由都因事件涉及其故障域而提前熔断（常规路由的探测调用失败）',
    });
    if (r.ok) {
      throw new Error('unreachable');
    }
    expect(r.attempts).toEqual([expect.stringMatching(SKIPPED('a'))]);
    expect(records).toHaveLength(0);
  });

  it('小模型阶段优先使用小模型路由', async () => {
    b.enqueue(fixture(P, 'chat-json-schema'));
    const l = layer([route('large', a.baseUrl), route('small', b.baseUrl, { tier: 'small' })]);
    const r = await session(l).structured('still_consistent', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'small' });
  });
});

describe('兜底路由（ADR 0152）', () => {
  // 两条常规路由都经过同一个模型网关（故障域 Namespace:llm-gateway），兜底路由直连另一个服务方
  const GATEWAY = ['Namespace:llm-gateway'];
  const INCIDENT = ['Deployment:llm-gateway/gateway'];
  let c: ReplayServer;

  beforeEach(async () => {
    c = new ReplayServer();
    await c.start();
  });

  afterEach(async () => {
    await c.stop();
  });

  const routes = () => [
    route('a', a.baseUrl, { failure_domain: GATEWAY }),
    route('b', b.baseUrl, { failure_domain: GATEWAY }),
    route('spare', c.baseUrl, { role: 'last_resort', dialect_profile: 'openai-compatible' }),
  ];

  function spareSession(
    l: ModelLayer,
    components: string[],
    lastResort: { dailyTokens: number; usedToday: number } | undefined,
  ) {
    return l.session({
      runId: null,
      incidentComponents: components,
      deadline: Date.now() + 480_000,
      signal: new AbortController().signal,
      ledger: new ResearchLedger(l.opts.budget),
      record: async (r) => {
        records.push(r);
      },
      ...(lastResort ? { lastResort } : {}),
    });
  }

  it('全部常规路由的探测调用都失败：改用兜底路由完成调用，常规路由只收到探测调用，用量单独记账', async () => {
    c.enqueue(fixture(P, 'chat-json-schema'));
    const s = spareSession(layer(routes()), INCIDENT, { dailyTokens: 100_000, usedToday: 0 });
    expect(s.usingLastResort).toBe(false);
    await s.plan();
    expect(s.usingLastResort).toBe(true);
    expect(s.pool.map((r) => r.route.id)).toEqual(['spare']);
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'spare' });
    expect(a.received).toHaveLength(1);
    expect(b.received).toHaveLength(1);
    expect(probes(a)).toHaveLength(1);
    expect(probes(b)).toHaveLength(1);
    expect(c.received).toHaveLength(1);
    expect(probes(c)).toHaveLength(0);
    expect(records.map((x) => [x.routeId, x.outcome])).toEqual([['spare', 'succeeded']]);
    expect(s.lastResortUsage).toEqual([{ routeId: 'spare', tokens: 62 + 1249, cost: (62 * 1 + 1249 * 2) / 1e6 }]);
    expect(s.routeUses.map((u) => u.route_id)).toEqual(['spare']);
  });

  it('兜底路由走 OpenAI 兼容接口：Chat 请求体用 max_tokens 表示输出上限', async () => {
    c.enqueue(fixture(P, 'chat-json-schema'));
    await spareSession(layer(routes()), INCIDENT, { dailyTokens: 100_000, usedToday: 0 }).structured(
      'conclude',
      base('x'),
      OUTPUT,
    );
    const body = JSON.parse(c.received[0]?.body as string) as Record<string, unknown>;
    expect(c.received[0]?.path).toBe('/v1/chat/completions');
    expect(body).toMatchObject({ stream: true, stream_options: { include_usage: true }, max_tokens: 4096 });
    expect(body).not.toHaveProperty('max_completion_tokens');
    expect(body.response_format).toEqual({ type: 'json_object' });
  });

  it('一条常规路由的探测调用成功：照常在常规路由上研判，不选兜底路由', async () => {
    a.enqueue(PROBE_OK, fixture(P, 'chat-json-schema'));
    const s = spareSession(layer(routes()), INCIDENT, { dailyTokens: 100_000, usedToday: 0 });
    await s.plan();
    expect(s.usingLastResort).toBe(false);
    expect(s.pool.map((r) => r.route.id)).toEqual(['a', 'b']);
    expect(s.preOpened().map((p) => p.routeId)).toEqual(['b']);
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'a' });
    expect(c.received).toHaveLength(0);
    expect(s.lastResortUsage).toEqual([]);
  });

  it('还有一条常规路由不在故障域内：照常使用常规路由，不选兜底路由', async () => {
    b.enqueue(fixture(P, 'chat-json-schema'));
    const l = layer([routes()[0] as ModelRoute, route('b', b.baseUrl), routes()[2] as ModelRoute]);
    const s = spareSession(l, INCIDENT, { dailyTokens: 100_000, usedToday: 0 });
    await s.plan();
    expect(s.usingLastResort).toBe(false);
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'b' });
    expect(c.received).toHaveLength(0);
    expect(s.lastResortUsage).toEqual([]);
  });

  it('本地熔断不算故障域探测失败，不启用兜底或缓存未发出的探测', async () => {
    const l = layer(routes());
    const budget = { dailyTokens: 100_000, usedToday: 0 };
    for (const rt of l.regular) {
      rt.breaker.reject(Date.now(), false);
    }
    const s = spareSession(l, INCIDENT, budget);
    await s.plan();
    expect(s.usingLastResort).toBe(false);
    expect(s.preOpened()).toEqual([]);
    expect(await s.structured('conclude', base('x'), OUTPUT)).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect([a, b, c].map((srv) => srv.received.length)).toEqual([0, 0, 0]);
    expect(await l.opts.metrics.registry.metrics()).not.toContain('srenautix_llm_failure_domain_probes_total{');
    for (const rt of l.regular) {
      rt.breaker.reject(Date.now() - 30_000, false);
    }
    // 规划结束后才进入半开：旧会话不能用研判正文代替缺失的故障域探测。
    expect(await s.structured('conclude', base('x'), OUTPUT)).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect([a, b, c].map((srv) => srv.received.length)).toEqual([0, 0, 0]);
    a.enqueue(PROBE_OK);
    b.enqueue(PROBE_OK);
    await spareSession(l, INCIDENT, budget).plan();
    expect([probes(a).length, probes(b).length]).toEqual([1, 1]);
    expect(l.regular.map((rt) => rt.breaker.state(Date.now()))).toEqual(['closed', 'closed']);
  });

  it('常规路由因真实调用失败不可用时不切到兜底路由', async () => {
    await a.stop();
    await b.stop();
    const s = spareSession(layer(routes()), ['Deployment:shop/api'], { dailyTokens: 100_000, usedToday: 0 });
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'model_unavailable' });
    expect(records.map((x) => [x.routeId, x.errorKind])).toEqual([
      ['a', 'llm_network'],
      ['b', 'llm_network'],
    ]);
    expect(c.received).toHaveLength(0);
    await a.start();
    await b.start();
  });

  it('会话没有兜底额度（主动优化）：全部常规路由熔断时只出阶段 A，说明兜底路由只用于事件研判', async () => {
    const s = spareSession(layer(routes()), INCIDENT, undefined);
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(s.usingLastResort).toBe(false);
    expect(r).toMatchObject({
      ok: false,
      reason: 'failure_domain',
      detail: '所有常规路由都因事件涉及其故障域、探测调用失败而提前熔断；兜底路由 spare 只用于事件研判',
    });
    expect(c.received).toHaveLength(0);
  });

  it('兜底路由当日额度不够这次调用：预算截停，不发出请求，尝试记录写明常规路由被跳过的原因', async () => {
    const s = spareSession(layer(routes()), INCIDENT, { dailyTokens: 100_000, usedToday: 99_000 });
    const r = await s.structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'budget' });
    if (r.ok) {
      throw new Error('unreachable');
    }
    expect(r.attempts.slice(0, 2)).toEqual([expect.stringMatching(SKIPPED('a')), expect.stringMatching(SKIPPED('b'))]);
    expect(r.detail).toMatch(
      /^兜底路由当日已用 99000 token，再发送约 \d+ token 输入（输出上限 4096）会超过每日上限 100000$/,
    );
    expect(c.received).toHaveLength(0);
  });

  it('同一会话里兜底路由的用量累加，下一次调用按累计用量判断上限', async () => {
    c.enqueue(fixture(P, 'chat-json-schema'), fixture(P, 'chat-json-schema'));
    const s = spareSession(layer(routes()), INCIDENT, { dailyTokens: 7_000, usedToday: 0 });
    expect(await s.structured('conclude', base('x'), OUTPUT)).toMatchObject({ ok: true, routeId: 'spare' });
    // 已用 1311，加上输入估算与 4096 的输出上限超过 7000
    const second = await s.structured('conclude', base('x'.repeat(4000)), OUTPUT);
    expect(second).toMatchObject({ ok: false, reason: 'budget' });
    expect(c.received).toHaveLength(1);
  });

  it('兜底路由不能单独配置', () => {
    expect(() => layer([route('spare', c.baseUrl, { role: 'last_resort' })])).toThrow(
      /至少需要一条常规路由（role 为 regular 或不填），兜底路由 spare 不能单独使用/,
    );
  });
});

describe('错误归类', () => {
  it('undici 读响应体时的 TypeError: terminated、fetch failed 与带套接字错误码的错误归为网络失败；其他错误原样返回', () => {
    const live = new AbortController().signal;
    const socket = Object.assign(new Error('other side closed'), { code: 'UND_ERR_SOCKET' });
    const terminated = new TypeError('terminated', { cause: socket });
    expect(classifyError(terminated, 'r', live)).toMatchObject({
      kind: 'llm_network',
      message: expect.stringContaining('other side closed'),
    });
    expect(classifyError(new TypeError('fetch failed'), 'r', live)).toMatchObject({ kind: 'llm_network' });
    expect(
      classifyError(new Error('wrapped', { cause: Object.assign(new Error('x'), { code: 'ECONNRESET' }) }), 'r', live),
    ).toMatchObject({ kind: 'llm_network' });
    const bug = new TypeError('cannot read properties of undefined');
    expect(classifyError(bug, 'r', live)).toBe(bug);
    // 调用方中止时返回中止原因，不归为网络失败
    const ac = new AbortController();
    ac.abort(new Error('deadline'));
    expect(classifyError(terminated, 'r', ac.signal)).toBe(ac.signal.reason);
  });
});

describe('出站控制', () => {
  it('redact 片段在出站前脱敏', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    await session(layer([route('a', a.baseUrl)])).structured(
      'conclude',
      base('owner phone 13812345678, db postgres://u:pw123456@db:5432/x'),
      OUTPUT,
    );
    const body = a.received[0]?.body as string;
    expect(body).not.toContain('13812345678');
    expect(body).not.toContain('pw123456');
    expect(records[0]?.redactionHits).toMatchObject({ phone: 1, dsn: 1 });
  });

  it('请求体命中蜜标：不发出，停止全部出站', async () => {
    const l = layer([route('a', a.baseUrl)]);
    const r = await session(l).structured('conclude', base(`log line ${HONEYTOKEN}`), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'egress_blocked' });
    expect(a.received).toHaveLength(0);
    expect(halted).toHaveLength(1);
    expect(l.opts.egress.halted).toMatch(/蜜标/);
    const again = await session(l).structured('conclude', base('clean'), OUTPUT);
    expect(again).toMatchObject({ ok: false, reason: 'egress_blocked' });
    expect(a.received).toHaveLength(0);
  });

  it('allow 片段中漏过的 JWT 也会被出站检查拦下', async () => {
    // 测试时拼接，避免仓库扫描把夹具当成泄露的凭证
    const jwt = [
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
      'eyJzdWIiOiIxMjM0NTY3ODkwIn0',
      'dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
    ].join('.');
    const r = await session(layer([route('a', a.baseUrl)])).structured('conclude', base(jwt, 'allow'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'egress_blocked' });
    expect(a.received).toHaveLength(0);
  });

  it('国内配置禁止境外路由', () => {
    expect(() => layer([route('a', a.baseUrl, { in_domain: false })])).toThrow(EgressBlocked);
    expect(() => layer([route('a', a.baseUrl, { in_domain: false })], { allowCrossBorder: true })).not.toThrow();
  });

  const strict = () => new Egress({ allowCrossBorder: false, honeytokens: [HONEYTOKEN] }, (r) => halted.push(r));
  const inputs = (routes: ModelRoute[]) =>
    routes.map((r) => ({ route: r, apiKey: 'local', state: { profile: null, calibration: null, fingerprint: null } }));
  const partitioned = (routes: ModelRoute[]) => {
    const egress = strict();
    const { runtimes, disabled } = partitionRoutes(inputs(routes), egress);
    const l = new ModelLayer({
      routes: runtimes,
      disabled,
      egress,
      budget: DEFAULT_BUDGET,
      metrics: new WorkerMetrics('worker', false),
      language: 'en',
      onCalibration: async () => undefined,
      onDrift: async () => undefined,
    });
    return { l, disabled };
  };

  it('启动时禁用境外路由：不进入模型层，研判只走可用路由，境外路由收不到任何请求', async () => {
    const { l, disabled } = partitioned([route('a', a.baseUrl, { in_domain: false }), route('b', b.baseUrl)]);
    expect(disabled).toEqual([{ id: 'a', reason: 'cross_border', message: expect.stringMatching(/路由 a 在境外/) }]);
    expect(l.routes.map((r) => r.route.id)).toEqual(['b']);
    expect(l.ordered('conclude').map((r) => r.route.id)).toEqual(['b']);
    expect(() => l.route('a')).toThrow(/没有路由 a/);
    expect(l.unavailableReason()).toBeNull();
    // a 在配置中排在前面，并且也备好了录制的响应：如果 a 被尝试，它会先收到请求
    a.enqueue(fixture(P, 'chat-json-schema'));
    b.enqueue(fixture(P, 'chat-json-schema'));
    const r = await session(l).structured('conclude', base('card:1 says api errors'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'b' });
    expect(a.received).toHaveLength(0);
    expect(records.map((x) => x.routeId)).toEqual(['b']);
  });

  it('全部路由被禁用：模型层照常构造并给出降级原因，调用不发出任何请求', async () => {
    const { l } = partitioned([route('a', a.baseUrl, { in_domain: false })]);
    expect(l.routes).toHaveLength(0);
    expect(l.allRoutesInTopology()).toBe(false);
    expect(l.unavailableReason()).toMatch(/没有可用的模型路由：路由 a 在境外.*阶段 B 不运行，只出阶段 A/);
    a.enqueue(fixture(P, 'chat-json-schema'));
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({
      ok: false,
      reason: 'egress_blocked',
      detail: expect.stringMatching(/没有可用的模型路由/),
    });
    expect(a.received).toHaveLength(0);
    expect(records).toHaveLength(0);
  });

  it('全部常规路由被禁用时只出阶段 A：兜底路由只在常规路由因故障域提前熔断时使用（ADR 0152）', () => {
    const { l } = partitioned([
      route('overseas', a.baseUrl, { in_domain: false }),
      route('spare', b.baseUrl, { role: 'last_resort' }),
    ]);
    expect(l.regular).toHaveLength(0);
    expect(l.lastResort.map((r) => r.route.id)).toEqual(['spare']);
    expect(l.unavailableReason()).toMatch(
      /^没有可用的常规模型路由：路由 overseas 在境外.*；兜底路由 spare 只在常规路由因故障域提前熔断时使用。阶段 B 不运行，只出阶段 A$/,
    );
  });

  it('出站检查本身不放宽：被禁用的路由构造不出客户端，严格构造仍然拒绝，每次请求都重新检查', async () => {
    const egress = strict();
    const overseas = route('a', a.baseUrl, { in_domain: false });
    expect(() => egress.client(overseas, 'local', 90_000)).toThrow(EgressBlocked);
    expect(() => buildRuntimes(inputs([overseas, route('b', b.baseUrl)]), egress)).toThrow(EgressBlocked);
    // 构造后路由变为境外（例如配置对象被改动）：请求在出站模块里被拦下，不到达服务端
    const changed = route('c', a.baseUrl);
    const client = egress.client(changed, 'local', 90_000);
    changed.in_domain = false;
    a.enqueue(fixture(P, 'chat-json-schema'));
    const err = await client.chat.completions
      .create({ model: 'qwen3-1.7b', messages: [{ role: 'user', content: 'x' }] })
      .then(
        () => null,
        (e: unknown) => e,
      );
    const blocked = err instanceof EgressBlocked ? err : (err as { cause?: unknown } | null)?.cause;
    expect(blocked).toBeInstanceOf(EgressBlocked);
    expect((blocked as EgressBlocked).reason).toBe('cross_border');
    expect(a.received).toHaveLength(0);
  });
});

describe('预算与期限', () => {
  it('研判合计上限截停，不发出请求', async () => {
    const tiny: BudgetConfig = { ...DEFAULT_BUDGET, perResearchInputTokens: 10 };
    const r = await session(layer([route('a', a.baseUrl)], { budget: tiny })).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'budget' });
    expect(a.received).toHaveLength(0);
  });

  it('阶段单次上限是裁剪目标：没有可裁剪的内容时按研判剩余预算照常发送', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    const tiny: BudgetConfig = {
      ...DEFAULT_BUDGET,
      stages: { ...DEFAULT_BUDGET.stages, conclude: { inputTokens: 10, outputTokens: 4096 } },
    };
    const r = await session(layer([route('a', a.baseUrl)], { budget: tiny })).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true });
    expect(a.received).toHaveLength(1);
  });

  it('超出窗口与预算时按裁剪顺序裁掉低优先级片段，写进调用记录与说明', async () => {
    a.enqueue(fixture(P, 'chat-json-schema'));
    const big = 'x'.repeat(40_000);
    const seg = (text: string, rank: number, label: string): Segment => ({
      text,
      categories: ['knowledge'],
      egress: 'allow',
      trim: { rank, label, next: () => null },
    });
    // 参考案例先裁，其次知识；证据卡保留
    const req: Omit<LlmRequest, 'output'> = {
      items: [
        { type: 'system', segments: [{ text: 'You are an SRE assistant.', categories: [], egress: 'allow' }] },
        {
          type: 'user',
          segments: [
            { text: 'CARDS card:1 api errors', categories: ['metrics'], egress: 'allow' },
            seg(`KNOWLEDGE ${big}`, 2, '知识条目 1 条'),
            seg(`CASES ${big}`, 1, '参考案例 1 条'),
          ],
        },
      ],
      maxOutputTokens: 4096,
    };
    const budget: BudgetConfig = {
      ...DEFAULT_BUDGET,
      stages: { ...DEFAULT_BUDGET.stages, conclude: { inputTokens: 25_000, outputTokens: 4096 } },
    };
    const r = await session(layer([route('a', a.baseUrl, { dialect_profile: 'deepseek' })], { budget })).structured(
      'conclude',
      req,
      OUTPUT,
    );
    expect(r).toMatchObject({ ok: true });
    const sent = a.received[0]?.body as string;
    expect(sent).toContain('CARDS card:1');
    expect(sent).toContain('KNOWLEDGE');
    expect(sent).not.toContain('CASES');
    expect(records[0]?.note).toMatch(/裁掉了：参考案例 1 条/);
    expect(r.ok && r.notes[0]).toMatch(/参考案例 1 条/);
  });

  it('剩余时间不足时不再调用', async () => {
    const r = await session(layer([route('a', a.baseUrl)]), [], 1000).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: false, reason: 'deadline' });
  });

  it('上下文不足时跳过该路由', async () => {
    b.enqueue(fixture(P, 'chat-json-schema'));
    const l = layer([route('a', a.baseUrl), route('b', b.baseUrl)]);
    const rt = l.route('a');
    rt.profile = { ...declaredProfile('llamacpp'), context_tokens: 1024 };
    const r = await session(l).structured('conclude', base('x'), OUTPUT);
    expect(r).toMatchObject({ ok: true, routeId: 'b' });
    expect(records[0]).toMatchObject({ routeId: 'a', errorKind: 'context' });
  });
});
