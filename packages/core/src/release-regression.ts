// 疑似版本回归（ADR 0217）：同一系列在不同版本上反复发生
import type { ReleaseRegression } from '@srenautix/contract';
import type { Occurrence } from './incidents.js';
import { formatTime } from './time.js';

/** 计入的发生至少有这么多次（与 ADR 0182 §5 的复发次数相同） */
export const RELEASE_REGRESSION_MIN_OCCURRENCES = 3;
/** 只看系列第一次发生之后这么长时间内的发生（与 ADR 0182 §5 的复发窗口相同） */
export const RELEASE_REGRESSION_WINDOW_MS = 24 * 3_600_000;
/**
 * 发生开始前这么长时间内根因组件的版本没有变化，这次发生才计入：发布滚动期间旧 Pod 仍在服务，滚动本身也会触发告警
 * （副本未就绪、扩容到上限），这些发生不能说明新版本有问题。参考部署的 gateway 分批发布从版本标签变化到替换完成约
 * 18 分钟（ADR 0216）
 */
export const RELEASE_REGRESSION_STEADY_MS = 20 * 60_000;

/** 根因组件在一段时间内的版本：版本标签的取值（ADR 0104 的 revision labels），没有版本标签时为 null */
export interface ReleaseSpan {
  /** unix 毫秒，含 */
  from: number;
  /** unix 毫秒，不含；null 表示到现在仍是这个版本 */
  to: number | null;
  release: string | null;
}

/** 时刻 t 根因组件的版本；历史没有覆盖 t 时为 null */
export function releaseAt(history: readonly ReleaseSpan[], t: number): string | null {
  let hit: ReleaseSpan | null = null;
  for (const s of history) {
    if (s.from <= t && (s.to === null || t < s.to) && (hit === null || s.from >= hit.from)) {
      hit = s;
    }
  }
  return hit?.release ?? null;
}

/**
 * 疑似版本回归的确定性判断（ADR 0217）。occurrences 是事件的各次发生（incidentOccurrences，ADR 0184 保证窗口内同一系列的
 * 复发回到同一个事件，第一次发生就是系列在重开窗口内第一次出现），history 是根因组件的版本历史。
 * 成立的条件：系列第一次发生后 24 小时内，开始前 20 分钟版本没有变化的发生至少 3 次，并且它们经过了至少 2 个版本。
 * 版本未知（不是带版本标签的工作负载、拓扑历史没有覆盖）的发生不计入。不成立时为 null
 */
export function releaseRegression(
  occurrences: readonly Occurrence[],
  history: readonly ReleaseSpan[],
): ReleaseRegression | null {
  if (occurrences.length < RELEASE_REGRESSION_MIN_OCCURRENCES) {
    return null;
  }
  const sorted = [...occurrences].sort((a, b) => a.start - b.start);
  const until = sorted[0]!.start + RELEASE_REGRESSION_WINDOW_MS;
  const counted: { start: number; release: string }[] = [];
  for (const o of sorted) {
    if (o.start > until) {
      break;
    }
    const release = releaseAt(history, o.start);
    if (release !== null && releaseAt(history, o.start - RELEASE_REGRESSION_STEADY_MS) === release) {
      counted.push({ start: o.start, release });
    }
  }
  const releases = [...new Set(counted.map((c) => c.release))];
  if (counted.length < RELEASE_REGRESSION_MIN_OCCURRENCES || releases.length < 2) {
    return null;
  }
  return {
    first_release: releases[0]!,
    releases,
    occurrences: counted.length,
    first_at: formatTime(counted[0]!.start),
    last_at: formatTime(counted.at(-1)!.start),
  };
}
