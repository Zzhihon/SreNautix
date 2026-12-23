/** 循环的等待：到时间、被 kick 或 signal 中止时返回；等待之外的 kick 让下一次等待立即返回。 */
export class Kicker {
  private wake: (() => void) | null = null;
  private pending = false;

  kick(): void {
    this.pending = true;
    this.wake?.();
  }

  wait(ms: number, signal: AbortSignal): Promise<void> {
    if (this.pending || signal.aborted) {
      this.pending = false;
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(tm);
        // signal 与通知服务同寿命，不移除时每次等待都会留下一个监听器（见 kernel/sleep.ts）
        signal.removeEventListener('abort', done);
        this.wake = null;
        this.pending = false;
        resolve();
      };
      const tm = setTimeout(done, ms);
      this.wake = done;
      signal.addEventListener('abort', done, { once: true });
    });
  }
}
