import type { Alert, ChangeEvent, ChangeLink, Incident, NotifyBlock, NotifyRun } from '@srenautix/contract';
import { isRollback } from '@srenautix/core';
import type { Subgraph } from '../research/types.js';
import {
  B,
  C,
  clock,
  item,
  ms,
  P,
  shortName,
  text,
  type ComposeContext,
  type Day,
  type Scope,
} from './compose-format.js';
import type { Dict } from './compose-i18n.js';

const RELATION_REVERSE: Record<string, string> = { owned_by: 'owns', managed_by: 'manages', scales: 'scaled_by' };
const RELATION_RANK: Record<string, number> = {
  owned_by: 0,
  owns: 0,
  scales: 0,
  scaled_by: 0,
  managed_by: 0,
  manages: 0,
  depends_on: 1,
  egress_to: 1,
  calls: 1,
  routes_to: 1,
  selects: 1,
  runs_on: 2,
  mounts: 2,
  bound_to: 2,
  references: 3,
};

/** 根因到目标组件的路径（子图中最多 4 跳，无向搜索，记下每条边的方向） */
export function pathTo(
  sg: Subgraph,
  from: string,
  to: string,
): Array<{ from: string; to: string; label: string }> | null {
  const adj = new Map<string, Array<{ next: string; label: string }>>();
  const add = (a: string, b: string, label: string) => adj.set(a, [...(adj.get(a) ?? []), { next: b, label }]);
  for (const e of sg.edges) {
    add(e.from, e.to, e.relation);
    add(e.to, e.from, RELATION_REVERSE[e.relation] ?? `←${e.relation}`);
  }
  // 同样跳数时优先走归属、管理与依赖边，最后才是配置引用
  const rank = (label: string) => RELATION_RANK[label.replace(/^←/, '')] ?? 4;
  for (const list of adj.values()) {
    list.sort((a, b) => rank(a.label) - rank(b.label));
  }
  const prev = new Map<string, { node: string; label: string }>();
  const seen = new Set([from]);
  let frontier = [from];
  for (let d = 0; d < 4 && frontier.length; d++) {
    const next: string[] = [];
    for (const n of frontier) {
      for (const e of adj.get(n) ?? []) {
        if (!seen.has(e.next)) {
          seen.add(e.next);
          prev.set(e.next, { node: n, label: e.label });
          next.push(e.next);
        }
      }
    }
    frontier = next;
    if (seen.has(to)) {
      break;
    }
  }
  if (!seen.has(to)) {
    return null;
  }
  const out: Array<{ from: string; to: string; label: string }> = [];
  for (let cur = to; cur !== from;) {
    const p = prev.get(cur)!;
    out.unshift({ from: p.node, to: cur, label: p.label });
    cur = p.node;
  }
  return out;
}

/** 事件对这个变更的关联记录（ADR 0169）；契约 2.37.0 之前算出的事件没有 */
export function linkOf(inc: Incident, c: ChangeEvent): ChangeLink | null {
  return inc.change_links?.find((l) => l.change_id === c.change_id) ?? null;
}

/**
 * 回退：读事件的关联记录（core 的 isRollback 计算）。契约 2.37.0 之前算出的事件没有关联记录，按同一个函数
 * 对事件的变更计算
 */
export function rollbackOf(inc: Incident, c: ChangeEvent): boolean {
  const link = linkOf(inc, c);
  return link ? link.rollback : isRollback(c, inc.changes);
}

/** 变更的关联分级与依据：（强关联：作用在告警的组件上、拓扑可达）；没有关联记录时为空串 */
export function gradeNote(t: Dict, inc: Incident, c: ChangeEvent): string {
  const link = linkOf(inc, c);
  if (!link) {
    return '';
  }
  return t.gradeNote(
    t.changeGrade[link.grade],
    link.basis.map((b) => t.changeBasis[b]),
  );
}

const DEPLOY_KINDS: ReadonlySet<string> = new Set(['rollout', 'gitops_sync', 'ci_deploy']);

/** 变更的动词：发布、回退到、计划内退役与退役（ADR 0161），其余为变更类型 */
export function changeWord(t: Dict, c: ChangeEvent, inc: Incident): string {
  if (DEPLOY_KINDS.has(c.kind) && c.revision) {
    return rollbackOf(inc, c) ? t.rollbackWord : t.rolloutWord;
  }
  if (c.kind === 'retire') {
    return c.planned_by?.length ? t.plannedRetireWord : t.retireWord;
  }
  return c.kind === 'runtime_config' ? t.runtimeConfigWord : c.kind;
}

/**
 * 变更的对象：版本；运行时配置变更（ADR 0151）的版本常常是整个配置对象的摘要，写改动的对象与动作；
 * 计划内的退役写计划依据的提交版本（ADR 0161）
 */
export function changeSubject(c: ChangeEvent): string | null {
  if (c.kind === 'retire') {
    return c.planned_by?.[0]?.revision?.slice(0, 12) ?? null;
  }
  return c.kind === 'runtime_config' ? c.refs.join(' ') : c.revision;
}

/** 已合并、尚未同步的提交（ADR 0161） */
export const pendingSync = (c: ChangeEvent) => (c.pending_sync?.length ?? 0) > 0;

export function changeTitle(t: Dict, c: ChangeEvent, inc: Incident): string {
  const subject = changeSubject(c);
  return `${changeWord(t, c, inc)}${subject ? ` ${subject}` : ''}${pendingSync(c) ? t.pendingSyncNote : ''}`;
}

/**
 * 事件里的变更按叙述分成两部分：其余变更逐条写；已合并、尚未同步的提交合成一句"N 个已合并、尚未同步的提交"，
 * 时刻取最早的一个（ADR 0161）。没有时为 null
 */
export function changeRuns(
  t: Dict,
  changes: readonly ChangeEvent[],
  day: Day,
): { each: ChangeEvent[]; pending: NotifyRun[] | null } {
  const pending = changes.filter(pendingSync);
  return {
    each: changes.filter((c) => !pendingSync(c)),
    pending: pending.length
      ? [
          P(`${t.pendingSyncCommits(pending.length)} `),
          C(pending.map((c) => changeSubject(c)?.slice(0, 7) ?? c.kind).join(' ')),
          P(`（${clock(pending.reduce((a, b) => (ms(a.time) <= ms(b.time) ? a : b)).time, day)}）`),
        ]
      : null,
  };
}

export function topologySection(
  x: ComposeContext,
  sg: Subgraph | null,
  root: string | null,
  alerts: Alert[],
): NotifyBlock[] {
  const t = x.t;
  if (!root) {
    return [text([P(t.noRoot)])];
  }
  const comps = [
    ...new Set([...x.inc.components, ...alerts.map((a) => a.component).filter((c): c is string => !!c)]),
  ].filter((c) => c !== root);
  const alertsOf = (c: string) => [...new Set(alerts.filter((a) => a.component === c).map((a) => a.alertname))];
  const changesFor = (keys: Set<string>) => x.inc.changes.filter((c) => c.targets.some((k) => keys.has(k)));
  const out: NotifyBlock[] = [];
  const rootAlerts = alertsOf(root);
  const rootChanges = changeRuns(t, changesFor(new Set([root])), x.day);
  out.push(
    text([
      ...rootChanges.each.flatMap((c) => [
        P(`${t.change} `),
        C(changeTitle(t, c, x.inc)),
        P(`（${clock(c.time, x.day)}）⇒ `),
      ]),
      ...(rootChanges.pending ? [...rootChanges.pending, P('⇒ ')] : []),
      B(shortName(root, x.names)),
      ...(rootAlerts.length ? [P(' ⇒ '), P(t.alertsOn(rootAlerts.join(t.list)))] : []),
    ]),
  );
  if (!sg) {
    out.push(text([P(t.noTopology)]));
    return out;
  }
  comps.forEach((c, i) => {
    const scope: Scope = i < 5 ? 'all' : 'full';
    const names = alertsOf(c);
    const tail: NotifyRun[] = names.length ? [P(' ⇒ '), P(t.alertsOn(names.join(t.list)))] : [];
    if (c.startsWith('component:')) {
      out.push(item([C(shortName(c, x.names)), P(`（${t.logical}）`), ...tail], { scope }));
      return;
    }
    const path = pathTo(sg, root, c);
    if (!path) {
      out.push(item([C(shortName(c, x.names)), P(`（${t.noPath}）`), ...tail], { scope }));
      return;
    }
    // 每条链都从根因出发：根因写成纯文字，链上的其余对象写成等宽
    const runs: NotifyRun[] = [P(shortName(root, x.names))];
    for (const step of path) {
      const arrow = step.label.startsWith('←') ? ` ←${step.label.slice(1)}— ` : ` —${step.label}→ `;
      runs.push(P(arrow), C(shortName(step.to, x.names)));
    }
    out.push(item([...runs, ...tail], { scope }));
  });
  return out;
}
