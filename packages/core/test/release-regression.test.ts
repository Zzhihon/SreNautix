import { describe, expect, it } from 'vitest';
import {
  RELEASE_REGRESSION_MIN_OCCURRENCES,
  RELEASE_REGRESSION_STEADY_MS,
  releaseAt,
  releaseRegression,
  type Occurrence,
  type ReleaseSpan,
} from '../src/index.js';

// ADR 0217：同一系列在不同版本上反复发生时判为疑似版本回归，指向第一次计入的发生所在的版本
const MIN = 60_000;
const HOUR = 60 * MIN;
const at = (hhmm: string) => Date.parse(`2026-12-25T${hhmm}:00Z`);
const occ = (start: string, end: string | null): Occurrence => ({
  start: at(start),
  end: end === null ? null : at(end),
});

/** 每隔一段时间发布一次的版本历史：[开始时刻, 版本]，最后一个一直到现在 */
function releases(...xs: [string, string][]): ReleaseSpan[] {
  return xs.map(([from, release], k) => ({
    from: at(from),
    to: k + 1 < xs.length ? at(xs[k + 1]![0]) : null,
    release,
  }));
}

describe('releaseAt', () => {
  it('取覆盖时刻的版本，历史没有覆盖时为 null', () => {
    const h = releases(['07:56', 'a'], ['09:15', 'b']);
    expect(releaseAt(h, at('08:00'))).toBe('a');
    expect(releaseAt(h, at('09:15'))).toBe('b');
    expect(releaseAt(h, at('07:00'))).toBeNull();
  });

  it('没有版本标签的时段为 null', () => {
    expect(releaseAt([{ from: at('07:00'), to: null, release: null }], at('08:00'))).toBeNull();
  });
});

describe('releaseRegression', () => {
  // 2026-12-25 CCHP 网关泄漏（CCH-HQ/cchp-k8s-ops#1010 的事件）：CCHPGatewayHeapNearMemoryLimit 一小时内复发 4 次，
  // 期间发布了两个新版本；09:15 那次发生在新版本的滚动期间，不计入
  const leak = releases(
    ['07:56', 'canary-88c54c94dc59'],
    ['09:15', 'canary-b60486ff77b7'],
    ['09:41', 'canary-5d363817db6a'],
  );
  const recurrences = [occ('08:58', '09:00'), occ('09:05', '09:06'), occ('09:15', '09:27'), occ('09:36', '09:59')];

  it('12-25 泄漏：跨两个版本发生 3 次，指向第一次发生的版本', () => {
    expect(releaseRegression(recurrences, leak)).toEqual({
      first_release: 'canary-88c54c94dc59',
      releases: ['canary-88c54c94dc59', 'canary-b60486ff77b7'],
      occurrences: 3,
      first_at: '2026-12-25T08:58:00Z',
      last_at: '2026-12-25T09:36:00Z',
    });
  });

  it('第三次计入的发生之前不成立', () => {
    expect(releaseRegression(recurrences.slice(0, 3), leak)).toBeNull();
  });

  it('全部发生在同一个版本上不成立', () => {
    const one = releases(['07:00', 'a']);
    expect(releaseRegression(recurrences, one)).toBeNull();
  });

  it('只在发布滚动期间出现的告警不计入：每次发布都触发一次', () => {
    const h = releases(['08:00', 'a'], ['08:30', 'b'], ['09:00', 'c'], ['09:30', 'd']);
    const rollouts = [occ('08:31', '08:40'), occ('09:01', '09:10'), occ('09:32', '09:41')];
    expect(releaseRegression(rollouts, h)).toBeNull();
  });

  it('稳态的边界：开始前 20 分钟版本没有变化才计入', () => {
    const h = releases(['08:00', 'a'], ['09:00', 'b']);
    const edge = (offset: number): Occurrence[] => [
      occ('08:20', '08:21'),
      occ('08:40', '08:41'),
      { start: at('09:00') + offset, end: null },
    ];
    expect(releaseRegression(edge(RELEASE_REGRESSION_STEADY_MS), h)?.releases).toEqual(['a', 'b']);
    expect(releaseRegression(edge(RELEASE_REGRESSION_STEADY_MS - 1), h)).toBeNull();
  });

  it('只看系列第一次发生后 24 小时：每天复发、早已存在的系列不成立', () => {
    // 每天 12:00 的流量高峰到顶，七天里一直重开同一个事件；每天之间有若干次发布
    const daily: Occurrence[] = [];
    const h: ReleaseSpan[] = [];
    const day0 = Date.parse('2026-12-18T00:00:00Z');
    for (let d = 0; d < 7; d++) {
      daily.push({ start: day0 + d * 24 * HOUR + 12 * HOUR, end: day0 + d * 24 * HOUR + 13 * HOUR });
      h.push({ from: day0 + d * 24 * HOUR, to: day0 + (d + 1) * 24 * HOUR, release: `r${d}` });
    }
    expect(releaseRegression(daily, h)).toBeNull();
  });

  it('版本未知的发生不计入', () => {
    const partial: ReleaseSpan[] = [{ from: at('09:00'), to: null, release: 'b' }];
    expect(releaseRegression(recurrences, partial)).toBeNull();
  });

  it(`少于 ${RELEASE_REGRESSION_MIN_OCCURRENCES} 次发生时不读版本历史也不成立`, () => {
    expect(releaseRegression([occ('08:58', '09:00'), occ('09:36', null)], leak)).toBeNull();
  });

  it('发生的顺序不影响结果', () => {
    expect(releaseRegression([...recurrences].reverse(), leak)).toEqual(releaseRegression(recurrences, leak));
  });

  it('滚动期间之外仍在触发的发生（end 为 null）照常计入', () => {
    const h = releases(['08:00', 'a'], ['09:00', 'b']);
    const xs = [occ('08:20', '08:21'), occ('08:40', '08:41'), occ('09:20', null)];
    expect(releaseRegression(xs, h)?.occurrences).toBe(3);
  });
});
