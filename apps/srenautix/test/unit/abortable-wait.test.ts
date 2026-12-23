import { getEventListeners } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sleep } from '../../src/kernel/sleep.js';
import { Kicker } from '../../src/notify/kicker.js';

// 后台循环反复用同一个长期 signal 等待：每次等待返回后都不能在 signal 上留下监听器，否则内存按等待次数增长

const listeners = (s: AbortSignal) => getEventListeners(s, 'abort').length;

describe('可中止的等待', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  describe('sleep', () => {
    it('按时返回后移除监听器，重复等待不累积', async () => {
      const { signal } = new AbortController();
      for (let i = 0; i < 50; i++) {
        const p = sleep(1000, signal);
        expect(listeners(signal)).toBe(1);
        await vi.advanceTimersByTimeAsync(1000);
        await p;
      }
      expect(listeners(signal)).toBe(0);
    });

    it('signal 中止时提前返回，并清掉定时器和监听器', async () => {
      const ac = new AbortController();
      const p = sleep(60_000, ac.signal);
      ac.abort();
      await p;
      expect(vi.getTimerCount()).toBe(0);
      expect(listeners(ac.signal)).toBe(0);
    });

    it('signal 已经中止时立即返回', async () => {
      await sleep(60_000, AbortSignal.abort());
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('Kicker', () => {
    it('按时返回和被 kick 唤醒之后都移除监听器，重复等待不累积', async () => {
      const { signal } = new AbortController();
      const k = new Kicker();
      for (let i = 0; i < 50; i++) {
        const p = k.wait(1000, signal);
        expect(listeners(signal)).toBe(1);
        if (i % 2 === 0) {
          await vi.advanceTimersByTimeAsync(1000);
        } else {
          k.kick();
        }
        await p;
      }
      expect(listeners(signal)).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('等待之外的 kick 让下一次等待立即返回，只生效一次', async () => {
      const { signal } = new AbortController();
      const k = new Kicker();
      k.kick();
      await k.wait(1000, signal);
      expect(vi.getTimerCount()).toBe(0);
      const p = k.wait(1000, signal);
      expect(vi.getTimerCount()).toBe(1);
      await vi.advanceTimersByTimeAsync(1000);
      await p;
    });

    it('signal 中止时提前返回；已经中止时不再等待', async () => {
      const ac = new AbortController();
      const k = new Kicker();
      const p = k.wait(60_000, ac.signal);
      ac.abort();
      await p;
      await k.wait(60_000, ac.signal);
      expect(vi.getTimerCount()).toBe(0);
      expect(listeners(ac.signal)).toBe(0);
    });
  });
});
