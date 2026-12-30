import { TERMS, type TermLocale } from '@srenautix/contract';
import type { DesiredIncidentMessage, UrgencyLevel } from './ports.js';
import type { Language } from './channel.js';

/** 消息模板中的固定文案（中英文），各渠道的渲染共用。不可信文本从不拼进这里的模板。 */
type Dict = Record<string, string>;

/** 共用术语（packages/contract 的 TERMS）在消息里的语言 */
const TERM: Record<Language, (typeof TERMS)[TermLocale]> = { zh: TERMS['zh-CN'], en: TERMS.en };

// 英文消息标题里的严重度全大写（[CRITICAL]），是写法不是另一个名称
const SEVERITY: Record<Language, Dict> = {
  zh: TERM.zh.severity,
  en: Object.fromEntries(Object.entries(TERM.en.severity).map(([k, v]) => [k, v.toUpperCase()])),
};
const STATE: Record<Language, Dict> = { zh: TERM.zh.state, en: TERM.en.state };

/** 没有标题的旧四段结构消息按 kind 取的段名；compose 写出的消息每段都带标题 */
const SECTION: Record<Language, Dict> = {
  zh: { situation: '1. 现状与背景', root_cause: '2. 问题根源', remedy: '3. 解决方案', evidence: '4. 相关证据' },
  en: { situation: '1. Situation', root_cause: '2. Root cause', remedy: '3. Remedy', evidence: '4. Evidence' },
};

const OMITTED: Record<Language, Dict> = {
  zh: {
    situation: '1. 现状与背景已省略，见控制台',
    root_cause: '2. 问题根源已省略，见控制台',
    remedy: '3. 解决方案已省略，见控制台',
    evidence: '4. 相关证据已省略，见控制台',
    results: '最近操作已省略，见控制台',
  },
  en: {
    situation: '1. Situation omitted, see the console',
    root_cause: '2. Root cause omitted, see the console',
    remedy: '3. Remedy omitted, see the console',
    evidence: '4. Evidence omitted, see the console',
    results: 'Recent actions omitted, see the console',
  },
};

const DISPOSITION: Record<Language, Dict> = { zh: TERM.zh.disposition, en: TERM.en.disposition };

/** 反馈的原因码（ADR 0174），与控制台的文案相同 */
const REASON: Record<Language, Dict> = {
  zh: {
    false_positive: '真误报',
    not_actionable: '不需要处理',
    known_issue: '已知问题',
    planned_change: '计划内变更',
    transient_self_resolved: '短暂、自行恢复',
    external_upstream: '外部上游',
    duplicate: '重复',
    poor_wording: '措辞不佳',
    wrong_fix: '修复方向错误',
    worse_than_baseline: '比旧系统差',
    other: '其他',
  },
  en: {
    false_positive: 'False positive',
    not_actionable: 'Not actionable',
    known_issue: 'Known issue',
    planned_change: 'Planned change',
    transient_self_resolved: 'Transient, self-resolved',
    external_upstream: 'External upstream',
    duplicate: 'Duplicate',
    poor_wording: 'Poor wording',
    wrong_fix: 'Wrong fix',
    worse_than_baseline: 'Worse than the old system',
    other: 'Other',
  },
};

const ACTION: Record<Language, Dict> = {
  zh: {
    approve: '批准',
    reject: '拒绝',
    undo: '撤销',
    feedback_root: '反馈根因',
    feedback_disposition: '反馈处置判断',
    resolved_confirm: '确认恢复',
    reject_timeout: '拒绝',
    root_timeout: '反馈根因',
  },
  en: {
    approve: 'approve',
    reject: 'reject',
    undo: 'undo',
    feedback_root: 'root cause feedback',
    feedback_disposition: 'disposition feedback',
    resolved_confirm: 'confirm recovery',
    reject_timeout: 'reject',
    root_timeout: 'root cause feedback',
  },
};

const MISC: Record<Language, Dict> = {
  zh: {
    incident: '事件',
    first_firing: '首次触发',
    source: '来源：',
    model: '【模型生成】',
    results: '最近操作',
    storm: '属于 {at} 开始的事件风暴，汇总消息中列出全部事件',
    digest_title: '事件风暴：自 {at} 起 {n} 个事件',
    digest_note: '各事件消息已静默发送。',
    digest_pending: '待审批 {n} 个',
    digest_none: '无待审批提议',
    console: '控制台：',
    truncated: '\n…（内容过长已截断，完整内容见控制台）',
    more: '…其余内容见控制台',
    open_console: '在控制台打开',
  },
  en: {
    incident: 'Incident',
    first_firing: 'First firing',
    source: 'Source: ',
    model: '[model generated] ',
    results: 'Recent actions',
    storm: 'Part of the incident storm since {at}; the digest lists every incident',
    digest_title: 'Incident storm: {n} incidents since {at}',
    digest_note: 'Incident messages were sent silently.',
    digest_pending: '{n} awaiting approval',
    digest_none: 'no pending approvals',
    console: 'Console: ',
    truncated: '\n… (truncated, see the console for the full report)',
    more: '… the rest is in the console',
    open_console: 'Open in console',
  },
};

const label = (m: Dict, v: string) => m[v] ?? v;

export const t = {
  severity: (l: Language, v: string) => label(SEVERITY[l], v),
  state: (l: Language, v: string) => label(STATE[l], v),
  section: (l: Language, v: string) => label(SECTION[l], v),
  omitted: (l: Language, v: string) => label(OMITTED[l], v),
  disposition: (l: Language, v: string) => label(DISPOSITION[l], v),
  reason: (l: Language, v: string) => label(REASON[l], v),
  action: (l: Language, v: string) => label(ACTION[l], v),
  misc: (l: Language, key: keyof (typeof MISC)['zh'], vars: Record<string, string | number> = {}) =>
    (MISC[l][key] as string).replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')),
};

/** 时区写法：UTC 写 UTC，其余写与 UTC 的偏移（UTC+8、UTC-3:30），取 at 时刻的偏移 */
export function tzLabel(tz: string, at: Date): string {
  if (tz === 'UTC' || tz === 'Etc/UTC') {
    return 'UTC';
  }
  const off =
    new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'shortOffset' })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  return off === 'GMT' ? 'UTC' : off.replace('GMT', 'UTC');
}

/** 时刻在时区 tz 中的日期与时刻：YYYY-MM-DD 与 HH:MM:SS */
export function wallClock(d: Date, tz: string): { date: string; time: string } {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value]),
  );
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}:${parts.second}` };
}

export function hm(d: Date, tz = 'UTC'): string {
  return `${wallClock(d, tz).time.slice(0, 5)} ${tzLabel(tz, d)}`;
}

export function ymdhm(d: Date, tz = 'UTC'): string {
  const w = wallClock(d, tz);
  return `${w.date} ${w.time.slice(0, 5)} ${tzLabel(tz, d)}`;
}

const SPAN: Record<Language, (h: number, m: number) => string> = {
  zh: (h, m) => (h ? `${h} 小时 ${m} 分` : `${m} 分钟`),
  en: (h, m) => (h ? `${h} h ${m} min` : `${m} min`),
};

/** 两个时刻之间的时长，与报告正文的写法相同：2 小时 59 分、47 分钟 */
export function span(l: Language, from: Date, to: Date): string {
  const m = Math.max(0, Math.round((to.getTime() - from.getTime()) / 60_000));
  return SPAN[l](Math.floor(m / 60), m % 60);
}

/** 紧急标识（ADR 0218）：P0 与 P1 用不同的符号，一眼分得开 */
export const URGENCY_MARK: Record<UrgencyLevel, string> = { p0: '🚨🚨🚨', p1: '🟠' };
const URGENCY_TEXT = {
  p0: { zh: 'P0 紧急 · 立即处理', en: 'P0 URGENT · ACT NOW' },
  p1: { zh: 'P1 重要 · 当天处理', en: 'P1 IMPORTANT · HANDLE TODAY' },
} as const;
const HANDLED = { zh: '处理中', en: 'BEING HANDLED' } as const;

export function urgencyText(l: Language, level: UrgencyLevel, claimed = false): string {
  const text = URGENCY_TEXT[level][l];
  return claimed ? `${text.split(' · ')[0]} · ${HANDLED[l]}` : text;
}

/** 有紧急告警触发时消息最前面的几行：一行紧急标识，随后是告警（最多 3 条）；告警恢复后没有这几行 */
export function urgencyLines(
  l: Language,
  d: DesiredIncidentMessage,
): { level: UrgencyLevel; alarm: string; alerts: string[] } | null {
  if (d.state !== 'firing' || d.withheld || !d.urgency) {
    return null;
  }
  const { level, alerts } = d.urgency;
  return {
    level,
    alarm: urgencyText(l, level, d.claimed),
    alerts: alerts.slice(0, 3).map((a) => clip(oneLine(a.text), 200)),
  };
}

/**
 * 消息头部的状态行（ADR 0204）：恢复后写起止时刻与时长，未恢复写首次触发时刻，再接消息的处置建议（ADR 0211，
 * 例如“建议暂不处理”；恢复或合并后不写）。只取事件自身的时刻，不依赖渲染时的当前时间，同一状态重复渲染得到同一行
 */
export function stateText(
  l: Language,
  d: Pick<DesiredIncidentMessage, 'state' | 'firstFiringAt' | 'endedAt' | 'timeZone'>,
  advice?: string | null,
): string {
  const tz = d.timeZone ?? 'UTC';
  const when =
    d.state === 'resolved' && d.endedAt
      ? `${ymdhm(d.firstFiringAt, tz)} → ${hm(d.endedAt, tz)}（${span(l, d.firstFiringAt, d.endedAt)}）`
      : `${t.misc(l, 'first_firing')} ${ymdhm(d.firstFiringAt, tz)}`;
  return `${t.state(l, d.state)} · ${when}${advice && d.state === 'firing' ? ` · ${advice}` : ''}`;
}

/** 单个字段限制在 max 个字符（code point）以内，超出时以“…”结尾。 */
export function clip(s: string, max: number): string {
  const v = s.trim();
  const cps = Array.from(v);
  return cps.length <= max ? v : `${cps.slice(0, max - 1).join('')}…`;
}

export function oneLine(s: string): string {
  return s.split(/\s+/).filter(Boolean).join(' ');
}

/**
 * 控制台链接能否作为 URL 按钮：必须是 https，且主机不是 localhost、内网地址或集群内域名
 * （Telegram 与飞书都不接受这类地址的 URL 按钮）。
 */
export function publicHttpsUrl(raw: string | null): boolean {
  if (!raw) {
    return false;
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:') {
    return false;
  }
  const h = u.hostname.toLowerCase();
  if (
    h === 'localhost' ||
    h.endsWith('.local') ||
    h.endsWith('.svc') ||
    h.endsWith('.cluster.local') ||
    h.endsWith('.internal')
  ) {
    return false;
  }
  if (/^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h) || h.startsWith('[')) {
    return false;
  }
  return h.includes('.');
}
