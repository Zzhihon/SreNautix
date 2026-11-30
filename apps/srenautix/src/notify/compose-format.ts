import type { Alert, ChangeEvent, EvidenceResult, Incident, NotifyBlock, NotifyRun } from '@srenautix/contract';
import { displayComponentName, tryNodeKey } from '@srenautix/core';
import { formatValue, OTHER_CLASS, type Unit } from '@srenautix/packs-sdk';
import type { Dict, Lang } from './compose-i18n.js';
import { cardConsoleLink, cardQueryLink, type LinkSettings } from './links.js';
import { wallClock } from './text.js';

// ---- 富文本片段 ----
export const P = (text: string): NotifyRun => ({ text, style: 'plain', href: null });
export const B = (text: string): NotifyRun => ({ text, style: 'bold', href: null });
export const C = (text: string): NotifyRun => ({ text, style: 'code', href: null });
export const I = (text: string): NotifyRun => ({ text, style: 'italic', href: null });
export const L = (text: string, href: string): NotifyRun => ({ text, style: 'plain', href });

export type Scope = 'all' | 'summary' | 'full';

export function blk(
  type: NotifyBlock['type'],
  runs: NotifyRun[],
  o: { scope?: Scope; model?: boolean; indent?: number } = {},
): NotifyBlock {
  const b: NotifyBlock = {
    type,
    text: runs.map((r) => r.text).join(''),
    source: null,
    model_generated: o.model ?? false,
    runs,
  };
  if (o.scope && o.scope !== 'all') {
    b.scope = o.scope;
  }
  if (o.indent) {
    b.indent = o.indent;
  }
  return b;
}

export const text = (runs: NotifyRun[], o?: Parameters<typeof blk>[2]) => blk('text', runs, o);
export const item = (runs: NotifyRun[], o?: Parameters<typeof blk>[2]) => blk('list_item', runs, o);
export const heading = (t: string, o?: Parameters<typeof blk>[2]) => blk('heading', [B(t)], o);

/** 运行片段之间插入分隔 */
export function joinRuns(parts: NotifyRun[][], sep: string): NotifyRun[] {
  return parts.flatMap((p, i) => (i ? [P(sep), ...p] : p));
}

/** 等宽写出的一串标识符 */
export function codeList(items: readonly string[], sep: string): NotifyRun[] {
  const parts = items.map((s) => [C(s)]);
  return joinRuns(parts, sep);
}

// ---- 格式 ----
export const ms = (iso: string) => Date.parse(iso);

/** 消息的参照日：事件首次触发那天（在消息时区里）与消息时区；时刻都写成这个时区的墙上时间 */
export interface Day {
  date: string;
  tz: string;
}

/** HH:MM:SS（秒为 0 时 HH:MM）；日期与参照日不同时前面加 MM-DD */
export function clock(iso: string, day: Day): string {
  const w = wallClock(new Date(iso), day.tz);
  const hm = w.time.endsWith(':00') ? w.time.slice(0, 5) : w.time;
  return w.date !== day.date ? `${w.date.slice(5)} ${hm}` : hm;
}

/** 组件在消息中的写法（ADR 0101）：有可读名称时为“名称（组件键）”，否则为组件键；组件键可以直接在控制台搜索 */
export function shortName(key: string, names?: Readonly<Record<string, string | undefined>> | null): string {
  return displayComponentName(key, names);
}

export function entityKey(r: EvidenceResult): string | null {
  return r.entity ? tryNodeKey(r.entity.kind, r.entity.namespace, r.entity.name) : null;
}

export function cardTitle(r: EvidenceResult, lang: Lang): string {
  const t = r.title as Record<string, string | undefined>;
  return (lang === 'zh' ? (t['zh-CN'] ?? t.en) : (t.en ?? t['zh-CN'])) ?? r.card_id;
}

export function fmtNum(v: number, unit: string | undefined): string {
  return formatValue(v, (unit ?? 'none') as Unit);
}

export function durationText(t: Dict, fromIso: string, toIso: string): string {
  const m = Math.max(0, Math.round((ms(toIso) - ms(fromIso)) / 60_000));
  return t.hours(Math.floor(m / 60), m % 60);
}

/** 卡片的实测值：命中的条件说明；正常时为没有命中的条件说明，或主值与阈值、基线，或观测值 */
export function measure(t: Dict, r: EvidenceResult): NotifyRun[] {
  const conds = r.conditions ?? [];
  const hit = conds.find((c) => c.outcome === 'hit');
  const extras: NotifyRun[] = [];
  if (r.threshold !== null && r.threshold !== undefined) {
    extras.push(P(t.sep), P(t.threshold), C(fmtNum(r.threshold, r.unit)));
  }
  if (r.baseline !== null && r.baseline !== undefined) {
    extras.push(P(t.sep), P(t.baseline), C(fmtNum(r.baseline, r.unit)));
  }
  if (r.verdict === 'abnormal') {
    const said = hit?.say ?? r.reason.text;
    return [P(said), ...(r.value && !said.includes(r.value) ? [P(t.sep), P(t.value), C(r.value)] : []), ...extras];
  }
  if (r.verdict === 'normal') {
    const said = conds.filter((c) => c.outcome === 'miss' && c.say).map((c) => c.say as string);
    if (said.length) {
      return [P(said.join(t.sep)), ...extras];
    }
    if (r.value) {
      return [P(t.value), C(r.value), ...extras, P(t.sep), P(t.noHit)];
    }
    const obs = Object.entries(r.observations ?? {})
      .filter(([k, v]) => v !== null && k !== 'anomaly_started_at')
      .slice(0, 3)
      .map(([k, v]) => `${k}=${typeof v === 'number' ? Number(v.toFixed(4)) : String(v)}`);
    return obs.length ? [C(obs.join(' ')), ...extras, P(t.sep), P(t.noHit)] : [P(r.reason.text), ...extras];
  }
  return [P(r.reason.text)];
}

/** 机制引用的错误样例卡在消息里只给计数，最多这么多张卡、每张卡这么多个类别（ADR 0177） */
const SAMPLE_CARDS = 2;
const SAMPLE_CLASSES = 3;

/**
 * 关键问题里机制之后的样例计数（ADR 0177）：选中假设的 mechanism_refs 引用的错误样例卡，每张一行，
 * 写卡的引用、总行数与行数最多的几个错误类别；没有取得日志行的卡写原因码的说明。日志原文不进入消息
 */
export function sampleLines(
  t: Dict,
  lang: Lang,
  refs: readonly string[],
  cards: ReadonlyMap<string, EvidenceResult>,
  why: (code: string) => string,
): NotifyBlock[] {
  const out: NotifyBlock[] = [];
  for (const ref of refs.slice(0, SAMPLE_CARDS)) {
    const s = cards.get(ref)?.samples;
    if (!s) {
      continue;
    }
    if (s.code) {
      out.push(text([P(t.samples), C(ref), P(' '), P(t.samplesNone), P(why(s.code))]));
      continue;
    }
    const n = (v: number) => `${s.truncated ? '≥' : ''}${v}`;
    const title = (k: (typeof s.classes)[number]) =>
      (k.title ? (lang === 'en' ? (k.title.en ?? k.title['zh-CN']) : (k.title['zh-CN'] ?? k.title.en)) : null) ??
      (k.class === OTHER_CLASS ? t.samplesOther : k.class);
    const shown = s.classes.slice(0, SAMPLE_CLASSES);
    out.push(
      text([
        P(t.samples),
        C(ref),
        P(t.samplesTotal(n(s.lines))),
        P(shown.map((k) => `${title(k)} ${n(k.count)}`).join(t.sep)),
        ...(s.classes.length > shown.length ? [P(t.samplesMore(s.classes.length - shown.length))] : []),
      ]),
    );
  }
  return out;
}

/** 关键问题里的对照行（ADR 0179）：故障对象的卡上的对照结果，只写对象数与各结论的个数，至多一张卡 */
export function controlLines(t: Dict, cards: ReadonlyMap<string, EvidenceResult>): NotifyBlock[] {
  const card = [...cards.values()].find((c) => c.verdict === 'abnormal' && c.controls !== undefined);
  if (!card) {
    return [];
  }
  const results = card.controls!.results;
  const count = (v: 'abnormal' | 'normal' | 'undeterminable') => results.filter((r) => r.verdict === v).length;
  return [text([P(t.controlsLine(results.length, count('abnormal'), count('normal'), count('undeterminable')))])];
}

/** 卡片的时间：异常起点或窗口 */
export function cardTime(t: Dict, r: EvidenceResult, day: Day): NotifyRun[] {
  if (r.verdict === 'abnormal' && r.anomaly_started_at) {
    return [P(t.since2), C(clock(r.anomaly_started_at, day))];
  }
  return [C(`${clock(r.window.from, day)}–${clock(r.window.to, day)}`)];
}

export interface ComposeContext {
  t: Dict;
  lang: Lang;
  inc: Incident;
  names: Readonly<Record<string, string | undefined>> | undefined;
  links: LinkSettings;
  day: Day;
  cards: Map<string, EvidenceResult>;
  alertsByRef: Map<string, Alert>;
  alertsById: Map<string, Alert>;
  changesByRef: Map<string, ChangeEvent>;
}

/** 一张证据卡的一行：标题 · 对象：实测 · 时间 · 判定 · 链接 */
export function cardLine(x: ComposeContext, r: EvidenceResult, marker: string, scope: Scope, indent = 0): NotifyBlock {
  const t = x.t;
  const comp = entityKey(r);
  const links: NotifyRun[] = [P(' '), L(t.console, cardConsoleLink(x.links, x.inc.incident_id, r.ref))];
  const q = cardQueryLink(x.links, r);
  if (q) {
    links.push(P(' '), L(t.query, q));
  }
  return item(
    [
      P(`${marker} `),
      C(r.ref),
      P(' '),
      B(cardTitle(r, x.lang)),
      ...(comp ? [P(' · '), C(shortName(comp, x.names))] : []),
      P(t.colon),
      ...measure(t, r),
      P(' · '),
      ...cardTime(t, r, x.day),
      P(` · ${t.verdict[r.display_state] ?? r.verdict}`),
      ...links,
    ],
    { scope, indent },
  );
}
