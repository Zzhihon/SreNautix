/**
 * 等待 ms 毫秒；signal 中止时提前返回，不抛错。
 *
 * 返回前一定移除 abort 监听器：后台循环在进程整个生命周期里反复用同一个 signal 等待，
 * `{ once: true }` 只在中止时移除，按时返回的那些等待会把监听器和它的闭包一直留在 signal 上。
 */
export function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}
