import { describe, expect, it } from 'vitest';
import { TelegramAdapter } from '../../src/channels/telegram/adapter.js';
import { renderIncident } from '../../src/channels/telegram/render.js';
import type { TelegramClient } from '../../src/channels/telegram/client.js';
import type { SendMessageParams } from '../../src/channels/telegram/types.js';
import { parseServerConfig } from '../../src/config/server.js';
import { ServerMetrics } from '../../src/kernel/metrics.js';
import type { ChannelAdapter, ChatTarget, Language } from '../../src/notify/channel.js';
import { p0WakeupConfig, p1ReminderConfig } from '../../src/notify/config.js';
import type { DesiredIncidentMessage, Urgency } from '../../src/notify/ports.js';
import { urgencyOf } from '../../src/notify/source.js';
import { ChannelLimiter } from '../../src/notify/ratelimit.js';
import {
  buildWebhookRequest,
  dispatchWebhook,
  MemoryWakeupStore,
  P0WakeupService,
  type ChatMessageRef,
  type FetchLike,
  type ResolvedWebhookTarget,
} from '../../src/notify/wakeup.js';

const T0 = Date.parse('2026-12-25T05:00:00Z');
const INC_ID = '11111111-2222-4333-8444-555555555555';
const CHAT_ID = '-1004459603773';

function minimalServerConfig(notify: Record<string, unknown> = {}) {
  return {
    cluster_id: 'cchp',
    profile: 'observe',
    public_url: 'https://srenautix.example.com',
    ingest: { sources: [{ id: 'am', kind: 'alertmanager', token_file: '/t' }] },
    datasources: { prometheus: { url: 'http://127.0.0.1:9' } },
    packs: { dirs: ['/packs'] },
    callers: { tokens_file: '/callers.yaml' },
    identity: { bindings_dir: '/bindings' },
    audit: { checkpoint_key_file: '/checkpoint.pem' },
    notify,
  };
}

function makeIncident(over: Partial<DesiredIncidentMessage> & { version?: number } = {}): DesiredIncidentMessage {
  const version = over.version ?? 1;
  return {
    incidentId: over.incidentId ?? INC_ID,
    clusterId: 'cchp',
    label: 'StatefulSet:cchp-prod/gateway:2026-12-25T05:00:00Z',
    severity: 'critical',
    state: 'firing',
    firstFiringAt: new Date(T0),
    endedAt: null,
    lane: 'urgent',
    language: 'zh',
    urgency: { level: 'p0', alerts: [{ text: 'API 过半请求失败：5xx 占比 62%', since: new Date(T0) }] },
    claimed: false,
    message: {
      incident_id: over.incidentId ?? INC_ID,
      incident_version: version,
      prefix: '',
      severity: 'critical',
      title: 'gateway 5xx 异常升高',
      banner: null,
      sections: [],
      buttons: [],
    },
    targets: [],
    ...over,
  };
}

interface SentTelegramWakeup {
  chat: ChatTarget;
  text: string;
  replyToExternalId?: string | null;
  urlButton?: { label: string; url: string } | null;
}

function makeFakeTelegram(chats: ChatTarget[] = [{ channel: 'telegram', chat: CHAT_ID, language: 'zh' }]) {
  const sent: SentTelegramWakeup[] = [];
  const adapter: ChannelAdapter = {
    channel: 'telegram',
    receivesCallbacks: true,
    chats,
    limits: { perChatPerMinute: 20, perAppPerMinute: null, perAppPerSecond: null, editGapMs: 3_000 },
    renderIncident: () => ({ payload: {}, hash: 'h', buttons: [] }),
    renderDigest: () => ({ payload: {}, hash: 'h', buttons: [] }),
    renderExternalDigest: () => ({ payload: {}, hash: 'h', buttons: [] }),
    send: async () => '1',
    sendWakeup: async (chat, text, opts) => {
      sent.push({ chat, text, replyToExternalId: opts?.replyToExternalId, urlButton: opts?.urlButton });
      return String(900 + sent.length);
    },
    edit: async () => undefined,
    classify: () => ({ kind: 'api' }),
    plain: () => null,
  };
  return { adapter, sent };
}

describe('notify.p0_wakeup 配置解析与校验', () => {
  it('默认关闭，零破坏兼容既有配置', () => {
    const c = parseServerConfig(minimalServerConfig());
    expect(c.notify.p0_wakeup).toMatchObject({
      enabled: false,
      after: '5m',
      max_repeats: 3,
      telegram_ping: true,
      webhooks: [],
    });
  });

  it('校验 url 与 url_file 二选一、webhook 名称唯一、启用时至少有一种目标', () => {
    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          p0_wakeup: { enabled: true, telegram_ping: false, webhooks: [] },
        }),
      ),
    ).toThrow(/需要开启 telegram_ping 或至少配置一个 webhooks/);

    expect(() =>
      p0WakeupConfig.parse({
        enabled: true,
        webhooks: [{ name: 'a', url: 'https://a.example.com', url_file: '/f' }],
      }),
    ).toThrow(/url 或 url_file 之一/);

    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          p0_wakeup: {
            enabled: true,
            webhooks: [
              { name: 'dup', url: 'https://a.example.com' },
              { name: 'dup', url: 'https://b.example.com' },
            ],
          },
        }),
      ),
    ).toThrow(/重复名称/);

    expect(() =>
      parseServerConfig(
        minimalServerConfig({
          p0_wakeup: { enabled: true, after: '0s', max_repeats: 3, telegram_ping: true },
        }),
      ),
    ).toThrow(/repeat_interval/);
  });
});

describe('buildWebhookRequest 多格式兼容与脱敏', () => {
  const sampleEvent = {
    event: 'p0_wakeup' as const,
    incident_id: INC_ID,
    incident_label: 'StatefulSet:cchp-prod/gateway',
    cluster_id: 'cchp',
    severity: 'critical',
    state: 'firing',
    title: '[P0 唤醒 #1/3] gateway 5xx',
    body: '业务影响事件持续 5 分钟仍未认领且未恢复。',
    url: 'https://srenautix.example.com/incidents/111',
    attempt: 1,
    max_repeats: 3,
    first_firing_at: '2026-12-25T05:00:00.000Z',
    sent_at: '2026-12-25T05:05:00.000Z',
    language: 'zh' as const,
  };

  it('支持 generic / bark / ntfy / feishu / dingtalk 格式与 bearer token', () => {
    const base: Omit<ResolvedWebhookTarget, 'format'> = {
      name: 'hook',
      url: 'https://hook.example.com/secret-token-123',
      bearerToken: 'my-secret-bearer',
      headers: { 'x-custom': '1' },
      timeoutMs: 5_000,
    };

    const generic = buildWebhookRequest({ ...base, format: 'generic' }, sampleEvent);
    expect(generic.headers.authorization).toBe('Bearer my-secret-bearer');
    expect(generic.headers['x-custom']).toBe('1');
    expect(JSON.parse(generic.body)).toMatchObject({
      event: 'p0_wakeup',
      incident_id: INC_ID,
      attempt: 1,
      console_url: sampleEvent.url,
    });

    const bark = buildWebhookRequest({ ...base, format: 'bark' }, sampleEvent);
    expect(JSON.parse(bark.body)).toMatchObject({
      title: sampleEvent.title,
      body: sampleEvent.body,
      level: 'timeSensitive',
      sound: 'alarm',
      url: sampleEvent.url,
    });

    const ntfy = buildWebhookRequest({ ...base, format: 'ntfy' }, sampleEvent);
    expect(ntfy.headers.priority).toBe('urgent');
    expect(ntfy.headers.click).toBe(sampleEvent.url);
    expect(ntfy.body).toContain(sampleEvent.title);

    const feishu = buildWebhookRequest({ ...base, format: 'feishu' }, sampleEvent);
    expect(JSON.parse(feishu.body)).toMatchObject({ msg_type: 'text' });

    const dingtalk = buildWebhookRequest({ ...base, format: 'dingtalk' }, sampleEvent);
    expect(JSON.parse(dingtalk.body)).toMatchObject({ msgtype: 'text' });
  });

  it('webhook 错误信息脱敏，不泄露 secret URL 与 bearer token', async () => {
    const target: ResolvedWebhookTarget = {
      name: 'bark-secret',
      url: 'https://api.day.app/SUPER_SECRET_DEVICE_KEY',
      format: 'bark',
      bearerToken: 'SUPER_SECRET_BEARER',
      headers: {},
      timeoutMs: 5_000,
    };
    const failingFetch: FetchLike = async () => {
      throw new Error(`connect failed to ${target.url} with ${target.bearerToken}`);
    };
    await expect(dispatchWebhook(target, sampleEvent, failingFetch)).rejects.toThrow(
      /webhook bark-secret 不可达.*<webhook_url>.*<token>/,
    );
  });
});

describe('P0WakeupService 行为', () => {
  it('非业务影响告警不触发唤醒', async () => {
    const now = T0 + 10 * 60_000;
    const tg = makeFakeTelegram();
    const webhookCalls: unknown[] = [];
    const metrics = new ServerMetrics('server', false);
    const svc = new P0WakeupService({
      config: p0WakeupConfig.parse({ enabled: true, after: '5m', max_repeats: 3, telegram_ping: true }),
      store: new MemoryWakeupStore(),
      metrics,
      prefix: '',
      consoleUrl: 'https://srenautix.example.com',
      telegram: { adapter: tg.adapter, limiter: new ChannelLimiter(tg.adapter.limits, now) },
      webhooks: [
        {
          name: 'oncall',
          url: 'https://hook.example.com/p0',
          format: 'generic',
          bearerToken: null,
          headers: {},
          timeoutMs: 5_000,
        },
      ],
      fetchImpl: async (_url, init) => {
        webhookCalls.push(init?.body);
        return new Response('ok', { status: 200 });
      },
      now: () => now,
    });

    const desired = new Map<Language, DesiredIncidentMessage[]>([['zh', [makeIncident({ urgency: null })]]]);
    const woken = await svc.evaluateOnce(desired);
    expect(woken).toEqual([]);
    expect(tg.sent).toHaveLength(0);
    expect(webhookCalls).toHaveLength(0);
  });

  it('正文写触发唤醒的告警与它自己的持续时间，不用事件标题冒充', async () => {
    const { adapter, sent } = makeFakeTelegram();
    // 事件一小时前因为配置漂移开始，5xx 告警刚触发
    const since = new Date(T0 + 60 * 60_000);
    const incident = makeIncident({
      urgency: {
        level: 'p0',
        alerts: [
          { text: 'API 过半请求失败：5xx 占比 62%', since },
          { text: '公网入口探测失败', since },
        ],
      },
    });
    incident.message.title = 'Application argocd/release-workflows · 3 条告警';
    let now = since.getTime() + 60_000;
    const service = new P0WakeupService({
      config: p0WakeupConfig.parse({ enabled: true, after: '5m' }),
      store: new MemoryWakeupStore(),
      metrics: new ServerMetrics('server', false),
      prefix: '',
      consoleUrl: null,
      telegram: { adapter, limiter: new ChannelLimiter(adapter.limits, now) },
      webhooks: [],
      now: () => now,
    });
    const desired = new Map<Language, DesiredIncidentMessage[]>([['zh', [incident]]]);
    expect(await service.evaluateOnce(desired)).toEqual([]);
    now = since.getTime() + 6 * 60_000;
    expect(await service.evaluateOnce(desired)).toEqual([INC_ID]);
    expect(sent[0]!.text.split('\n')).toEqual([
      '🚨🚨🚨 <b>P0 紧急 · 立即处理</b> 🚨🚨🚨',
      '',
      '<b>API 过半请求失败：5xx 占比 62%</b>',
      '• 公网入口探测失败',
      '',
      '⏱ <b>已持续 6 分钟 · 无人认领</b>',
      '👉 请在上面的原消息点「我来处理」，认领后停止提醒。',
      '',
      '第 1/3 次提醒 · 5 分钟后再次提醒',
      '所属事件：Application argocd/release-workflows · 3 条告警',
    ]);
  });

  it('唤醒告警恢复后停止，同一事件里再次触发时重新等待并唤醒', async () => {
    const { adapter, sent } = makeFakeTelegram();
    let now = T0;
    const service = new P0WakeupService({
      config: p0WakeupConfig.parse({ enabled: true, after: '5m', repeat_interval: '30m' }),
      store: new MemoryWakeupStore(),
      metrics: new ServerMetrics('server', false),
      prefix: '',
      consoleUrl: null,
      telegram: { adapter, limiter: new ChannelLimiter(adapter.limits, now) },
      webhooks: [],
      now: () => now,
    });
    const at = async (minute: number, since: number | null) => {
      now = T0 + minute * 60_000;
      const urgency: Urgency | null =
        since === null ? null : { level: 'p0', alerts: [{ text: '5xx', since: new Date(T0 + since * 60_000) }] };
      return service.evaluateOnce(new Map([['zh', [makeIncident({ urgency })]]]));
    };
    expect(await at(5, 0)).toEqual([INC_ID]);
    expect(await at(8, null)).toEqual([]);
    // 再次触发：5 分钟到了，但离上次提醒不足 repeat_interval
    expect(await at(20, 12)).toEqual([]);
    expect(await at(35, 12)).toEqual([INC_ID]);
    expect(sent.map((s) => /第 \d\/\d 次/.exec(s.text)?.[0])).toEqual(['第 1/3 次', '第 2/3 次']);
  });

  it('间隔按 10m、20m、30m、1h 拉长，24 小时内最多 5 次，跨越恢复与重开', async () => {
    const { adapter, sent } = makeFakeTelegram();
    let now = T0;
    const service = new P0WakeupService({
      config: p0WakeupConfig.parse({
        enabled: true,
        after: '5m',
        repeat_intervals: ['10m', '20m', '30m', '1h'],
        max_repeats: 5,
      }),
      store: new MemoryWakeupStore(),
      metrics: new ServerMetrics('server', false),
      prefix: '',
      consoleUrl: null,
      telegram: { adapter, limiter: new ChannelLimiter(adapter.limits, now) },
      webhooks: [],
      now: () => now,
    });
    const rang: number[] = [];
    for (let minute = 0; minute <= 27 * 60; minute += 1) {
      now = T0 + minute * 60_000;
      // 第 6 小时恢复 10 分钟后再次触发，第 8 小时事件重开
      const quiet = minute >= 360 && minute < 370;
      const incident = makeIncident({
        version: minute < 480 ? 1 : 2,
        urgency: quiet
          ? null
          : { level: 'p0', alerts: [{ text: '5xx', since: new Date(T0 + (minute < 360 ? 0 : 370 * 60_000)) }] },
      });
      if ((await service.evaluateOnce(new Map([['zh', [incident]]]))).length) {
        rang.push(minute);
      }
    }
    // 离上次提醒满 24 小时后开始新的一轮
    const nextDay = 125 + 24 * 60;
    expect(rang).toEqual([5, 15, 35, 65, 125, nextDay, nextDay + 10, nextDay + 30]);
    expect(sent[4]!.text).toContain('第 5/5 次提醒 · 24 小时内最后一次');
  });

  it('首条消息以 P0 标识和告警开头；认领后标为处理中，恢复后不再显示', () => {
    const chat: ChatTarget = { channel: 'telegram', chat: CHAT_ID, language: 'zh' };
    const lines = (over: Partial<DesiredIncidentMessage>) =>
      (renderIncident(chat, makeIncident(over), [], null, { callbacks: false }).payload as { text: string }).text.split(
        '\n',
      );
    expect(lines({}).slice(0, 3)).toEqual([
      '🚨🚨🚨 <b>P0 紧急 · 立即处理</b> 🚨🚨🚨',
      '<b>API 过半请求失败：5xx 占比 62%</b>',
      '<b>[严重] gateway 5xx 异常升高</b>',
    ]);
    expect(lines({ claimed: true })[0]).toContain('P0 紧急 · 处理中');
    expect(lines({ urgency: null })[0]).toBe('<b>[严重] gateway 5xx 异常升高</b>');
    expect(lines({ state: 'resolved', endedAt: new Date(T0) })[0]).not.toContain('P0');
  });

  it('只有命中名单的触发中告警才唤醒', () => {
    const alert = (alertname: string, status: 'firing' | 'resolved', starts_at: string) => ({
      alertname,
      status,
      starts_at,
      labels: { alertname, severity: 'critical', layer: 'L2' },
      annotations: { summary: `${alertname} 摘要` },
    });
    const alerts = [
      alert('KubeStatefulSetRolloutStuck', 'firing', '2026-12-25T05:00:00Z'),
      alert('CCHPGatewayServerErrorsHigh', 'firing', '2026-12-25T05:10:00Z'),
      alert('PublicEndpointProbeFailed', 'resolved', '2026-12-25T05:01:00Z'),
    ];
    const list = p0WakeupConfig.parse({
      alerts: [{ labels: { alertname: ['CCHPGatewayServerErrorsHigh', 'PublicEndpointProbeFailed'] } }],
    }).alerts;
    const p1 = p1ReminderConfig.parse({ alerts: [{ labels: { severity: ['critical'] } }] }).alerts;
    const names = (u: Urgency | null) => [u?.level, u?.alerts.map((a) => a.text)];
    expect(names(urgencyOf(alerts, { p0: list, p1 }))).toEqual(['p0', ['CCHPGatewayServerErrorsHigh 摘要']]);
    // P0 告警没有触发时按 P1，列出命中的全部告警
    expect(names(urgencyOf(alerts.slice(0, 1), { p0: list, p1 }))).toEqual([
      'p1',
      ['KubeStatefulSetRolloutStuck 摘要'],
    ]);
    expect(urgencyOf(alerts, {})).toBeNull();
  });

  it('P1 每小时提醒一次、24 小时内最多 2 次，样式与 P0 不同，P0 事件不由它提醒', async () => {
    const { adapter, sent } = makeFakeTelegram();
    let now = T0;
    const service = new P0WakeupService({
      level: 'p1',
      config: p1ReminderConfig.parse({ enabled: true }),
      store: new MemoryWakeupStore(),
      metrics: new ServerMetrics('server', false),
      prefix: '',
      consoleUrl: null,
      telegram: { adapter, limiter: new ChannelLimiter(adapter.limits, now) },
      webhooks: [],
      now: () => now,
    });
    const p1 = makeIncident({
      urgency: { level: 'p1', alerts: [{ text: '发布卡在滚动更新', since: new Date(T0) }] },
    });
    const rang: number[] = [];
    for (let minute = 0; minute < 24 * 60; minute += 5) {
      now = T0 + minute * 60_000;
      if ((await service.evaluateOnce(new Map([['zh', [p1, makeIncident({ incidentId: 'p0' })]]]))).length) {
        rang.push(minute);
      }
    }
    expect(rang).toEqual([60, 120]);
    expect(sent[0]!.text.split('\n').slice(0, 3)).toEqual([
      '🟠 <b>P1 重要 · 当天处理</b> 🟠',
      '',
      '<b>发布卡在滚动更新</b>',
    ]);
  });

  it('未认领业务影响事件超过 after 后响铃回复 Telegram 并触发 webhook，遵守冷却与 max_repeats', async () => {
    let now = T0;
    const tg = makeFakeTelegram();
    const webhookCalls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const metrics = new ServerMetrics('server', false);
    const svc = new P0WakeupService({
      config: p0WakeupConfig.parse({
        enabled: true,
        after: '5m',
        repeat_interval: '5m',
        max_repeats: 3,
        telegram_ping: true,
      }),
      store: new MemoryWakeupStore(),
      metrics,
      prefix: '',
      consoleUrl: 'https://srenautix.example.com',
      telegram: { adapter: tg.adapter, limiter: new ChannelLimiter(tg.adapter.limits, now) },
      webhooks: [
        {
          name: 'bark',
          url: 'https://bark.example.com/key',
          format: 'bark',
          bearerToken: null,
          headers: {},
          timeoutMs: 5_000,
        },
      ],
      fetchImpl: async (url, init) => {
        webhookCalls.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
        return new Response('ok', { status: 200 });
      },
      now: () => now,
    });

    const inc = makeIncident();
    const desired = new Map<Language, DesiredIncidentMessage[]>([['zh', [inc]]]);
    const refs = new Map<string, ChatMessageRef[]>([
      [INC_ID, [{ chat: CHAT_ID, externalId: '777', firstDeliveredAt: new Date(T0 + 10_000) }]],
    ]);

    // 宽限期内（距首条消息送达 4m59s）不触发
    now = T0 + 10_000 + 4 * 60_000 + 59_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([]);
    expect(tg.sent).toHaveLength(0);

    // 满 5m 触发第 1 次：回复原消息 777
    now = T0 + 10_000 + 5 * 60_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([INC_ID]);
    expect(tg.sent).toHaveLength(1);
    expect(tg.sent[0]).toMatchObject({
      replyToExternalId: '777',
      urlButton: { label: '🚨 立即查看事件', url: `https://srenautix.example.com/incidents/${INC_ID}` },
    });
    expect(tg.sent[0]!.text).toContain('第 1/3 次提醒');
    expect(webhookCalls).toHaveLength(1);
    expect(webhookCalls[0]!.body).toMatchObject({ level: 'timeSensitive', sound: 'alarm' });

    // 冷却期内（+4m）不重复触发
    now += 4 * 60_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([]);
    expect(tg.sent).toHaveLength(1);

    // +5m 触发第 2 次、再 +5m 触发第 3 次
    now += 60_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([INC_ID]);
    now += 5 * 60_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([INC_ID]);
    expect(tg.sent).toHaveLength(3);
    expect(webhookCalls).toHaveLength(3);

    // 达到 max_repeats=3 后不再触发
    now += 10 * 60_000;
    expect(await svc.evaluateOnce(desired, refs)).toEqual([]);
    expect(tg.sent).toHaveLength(3);
    expect(webhookCalls).toHaveLength(3);

    const text = await metrics.registry.metrics();
    expect(text).toContain('srenautix_notify_p0_wakeup_total{kind="telegram",target="telegram",outcome="sent"} 3');
    expect(text).toContain('srenautix_notify_p0_wakeup_total{kind="webhook",target="bark",outcome="sent"} 3');
  });

  it('事件被认领（claimed=true）或恢复（state=resolved）后立即停止唤醒；重开（新版本）重新计时', async () => {
    let now = T0;
    const tg = makeFakeTelegram();
    const store = new MemoryWakeupStore();
    const svc = new P0WakeupService({
      config: p0WakeupConfig.parse({
        enabled: true,
        after: '5m',
        repeat_interval: '5m',
        max_repeats: 5,
        telegram_ping: true,
      }),
      store,
      metrics: new ServerMetrics('server', false),
      prefix: '',
      consoleUrl: null,
      telegram: { adapter: tg.adapter, limiter: new ChannelLimiter(tg.adapter.limits, now) },
      webhooks: [],
      now: () => now,
    });

    // 第 1 次唤醒
    now = T0 + 5 * 60_000;
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ claimed: false, state: 'firing', version: 1 })]]]));
    expect(tg.sent).toHaveLength(1);

    // 操作者认领事件后，即使再过 10 分钟也不再唤醒
    now += 10 * 60_000;
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ claimed: true, state: 'firing', version: 1 })]]]));
    expect(tg.sent).toHaveLength(1);
    expect((await store.get(INC_ID))?.stoppedReason).toBe('claimed');

    // 另一事件：先唤醒 1 次后恢复，不再唤醒
    const INC_2 = '22222222-2222-4333-8444-555555555555';
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ incidentId: INC_2, state: 'firing', version: 1 })]]]));
    expect(tg.sent).toHaveLength(2);
    now += 10 * 60_000;
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ incidentId: INC_2, state: 'resolved', version: 1 })]]]));
    expect(tg.sent).toHaveLength(2);
    expect((await store.get(INC_2))?.stoppedReason).toBe('resolved');

    // 同一事件重开（version=2）且未认领：先经历宽限期，再唤醒
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ incidentId: INC_2, state: 'firing', version: 2 })]]]));
    expect(tg.sent).toHaveLength(2);
    now += 5 * 60_000;
    await svc.evaluateOnce(new Map([['zh', [makeIncident({ incidentId: INC_2, state: 'firing', version: 2 })]]]));
    expect(tg.sent).toHaveLength(3);
  });

  it('webhook 失败只记日志与失败指标，不中断 Telegram 响铃提醒与其他 webhook', async () => {
    const now = T0 + 6 * 60_000;
    const tg = makeFakeTelegram();
    const metrics = new ServerMetrics('server', false);
    const okCalls: string[] = [];
    const svc = new P0WakeupService({
      config: p0WakeupConfig.parse({ enabled: true, after: '5m', max_repeats: 3, telegram_ping: true }),
      store: new MemoryWakeupStore(),
      metrics,
      prefix: '',
      consoleUrl: 'https://srenautix.example.com',
      telegram: { adapter: tg.adapter, limiter: new ChannelLimiter(tg.adapter.limits, now) },
      webhooks: [
        {
          name: 'broken',
          url: 'https://broken.example.com/hook',
          format: 'generic',
          bearerToken: null,
          headers: {},
          timeoutMs: 5_000,
        },
        {
          name: 'backup',
          url: 'https://backup.example.com/hook',
          format: 'generic',
          bearerToken: null,
          headers: {},
          timeoutMs: 5_000,
        },
      ],
      fetchImpl: async (url) => {
        if (String(url).includes('broken')) {
          return new Response('upstream error', { status: 500 });
        }
        okCalls.push(String(url));
        return new Response('ok', { status: 200 });
      },
      now: () => now,
    });

    await expect(svc.evaluateOnce(new Map([['zh', [makeIncident()]]]))).resolves.toEqual([INC_ID]);
    // Telegram 响铃与健康的 backup webhook 都成功投递，broken webhook 计入失败指标
    expect(tg.sent).toHaveLength(1);
    expect(okCalls).toEqual(['https://backup.example.com/hook']);
    const text = await metrics.registry.metrics();
    expect(text).toContain('srenautix_notify_p0_wakeup_total{kind="telegram",target="telegram",outcome="sent"} 1');
    expect(text).toContain('srenautix_notify_p0_wakeup_total{kind="webhook",target="broken",outcome="failed"} 1');
    expect(text).toContain('srenautix_notify_p0_wakeup_total{kind="webhook",target="backup",outcome="sent"} 1');
  });

  it('TelegramAdapter.sendWakeup 发送 disable_notification=false 与 reply_parameters 回复原消息', async () => {
    const calls: SendMessageParams[] = [];
    const fakeClient = {
      async sendMessage(p: SendMessageParams) {
        calls.push(p);
        return { message_id: 999, date: 0, chat: { id: Number(CHAT_ID), type: 'supergroup' } };
      },
    } as unknown as TelegramClient;
    const adapter = new TelegramAdapter(
      fakeClient,
      [{ channel: 'telegram', chat: CHAT_ID, language: 'zh' }],
      { perChatPerMinute: 20, perAppPerMinute: null, perAppPerSecond: null, editGapMs: 3_000 },
      '',
    );
    const id = await adapter.sendWakeup(
      { channel: 'telegram', chat: CHAT_ID, language: 'zh' },
      '🔔 [P0 唤醒 #1/3] 业务影响事件仍未认领',
      {
        replyToExternalId: '777',
        urlButton: { label: '查看事件', url: 'https://srenautix.example.com/incidents/1' },
      },
    );
    expect(id).toBe('999');
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      chat_id: Number(CHAT_ID),
      parse_mode: 'HTML',
      disable_notification: false,
      reply_parameters: { message_id: 777, allow_sending_without_reply: true },
      reply_markup: { inline_keyboard: [[{ text: '查看事件', url: 'https://srenautix.example.com/incidents/1' }]] },
    });
  });
});
