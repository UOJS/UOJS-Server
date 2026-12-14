import type { Clock } from '@uojs/protocol';

export interface TimerHandle {
  cancelled: boolean;
}

interface Timer extends TimerHandle {
  due: number;
  order: number;
  run: () => void;
  /** What the profiler calls it: said where it is set, or the function's own name. */
  label?: string;
  /** Whether it may be put off from a tick that has taken long already (CAN_WAIT_MS). */
  canWait?: boolean;
}

/** How long a tick runs its timers before it puts off those that can wait to the next. */
const LONG_TICK_MS = 12;
/** How long a timer that can wait may be put off before it has a share of every tick, however long the tick. */
const CAN_WAIT_MS = 250;
/** That share. All that has waited long enough is not run at once: after a crowd moves, that can be thousands of creatures. */
const WAITED_SHARE_MS = 12;
/** The most that work done over and over is started later by than it would be, to spread it (GameLoop.phase). */
const SPREAD_MS = 10_000;

/** What the loop tells of its work, to be measured (profiler.ts). */
export interface LoopProfile {
  measure<T>(label: string, run: () => T): T;
  tickStarted(): void;
  tickEnded(ms: number): void;
}

/**
 * The world's heartbeat: a fixed tick on which everything that happens by
 * itself runs (creature AI, spawners, and later regeneration and decay).
 *
 * One loop with its own timer queue, where a Node timer per creature would
 * also work, for three reasons: work happens in a known order each tick, the
 * time a tick takes can be measured and reported, and the whole world can be
 * run in simulated time in tests by handing it a manual clock.
 *
 * Timers fire on the first tick at or after their due time, so they are
 * accurate to one tick. A timer set from inside a tick never fires in that
 * same tick, which keeps a callback that reschedules itself from spinning.
 *
 * Between ticks the players' packets are answered, so a long tick is a pause they
 * feel. A timer set as one that can wait (a creature grazing, a shop's upkeep) is put
 * off to the next tick from one that has taken long already. Once it has waited a quarter
 * of a second it has a share of every tick, so it is always got through; everything else
 * runs in the tick it is due.
 */
export class GameLoop {
  tick = 0;
  /** `windowMaxMs` is the longest tick since whoever reads it last set it back to 0. */
  readonly stats = { lastMs: 0, maxMs: 0, windowMaxMs: 0, overruns: 0, timersRun: 0 };
  /** Measures each tick, and each timer and system in it, by its label (the server's profiler). */
  profile: LoopProfile | undefined;

  private readonly heap: Timer[] = [];
  private readonly systems: { label: string; run: (now: number) => void }[] = [];
  private order = 0;
  /**
   * Whether work done over and over is begun at moments of its own (`phase`), as the server has
   * it: all set up at once, what comes round every second or every minute would come in one tick.
   */
  spreads = false;
  private phases = 0;
  private running: unknown;
  private startedAt = 0;

  private readonly clock: Clock;
  readonly tickMs: number;
  private readonly onError: (error: unknown) => void;

  /** Where the game's clock stood when this loop began: it runs on from there, not from nothing. */
  private readonly fromMs: number;

  /**
   * `fromMs` is where the game's clock stood when the server last stopped, as saved: the clock
   * runs on from there, so that a moment kept by it (a creature's next, a cooldown) is still the
   * same moment after a restart.
   */
  constructor(
    clock: Clock,
    tickMs = 50,
    onError: (error: unknown) => void = () => undefined,
    fromMs = 0,
  ) {
    this.clock = clock;
    this.tickMs = tickMs;
    this.onError = onError;
    this.fromMs = fromMs > 0 ? fromMs - clock.now() : 0;
  }

  now(): number {
    return this.clock.now() + this.fromMs;
  }

  /**
   * Runs `run` once, `delayMs` from now. A delay that is no number, or less
   * than nothing, counts as none: a timer due at "not a number" would never
   * come due, and would hold back every timer behind it in the queue.
   */
  after(delayMs: number, run: () => void, label?: string, canWait = false): TimerHandle {
    const timer: Timer = {
      due: this.now() + (delayMs > 0 ? delayMs : 0),
      order: this.order++,
      run,
      cancelled: false,
      ...(label === undefined ? {} : { label }),
      ...(canWait ? { canWait } : {}),
    };
    this.push(timer);
    return timer;
  }

  /**
   * How much later something done every `everyMs` is to be begun, so that no two fall together:
   * less than one round, and 10 seconds at most. Nothing unless the loop `spreads`.
   */
  phase(everyMs: number): number {
    if (!this.spreads) return 0;
    // Each a golden section on from the last: however many there are, they lie evenly.
    this.phases = (this.phases + 0.618034) % 1;
    return this.phases * Math.min(everyMs, SPREAD_MS);
  }

  cancel(handle: TimerHandle | undefined): void {
    if (handle) handle.cancelled = true;
  }

  /** Runs `system` on every tick, after the timers that were due. */
  onTick(system: (now: number) => void, label = `tick ${system.name || 'system'}`): void {
    this.systems.push({ label, run: system });
  }

  start(): void {
    if (this.running !== undefined) return;
    this.startedAt = this.now();
    this.tick = 0;
    this.scheduleNext();
  }

  stop(): void {
    if (this.running !== undefined) this.clock.clearTimer(this.running);
    this.running = undefined;
  }

  private scheduleNext(): void {
    const now = this.now();
    let next = this.startedAt + (this.tick + 1) * this.tickMs;
    if (next < now - this.tickMs) {
      // Fallen more than a tick behind: skip the missed ticks instead of running them back to back.
      this.stats.overruns++;
      this.tick = Math.floor((now - this.startedAt) / this.tickMs);
      next = this.startedAt + (this.tick + 1) * this.tickMs;
    }
    this.running = this.clock.setTimer(() => this.runTick(), Math.max(0, next - now));
  }

  /**
   * Runs what is due now, before the loop goes round: what scripts put off until all of them were
   * loaded is done while a server starts, and not as the first players come in.
   */
  runWaiting(): void {
    this.runDue(this.now());
  }

  /** Runs the timers due by a time, but for those set while it does. */
  private runDue(started: number): void {
    const firstNewTimer = this.order;
    const profile = this.profile;
    let putOff: Timer[] | undefined;
    let waitedMs = 0;
    for (
      let timer = this.heap[0];
      timer && timer.due <= started && timer.order < firstNewTimer;
      timer = this.heap[0]
    ) {
      this.pop();
      if (timer.cancelled) continue;
      let begun = 0;
      if (timer.canWait) {
        begun = this.now();
        const waited = begun + this.tickMs - timer.due > CAN_WAIT_MS;
        if (begun - started > LONG_TICK_MS && !(waited && waitedMs < WAITED_SHARE_MS)) {
          (putOff ??= []).push(timer);
          continue;
        }
      }
      this.stats.timersRun++;
      if (profile)
        this.guard(() =>
          profile.measure(timer.label ?? `timer ${timer.run.name || '(unnamed)'}`, timer.run),
        );
      else this.guard(timer.run);
      if (timer.canWait) waitedMs += this.now() - begun;
    }
    // First in the next tick, as they were due first.
    if (putOff) for (const timer of putOff) this.push(timer);
  }

  private runTick(): void {
    this.tick++;
    const started = this.now();
    const profile = this.profile;
    profile?.tickStarted();
    this.runDue(started);
    for (const system of this.systems)
      this.guard(() =>
        profile ? profile.measure(system.label, () => system.run(started)) : system.run(started),
      );

    this.stats.lastMs = this.now() - started;
    this.stats.maxMs = Math.max(this.stats.maxMs, this.stats.lastMs);
    this.stats.windowMaxMs = Math.max(this.stats.windowMaxMs, this.stats.lastMs);
    profile?.tickEnded(this.stats.lastMs);
    if (this.running !== undefined) this.scheduleNext();
  }

  /** One failing creature or system must not stop the world. */
  private guard(run: () => void): void {
    try {
      run();
    } catch (error) {
      this.onError(error);
    }
  }

  // A binary min-heap ordered by due time, then by the order timers were set.
  private before(a: Timer, b: Timer): boolean {
    return a.due < b.due || (a.due === b.due && a.order < b.order);
  }

  private push(timer: Timer): void {
    const heap = this.heap;
    let i = heap.push(timer) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      const above = heap[parent];
      if (!above || !this.before(timer, above)) break;
      heap[i] = above;
      i = parent;
    }
    heap[i] = timer;
  }

  private pop(): void {
    const heap = this.heap;
    const last = heap.pop();
    if (!last || heap.length === 0) return;
    let i = 0;
    for (;;) {
      const left = i * 2 + 1;
      const right = left + 1;
      let child = left;
      const l = heap[left];
      const r = heap[right];
      if (!l) break;
      if (r && this.before(r, l)) child = right;
      const smallest = heap[child];
      if (!smallest || !this.before(smallest, last)) break;
      heap[i] = smallest;
      i = child;
    }
    heap[i] = last;
  }
}

/**
 * The same loop, whose timers are called after their owner where they are
 * not called anything else ("timer combat"): handed to each engine, so that
 * the profiler can tell whose timers took the time.
 */
export function namedLoop(loop: GameLoop, owner: string): GameLoop {
  const named = Object.create(loop) as GameLoop;
  named.after = (delayMs, run, label, canWait) =>
    loop.after(delayMs, run, label ?? `timer ${owner}`, canWait);
  named.phase = (everyMs) => loop.phase(everyMs);
  return named;
}
