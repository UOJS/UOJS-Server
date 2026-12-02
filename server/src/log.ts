import { appendFile, mkdirSync } from 'node:fs';
import { join } from 'node:path';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error' | 'silent';

const ORDER: Record<LogLevel, number> = { debug: 0, info: 1, warn: 2, error: 3, silent: 4 };

export interface LogEntry {
  time: string;
  level: LogLevel;
  message: string;
}

export interface Logger {
  debug(message: string): void;
  info(message: string): void;
  warn(message: string): void;
  error(message: string): void;
  /** The most recent entries, oldest first, whatever the level filter printed. Debug entries are not kept. */
  recent(): LogEntry[];
  /** Changes which levels are printed and written to file, from now on. */
  setLevel(level: LogLevel): void;
  /** Calls `listener` for every warning and error from now on. */
  onProblem(listener: (entry: LogEntry) => void): void;
}

const KEEP_ENTRIES = 1000;

/**
 * A logger that prints to the console, keeps its recent entries in memory for
 * the admin panel, and, given a folder, appends to one file per day there.
 */
export function createLogger(level: LogLevel, options: { dir?: string } = {}): Logger {
  let min = ORDER[level];
  const kept: LogEntry[] = [];
  let dirReady = false;
  const listeners: ((entry: LogEntry) => void)[] = [];

  const emit = (lvl: LogLevel, message: string): void => {
    const time = new Date().toISOString();
    if (lvl !== 'debug') {
      kept.push({ time, level: lvl, message });
      if (kept.length > KEEP_ENTRIES) kept.shift();
    }
    if (lvl === 'warn' || lvl === 'error')
      for (const listener of listeners) listener({ time, level: lvl, message });
    if (ORDER[lvl] < min) return;

    const line = `${time} ${lvl.toUpperCase().padEnd(5)} ${message}`;
    if (lvl === 'error' || lvl === 'warn') console.error(line);
    else console.log(line);

    if (options.dir) {
      if (!dirReady) {
        mkdirSync(options.dir, { recursive: true });
        dirReady = true;
      }
      // Not awaited: a slow disk must not slow the game, and a failed write has nowhere better to be reported.
      appendFile(
        join(options.dir, `server-${time.slice(0, 10)}.log`),
        `${line}\n`,
        () => undefined,
      );
    }
  };

  return {
    debug: (m) => emit('debug', m),
    info: (m) => emit('info', m),
    warn: (m) => emit('warn', m),
    error: (m) => emit('error', m),
    recent: () => [...kept],
    onProblem: (listener) => void listeners.push(listener),
    setLevel: (next) => {
      min = ORDER[next];
    },
  };
}
