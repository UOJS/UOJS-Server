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
import { join } from 'node:path';
import type { Logger } from '../log.ts';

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

export interface RestoreRequest {
  /** The backup's file name, in the backups folder. */
  backup: string;
  asked: string;
  by: string;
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
): RestoreRequest | undefined {
  const file = join(dataDir, RESTORE_FILE);
  if (backup === null) {
    rmSync(file, { force: true });
    return undefined;
  }
  if (!BACKUP_FILE.test(backup) || !existsSync(join(backupsDir(dataDir), backup)))
    throw new Error(`there is no backup called "${backup}"`);
  const asked: RestoreRequest = { backup, asked: new Date().toISOString(), by };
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
): Promise<{ restored: string; kept: string | null } | undefined> {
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
  let kept: string | null = null;
  if (existsSync(world)) {
    // A copy taken through SQLite, so that what is still in the write-ahead log is in it.
    kept = keptName('before restore');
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
  for (const extra of ['-wal', '-shm']) rmSync(`${world}${extra}`, { force: true });
  renameSync(incoming, world);
  rmSync(marker, { force: true });
  log.info(
    `the world was started from the backup ${asked.backup}, as ${asked.by} asked${kept ? `; the world as it was is kept as ${kept}` : ''}`,
  );
  return { restored: asked.backup, kept };
}
