import type { Logger } from '../log.ts';

/**
 * A restart or shutdown with warning: staff choose when (now, or in so many
 * minutes), players in the game are told as it comes (at 30, 15, 10, 5, 2 and 1
 * minutes, then 30 and 10 seconds, of those within the time chosen), and then
 * the server saves and restarts or stops as it does when asked at once. One at
 * a time; staff may call it off, and players are told so.
 *
 * A daily restart (`dailyRestart`, "HH:MM" in the machine's own time) starts
 * one of these each day, `dailyRestartWarnMinutes` before the time.
 */

/**
 * The exit code a shard the login service runs stops with to be started again
 * at once, on the files as they are now: not counted as a crash
 * (login/shard-manager.ts).
 */
export const RESTART_EXIT_CODE = 75;

/** The times left, in seconds, at which players are told. */
export const WARN_AT_SECONDS: readonly number[] = [1800, 900, 600, 300, 120, 60, 30, 10];
/** The longest a countdown may be: a day. */
export const MOST_SECONDS = 86_400;
/** The longest reason staff may give. */
export const REASON_LENGTH = 100;

export type CountdownKind = 'restart' | 'shutdown';

/** A countdown under way, as the panel and the API show it. */
export interface CountdownView {
  kind: CountdownKind;
  /** When it ends, as an ISO time. */
  at: string;
  secondsLeft: number;
  reason: string | null;
  /** Who started it: an account, a key, or "daily restart". */
  by: string;
  /** Started by the daily restart. */
  daily: boolean;
  /**
   * Put off, and why: at its end the world could not be saved, so the server did not go down.
   * It is tried again each minute (`at`) until the save works, or it is cancelled. Null while it
   * counts down as set.
   */
  postponed: string | null;
}

/** How long a restart or shutdown put off by a failing save waits before trying again. */
export const POSTPONED_RETRY_MS = 60_000;

export class CountdownError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** A length of time as players are told it: seconds under a minute, else whole minutes. */
export function timeInWords(seconds: number): string {
  const say = (count: number, one: string): string => `${count} ${one}${count === 1 ? '' : 's'}`;
  const whole = Math.max(1, Math.round(seconds));
  if (whole < 60) return say(whole, 'second');
  // Under ten minutes the seconds are said too, so a mark is never told as the time before it.
  if (whole >= 600) return say(Math.round(whole / 60), 'minute');
  const minutes = say(Math.floor(whole / 60), 'minute');
  return whole % 60 === 0 ? minutes : `${minutes} ${say(whole % 60, 'second')}`;
}

/** What players are told with so long left. */
export function warningWords(kind: CountdownKind, seconds: number, reason?: string | null): string {
  const verb = kind === 'restart' ? 'restarts' : 'shuts down';
  return `The server ${verb} in ${timeInWords(seconds)}${reason ? ` (${reason})` : ''}.`;
}

/** A reason as staff gave it: one line, no longer than REASON_LENGTH; null for none. */
export function countdownReason(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new CountdownError(400, '"reason" must be text.');
  const text = value
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > REASON_LENGTH)
    throw new CountdownError(400, `The reason is ${REASON_LENGTH} characters at most.`);
  return text === '' ? null : text;
}

/** How long a countdown is to be, as asked: 0 (now) when not given. */
export function secondsAsked(value: unknown): number {
  if (value === undefined || value === null) return 0;
  // Only a number, or a string of digits: false, [] or "" are not a time, and must not mean now.
  const seconds =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && /^\s*\d+\s*$/.test(value)
        ? Number(value)
        : NaN;
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > MOST_SECONDS)
    throw new CountdownError(
      400,
      `"inSeconds" must be a whole number of seconds from 0 (now) to ${MOST_SECONDS}.`,
    );
  return seconds;
}

interface Running {
  kind: CountdownKind;
  endsAt: number;
  reason: string | null;
  by: string;
  daily: boolean;
  /** The times left at which players are still to be told, the longest first. */
  marks: number[];
  timer: NodeJS.Timeout | undefined;
  /** Why it was put off, once it has been. */
  postponed: string | null;
  /** What is done at its end, where it is not the usual restart or shutdown (an update's restart). */
  act: (() => void) | undefined;
}

export class RestartCountdown {
  private running: Running | null = null;
  /** Set once the time is up: the server is restarting or stopping, and nothing more is started. */
  private ended = false;
  private readonly deps: {
    /** Saves and restarts the server; undefined where it was started in a way that does not allow it. */
    restart: (() => void) | undefined;
    /** Saves and stops the server; undefined where it may not be stopped from the panel. */
    shutdown: (() => void) | undefined;
    /** Tells every player in the game. */
    tell: (text: string) => void;
    emit: (type: string, data: Record<string, unknown>) => void;
    log?: Logger;
    /**
     * Saves the world now, before the server goes down: what is wrong, where it could not be
     * saved (the server then stays up, and tries again each minute), or null where it was.
     */
    saveFirst?: () => Promise<string | null>;
    /** What is wrong with saving as things stand, or null while saves work. */
    saveFailing?: () => string | null;
  };

  constructor(deps: RestartCountdown['deps']) {
    this.deps = deps;
  }

  /** Whether the time is up: the server is going down, or saving to. */
  get ending(): boolean {
    return this.ended;
  }

  /** Whether the server can be restarted, or shut down, from here. */
  can(kind: CountdownKind): boolean {
    return (kind === 'restart' ? this.deps.restart : this.deps.shutdown) !== undefined;
  }

  /** The countdown under way, or null. */
  get view(): CountdownView | null {
    const running = this.running;
    if (!running) return null;
    return {
      kind: running.kind,
      at: new Date(running.endsAt).toISOString(),
      secondsLeft: Math.max(0, Math.ceil((running.endsAt - Date.now()) / 1000)),
      reason: running.reason,
      by: running.by,
      daily: running.daily,
      postponed: running.postponed,
    };
  }

  /**
   * Restarts or stops the server in so many seconds, telling players as it
   * comes; 0 does it now. Gives back the countdown begun, or null for now.
   */
  start(
    kind: CountdownKind,
    options: {
      inSeconds: number;
      reason?: string | null;
      by: string;
      daily?: boolean;
      /** Done at its end instead of the usual restart or shutdown, saved first all the same. */
      act?: () => void;
    },
  ): CountdownView | null {
    const act = options.act ?? (kind === 'restart' ? this.deps.restart : this.deps.shutdown);
    if (!act)
      throw new CountdownError(
        501,
        kind === 'restart'
          ? 'This server was not started in a way that lets the panel restart it.'
          : 'This server was not started in a way that lets the panel stop it.',
      );
    if (this.ended)
      throw new CountdownError(409, 'The server is restarting or shutting down already.');
    const current = this.running;
    if (current)
      throw new CountdownError(
        409,
        `The server ${current.kind === 'restart' ? 'restarts' : 'shuts down'} in ${timeInWords((current.endsAt - Date.now()) / 1000)} already: cancel that first.`,
      );
    const seconds = Math.round(options.inSeconds);
    const reason = options.reason ?? null;
    // Never down with a world that cannot be saved: a shutdown, or anything now, is refused while
    // saves fail; a restart counting down is put off at its end until they work.
    const failing = this.deps.saveFailing?.() ?? null;
    if (failing && (kind === 'shutdown' || seconds <= 0))
      throw new CountdownError(
        409,
        `The world cannot be saved just now, so the server does not ${kind === 'restart' ? 'restart' : 'shut down'}: what has changed would be lost. ${failing}`,
      );
    const running: Running = {
      kind,
      endsAt: Date.now() + Math.max(0, seconds) * 1000,
      reason,
      by: options.by,
      daily: options.daily === true,
      marks: WARN_AT_SECONDS.filter((mark) => mark < seconds),
      timer: undefined,
      postponed: null,
      act: options.act,
    };
    if (seconds <= 0) {
      this.end(running, act, 300);
      return null;
    }
    this.running = running;
    this.deps.tell(warningWords(kind, seconds, reason));
    this.deps.log?.info(
      `${options.by} set the server to ${kind === 'restart' ? 'restart' : 'shut down'} in ${timeInWords(seconds)}${reason ? ` (${reason})` : ''}`,
    );
    const view = this.view!;
    this.deps.emit('server.restart-scheduled', {
      kind,
      inSeconds: seconds,
      at: view.at,
      reason,
      by: options.by,
      daily: running.daily,
    });
    this.arm(running);
    return view;
  }

  /** Calls off the countdown under way, telling players. Gives back the one called off, or null if there was none. */
  cancel(by: string): CountdownView | null {
    const view = this.view;
    const running = this.running;
    if (!running || !view) return null;
    clearTimeout(running.timer);
    this.running = null;
    this.deps.tell(
      `The server ${running.kind === 'restart' ? 'restart' : 'shutdown'} is called off.`,
    );
    this.deps.log?.info(
      `${by} called off the server's ${running.kind === 'restart' ? 'restart' : 'shutdown'}`,
    );
    this.deps.emit('server.restart-cancelled', {
      kind: running.kind,
      at: view.at,
      reason: running.reason,
      by,
      startedBy: running.by,
      daily: running.daily,
    });
    return view;
  }

  /** The server is stopping by other means: the countdown is dropped, nobody told. */
  stop(): void {
    if (this.running) clearTimeout(this.running.timer);
    this.running = null;
  }

  /** Waits for the next time players are told, or for the end. */
  private arm(running: Running): void {
    const now = Date.now();
    // Times left already past (a machine that slept) are not told late.
    while (running.marks.length > 0 && running.endsAt - running.marks[0]! * 1000 < now - 1000)
      running.marks.shift();
    const mark = running.marks[0];
    const at = mark === undefined ? running.endsAt : running.endsAt - mark * 1000;
    running.timer = setTimeout(
      () => {
        if (this.running !== running) return;
        if (mark === undefined) {
          const act =
            running.act ?? (running.kind === 'restart' ? this.deps.restart : this.deps.shutdown);
          if (act) this.end(running, act, 0);
          else this.running = null;
          return;
        }
        running.marks.shift();
        this.deps.tell(warningWords(running.kind, mark));
        this.arm(running);
      },
      Math.max(0, at - now),
    );
    running.timer.unref();
  }

  /**
   * The time is up: the world is saved first, and then players are told and the server restarts
   * or stops. Where the save fails it stays up, and the countdown is put off.
   */
  private end(running: Running, act: () => void, waitMs: number): void {
    const { kind } = running;
    this.running = null;
    this.ended = true;
    const say = (): void =>
      this.deps.tell(
        kind === 'restart' ? 'The server is restarting now.' : 'The server is shutting down now.',
      );
    const go = (): void => {
      say();
      act();
    };
    const saveFirst = this.deps.saveFirst;
    if (!saveFirst) {
      say();
      // After an answer to whoever asked has gone out.
      if (waitMs > 0) setTimeout(act, waitMs);
      else act();
      return;
    }
    const tryIt = (): void => {
      void saveFirst()
        .catch((error: unknown) => (error instanceof Error ? error.message : String(error)))
        .then((problem) => {
          if (problem === null) return go();
          this.ended = false;
          this.postpone(running, problem);
        });
    };
    if (waitMs > 0) setTimeout(tryIt, waitMs);
    else tryIt();
  }

  /**
   * The world could not be saved as the time came: the server stays up, players are told it is
   * put off (once), staff by the log, the panel and an event, and it is tried again in a minute.
   */
  private postpone(running: Running, problem: string): void {
    const first = running.postponed === null;
    running.postponed = problem;
    running.endsAt = Date.now() + POSTPONED_RETRY_MS;
    running.marks = [];
    this.running = running;
    const what = running.kind === 'restart' ? 'restart' : 'shutdown';
    if (first) {
      this.deps.tell(`The server ${what} is postponed.`);
      this.deps.log?.warn(
        `the server's ${what} is postponed: the world could not be saved, and it is tried again each minute. ${problem}`,
      );
      this.deps.emit('server.restart-postponed', {
        kind: running.kind,
        at: new Date(running.endsAt).toISOString(),
        reason: running.reason,
        by: running.by,
        daily: running.daily,
        problem,
      });
    }
    this.arm(running);
  }
}

// ---- the daily restart ------------------------------------------------------------

/** "HH:MM" read as hours and minutes, or null where it is not a time of day. */
export function parseDailyTime(
  text: string | null | undefined,
): { hours: number; minutes: number } | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec((text ?? '').trim());
  if (!match) return null;
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

/** What is wrong with a daily restart's time, if anything: "" (off) or "HH:MM". */
export function dailyTimeProblem(text: string | null | undefined): string | undefined {
  if (text === null || text === undefined || text.trim() === '') return undefined;
  return parseDailyTime(text)
    ? undefined
    : `write the time of day as HH:MM, from 00:00 to 23:59, such as 05:00; got "${text}"`;
}

/** The next time after `now` that it is this time of day by the machine's own clock. */
export function nextDailyTime(time: { hours: number; minutes: number }, now: Date): Date {
  // Each day is built afresh from the hour and minute set, so that a time that falls in the hour
  // the clocks skip (moved on to the hour after) is back at its own time the next day.
  for (let day = 0; ; day++) {
    const next = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + day,
      time.hours,
      time.minutes,
      0,
      0,
    );
    if (next.getTime() > now.getTime()) return next;
  }
}

/** The shortest countdown a daily restart begins: one found closer than this is left for the next day. */
const LEAST_DAILY_SECONDS = 60;

/**
 * When the next daily restart is, and when its countdown begins: `warnMinutes`
 * before, or now where the server came up within that time. One too close to
 * warn of is left for the next day.
 */
export function planDaily(
  time: { hours: number; minutes: number },
  warnMinutes: number,
  now: Date,
): { restartAt: Date; startAt: Date } {
  let restartAt = nextDailyTime(time, now);
  if (restartAt.getTime() - now.getTime() < LEAST_DAILY_SECONDS * 1000)
    restartAt = nextDailyTime(time, restartAt);
  const startAt = new Date(Math.max(now.getTime(), restartAt.getTime() - warnMinutes * 60_000));
  return { restartAt, startAt };
}

export interface DailySettings {
  dailyRestart: string | null;
  dailyRestartWarnMinutes: number;
  dailyRestartSkipWithPlayers: boolean;
}

/** The daily restart as the panel and the API show it, or null when it is off. */
export interface DailyView {
  /** The time of day, "HH:MM". */
  time: string;
  /** When the next one is, as an ISO time. */
  next: string;
  warnMinutes: number;
  skipWithPlayers: boolean;
}

export class DailyRestart {
  private timer: NodeJS.Timeout | undefined;
  private planned: { restartAt: Date; startAt: Date } | null = null;
  private readonly deps: {
    countdown: RestartCountdown;
    settings: () => DailySettings;
    /** How many players are in the game. */
    players: () => number;
    log?: Logger;
  };

  constructor(deps: DailyRestart['deps']) {
    this.deps = deps;
  }

  private time(): { hours: number; minutes: number } | null {
    return parseDailyTime(this.deps.settings().dailyRestart);
  }

  /** Waits for the next one, as the settings now say: called as the server starts and as they change. */
  arm(after = new Date()): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.planned = null;
    const time = this.time();
    if (!time || !this.deps.countdown.can('restart')) return;
    const plan = planDaily(time, this.deps.settings().dailyRestartWarnMinutes, after);
    this.planned = plan;
    this.timer = setTimeout(
      () => this.due(plan),
      // A timer holds no more than about 24 days; a day is well within it.
      Math.max(0, plan.startAt.getTime() - Date.now()),
    );
    this.timer.unref();
  }

  /**
   * Its time or warning was changed, or it was turned off: a daily countdown under way is called
   * off (players are told), and the next is waited for as the settings now say, at once where the
   * new time is within its warning.
   */
  changed(): void {
    if (this.deps.countdown.view?.daily) this.deps.countdown.cancel('the daily restart, changed');
    this.arm();
  }

  stop(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.planned = null;
  }

  get view(): DailyView | null {
    const settings = this.deps.settings();
    const time = this.time();
    if (!this.planned || !time) return null;
    const two = (n: number): string => String(n).padStart(2, '0');
    return {
      time: `${two(time.hours)}:${two(time.minutes)}`,
      next: this.planned.restartAt.toISOString(),
      warnMinutes: settings.dailyRestartWarnMinutes,
      skipWithPlayers: settings.dailyRestartSkipWithPlayers,
    };
  }

  /** Its countdown is due: begun, unless one is under way already or players are on and it is to wait for a day without. */
  private due(plan: { restartAt: Date; startAt: Date }): void {
    const now = Date.now();
    // Woken early (the clocks changed): wait on for the rest.
    if (now < plan.startAt.getTime() - 1000) {
      this.timer = setTimeout(() => this.due(plan), plan.startAt.getTime() - now);
      this.timer.unref();
      return;
    }
    const { countdown, log } = this.deps;
    const settings = this.deps.settings();
    const players = this.deps.players();
    const left = Math.round((plan.restartAt.getTime() - now) / 1000);
    if (countdown.view)
      log?.info(
        'the daily restart is skipped today: a restart or shutdown is counting down already',
      );
    else if (settings.dailyRestartSkipWithPlayers && players > 0)
      log?.info(
        `the daily restart is skipped today: ${players} ${players === 1 ? 'player is' : 'players are'} in the game`,
      );
    else if (left <= 0) log?.info('the daily restart is skipped today: its time went by');
    else
      try {
        countdown.start('restart', {
          inSeconds: left,
          reason: 'Daily restart',
          by: 'daily restart',
          daily: true,
        });
      } catch (error) {
        log?.warn(
          `the daily restart could not begin: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    // The next day's, should this one be called off or skipped.
    this.arm(new Date(plan.restartAt.getTime() + 1000));
  }
}
