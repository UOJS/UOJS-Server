import type { Clock } from '@uojs/protocol';

/** A client keeps at most this many movement requests unconfirmed (ClassicUO's MAX_STEP_COUNT). */
export const MAX_UNCONFIRMED_STEPS = 5;

/**
 * Enforces movement speed by pacing instead of refusing.
 *
 * Each request is run in order through `execute`, which returns how long the
 * move takes (0 for a turn) or undefined if it refused the request. A request
 * that arrives before the previous moves have had time to finish is held and
 * run when it is due, so the mobile never moves faster than its legal speed.
 *
 * Why not refuse early steps, as RunUO does with a fixed 400 ms threshold: a
 * well-behaved client only ever runs ahead of the server by the amount its
 * latency just dropped (steps delayed by a lag spike arrive bunched together).
 * Refusing those snaps a lagging player back, and the threshold that avoids it
 * is the same threshold a speed hack gets to use as a head start. Holding the
 * steps does neither: lag costs nothing, and the head start is only `slackMs`.
 *
 * The backlog is bounded by the client's own limit on unconfirmed requests, so
 * anything beyond that cannot come from a well-behaved client and is handed to
 * `overflow`.
 */
export class StepPacer<T> {
  private readonly queue: T[] = [];
  /** When the moves executed so far will have finished. */
  private busyUntil = 0;
  private timer: unknown;

  private readonly clock: Clock;
  private readonly execute: (request: T) => number | undefined;
  private readonly overflow: () => void;
  /** How early a step may run, to absorb ordinary network jitter without a timer. */
  private readonly slackMs: number;
  private readonly maxQueued: number;

  constructor(
    clock: Clock,
    execute: (request: T) => number | undefined,
    overflow: () => void,
    slackMs = 100,
    maxQueued = MAX_UNCONFIRMED_STEPS,
  ) {
    this.clock = clock;
    this.execute = execute;
    this.overflow = overflow;
    this.slackMs = slackMs;
    this.maxQueued = maxQueued;
  }

  get pending(): number {
    return this.queue.length;
  }

  submit(request: T): void {
    if (this.queue.length >= this.maxQueued) {
      this.clear();
      this.overflow();
      return;
    }
    this.queue.push(request);
    if (this.timer === undefined) this.drain();
  }

  /** Drops everything held. Call when the mobile is repositioned or leaves. */
  clear(): void {
    this.queue.length = 0;
    if (this.timer !== undefined) this.clock.clearTimer(this.timer);
    this.timer = undefined;
  }

  private drain(): void {
    this.timer = undefined;
    for (;;) {
      const request = this.queue[0];
      if (request === undefined) return;

      const now = this.clock.now();
      const wait = this.busyUntil - this.slackMs - now;
      if (wait > 0) {
        this.timer = this.clock.setTimer(() => this.drain(), wait);
        return;
      }

      this.queue.shift();
      const cost = this.execute(request);
      if (cost === undefined) {
        // The client throws away its own queued steps when one is refused.
        this.queue.length = 0;
        return;
      }
      if (cost > 0) this.busyUntil = Math.max(this.busyUntil, now) + cost;
    }
  }
}
