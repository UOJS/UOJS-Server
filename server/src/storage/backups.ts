/**
 * Backups of the world, and starting from one.
 *
 * Scheduled backups are `world-<time>.db` and only the newest few are kept.
 * A backup made for a reason, such as before the world moves to a new era,
 * is `kept-<reason>-<time>.db` and is never pruned: it is the way back.
 *
 * A running server cannot swap its world for another under itself, so a
 * restore is asked for and done the next time the server starts: the world
 * as it is then is first kept as a backup of its own, so a restore can be
 * undone too.
 *
 * A moment the change journal has (journal.ts) is started from the same way: the backup made
 * before it, with the journal's batches laid over it up to that moment.
 */

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { randomUUID } from 'node:crypto';
import { DatabaseSync, backup } from 'node:sqlite';
import { basename, dirname, join, resolve } from 'node:path';
import type { Logger } from '../log.ts';
import { Journal, baseFor, layOver, openBatchOf } from './journal.ts';

const BACKUP_FILE = /^(world|kept)-[A-Za-z0-9-]+\.db$/;
const RESTORE_FILE = 'restore.json';

export const backupsDir = (dataDir: string): string => join(dataDir, 'backups');

/** A snapshot becomes visible to operators and rotation only once SQLite finishes copying it. */
export async function copyBackup(db: DatabaseSync, target: string): Promise<void> {
  const partial = `${target}.${randomUUID()}.partial`;
  try {
    await backup(db, partial, { rate: 64 });
    renameSync(partial, target);
  } finally {
    rmSync(partial, { force: true });
  }
}

export interface BackupFile {
  name: string;
  bytes: number;
  modified: string;
  /** Kept for a reason and never pruned: "before Age of Shadows". Absent for a scheduled backup. */
  kept?: string;
}

/** What a kept backup's name says it was kept for, in words. */
function keptFor(name: string): string | undefined {
  const reason = /^kept-(.+)-\d{4}-\d{2}-\d{2}T[\d-]+Z\.db$/.exec(name)?.[1];
  return reason?.replaceAll('-', ' ');
}

/** Every backup in the folder, newest first. */
export function listBackups(dataDir: string): BackupFile[] {
  const dir = backupsDir(dataDir);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => BACKUP_FILE.test(name))
    .map((name) => {
      const stat = statSync(join(dir, name));
      const kept = name.startsWith('kept-') ? keptFor(name) : undefined;
      return {
        name,
        bytes: stat.size,
        modified: stat.mtime.toISOString(),
        ...(kept ? { kept } : {}),
      };
    })
    .sort((a, b) => b.modified.localeCompare(a.modified) || b.name.localeCompare(a.name));
}

/** The name a kept backup is given: its reason in letters, digits and hyphens, and when. */
export function keptName(reason: string): string {
  const words =
    reason
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'kept';
  return `kept-${words}-${new Date().toISOString().replace(/[:.]/g, '-')}.db`;
}

/** The reason a backup made just before an update of UOJS is kept for (self-update.ts). */
export const UPDATE_KEPT_REASON = 'before update';
/** How many backups from before updates are kept: the newest few, so that they never fill the drive. */
export const UPDATE_KEPT_COUNT = 3;

/**
 * Takes away the older backups kept for one reason, beyond the newest keep: for those made
 * often, such as before each update. Ordinary pruning never touches kept backups; this is their
 * own. holds says a file is still wanted (its copy to a second folder not made yet).
 */
export function pruneKept(
  directory: string,
  reason: string,
  keep: number,
  holds?: (file: string) => boolean,
): void {
  if (!existsSync(directory)) return;
  // The backup staff chose to start from next is never taken before it is used.
  const pinned = pendingRestore(dirname(directory))?.backup;
  const prefix = keptName(reason).replace(/\d{4}-\d{2}-\d{2}T[\d-]+Z\.db$/, '');
  const old = readdirSync(directory)
    .filter((name) => name.startsWith(prefix) && name.endsWith('.db'))
    .sort()
    .reverse()
    .slice(keep);
  for (const name of old) {
    const file = join(directory, name);
    if (name !== pinned && !holds?.(file)) rmSync(file, { force: true });
  }
}

/** The list of backups still to be copied to a second folder, in a data folder (backup-copies.ts). */
export const COPIES_WAITING_FILE = 'backup-copies-waiting.json';
/** A backup kept from before an update of UOJS, by its name. */
const BEFORE_UPDATE_FILE = /^kept-before-update-[A-Za-z0-9-]+\.db$/;

/**
 * A stopped shard's world kept from before an update of UOJS, read from its file: a consistent
 * copy even should something have it open. The newest few are kept, as for one running, but
 * never one still to be copied to a second folder. Where the shard has such a folder (`copies`),
 * the new one is listed to be copied too, which the shard does when it starts; only the newest
 * few from before updates wait so, as for one running (MOST_WAITING in backup-copies.ts).
 */
export async function backupWorldFile(
  dataDir: string,
  { copies }: { copies: boolean },
): Promise<string> {
  const directory = backupsDir(dataDir);
  mkdirSync(directory, { recursive: true });
  const target = join(directory, keptName(UPDATE_KEPT_REASON));
  const db = new DatabaseSync(join(dataDir, 'world.db'), { readOnly: true });
  try {
    await copyBackup(db, target);
  } finally {
    db.close();
  }
  const listFile = join(dataDir, COPIES_WAITING_FILE);
  let waiting: string[] = [];
  if (existsSync(listFile))
    try {
      const listed: unknown = JSON.parse(readFileSync(listFile, 'utf8'));
      if (!Array.isArray(listed)) throw new Error('not a list');
      waiting = listed.filter((one) => typeof one === 'string');
    } catch {
      // Unreadable: left as it is, so the shard holds every backup as it starts, to be safe; none
      // is pruned here either, as any might still wait for its copy. The shard mends the list as
      // it starts, and the next update prunes as usual.
      return target;
    }
  // With no second folder now, the new one is not listed, so the list never grows; those listed
  // stay held, should the folder be set again before the shard starts.
  if (copies) {
    waiting.push(target);
    const before = waiting.filter((one) => BEFORE_UPDATE_FILE.test(basename(one)));
    const over = new Set(before.slice(0, Math.max(0, before.length - UPDATE_KEPT_COUNT)));
    waiting = waiting.filter((one) => !over.has(one));
    const next = `${listFile}.next`;
    writeFileSync(next, `${JSON.stringify(waiting, null, 2)}\n`);
    renameSync(next, listFile);
  }
  // The one just made is never taken, whatever the clock says of its name.
  const held = new Set([...waiting, target].map((one) => resolve(one)));
  pruneKept(directory, UPDATE_KEPT_REASON, UPDATE_KEPT_COUNT, (file) => held.has(resolve(file)));
  return target;
}

export interface RestoreRequest {
  /** The backup's file name, in the backups folder: for a moment, the one it is carried forward from. */
  backup: string;
  asked: string;
  by: string;
  /** A moment of the journal to start from (its batch, and when that closed), rather than the backup as it is. */
  moment?: { seq: number; at: string };
}

/** The restore that is asked for, to be done at the next start, if there is one. */
export function pendingRestore(dataDir: string): RestoreRequest | undefined {
  const file = join(dataDir, RESTORE_FILE);
  if (!existsSync(file)) return undefined;
  try {
    const asked = JSON.parse(readFileSync(file, 'utf8')) as RestoreRequest;
    return typeof asked.backup === 'string' ? asked : undefined;
  } catch {
    return undefined;
  }
}

/** Asks for the world to be started from a backup next time, or with null takes the asking back. Throws for a backup that is not there. */
export function askRestore(
  dataDir: string,
  backup: string | null,
  by: string,
  moment?: { seq: number; at: string },
): RestoreRequest | undefined {
  const file = join(dataDir, RESTORE_FILE);
  if (backup === null) {
    rmSync(file, { force: true });
    return undefined;
  }
  if (!BACKUP_FILE.test(backup) || !existsSync(join(backupsDir(dataDir), backup)))
    throw new Error(`there is no backup called "${backup}"`);
  const asked: RestoreRequest = {
    backup,
    asked: new Date().toISOString(),
    by,
    ...(moment ? { moment } : {}),
  };
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(`${file}.tmp`, `${JSON.stringify(asked, null, 2)}\n`);
  renameSync(`${file}.tmp`, file);
  return asked;
}

/**
 * Done as the server starts, before the world is opened: if a restore was
 * asked for, the world as it is is kept as a backup, and the one asked for
 * takes its place. Says what was done, or nothing if nothing was asked.
 */
export async function restoreIfAsked(
  dataDir: string,
  log: Logger,
  schema: number,
): Promise<{ restored: string; kept: string | null; moment?: string } | undefined> {
  const asked = pendingRestore(dataDir);
  if (!asked) return undefined;
  const marker = join(dataDir, RESTORE_FILE);
  const from = join(backupsDir(dataDir), asked.backup);
  if (!BACKUP_FILE.test(asked.backup) || !existsSync(from)) {
    log.error(
      `a restore from ${asked.backup} was asked for, but there is no such backup; the world is started as it was`,
    );
    rmSync(marker, { force: true });
    return undefined;
  }
  const world = join(dataDir, 'world.db');
  const journal = Journal.exists(dataDir) ? Journal.open(dataDir) : undefined;
  try {
    return await restoreFrom(dataDir, log, schema, asked, from, world, journal);
  } finally {
    journal?.close();
  }
}

async function restoreFrom(
  dataDir: string,
  log: Logger,
  schema: number,
  asked: RestoreRequest,
  from: string,
  world: string,
  journal: Journal | undefined,
): Promise<{ restored: string; kept: string | null; moment?: string } | undefined> {
  const marker = join(dataDir, RESTORE_FILE);
  const moment = asked.moment;
  if (moment) {
    // Checked again now: the journal or the backups may have changed since it was asked for.
    const base = journal
      ? baseFor(journal, backupsDir(dataDir), moment.seq, schema)
      : 'there is no journal';
    if (typeof base === 'string' || base.name !== asked.backup) {
      log.error(
        `the world was to be started from ${moment.at}, but it cannot be now (${typeof base === 'string' ? base : 'the backup to carry forward from has changed'}); the world is started as it was`,
      );
      rmSync(marker, { force: true });
      return undefined;
    }
  }
  let kept: string | null = null;
  if (existsSync(world)) {
    // A copy taken through SQLite, so that what is still in the write-ahead log is in it.
    kept = keptName(moment ? 'before rewind' : 'before restore');
    mkdirSync(backupsDir(dataDir), { recursive: true });
    const db = new DatabaseSync(world);
    try {
      await backup(db, join(backupsDir(dataDir), kept));
    } finally {
      db.close();
    }
  }
  // The backup is copied beside the world and then takes its name in one step: a server stopped in the middle of the
  // copy leaves the world as it was, and the restore still asked for.
  const incoming = `${world}.restoring`;
  copyFileSync(from, incoming);
  // What comes after in the journal is of the world left behind, up to the batch it had open (which a
  // backup of it, such as the one just kept, names): numbering carries on above it.
  const leaving = existsSync(world) ? (openBatchOf(world)?.open ?? 0) : 0;
  const next = Math.max(journal?.highest() ?? 0, leaving) + 1;
  const carried = openBatchOf(incoming);
  const db = new DatabaseSync(incoming);
  try {
    db.exec('BEGIN');
    if (moment && journal)
      for (let seq = carried?.open ?? moment.seq; seq <= moment.seq; seq++)
        layOver(db, journal.rows(seq));
    if (moment) db.exec('DELETE FROM journal_pending');
    if (journal && (moment || carried))
      db.prepare(
        "INSERT INTO meta (key, value) VALUES ('journal_seq', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
      ).run(next);
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Rolled back by itself.
    }
    db.close();
    rmSync(incoming, { force: true });
    throw error;
  }
  db.close();
  for (const extra of ['-wal', '-shm']) rmSync(`${world}${extra}`, { force: true });
  renameSync(incoming, world);
  rmSync(marker, { force: true });
  if (journal) {
    if (moment)
      journal.abandon(moment.seq + 1, `the world was taken back to ${moment.at}`, next - 1);
    else if (carried)
      journal.abandon(carried.open, `the world was started from ${asked.backup}`, next - 1);
    // A backup made without the journal: the journal cannot follow the world from it.
    else
      journal.clear(
        `the world was started from ${asked.backup}, made without the journal`,
        next - 1,
      );
  }
  log.info(
    moment
      ? `the world was taken back to ${moment.at} (from the backup ${asked.backup} and the journal), as ${asked.by} asked${kept ? `; the world as it was is kept as ${kept}` : ''}`
      : `the world was started from the backup ${asked.backup}, as ${asked.by} asked${kept ? `; the world as it was is kept as ${kept}` : ''}`,
  );
  return { restored: asked.backup, kept, ...(moment ? { moment: moment.at } : {}) };
}
