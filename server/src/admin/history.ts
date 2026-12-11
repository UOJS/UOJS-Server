import { appendFile, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { reportStorageError } from '../storage/maintenance.ts';
import type { Logger } from '../log.ts';
import type { ServerContext } from '../network/connection.ts';

/** One reading of the shard's vital numbers. */
export interface Sample {
  /** Milliseconds since the epoch. */
  t: number;
  players: number;
  creatures: number;
  /** The longest tick since the previous sample, in milliseconds. */
  tickMs: number;
  memoryMb: number;
}

const SAMPLE_MS = 5000;
/** An hour of history at one sample every five seconds. */
const KEEP_SAMPLES = 720;

/** Keeps the last hour of vital numbers in memory, for the panel's charts. */
export class Metrics {
  readonly samples: Sample[] = [];
  readonly intervalSeconds = SAMPLE_MS / 1000;
  private timer: NodeJS.Timeout | undefined;

  private readonly ctx: ServerContext;

  constructor(ctx: ServerContext) {
    this.ctx = ctx;
  }

  start(): void {
    this.take();
    this.timer = setInterval(() => this.take(), SAMPLE_MS);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
  }

  private take(): void {
    const { loop, npcs, sessions } = this.ctx;
    this.samples.push({
      t: Date.now(),
      players: sessions.size,
      creatures: npcs.npcs.size,
      tickMs: Math.round(loop.stats.windowMaxMs * 100) / 100,
      memoryMb: Math.round(process.memoryUsage().rss / 2 ** 20),
    });
    loop.stats.windowMaxMs = 0;
    if (this.samples.length > KEEP_SAMPLES) this.samples.shift();
  }
}

export interface AuditEntry {
  time: string;
  admin: string;
  address: string;
  action: string;
  /** What was asked for, with anything secret removed. */
  detail: Record<string, unknown>;
  /** What happened: the result message, or the reason it was refused. */
  outcome: string;
  ok: boolean;
}

const KEEP_AUDIT = 500;

/**
 * Removes passwords and secrets from a request before it is logged or stored
 * anywhere, however deep in it they are: a setting's new value is sent inside
 * `changes`, and the login service's secret is one of them. What is recorded
 * goes on to the log, the activity file, the event stream and the webhooks.
 * A web address (`url`) is recorded as where it leads and no more: the rest of
 * a webhook's address is often its key.
 */
/** A web address as its scheme and host alone ("https://example.com/..."), or as it is if it is no address. */
export function addressOnly(url: string): string {
  if (!URL.canParse(url.trim())) return url;
  const parsed = new URL(url.trim());
  return parsed.pathname === '/' && !parsed.search ? parsed.origin : `${parsed.origin}/...`;
}

export function withoutSecrets(body: Record<string, unknown>): Record<string, unknown> {
  const cleaned = (value: unknown, depth: number): unknown => {
    // a key uojs.dev made for a shard is a secret, wherever it is sent
    if (typeof value === 'string' && value.includes('uojs_sk_')) return '(hidden)';
    if (value === null || typeof value !== 'object') return value;
    // Nothing real is nested this deep; what is, is not looked into or kept.
    if (depth > 8) return '(not recorded)';
    if (Array.isArray(value)) return value.map((one) => cleaned(one, depth + 1));
    return Object.fromEntries(
      Object.entries(value).map(([key, inner]) => [
        key,
        /password|secret/i.test(key) || (typeof inner === 'string' && inner.includes('uojs_sk_'))
          ? '(hidden)'
          : key === 'url' && typeof inner === 'string'
            ? addressOnly(inner)
            : cleaned(inner, depth + 1),
      ]),
    );
  };
  return cleaned(body, 0) as Record<string, unknown>;
}

/**
 * A record of everything done through the admin panel: who, from where, what
 * and how it went. Kept in memory for the panel and appended to a file, one
 * JSON object per line, so it outlives a restart and can be read with any tool.
 */
export class AuditLog {
  readonly entries: AuditEntry[] = [];
  private dirReady = false;

  private readonly path: string | undefined;
  private readonly log: Logger;
  /** Told about every entry as it is made. */
  private readonly onRecord: (entry: AuditEntry) => void;

  constructor(
    path: string | undefined,
    log: Logger,
    onRecord: (entry: AuditEntry) => void = () => undefined,
  ) {
    this.path = path;
    this.log = log;
    this.onRecord = onRecord;
  }

  record(entry: Omit<AuditEntry, 'time'>): void {
    const full = { time: new Date().toISOString(), ...entry };
    this.entries.push(full);
    if (this.entries.length > KEEP_AUDIT) this.entries.shift();
    this.onRecord(full);
    if (!this.path) return;
    const failed = (error: unknown): void => {
      this.dirReady = false;
      reportStorageError(
        this.log,
        `could not write admin audit log ${this.path}: ${String(error)}`,
      );
    };
    try {
      if (!this.dirReady) {
        mkdirSync(dirname(this.path), { recursive: true });
        this.dirReady = true;
      }
      appendFile(this.path, `${JSON.stringify(full)}\n`, (error) => {
        if (error) failed(error);
      });
    } catch (error) {
      failed(error);
    }
  }
}
