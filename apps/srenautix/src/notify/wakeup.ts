import type pg from 'pg';
import { parseDuration, parseHttpUrl, readSecretFile } from '../kernel/files.js';
import { logger } from '../kernel/log.js';
import type { ServerMetrics } from '../kernel/metrics.js';
import type { ChannelAdapter, Language } from './channel.js';
import {
  wakeupIntervalsMs,
  type P0WakeupConfig,
  type WakeupWebhookConfig,
  type WakeupWebhookFormat,
} from './config.js';
import type { DesiredIncidentMessage, UrgencyLevel } from './ports.js';
import type { ChannelLimiter } from './ratelimit.js';
import { clip, oneLine, URGENCY_MARK, urgencyText } from './text.js';
import { escapeHtml } from '../channels/telegram/html.js';

export interface WakeupStateRow {
  incidentId: string;
  incidentVersion: number;
  attempts: number;
  lastSentAt: Date | null;
  stoppedReason: string | null;
  stoppedAt: Date | null;
  createdAt: Date;
}

export interface WakeupStore {
  get(incidentId: string): Promise<WakeupStateRow | null>;
  ensure(incidentId: string, incidentVersion: number, now: Date): Promise<WakeupStateRow>;
  recordAttempt(incidentId: string, incidentVersion: number, attempts: number, now: Date): Promise<void>;
  /** 告警恢复后再次触发：重新等待；次数与上次发送时间保留，24 小时上限跨越恢复与重开 */
  rearm(incidentId: string, incidentVersion: number, now: Date): Promise<void>;
  markStopped(incidentId: string, incidentVersion: number, reason: string, now: Date): Promise<void>;
}

interface DbWakeupRow {
  incident_id: string;
  incident_version: number;
  attempts: number;
  last_sent_at: Date | null;
  stopped_reason: string | null;
  stopped_at: Date | null;
  created_at: Date;
}

const toRow = (r: DbWakeupRow): WakeupStateRow => ({
  incidentId: r.incident_id,
  incidentVersion: r.incident_version,
  attempts: r.attempts,
  lastSentAt: r.last_sent_at,
  stoppedReason: r.stopped_reason,
  stoppedAt: r.stopped_at,
  createdAt: r.created_at,
});

/** PostgreSQL 实现的 P0 唤醒状态存储（${this.table}） */
export class PgWakeupStore implements WakeupStore {
  private readonly table: string;

  constructor(
    private readonly pool: pg.Pool,
    level: UrgencyLevel = 'p0',
  ) {
    this.table = level === 'p0' ? 'server.notify_p0_wakeups' : 'server.notify_p1_reminders';
  }

  async get(incidentId: string): Promise<WakeupStateRow | null> {
    const r = await this.pool.query<DbWakeupRow>(
      `SELECT incident_id, incident_version, attempts, last_sent_at, stopped_reason, stopped_at, created_at
         FROM ${this.table} WHERE incident_id = $1`,
      [incidentId],
    );
    return r.rows[0] ? toRow(r.rows[0]) : null;
  }

  async ensure(incidentId: string, incidentVersion: number, now: Date): Promise<WakeupStateRow> {
    const r = await this.pool.query<DbWakeupRow>(
      `INSERT INTO ${this.table} (incident_id, incident_version, attempts, created_at, updated_at)
       VALUES ($1, $2, 0, $3, $3)
       ON CONFLICT (incident_id) DO UPDATE SET
         incident_version = CASE WHEN ${this.table}.incident_version < excluded.incident_version
                                 THEN excluded.incident_version ELSE ${this.table}.incident_version END,
         stopped_reason = CASE WHEN ${this.table}.incident_version < excluded.incident_version
                               THEN NULL ELSE ${this.table}.stopped_reason END,
         stopped_at = CASE WHEN ${this.table}.incident_version < excluded.incident_version
                           THEN NULL ELSE ${this.table}.stopped_at END,
         created_at = CASE WHEN ${this.table}.incident_version < excluded.incident_version
                           THEN excluded.created_at ELSE ${this.table}.created_at END,
         updated_at = CASE WHEN ${this.table}.incident_version < excluded.incident_version
                           THEN excluded.updated_at ELSE ${this.table}.updated_at END
       RETURNING incident_id, incident_version, attempts, last_sent_at, stopped_reason, stopped_at, created_at`,
      [incidentId, incidentVersion, now],
    );
    return toRow(r.rows[0]!);
  }

  async recordAttempt(incidentId: string, incidentVersion: number, attempts: number, now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE ${this.table}
          SET attempts = $3, last_sent_at = $4, updated_at = $4
        WHERE incident_id = $1 AND incident_version = $2`,
      [incidentId, incidentVersion, attempts, now],
    );
  }

  async markStopped(incidentId: string, incidentVersion: number, reason: string, now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE ${this.table}
          SET stopped_reason = $3, stopped_at = $4, updated_at = $4
        WHERE incident_id = $1 AND incident_version = $2 AND stopped_reason IS NULL`,
      [incidentId, incidentVersion, reason, now],
    );
  }

  async rearm(incidentId: string, incidentVersion: number, now: Date): Promise<void> {
    await this.pool.query(
      `UPDATE ${this.table}
          SET stopped_reason = NULL, stopped_at = NULL, created_at = $3, updated_at = $3
        WHERE incident_id = $1 AND incident_version = $2`,
      [incidentId, incidentVersion, now],
    );
  }
}

/** 内存实现的唤醒状态存储（用于单元测试） */
export class MemoryWakeupStore implements WakeupStore {
  private readonly rows = new Map<string, WakeupStateRow>();

  async get(incidentId: string): Promise<WakeupStateRow | null> {
    const r = this.rows.get(incidentId);
    return r ? { ...r } : null;
  }

  async ensure(incidentId: string, incidentVersion: number, now: Date): Promise<WakeupStateRow> {
    const prev = this.rows.get(incidentId);
    if (prev && prev.incidentVersion >= incidentVersion) {
      return { ...prev };
    }
    const fresh: WakeupStateRow = {
      incidentId,
      incidentVersion,
      attempts: prev?.attempts ?? 0,
      lastSentAt: prev?.lastSentAt ?? null,
      stoppedReason: null,
      stoppedAt: null,
      createdAt: now,
    };
    this.rows.set(incidentId, fresh);
    return { ...fresh };
  }

  async recordAttempt(incidentId: string, incidentVersion: number, attempts: number, now: Date): Promise<void> {
    const prev = this.rows.get(incidentId);
    if (prev && prev.incidentVersion === incidentVersion) {
      prev.attempts = attempts;
      prev.lastSentAt = now;
    }
  }

  async rearm(incidentId: string, incidentVersion: number, now: Date): Promise<void> {
    const prev = this.rows.get(incidentId);
    if (prev && prev.incidentVersion === incidentVersion) {
      prev.stoppedReason = null;
      prev.stoppedAt = null;
      prev.createdAt = now;
    }
  }

  async markStopped(incidentId: string, incidentVersion: number, reason: string, now: Date): Promise<void> {
    const prev = this.rows.get(incidentId);
    if (prev && prev.incidentVersion === incidentVersion && prev.stoppedReason === null) {
      prev.stoppedReason = reason;
      prev.stoppedAt = now;
    }
  }
}

/** 已解析凭据的外部唤醒 webhook 目标 */
export interface ResolvedWebhookTarget {
  name: string;
  url: string;
  format: WakeupWebhookFormat;
  bearerToken: string | null;
  headers: Record<string, string>;
  timeoutMs: number;
}

/** 启动时从配置与 Secret 文件解析全部外部 webhook 目标（缺失文件在启动期立即暴露） */
export function resolveWakeupWebhooks(configs: readonly WakeupWebhookConfig[]): ResolvedWebhookTarget[] {
  return configs.map((w) => {
    const rawUrl = w.url_file ? readSecretFile(`notify.p0_wakeup.webhooks.${w.name}.url_file`, w.url_file) : w.url!;
    const resolvedUrl = parseHttpUrl(`notify.p0_wakeup.webhooks.${w.name}`, rawUrl);
    const bearerToken = w.bearer_token_file
      ? readSecretFile(`notify.p0_wakeup.webhooks.${w.name}.bearer_token_file`, w.bearer_token_file)
      : null;
    return {
      name: w.name,
      url: resolvedUrl,
      format: w.format,
      bearerToken,
      headers: { ...w.headers },
      timeoutMs: parseDuration(`notify.p0_wakeup.webhooks.${w.name}.timeout`, w.timeout),
    };
  });
}

export interface WakeupWebhookEvent {
  event: 'p0_wakeup' | 'git_main_watchdog';
  title: string;
  body: string;
  url: string | null;
  severity: string;
  sent_at: string;
  language: Language;
  incident_id?: string;
  incident_label?: string;
  cluster_id?: string;
  state?: string;
  attempt?: number;
  max_repeats?: number;
  first_firing_at?: string;
  repo?: string;
  branch?: string;
  sha?: string;
}

export interface WebhookHttpRequest {
  headers: Record<string, string>;
  body: string;
}

/** 按目标格式构造 webhook HTTP 请求头与请求体（兼容通用 JSON、Bark、ntfy、飞书、钉钉） */
export function buildWebhookRequest(target: ResolvedWebhookTarget, ev: WakeupWebhookEvent): WebhookHttpRequest {
  const headers: Record<string, string> = {
    'user-agent': 'srenautix',
    ...target.headers,
  };
  if (target.bearerToken) {
    headers.authorization = `Bearer ${target.bearerToken}`;
  }
  switch (target.format) {
    case 'bark':
      headers['content-type'] = 'application/json';
      return {
        headers,
        body: JSON.stringify({
          title: ev.title,
          body: ev.body,
          group: ev.event === 'git_main_watchdog' ? 'srenautix-watchdog' : 'srenautix-p0',
          level: 'timeSensitive',
          sound: 'alarm',
          ...(ev.url ? { url: ev.url } : {}),
        }),
      };
    case 'ntfy':
      headers['content-type'] = 'text/plain; charset=utf-8';
      // HTTP 头仅使用 ASCII，避免非 ASCII 字符导致 fetch 抛错；正文保留完整 UTF-8 文本
      headers.priority = 'urgent';
      headers.tags = 'rotating_light,srenautix';
      if (ev.url) {
        headers.click = ev.url;
      }
      return {
        headers,
        body: `${ev.title}\n${ev.body}`,
      };
    case 'feishu':
      headers['content-type'] = 'application/json';
      return {
        headers,
        body: JSON.stringify({
          msg_type: 'text',
          content: {
            text: ev.url ? `${ev.title}\n${ev.body}\n${ev.url}` : `${ev.title}\n${ev.body}`,
          },
        }),
      };
    case 'dingtalk':
      headers['content-type'] = 'application/json';
      return {
        headers,
        body: JSON.stringify({
          msgtype: 'text',
          text: {
            content: ev.url ? `${ev.title}\n${ev.body}\n${ev.url}` : `${ev.title}\n${ev.body}`,
          },
        }),
      };
    case 'generic':
    default:
      headers['content-type'] = 'application/json';
      return {
        headers,
        body: JSON.stringify({
          ...ev,
          console_url: ev.url,
        }),
      };
  }
}

function redactSecrets(msg: string, target: ResolvedWebhookTarget): string {
  let out = msg.split(target.url).join('<webhook_url>');
  if (target.bearerToken) {
    out = out.split(target.bearerToken).join('<token>');
  }
  return out;
}

export type FetchLike = typeof fetch;

/** webhook 投递失败（错误信息已脱敏，不含原始 URL 与 bearer token） */
export class WakeupWebhookError extends Error {
  override name = 'WakeupWebhookError';
}

/** 发送单次 webhook；错误信息脱敏，不泄露含密钥的 URL 与 bearer token */
export async function dispatchWebhook(
  target: ResolvedWebhookTarget,
  ev: WakeupWebhookEvent,
  fetchImpl: FetchLike = fetch,
): Promise<void> {
  const req = buildWebhookRequest(target, ev);
  let res: Response;
  try {
    res = await fetchImpl(target.url, {
      method: 'POST',
      headers: req.headers,
      body: req.body,
      signal: AbortSignal.timeout(target.timeoutMs),
    });
  } catch (e) {
    const raw = e instanceof Error ? e.message : String(e);
    throw new WakeupWebhookError(`webhook ${target.name} 不可达：${redactSecrets(raw, target)}`);
  }
  if (!res.ok) {
    const text = (await res.text().catch(() => '')).slice(0, 200);
    throw new WakeupWebhookError(
      `webhook ${target.name} 返回 HTTP ${res.status}${text ? `：${redactSecrets(text, target)}` : ''}`,
    );
  }
}

export interface ChatMessageRef {
  chat: string;
  externalId: string | null;
  firstDeliveredAt: Date | null;
}

export interface P0WakeupDeps {
  /** 提醒哪一级的事件，缺省为 p0；每一级有自己的配置、状态表与次数 */
  level?: UrgencyLevel;
  config: P0WakeupConfig;
  store: WakeupStore;
  metrics: ServerMetrics;
  prefix: string;
  consoleUrl: string | null;
  telegram?: {
    adapter: ChannelAdapter;
    limiter: ChannelLimiter;
  } | null;
  webhooks: readonly ResolvedWebhookTarget[];
  fetchImpl?: FetchLike;
  now?: () => number;
}

function formatDurationHuman(ms: number, lang: Language): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  if (totalSec < 60) {
    return lang === 'en' ? `${totalSec}s` : `${totalSec} 秒`;
  }
  const mins = Math.floor(totalSec / 60);
  if (mins < 60) {
    return lang === 'en' ? `${mins}m` : `${mins} 分钟`;
  }
  const hours = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (lang === 'en') {
    return remMins > 0 ? `${hours}h${remMins}m` : `${hours}h`;
  }
  return remMins > 0 ? `${hours} 小时 ${remMins} 分钟` : `${hours} 小时`;
}

const DAY_MS = 24 * 3_600_000;

interface WakeupText {
  title: string;
  body: string;
  /** Telegram 的 HTML 文本 */
  html: string;
  buttonLabel: string;
}

/** 先写用户受到什么影响、已经多久、要做什么；事件与次数放在最后 */
function formatWakeupText(
  level: UrgencyLevel,
  d: DesiredIncidentMessage,
  attempt: number,
  maxRepeats: number,
  elapsedMs: number,
  nextMs: number | null,
  prefix: string,
  lang: Language,
): WakeupText {
  const head = prefix ? `${prefix} ` : '';
  const [first, ...rest] = (d.urgency?.alerts ?? []).map((a) => clip(oneLine(a.text), 200));
  const what = first ?? d.message.title;
  const others = rest.slice(0, 3);
  const dur = formatDurationHuman(elapsedMs, lang);
  const next = nextMs === null ? null : formatDurationHuman(nextMs, lang);
  const incident = clip(oneLine(d.message.title), 200);
  const alarm = urgencyText(lang, level);
  const mark = URGENCY_MARK[level];
  const icon = level === 'p0' ? '🚨' : '🟠';
  const s =
    lang === 'en'
      ? {
          status: `Firing for ${dur} · nobody has claimed it`,
          action: "Tap “I'll take it” on the message above to claim it and stop these reminders.",
          foot: `Reminder ${attempt}/${maxRepeats} · ${next ? `next in ${next}` : 'last one within 24 hours'}`,
          incident: `Incident: ${incident}`,
          button: `${icon} Open incident`,
        }
      : {
          status: `已持续 ${dur} · 无人认领`,
          action: '请在上面的原消息点「我来处理」，认领后停止提醒。',
          foot: `第 ${attempt}/${maxRepeats} 次提醒 · ${next ? `${next}后再次提醒` : '24 小时内最后一次'}`,
          incident: `所属事件：${incident}`,
          button: level === 'p0' ? '🚨 立即查看事件' : '查看事件',
        };
  const html = [
    `${mark} <b>${escapeHtml(`${head}${alarm}`)}</b> ${mark}`,
    '',
    `<b>${escapeHtml(what)}</b>`,
    ...others.map((o) => `• ${escapeHtml(o)}`),
    '',
    `⏱ <b>${escapeHtml(s.status)}</b>`,
    `👉 ${escapeHtml(s.action)}`,
    '',
    escapeHtml(s.foot),
    escapeHtml(s.incident),
  ].join('\n');
  return {
    title: `${icon} ${head}${alarm}${lang === 'en' ? ': ' : '：'}${what}`,
    body: [...others, s.status, s.foot, s.incident].join('\n'),
    html,
    buttonLabel: s.button,
  };
}

/**
 * P0 事件的响铃唤醒，也用于 P1 事件的提醒（level）：
 * 监控未认领、并且有触发中的唤醒告警（urgency，ADR 0218）的事件，超过 after 后按 intervalsMs 逐次拉长间隔，24 小时内最多提醒 max_repeats 次，
 * 支持响铃回复 Telegram 原消息（disable_notification: false）与外部升级 webhook，任一目标失败只记日志与指标，
 * 不影响主通知链路；一旦事件被认领或恢复立即停止。
 */
export class P0WakeupService {
  readonly level: UrgencyLevel;
  readonly enabled: boolean;
  readonly afterMs: number;
  readonly intervalsMs: readonly number[];
  readonly maxRepeats: number;
  readonly defaultLanguage: Language = 'zh';
  private readonly now: () => number;
  private readonly fetchImpl: FetchLike;

  constructor(private readonly deps: P0WakeupDeps) {
    this.level = deps.level ?? 'p0';
    this.enabled = deps.config.enabled;
    this.afterMs = parseDuration('notify.p0_wakeup.after', deps.config.after);
    this.intervalsMs = wakeupIntervalsMs(deps.config);
    this.maxRepeats = deps.config.max_repeats;
    this.now = deps.now ?? Date.now;
    this.fetchImpl = deps.fetchImpl ?? fetch;
    if (this.enabled) {
      if (deps.config.telegram_ping && deps.telegram) {
        deps.metrics.notifyP0Wakeup.inc({ kind: 'telegram', target: this.telegramTarget, outcome: 'sent' }, 0);
        deps.metrics.notifyP0Wakeup.inc({ kind: 'telegram', target: this.telegramTarget, outcome: 'failed' }, 0);
      }
      for (const w of deps.webhooks) {
        deps.metrics.notifyP0Wakeup.inc({ kind: 'webhook', target: w.name, outcome: 'sent' }, 0);
        deps.metrics.notifyP0Wakeup.inc({ kind: 'webhook', target: w.name, outcome: 'failed' }, 0);
      }
    }
  }

  /**
   * 评估当前一轮期望消息列表并执行到期的 P0 唤醒。
   * desiredByLang：按语言分组的期望事件消息；telegramMessages：每个事件在各 Telegram 群已有消息的外部 id 与首次送达时间。
   * 返回本轮触发唤醒的事件 id 列表。
   */
  async evaluateOnce(
    desiredByLang: ReadonlyMap<Language, readonly DesiredIncidentMessage[]>,
    telegramMessages: ReadonlyMap<string, readonly ChatMessageRef[]> = new Map(),
  ): Promise<string[]> {
    if (!this.enabled) {
      return [];
    }
    const nowMs = this.now();
    const nowDate = new Date(nowMs);
    // 按 incidentId 聚合不同语言的视图，确保每个事件的外部 webhook 每次唤醒只发一次
    const byIncident = new Map<string, Map<Language, DesiredIncidentMessage>>();
    for (const [lang, list] of desiredByLang) {
      for (const d of list) {
        let m = byIncident.get(d.incidentId);
        if (!m) {
          m = new Map();
          byIncident.set(d.incidentId, m);
        }
        m.set(lang, d);
      }
    }

    const woken: string[] = [];
    for (const [incidentId, langMap] of byIncident) {
      const primary = langMap.get('zh') ?? langMap.values().next().value!;
      const version = primary.message.incident_version;
      const since = primary.urgency?.level === this.level ? primary.urgency.alerts[0]?.since : undefined;
      const eligible =
        since !== undefined &&
        primary.state === 'firing' &&
        !primary.claimed &&
        !primary.withheld &&
        primary.digest !== 'external';

      if (!eligible) {
        const existing = await this.deps.store.get(incidentId);
        if (existing && existing.incidentVersion === version && existing.stoppedReason === null) {
          const reason = primary.claimed ? 'claimed' : primary.state !== 'firing' ? 'resolved' : 'no_business_impact';
          await this.deps.store.markStopped(incidentId, version, reason, nowDate);
          logger.info('提醒已停止', { level: this.level, incident_id: incidentId, version, reason });
        }
        continue;
      }

      let state = await this.deps.store.ensure(incidentId, version, nowDate);
      if (state.stoppedReason !== null && state.stoppedReason !== 'claimed') {
        await this.deps.store.rearm(incidentId, version, nowDate);
        state = { ...state, stoppedReason: null, stoppedAt: null, createdAt: nowDate };
      }
      const lastMs = state.lastSentAt?.getTime() ?? null;
      // 上次提醒之后满 24 小时，次数重新计
      const attempts = lastMs !== null && nowMs - lastMs < DAY_MS ? state.attempts : 0;
      if (state.stoppedReason !== null || attempts >= this.maxRepeats) {
        continue;
      }

      const chatRefs = telegramMessages.get(incidentId) ?? [];
      const earliestDelivered = earliestDeliveredMs(chatRefs);
      // 从唤醒告警自己触发时算起：事件可能早就因为不紧急的告警开着
      const sinceMs = since.getTime();
      const anchorMs =
        version > 1 ? Math.max(sinceMs, state.createdAt.getTime()) : Math.max(sinceMs, earliestDelivered ?? sinceMs);

      // 恢复后再次触发、或事件重开之后还没有提醒过时，按首次等待，与上次提醒至少隔第一项间隔
      const continued = lastMs !== null && attempts > 0 && lastMs >= state.createdAt.getTime();
      const due = continued
        ? nowMs - lastMs >= this.intervalAfter(attempts)
        : nowMs - anchorMs >= this.afterMs && (lastMs === null || nowMs - lastMs >= this.intervalAfter(1));
      if (!due) {
        continue;
      }

      const nextAttempt = attempts + 1;
      const elapsedMs = Math.max(0, nowMs - sinceMs);
      const incidentUrl = this.deps.consoleUrl
        ? `${this.deps.consoleUrl.replace(/\/+$/, '')}/incidents/${encodeURIComponent(incidentId)}`
        : null;

      await this.deliverWakeup(langMap, primary, chatRefs, nextAttempt, elapsedMs, incidentUrl, nowDate);
      await this.deps.store.recordAttempt(incidentId, version, nextAttempt, nowDate);
      woken.push(incidentId);
    }
    return woken;
  }

  /** 指标的 target 标签：两级分开计数 */
  private get telegramTarget(): string {
    return this.level === 'p0' ? 'telegram' : 'telegram-p1';
  }

  /** 第 attempt 次提醒之后等多久 */
  private intervalAfter(attempt: number): number {
    return this.intervalsMs[Math.min(attempt, this.intervalsMs.length) - 1]!;
  }

  private async deliverWakeup(
    langMap: ReadonlyMap<Language, DesiredIncidentMessage>,
    primary: DesiredIncidentMessage,
    chatRefs: readonly ChatMessageRef[],
    attempt: number,
    elapsedMs: number,
    incidentUrl: string | null,
    nowDate: Date,
  ): Promise<void> {
    const nextMs = attempt < this.maxRepeats ? this.intervalAfter(attempt) : null;
    // 1. Telegram 响铃回复原消息（disable_notification: false）
    const tg = this.deps.telegram;
    if (this.deps.config.telegram_ping && tg && tg.adapter.sendWakeup) {
      const refByChat = new Map(chatRefs.map((r) => [r.chat, r.externalId]));
      for (const chat of tg.adapter.chats) {
        const msg = langMap.get(chat.language) ?? primary;
        const formatted = formatWakeupText(
          this.level,
          msg,
          attempt,
          this.maxRepeats,
          elapsedMs,
          nextMs,
          this.deps.prefix,
          chat.language,
        );
        const slot = tg.limiter.reserve(chat.chat, this.now());
        if (!slot.ok) {
          this.deps.metrics.notifyP0Wakeup.inc({ kind: 'telegram', target: this.telegramTarget, outcome: 'failed' });
          logger.warn('紧急提醒 Telegram 触发限流，本轮跳过', {
            incident_id: primary.incidentId,
            chat: chat.chat,
            attempt,
          });
          continue;
        }
        try {
          await tg.adapter.sendWakeup(chat, formatted.html, {
            replyToExternalId: refByChat.get(chat.chat) ?? null,
            urlButton: incidentUrl ? { label: formatted.buttonLabel, url: incidentUrl } : null,
          });
          this.deps.metrics.notifyP0Wakeup.inc({ kind: 'telegram', target: this.telegramTarget, outcome: 'sent' });
          this.deps.metrics.notifySent.inc({ channel: 'telegram', op: 'wakeup' });
        } catch (e) {
          this.deps.metrics.notifyP0Wakeup.inc({ kind: 'telegram', target: this.telegramTarget, outcome: 'failed' });
          logger.error('紧急提醒 Telegram 发送失败，不影响主消息投递', {
            incident_id: primary.incidentId,
            chat: chat.chat,
            attempt,
            error: e instanceof Error ? e.message : String(e),
          });
        }
      }
    }

    // 2. 外部升级 webhook（Bark / ntfy / 飞书 / 钉钉 / 通用 JSON）
    if (this.deps.webhooks.length > 0) {
      const formatted = formatWakeupText(
        this.level,
        primary,
        attempt,
        this.maxRepeats,
        elapsedMs,
        nextMs,
        this.deps.prefix,
        primary.language,
      );
      const ev: WakeupWebhookEvent = {
        event: 'p0_wakeup',
        incident_id: primary.incidentId,
        incident_label: primary.label,
        cluster_id: primary.clusterId,
        severity: primary.severity,
        state: primary.state,
        title: formatted.title,
        body: formatted.body,
        url: incidentUrl,
        attempt,
        max_repeats: this.maxRepeats,
        first_firing_at: primary.firstFiringAt.toISOString(),
        sent_at: nowDate.toISOString(),
        language: primary.language,
      };
      await this.dispatchAllWebhooks(ev);
    }
  }

  /** 向全部已配置的外部 webhook 投递事件（单个失败只记日志与指标，不抛错） */
  async dispatchAllWebhooks(ev: WakeupWebhookEvent): Promise<void> {
    for (const w of this.deps.webhooks) {
      try {
        await dispatchWebhook(w, ev, this.fetchImpl);
        this.deps.metrics.notifyP0Wakeup.inc({ kind: 'webhook', target: w.name, outcome: 'sent' });
      } catch (e) {
        this.deps.metrics.notifyP0Wakeup.inc({ kind: 'webhook', target: w.name, outcome: 'failed' });
        logger.error('紧急提醒 webhook 发送失败，不影响主通知投递', {
          webhook: w.name,
          event: ev.event,
          incident_id: ev.incident_id,
          attempt: ev.attempt,
          error: e instanceof Error ? e.message : String(e),
        });
      }
    }
  }
}

function earliestDeliveredMs(refs: readonly ChatMessageRef[]): number | null {
  let min: number | null = null;
  for (const r of refs) {
    if (r.firstDeliveredAt) {
      const ms = r.firstDeliveredAt.getTime();
      if (min === null || ms < min) {
        min = ms;
      }
    }
  }
  return min;
}
