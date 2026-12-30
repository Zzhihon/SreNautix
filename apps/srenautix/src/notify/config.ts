// notify 的配置段（server 的 notify 与重建评测的 reconstruct.notify 共用的部分也在这里）；config/server.ts 只组装
import { z } from 'zod';
import type { UrgencyLevel } from './ports.js';
import { alertMatcher, type AlertMatcher } from '../alerts/business-impact.js';
import { duration, path, url } from '../kernel/config-schema.js';
import { ConfigError, parseDuration } from '../kernel/files.js';
import type { ExternalRootSettings } from './external.js';

const telegram = z
  .object({
    enabled: z.boolean().default(false),
    bot_token_file: path,
    api_base: url.default('https://api.telegram.org'),
    chats: z.array(z.object({ id: z.number().int(), language: z.enum(['zh', 'en']).default('zh') }).strict()).min(1),
    // none：只发送和编辑，不接收更新（与其他服务共用同一个 bot 时使用）；webhook：Telegram 推送到 /v1/channels/telegram/webhook；polling：长轮询 getUpdates（选主）
    updates: z.enum(['none', 'webhook', 'polling']).default('none'),
    webhook_secret_file: path.optional(),
    messages_per_minute: z.number().int().min(1).max(30).default(20),
    edit_gap: duration.default('3s'),
  })
  .strict();

// 标签条件：标签名 → 允许的取值（每个键都要满足，取值之一即可）
const labelMatch = z.record(z.string().min(1), z.array(z.string().min(1)).min(1));

const EXTERNAL_ROOTS_DEFAULT = {
  enabled: true,
  mode: 'digest' as 'digest' | 'handoff',
  period: '1h',
  grace: '30s',
  components: [] as string[],
  alert_labels: {} as Record<string, string[]>,
  business_impact: {
    impact_cards: true,
    within: '30m',
    topology_hops: 6,
  },
};

// 外部上游的周期汇总（ADR 0147）：根因是领域包声明 external 的组件类型（例如模型服务方）、components 列出的组件，
// 或全部成员告警都满足 alert_labels 的事件，不逐条推送、不开 issue，每个周期（按 UTC 对齐，1h 即整点）汇总一条；
// 同时有与这个上游事件相关的业务影响（ADR 0150：notify.business_impact_alerts 定义的业务影响告警（ADR 0166），或
// impact_cards 为 true 时其他事件异常的影响卡，在上游事件开始后 within 之内开始，或组件沿依赖边 topology_hops 跳以内到达
// 上游根因；本事件异常的影响卡）时照常即时推送。grace 是周期结束后等待多久再统计与发送（0s 到 120s），只影响 server
// 发送汇总的时刻。
// mode 为 handoff 时（ADR 0210）外部上游交给其他系统（例如 GatePulse）通知：这类事件不推送、不汇总、不开 issue，
// 不论有没有业务影响；business_impact 与 period、grace 不再起作用
const externalRoots = z
  .object({
    enabled: z.boolean().default(true),
    mode: z.enum(['digest', 'handoff']).default('digest'),
    period: duration.default('1h'),
    grace: duration.default('30s'),
    components: z.array(z.string().min(1)).default([]),
    alert_labels: labelMatch.default({}),
    business_impact: z
      .object({
        impact_cards: z.boolean().default(true),
        within: duration.default('30m'),
        // 0 时不按拓扑判定
        topology_hops: z.number().int().min(0).max(12).default(6),
      })
      .strict()
      .default({ impact_cards: true, within: '30m', topology_hops: 6 }),
  })
  .strict();

/** IANA 时区名：Intl 能用它格式化时间 */
function validTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}
export type ExternalRootsConfig = z.infer<typeof externalRoots>;

/**
 * 推送规则中可以复用的两项：推送的严重度与外部上游的周期汇总。server 的 notify 与重建评测的 reconstruct.notify
 * （ADR 0175）同一写法
 */
export const notifySeverities = z.array(z.enum(['critical', 'warning', 'info'])).default(['critical', 'warning']);
export const notifyDigest = z
  .object({ external_roots: externalRoots.default(EXTERNAL_ROOTS_DEFAULT) })
  .strict()
  .default({ external_roots: EXTERNAL_ROOTS_DEFAULT });

/** 重建评测的 reconstruct.notify（ADR 0175）：推送的严重度与外部上游的周期汇总，默认值与 server 相同 */
export const notifyRules = z.object({ severities: notifySeverities, digest: notifyDigest }).strict();
export type NotifyRulesConfig = z.infer<typeof notifyRules>;
export const NOTIFY_RULES_DEFAULT: NotifyRulesConfig = {
  severities: ['critical', 'warning'],
  digest: { external_roots: EXTERNAL_ROOTS_DEFAULT },
};

/** notify.digest.external_roots 与业务影响告警 → 外部上游的分类设置（notify/external.ts 的 ExternalRoots） */
export function externalRootSettings(
  xr: ExternalRootsConfig,
  businessImpactAlerts: readonly AlertMatcher[],
  path = 'notify.digest.external_roots',
): ExternalRootSettings {
  return {
    enabled: xr.enabled,
    handoff: xr.mode === 'handoff',
    periodMs: parseDuration(`${path}.period`, xr.period),
    components: xr.components,
    alertLabels: xr.alert_labels,
    impact: {
      alerts: businessImpactAlerts,
      impactCards: xr.business_impact.impact_cards,
      withinMs: parseDuration(`${path}.business_impact.within`, xr.business_impact.within),
      topologyHops: xr.business_impact.topology_hops,
    },
  };
}

const feishu = z
  .object({
    enabled: z.boolean().default(false),
    api_base: url.default('https://open.feishu.cn'),
    app_id: z.string().min(1),
    app_secret_file: path,
    encrypt_key_file: path.optional(),
    verification_token_file: path,
    chats: z
      .array(z.object({ chat_id: z.string().min(1), language: z.enum(['zh', 'en']).default('zh') }).strict())
      .min(1),
    messages_per_minute: z.number().int().min(1).max(100).default(100),
    messages_per_second: z.number().int().min(1).max(5).default(5),
    edit_gap: duration.default('1s'),
    // 聊天账号与控制台使用同一个飞书身份源时，按 union_id 自动绑定
    auto_link_union_id: z.boolean().default(false),
  })
  .strict();

export const WAKEUP_WEBHOOK_FORMATS = ['generic', 'bark', 'ntfy', 'feishu', 'dingtalk'] as const;
export type WakeupWebhookFormat = (typeof WAKEUP_WEBHOOK_FORMATS)[number];

const wakeupWebhook = z
  .object({
    name: z.string().regex(/^[a-z0-9][a-z0-9_-]{0,62}$/, 'webhook 名称只能包含小写字母、数字、连字符与下划线'),
    // 二选一：直接填地址，或从挂载的 Secret 文件读取（含密钥的 webhook 地址放 Secret，不进 ConfigMap）
    url: url.optional(),
    url_file: path.optional(),
    format: z.enum(WAKEUP_WEBHOOK_FORMATS).default('generic'),
    bearer_token_file: path.optional(),
    headers: z.record(z.string().min(1), z.string()).default({}),
    timeout: duration.default('10s'),
  })
  .strict()
  .refine((w) => Boolean(w.url) !== Boolean(w.url_file), {
    message: 'webhook 需要且只能给出 url 或 url_file 之一',
  });

export type WakeupWebhookConfig = z.infer<typeof wakeupWebhook>;

export const DEFAULT_P0_WAKEUP = {
  enabled: false,
  after: '5m',
  repeat_intervals: [] as string[],
  max_repeats: 3,
  telegram_ping: true,
  webhooks: [] as WakeupWebhookConfig[],
  alerts: [] as AlertMatcher[],
};

/**
 * P0 业务影响事件的升级唤醒（未认领，并且有触发中的 alerts 或 business_impact 告警的事件）：
 * 超过 after 后响铃回复 Telegram 原消息（disable_notification: false）和/或调用外部升级 webhook，
 * 按 repeat_interval 或 repeat_intervals 冷却、24 小时内最多 max_repeats 次，一旦认领或恢复立即停止。默认关闭。
 */
export const p0WakeupConfig = z
  .object({
    enabled: z.boolean().default(false),
    after: duration.default('5m'),
    // 固定间隔；要逐次拉长时用 repeat_intervals：第 n 次之后等第 n 项，用完后沿用最后一项（ADR 0218）
    repeat_interval: duration.optional(),
    repeat_intervals: z.array(duration).max(20).default([]),
    // 一个事件 24 小时内最多提醒的次数
    max_repeats: z.number().int().min(1).max(20).default(3),
    telegram_ping: z.boolean().default(true),
    webhooks: z.array(wakeupWebhook).default([]),
    // 只有命中这里任一项的触发中告警才唤醒（ADR 0218）；为空时沿用 notify.business_impact_alerts
    alerts: z.array(alertMatcher).default([]),
  })
  .strict();

export type P0WakeupConfig = z.infer<typeof p0WakeupConfig>;

/** P1 提醒（ADR 0218）：与 p0_wakeup 写法相同，名单必须给出；有触发中的 P0 告警时不提醒 */
export const DEFAULT_P1_REMINDER = { ...DEFAULT_P0_WAKEUP, after: '1h', max_repeats: 2 };
export const p1ReminderConfig = p0WakeupConfig.extend({
  after: duration.default('1h'),
  max_repeats: z.number().int().min(1).max(20).default(2),
});

/** 相邻两次唤醒的间隔，至少一项 */
export function wakeupIntervalsMs(w: P0WakeupConfig): number[] {
  const list = w.repeat_intervals.length ? w.repeat_intervals : [w.repeat_interval ?? w.after];
  return list.map((d) => parseDuration('notify.p0_wakeup.repeat_intervals', d));
}

/** 校验 notify.p0_wakeup 与 notify.p1_reminder 的跨字段约束 */
export function validateP0WakeupConfig(w: P0WakeupConfig, name = 'p0_wakeup'): void {
  const afterMs = parseDuration(`notify.${name}.after`, w.after);
  if (afterMs > 24 * 3_600_000) {
    throw new ConfigError(`notify.${name}.after 不能超过 24h`);
  }
  if (w.repeat_interval && w.repeat_intervals.length) {
    throw new ConfigError(`notify.${name}.repeat_interval 与 repeat_intervals 只能给出一个`);
  }
  if (w.max_repeats > 1 && wakeupIntervalsMs(w).some((ms) => ms < 1_000 || ms > 24 * 3_600_000)) {
    throw new ConfigError(
      `notify.${name} 的 repeat_interval、repeat_intervals（或都未填时的 after）在 max_repeats > 1 时必须在 1s 与 24h 之间`,
    );
  }
  const seen = new Set<string>();
  for (const h of w.webhooks) {
    if (seen.has(h.name)) {
      throw new ConfigError(`notify.p0_wakeup.webhooks 存在重复名称 ${h.name}`);
    }
    seen.add(h.name);
    const timeoutMs = parseDuration(`notify.${name}.webhooks.${h.name}.timeout`, h.timeout);
    if (timeoutMs < 1_000 || timeoutMs > 60_000) {
      throw new ConfigError(`notify.${name}.webhooks.${h.name}.timeout 必须在 1s 与 60s 之间`);
    }
  }
  if (w.enabled && !w.telegram_ping && w.webhooks.length === 0) {
    throw new ConfigError(`notify.${name}.enabled=true 需要开启 telegram_ping 或至少配置一个 webhooks`);
  }
}

/** server 配置的 notify 段 */
export const notifyConfig = z
  .object({
    // 每条消息开头的前缀，例如 "[影子]"
    prefix: z.string().default(''),
    // 消息里时间的时区（IANA 名，例如 Asia/Shanghai）；时间后面写 UTC 或与 UTC 的偏移（UTC+8）
    time_zone: z.string().default('UTC').refine(validTimeZone, { message: 'notify.time_zone 不是 IANA 时区名' }),
    severities: notifySeverities,
    resolved_retention: duration.default('6h'),
    telegram: telegram.optional(),
    feishu: feishu.optional(),
    digest: notifyDigest,
    // 业务影响告警（ADR 0166）：满足任一项的告警。首条消息时延的 business_impact 标签（ADR 0159）、外部上游汇总的
    // 业务影响（ADR 0150）、处置推导中业务受影响时不给 ignore（ADR 0163）与计划内退役判为 ignore 的前提（ADR 0167）
    // 都用它。为空时没有业务影响告警
    business_impact_alerts: z.array(alertMatcher).default([]),
    // P0 业务影响事件升级唤醒（默认关闭）
    p0_wakeup: p0WakeupConfig.default(DEFAULT_P0_WAKEUP),
    // P1 事件的提醒（默认关闭）
    p1_reminder: p1ReminderConfig.default(DEFAULT_P1_REMINDER),
  })
  .strict()
  .default({
    prefix: '',
    time_zone: 'UTC',
    severities: ['critical', 'warning'],
    resolved_retention: '6h',
    digest: { external_roots: EXTERNAL_ROOTS_DEFAULT },
    business_impact_alerts: [],
    p0_wakeup: DEFAULT_P0_WAKEUP,
    p1_reminder: DEFAULT_P1_REMINDER,
  });
export type NotifyConfig = z.infer<typeof notifyConfig>;

/** 各级紧急告警的名单；没有启用的一级为空。p0 没有给出名单时沿用 business_impact_alerts */
export function urgencyAlerts(n: NotifyConfig): Record<UrgencyLevel, readonly AlertMatcher[]> {
  const { p0_wakeup: p0, p1_reminder: p1 } = n;
  return {
    p0: !p0.enabled ? [] : p0.alerts.length ? p0.alerts : n.business_impact_alerts,
    p1: p1.enabled ? p1.alerts : [],
  };
}
