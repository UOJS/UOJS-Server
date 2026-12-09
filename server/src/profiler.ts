import { freemem } from 'node:os';
import { PerformanceObserver, monitorEventLoopDelay, performance } from 'node:perf_hooks';

/**
 * What is taking the server's time, measured where the work is done.
 *
 * Every piece of work worth naming runs inside `measure(label, run)`: each
 * call of a script (its timers, its handlers, a service asked of it), each
 * packet a client sends, the listeners of each event, each of the game
 * loop's own timers, each save. Nested work is told apart: a call's own time
 * (`self`) leaves out what it called, which is counted to the callee, so a
 * slow service is blamed on itself and not on whoever asked it.
 *
 * What it keeps:
 * - Totals by label: calls, own time, time with what it called, the longest
 *   single call; since the server started, and by the minute for the last ten.
 * - Slow work, as it happens: a tick longer than `slowTickMs` (with the
 *   labels that took most of it), a single call whose own time is longer
 *   than `slowCallMs`, and a stall of the whole process (the event loop held
 *   longer than `stallMs`, by anything: a packet, a save, garbage collection)
 *   with what ran during it. Each is told to `onSlow` (the server logs it and
 *   announces it as an event); the same thing again within a minute is
 *   counted on the entry already told of, not told again.
 *
 * The measuring costs a fraction of a microsecond a call; it can be turned
 * off, and then `measure` only runs what it is given.
 */

export interface ProfilerSettings {
  /** Measuring at all. */
  enabled: boolean;
  /** A single call taking longer than this of its own time is slow work. */
  slowCallMs: number;
  /** A tick of the game loop taking longer than this is slow work. */
  slowTickMs: number;
  /** The whole process held longer than this between two checks is a stall. */
  stallMs: number;
}

export const DEFAULT_PROFILER_SETTINGS: ProfilerSettings = {
  enabled: true,
  slowCallMs: 25,
  slowTickMs: 100,
  stallMs: 250,
};

/** The bounds a setting is kept within, in milliseconds. */
export const PROFILER_LIMITS = {
  slowCallMs: [1, 10_000],
  slowTickMs: [10, 10_000],
  stallMs: [50, 60_000],
} as const;

/** One label's work, over some span of time. */
export interface LabelTotals {
  label: string;
  calls: number;
  /** Its own time, leaving out what it called. */
  selfMs: number;
  /** Its time with what it called. */
  totalMs: number;
  /** The longest single call, with what it called. */
  maxMs: number;
}

/** One owner's work: over the last minute and the last ten minutes, and its labels that took most. */
export interface OwnerWork {
  owner: string;
  minute: { calls: number; selfMs: number };
  tenMinutes: { calls: number; selfMs: number };
  /** Over the last ten minutes, the most first. */
  top: LabelTotals[];
}

/** A label's part of a slow tick or a stall. */
export interface WithinEntry {
  label: string;
  ms: number;
}

export interface SlowEntry {
  /** When it was first seen. */
  time: string;
  kind: 'tick' | 'call' | 'stall';
  /** How long it took: the tick, the call's own time, or how long the process was held. */
  ms: number;
  /** What it was: the call's label; for a tick or a stall, the label that took most of it, or "unknown". */
  label: string;
  /** What the work was about, where that is known: the connection a packet came from. */
  about?: string;
  /** For a tick or a stall, the labels that took most of it, by their own time. */
  within?: WithinEntry[];
  /** How many more times the same thing was slow within a minute of the first, and the longest of them. */
  repeats: number;
  worstMs: number;
  /**
   * For a stall, the processor time the game's thread used over the span checked (`sampledMs`, the
   * stall and the moment before it), in milliseconds: near as long as the span when it was
   * working, far less when it was waiting on the machine (the disk, memory being paged, other
   * programs).
   */
  cpuMs?: number;
  sampledMs?: number;
  /** For a stall, the machine's memory free as it ended, in megabytes. */
  freeMemoryMb?: number;
  /** For a stall that came again longer within the minute, the same of the worst of them (its processor time only where it can be read). */
  worst?: { cpuMs?: number; sampledMs?: number; freeMemoryMb: number };
}

/** What the machine says of this process and itself, read at each check for stalls. */
export interface MachineReadings {
  /**
   * Processor time the game's thread has used, in microseconds; undefined where Node cannot say a
   * thread's alone (the whole process's would count the database's checkpoints and other threads'
   * work as the game's), and the stall is then told without it.
   */
  cpuMicros(): number | undefined;
  /** Memory free on the machine, in bytes. */
  freeMemory(): number;
}

const MACHINE: MachineReadings = {
  cpuMicros: (() => {
    // Chosen once, so both ends of a span are read alike.
    const thread = (process as { threadCpuUsage?: () => NodeJS.CpuUsage }).threadCpuUsage;
    let read: (() => NodeJS.CpuUsage) | undefined;
    try {
      if (thread) {
        thread.call(process);
        read = () => thread.call(process);
      }
    } catch {
      // Named but not kept on this system.
    }
    return () => {
      const used = read?.();
      return used ? used.user + used.system : undefined;
    };
  })(),
  freeMemory: () => freemem(),
};

/** Used less of the processor than this share of the span checked, the game's thread was waiting rather than working. */
const WAITING_SHARE = 0.25;

interface Frame {
  label: string;
  start: number;
  child: number;
}

interface Bucket {
  start: number;
  totals: Map<string, LabelTotals>;
}

/** A span of its own long enough to name in a stall. */
interface Lately {
  at: number;
  label: string;
  ms: number;
}

const MINUTE_MS = 60_000;
const KEEP_MINUTES = 10;
const KEEP_SLOW = 200;
/** Own time of a span worth keeping in mind for a stall's report. */
const NOTABLE_MS = 2;
const KEEP_LATELY = 1000;
const STALL_CHECK_MS = 100;
/** The labels a slow tick or a stall names. */
const NAMED = 5;

export class Profiler {
  settings: ProfilerSettings = { ...DEFAULT_PROFILER_SETTINGS };
  /** Told of each piece of slow work as it is first seen. */
  onSlow: (entry: SlowEntry) => void = () => undefined;
  /** Slow work, oldest first. */
  readonly slow: SlowEntry[] = [];
  readonly startedAt = Date.now();

  private readonly now: () => number;
  private readonly stack: Frame[] = [];
  /** The minutes no longer the current one, all summed: since the start, with the current minute's added when read. */
  private readonly past = new Map<string, LabelTotals>();
  /** Whose work each label is, worked out once. */
  private readonly owners = new Map<string, string>();
  /** Labels claimed by an owner other than their first word says (a game's creatures, as the game's). */
  private readonly claims: { owner: string; match: (label: string) => boolean }[] = [];
  private readonly buckets: Bucket[] = [];
  private inTick: Map<string, number> | undefined;
  private readonly lately: Lately[] = [];
  /** The last slow entry of each kind and label, to count repeats on. */
  private readonly lastSeen = new Map<string, { at: number; entry: SlowEntry }>();
  private lastSlowTickAt = -Infinity;
  private stallTimer: NodeJS.Timeout | undefined;
  private gc: PerformanceObserver | undefined;
  private readonly delay = monitorEventLoopDelay({ resolution: 10 });

  private readonly machine: MachineReadings;

  constructor(now: () => number = () => performance.now(), machine: MachineReadings = MACHINE) {
    this.now = now;
    this.machine = machine;
  }

  /** Runs `run` as work of this label, measured. `about` says what it is about, for a slow call's report. */
  measure<T>(label: string, run: () => T, about?: string): T {
    if (!this.settings.enabled) return run();
    const frame: Frame = { label, start: this.now(), child: 0 };
    this.stack.push(frame);
    try {
      return run();
    } finally {
      this.stack.pop();
      const end = this.now();
      const total = end - frame.start;
      const self = total - frame.child;
      const parent = this.stack[this.stack.length - 1];
      if (parent) parent.child += total;
      this.count(label, self, total, end);
      if (self >= this.settings.slowCallMs)
        this.report({ kind: 'call', ms: self, label, ...(about ? { about } : {}) });
    }
  }

  /** The game loop's tick begins: what is measured until it ends is the tick's. */
  tickStarted(): void {
    if (this.settings.enabled) this.inTick = new Map();
  }

  /** The game loop's tick has ended, having taken `ms`. */
  tickEnded(ms: number): void {
    const parts = this.inTick;
    this.inTick = undefined;
    if (!parts || ms < this.settings.slowTickMs) return;
    const within = this.biggest(parts);
    this.lastSlowTickAt = this.now();
    this.report({ kind: 'tick', ms, label: within[0]?.label ?? 'unknown', within });
  }

  /** Counts work done outside `measure`, as one call of its own time: garbage collection. */
  record(label: string, ms: number): void {
    if (!this.settings.enabled) return;
    this.count(label, ms, ms, this.now());
  }

  /** Starts watching for stalls of the whole process, and for garbage collection. */
  start(): void {
    if (this.stallTimer) return;
    this.delay.enable();
    let last = this.now();
    let cpuLast = this.machine.cpuMicros();
    let checks = 0;
    this.stallTimer = setInterval(() => {
      // The loop's delay is read over the last minute or so: started again each minute.
      if (++checks % (MINUTE_MS / STALL_CHECK_MS) === 0) this.delay.reset();
      const at = this.now();
      const late = at - last - STALL_CHECK_MS;
      const cpu = this.machine.cpuMicros();
      const cpuMs = cpu !== undefined && cpuLast !== undefined ? (cpu - cpuLast) / 1000 : undefined;
      last = at;
      cpuLast = cpu;
      if (this.settings.enabled && late >= this.settings.stallMs)
        this.stalled(at, late, cpuMs, late + STALL_CHECK_MS);
    }, STALL_CHECK_MS);
    this.stallTimer.unref();
    try {
      this.gc = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) this.record('garbage collection', entry.duration);
      });
      this.gc.observe({ entryTypes: ['gc'] });
    } catch {
      // Where garbage collection cannot be watched, it is not.
    }
  }

  stop(): void {
    clearInterval(this.stallTimer);
    this.stallTimer = undefined;
    this.gc?.disconnect();
    this.gc = undefined;
    this.delay.disable();
  }

  /** How late the event loop ran what was due, in milliseconds, over the last minute or so: on average, at the 99th percentile, at worst. */
  loopDelay(): { meanMs: number; p99Ms: number; maxMs: number } {
    const ms = (ns: number): number => (Number.isFinite(ns) ? Math.round(ns / 1e4) / 100 : 0);
    return {
      meanMs: ms(this.delay.mean),
      p99Ms: ms(this.delay.percentile(99)),
      maxMs: ms(this.delay.max),
    };
  }

  /**
   * The labels that took the most time of their own, the most first: over
   * the last minute, the last ten minutes, or since the server started.
   */
  top(span: 'minute' | 'tenMinutes' | 'start', most = 25): LabelTotals[] {
    return [...this.summed(span).values()]
      .sort((a, b) => b.selfMs - a.selfMs)
      .slice(0, most)
      .map(rounded);
  }

  /** Every label's totals over a span, not yet sorted or rounded. */
  private summed(span: 'minute' | 'tenMinutes' | 'start'): Map<string, LabelTotals> {
    const totals = new Map<string, LabelTotals>();
    const current = this.buckets[this.buckets.length - 1];
    if (span === 'start') {
      for (const one of this.past.values()) add(totals, one.label, one);
      if (current) for (const one of current.totals.values()) add(totals, one.label, one);
      return totals;
    }
    const from = this.now() - (span === 'minute' ? MINUTE_MS : KEEP_MINUTES * MINUTE_MS);
    for (const bucket of this.buckets) {
      if (bucket.start + MINUTE_MS <= from) continue;
      for (const one of bucket.totals.values()) add(totals, one.label, one);
    }
    return totals;
  }

  /**
   * The same over the last ten minutes, by whose work it is: a script system
   * ("system creatures"), packets, events, the loop's own timers, saves.
   */
  byOwner(): { owner: string; calls: number; selfMs: number }[] {
    const owners = new Map<string, { owner: string; calls: number; selfMs: number }>();
    for (const one of this.summed('tenMinutes').values()) {
      const owner = this.ownerOfLabel(one.label);
      const kept = owners.get(owner) ?? { owner, calls: 0, selfMs: 0 };
      kept.calls += one.calls;
      kept.selfMs += one.selfMs;
      owners.set(owner, kept);
    }
    return [...owners.values()]
      .sort((a, b) => b.selfMs - a.selfMs)
      .map((one) => ({ ...one, selfMs: round(one.selfMs) }));
  }

  /**
   * Counts the labels `match` says as `owner`'s work, whatever their first word: a game's own
   * creatures and things ("creature siege orc, onThink") as the game's ("system siege-of-the-keep").
   * The first claim that matches wins. Returns a way to let them go.
   */
  claim(owner: string, match: (label: string) => boolean): () => void {
    const claim = { owner, match };
    this.claims.push(claim);
    this.owners.clear();
    return () => {
      const at = this.claims.indexOf(claim);
      if (at >= 0) this.claims.splice(at, 1);
      this.owners.clear();
    };
  }

  /** One owner's work, as `byOwner` counts it. */
  workOf(owner: string): OwnerWork {
    const sum = (span: 'minute' | 'tenMinutes') => {
      const mine = [...this.summed(span).values()].filter(
        (one) => this.ownerOfLabel(one.label) === owner,
      );
      return {
        mine,
        calls: mine.reduce((n, one) => n + one.calls, 0),
        selfMs: round(mine.reduce((n, one) => n + one.selfMs, 0)),
      };
    };
    const minute = sum('minute');
    const ten = sum('tenMinutes');
    return {
      owner,
      minute: { calls: minute.calls, selfMs: minute.selfMs },
      tenMinutes: { calls: ten.calls, selfMs: ten.selfMs },
      top: ten.mine
        .sort((a, b) => b.selfMs - a.selfMs)
        .slice(0, 5)
        .map(rounded),
    };
  }

  /** Whose work a label is: a claim's, else by its first word. Worked out once a label. */
  private ownerOfLabel(label: string): string {
    let owner = this.owners.get(label);
    if (owner === undefined) {
      owner = this.claims.find((claim) => matches(claim, label))?.owner ?? ownerOf(label);
      this.owners.set(label, owner);
    }
    return owner;
  }

  /** Forgets every total and every piece of slow work. */
  reset(): void {
    this.past.clear();
    this.buckets.length = 0;
    this.slow.length = 0;
    this.lately.length = 0;
    this.lastSeen.clear();
  }

  // ---- inside ----------------------------------------------------------------

  /** Counts one call to its label: in the current minute alone, the minutes before being summed as they pass. */
  private count(label: string, self: number, total: number, at: number): void {
    let bucket = this.buckets[this.buckets.length - 1];
    if (!bucket || at - bucket.start >= MINUTE_MS) {
      if (bucket) for (const one of bucket.totals.values()) add(this.past, one.label, one);
      bucket = { start: at, totals: new Map() };
      this.buckets.push(bucket);
      if (this.buckets.length > KEEP_MINUTES + 1) this.buckets.shift();
    }
    const kept = bucket.totals.get(label);
    if (kept) {
      kept.calls++;
      kept.selfMs += self;
      kept.totalMs += total;
      if (total > kept.maxMs) kept.maxMs = total;
    } else
      bucket.totals.set(label, { label, calls: 1, selfMs: self, totalMs: total, maxMs: total });
    if (this.inTick) this.inTick.set(label, (this.inTick.get(label) ?? 0) + self);
    if (self >= NOTABLE_MS) {
      this.lately.push({ at, label, ms: self });
      if (this.lately.length > KEEP_LATELY) this.lately.shift();
    }
  }

  private stalled(at: number, late: number, cpuMs: number | undefined, sampledMs: number): void {
    const from = at - late - STALL_CHECK_MS;
    // A stall that was a slow tick has been told of as one.
    if (this.lastSlowTickAt >= from) return;
    const parts = new Map<string, number>();
    for (const one of this.lately)
      if (one.at >= from && one.at <= at)
        parts.set(one.label, (parts.get(one.label) ?? 0) + one.ms);
    const within = this.biggest(parts);
    this.report({
      kind: 'stall',
      ms: late,
      label: within[0]?.label ?? 'unknown',
      within,
      ...(cpuMs !== undefined ? { cpuMs: round(cpuMs), sampledMs: round(sampledMs) } : {}),
      freeMemoryMb: Math.round(this.machine.freeMemory() / 2 ** 20),
    });
  }

  private biggest(parts: Map<string, number>): WithinEntry[] {
    return [...parts]
      .sort((a, b) => b[1] - a[1])
      .slice(0, NAMED)
      .map(([label, ms]) => ({ label, ms: round(ms) }));
  }

  private report(found: Omit<SlowEntry, 'time' | 'repeats' | 'worstMs'>): void {
    const at = this.now();
    const key = `${found.kind} ${found.label}`;
    const seen = this.lastSeen.get(key);
    if (seen && at - seen.at < MINUTE_MS) {
      seen.entry.repeats++;
      // The worst's figures from the machine are kept beside the first's: a longer stall may be another kind.
      if (round(found.ms) > seen.entry.worstMs && found.freeMemoryMb !== undefined)
        seen.entry.worst = {
          ...(found.cpuMs !== undefined && found.sampledMs !== undefined
            ? { cpuMs: found.cpuMs, sampledMs: found.sampledMs }
            : {}),
          freeMemoryMb: found.freeMemoryMb,
        };
      seen.entry.worstMs = Math.max(seen.entry.worstMs, round(found.ms));
      return;
    }
    const entry: SlowEntry = {
      time: new Date().toISOString(),
      ...found,
      ms: round(found.ms),
      repeats: 0,
      worstMs: round(found.ms),
    };
    this.lastSeen.set(key, { at, entry });
    this.slow.push(entry);
    if (this.slow.length > KEEP_SLOW) this.slow.shift();
    this.onSlow(entry);
  }
}

/** Says a piece of slow work in a line, for the log. */
export function describeSlow(entry: SlowEntry): string {
  const within = entry.within?.length
    ? `: ${entry.within.map((one) => `${one.label} ${one.ms} ms`).join(', ')}`
    : '';
  if (entry.kind === 'tick') return `slow tick, ${entry.ms} ms${within}`;
  if (entry.kind === 'stall')
    return `the server was held ${entry.ms} ms${within || ' (by nothing measured)'}${machineSaid(entry)}`;
  return `slow call, ${entry.ms} ms: ${entry.label}${entry.about ? ` (${entry.about})` : ''}`;
}

/** What a stall's figures from the machine say: whether the process was working or waiting, and the memory free. */
function machineSaid(entry: SlowEntry): string {
  if (entry.cpuMs === undefined)
    return entry.freeMemoryMb === undefined ? '' : `; ${entry.freeMemoryMb} MB of memory free`;
  return `; it used ${entry.cpuMs} ms of processor time over ${entry.sampledMs ?? entry.ms} ms (${waitedOnMachine(entry) ? 'waiting on the machine, not working' : 'working'}), ${entry.freeMemoryMb ?? '?'} MB of memory free`;
}

/** Whether a stall's game thread used so little of the processor over the span checked that it was waiting, not working. */
export function waitedOnMachine(entry: SlowEntry): boolean {
  return entry.cpuMs !== undefined && entry.cpuMs < (entry.sampledMs ?? entry.ms) * WAITING_SHARE;
}

/** Whose work a label is: the script system, or the kind of work. */
/** Whether a claim takes a label: one whose match fails takes nothing. */
function matches(claim: { match: (label: string) => boolean }, label: string): boolean {
  try {
    return claim.match(label);
  } catch {
    return false;
  }
}

export function ownerOf(label: string): string {
  if (label.startsWith('system ')) return label.split(',')[0]!;
  // The first word, without the colon or comma after it ("schedule: holiday gift" is the schedule's).
  const word = (label.split(' ')[0] ?? label).replace(/[:,]$/, '');
  return word === 'garbage' ? 'garbage collection' : word;
}

function add(
  totals: Map<string, LabelTotals>,
  label: string,
  one: { calls: number; selfMs: number; totalMs: number; maxMs: number },
): void {
  const kept = totals.get(label);
  if (!kept) {
    totals.set(label, { label, ...one });
    return;
  }
  kept.calls += one.calls;
  kept.selfMs += one.selfMs;
  kept.totalMs += one.totalMs;
  if (one.maxMs > kept.maxMs) kept.maxMs = one.maxMs;
}

const round = (ms: number): number => Math.round(ms * 100) / 100;

const rounded = (one: LabelTotals): LabelTotals => ({
  label: one.label,
  calls: one.calls,
  selfMs: round(one.selfMs),
  totalMs: round(one.totalMs),
  maxMs: round(one.maxMs),
});

/** Where the settings are kept, among what the world keeps. */
export const PROFILER_STORE = '~performance';

/** Settings as kept, each within its bounds; the defaults for what is missing or wrong. */
export function profilerSettings(kept: unknown): ProfilerSettings {
  const given = (kept && typeof kept === 'object' ? kept : {}) as Record<string, unknown>;
  const within = (key: keyof typeof PROFILER_LIMITS): number => {
    const value = given[key];
    const [least, most] = PROFILER_LIMITS[key];
    return typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most
      ? value
      : DEFAULT_PROFILER_SETTINGS[key];
  };
  return {
    enabled:
      typeof given['enabled'] === 'boolean' ? given['enabled'] : DEFAULT_PROFILER_SETTINGS.enabled,
    slowCallMs: within('slowCallMs'),
    slowTickMs: within('slowTickMs'),
    stallMs: within('stallMs'),
  };
}
