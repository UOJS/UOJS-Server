import { performance } from 'node:perf_hooks';

/** Time source and timers, replaceable so time-dependent code can be simulated in tests. */
export interface Clock {
  /** Monotonic milliseconds. */
  now(): number;
  setTimer(callback: () => void, delayMs: number): unknown;
  clearTimer(handle: unknown): void;
}

export const realClock: Clock = {
  now: () => performance.now(),
  setTimer: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimer: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

interface ManualTimer {
  at: number;
  order: number;
  fire: () => void;
  cancelled: boolean;
}

/**
 * A clock that only moves when told to, for running time-dependent code
 * (movement pacing, lag) in tests without waiting in real time.
 */
export class ManualClock implements Clock {
  time = 0;
  private order = 0;
  private timers: ManualTimer[] = [];

  now(): number {
    return this.time;
  }

  setTimer(callback: () => void, delayMs: number): unknown {
    const timer = {
      at: this.time + Math.max(0, delayMs),
      order: this.order++,
      fire: callback,
      cancelled: false,
    };
    this.timers.push(timer);
    return timer;
  }

  clearTimer(handle: unknown): void {
    if (handle !== undefined && handle !== null) (handle as ManualTimer).cancelled = true;
  }

  /** The next timer due by `until`, with time moved on to it. A cancelled timer is dropped and moves nothing. */
  private next(until: number): ManualTimer | undefined {
    this.timers.sort((a, b) => a.at - b.at || a.order - b.order);
    for (;;) {
      const timer = this.timers[0];
      if (!timer || timer.at > until) return undefined;
      this.timers.shift();
      if (timer.cancelled) continue;
      this.time = timer.at;
      return timer;
    }
  }

  /** Fires timers in order, jumping time forward to each, until none are left or `until` is reached. */
  run(until = Infinity): void {
    for (let timer = this.next(until); timer; timer = this.next(until)) timer.fire();
    if (until !== Infinity) this.time = until;
  }

  /** Like run(), but lets promise continuations finish between timers, for code that awaits. */
  async runAsync(until = Infinity): Promise<void> {
    for (let timer = this.next(until); timer; timer = this.next(until)) {
      timer.fire();
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    if (until !== Infinity) this.time = until;
  }

  /** Moves time forward by `ms`, firing whatever comes due. */
  advance(ms: number): void {
    this.run(this.time + ms);
  }
}
