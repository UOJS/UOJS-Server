import { copyFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { copyBackup, keptName, pruneKept } from '../storage/backups.ts';
import { securityOf, type AccountRecord, type SharedAccount } from '../accounts/account-store.ts';
import type { FirewallEntry } from '../accounts/security.ts';
import type { Logger } from '../log.ts';

/**
 * Where revisions in the service's numbering begin. A revision is the time of the change, in
 * milliseconds, times 1024, or one more than the last if that is not later: so every change has a
 * higher number than any before it, on every account, and a database put back from a backup goes
 * on numbering after the changes it lost rather than giving their numbers again. Revisions below
 * this were counted one account at a time, before, and say nothing of what came before what.
 */
export const REVISIONS_BEGIN = 1_000_000_000_000_000;
const PER_MILLISECOND = 1024;

/** A deleted account, as the service remembers it: when (as a revision) and which account it was. */
export interface Tombstone {
  revision?: number;
  accountId?: string;
}

/** A backup of the service's database, in its backups folder: made on the clock, or kept for a reason. */
export const LOGIN_BACKUP_FILE = /^(accounts|kept)-[A-Za-z0-9-]+\.db$/;

/**
 * The login service's database: the accounts every shard shares, the names of
 * those deleted (so a shard that was away deletes them too), and the
 * firewall. Each change is written as it is made: accounts change seldom.
 */
export class LoginDatabase {
  private readonly db: DatabaseSync;
  private readonly putAccount: StatementSync;
  private readonly dropAccount: StatementSync;
  private readonly putDeleted: StatementSync;
  private readonly putMeta: StatementSync;
  /** Which service this is: a shard that joined another is joining for the first time. */
  readonly id: string;
  private readonly now: () => number;
  /** The highest revision given or seen, kept in meta as `revision`. */
  private lastRevision: number;

  private constructor(db: DatabaseSync, now: () => number) {
    this.db = db;
    this.now = now;
    db.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS accounts (
        key TEXT PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
        banned INTEGER NOT NULL, created TEXT NOT NULL,
        security TEXT                    -- JSON: staff's comments and tags, the addresses it logged in from and is kept to
      ) STRICT;
      CREATE TABLE IF NOT EXISTS deleted (key TEXT PRIMARY KEY, username TEXT NOT NULL, at TEXT NOT NULL) STRICT;
    `);
    // A deletion's revision and the account it was: what tells a deletion from a later account of the same name.
    const columns = new Set(
      (db.prepare('PRAGMA table_info(deleted)').all() as { name: string }[]).map((one) => one.name),
    );
    if (!columns.has('revision')) db.exec('ALTER TABLE deleted ADD COLUMN revision INTEGER');
    if (!columns.has('account_id')) db.exec('ALTER TABLE deleted ADD COLUMN account_id TEXT');
    this.putAccount = db.prepare(
      `INSERT INTO accounts (key, username, salt, hash, banned, created, security) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET username = excluded.username, salt = excluded.salt, hash = excluded.hash,
         banned = excluded.banned, created = excluded.created, security = excluded.security`,
    );
    this.dropAccount = db.prepare('DELETE FROM accounts WHERE key = ?');
    this.putDeleted = db.prepare(
      `INSERT INTO deleted (key, username, at, revision, account_id) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET username = excluded.username, at = excluded.at,
         revision = excluded.revision, account_id = excluded.account_id`,
    );
    this.putMeta = db.prepare(
      'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value',
    );
    const known = this.meta('id');
    this.id = known ?? randomUUID();
    if (!known) {
      this.putMeta.run('id', this.id);
      this.keep('knownShards', []);
    }
    const highest = db
      .prepare(
        `SELECT max(
           coalesce((SELECT CAST(value AS INTEGER) FROM meta WHERE key = 'revision'), 0),
           coalesce((SELECT max(json_extract(security, '$.accountRevision')) FROM accounts), 0),
           coalesce((SELECT max(revision) FROM deleted), 0)) AS highest`,
      )
      .get() as { highest: number };
    this.lastRevision = Number(highest.highest);
  }

  /** Opens the database at `path`; `now` is the clock its revisions are counted by. */
  static open(path: string, now: () => number = Date.now): LoginDatabase {
    mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL');
    return new LoginDatabase(db, now);
  }

  /**
   * The next revision: later than every change the database has, and than any `noted`. A change
   * takes it only once it is written (saveAccount, deleteAccount).
   */
  nextRevision(): number {
    return Math.max(this.lastRevision + 1, Math.floor(this.now() * PER_MILLISECOND));
  }

  /**
   * A revision seen elsewhere (a shard's copy of a change this database lost): the next is given
   * after it, so the shards take the changes made from now on as the newer.
   */
  noteRevision(revision: number): void {
    if (Number.isSafeInteger(revision)) this.lastRevision = Math.max(this.lastRevision, revision);
  }

  /** The highest revision this database has given or written. */
  get revision(): number {
    return this.lastRevision;
  }

  /** In a transaction of its own, unless one is open already. */
  private inTransaction(work: () => void): void {
    if (this.db.isTransaction) {
      work();
      return;
    }
    this.db.exec('BEGIN IMMEDIATE');
    try {
      work();
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  private wrote(revision: number | undefined): void {
    if (revision === undefined || revision <= this.lastRevision) return;
    this.putMeta.run('revision', String(revision));
  }

  private meta(key: string): string | undefined {
    const row = this.db.prepare('SELECT value FROM meta WHERE key = ?').get(key) as
      { value: string } | undefined;
    return row?.value;
  }

  accounts(): AccountRecord[] {
    return (
      this.db.prepare('SELECT * FROM accounts').all() as Record<string, string | number>[]
    ).map((row) => ({
      username: String(row['username']),
      salt: String(row['salt']),
      hash: String(row['hash']),
      banned: row['banned'] === 1,
      created: String(row['created']),
      // A shard's characters are its own: the service keeps none.
      characters: [],
      ...(typeof row['security'] === 'string'
        ? (JSON.parse(row['security']) as Pick<
            AccountRecord,
            'comments' | 'tags' | 'loginAddresses' | 'addressRestrictions' | 'ban'
          >)
        : {}),
    }));
  }

  /** Writes an account, with the revision it has. Throws, with nothing written, if it cannot. */
  saveAccount(account: SharedAccount): void {
    const key = account.username.toLowerCase();
    this.inTransaction(() => {
      this.putAccount.run(
        key,
        account.username,
        account.salt,
        account.hash,
        account.banned ? 1 : 0,
        account.created,
        securityOf({ ...account, characters: [] }),
      );
      this.wrote(account.accountRevision);
    });
    this.lastRevision = Math.max(this.lastRevision, account.accountRevision ?? 0);
  }

  /**
   * Deletes an account, and remembers its name as deleted, with the deletion's revision and the
   * account it was. Throws, with nothing written, if it cannot.
   */
  deleteAccount(username: string, accountId?: string, revision = this.nextRevision()): void {
    const key = username.toLowerCase();
    this.inTransaction(() => {
      this.dropAccount.run(key);
      this.putDeleted.run(
        key,
        username,
        new Date(this.now()).toISOString(),
        revision,
        accountId ?? null,
      );
      this.wrote(revision);
      const admins = this.admins();
      if (admins) this.saveAdmins(admins.filter((grant) => grant.account.toLowerCase() !== key));
    });
    this.lastRevision = Math.max(this.lastRevision, revision);
  }

  /** The names of the accounts deleted, by their keys. */
  deleted(): Set<string> {
    return new Set(
      (this.db.prepare('SELECT key FROM deleted').all() as { key: string }[]).map((row) => row.key),
    );
  }

  /** The accounts deleted, by their keys: when, and which account each was, where it was written down. */
  tombstones(): Map<string, Tombstone> {
    const rows = this.db.prepare('SELECT key, revision, account_id FROM deleted').all() as {
      key: string;
      revision: number | null;
      account_id: string | null;
    }[];
    return new Map(
      rows.map((row) => [
        row.key,
        {
          ...(row.revision !== null ? { revision: Number(row.revision) } : {}),
          ...(row.account_id !== null ? { accountId: row.account_id } : {}),
        },
      ]),
    );
  }

  /** The service's own admins, who manage what every shard shares; undefined before there were any. */
  admins(): { account: string; role: string; accountId?: string }[] | undefined {
    const kept = this.meta('admins');
    return kept
      ? (JSON.parse(kept) as { account: string; role: string; accountId?: string }[])
      : undefined;
  }

  saveAdmins(admins: { account: string; role: string; accountId?: string }[]): void {
    this.putMeta.run('admins', JSON.stringify(admins));
  }

  /** Something the service keeps of itself, such as how far its setup has come. */
  kept<T>(key: string): T | undefined {
    const kept = this.meta(`kept:${key}`);
    return kept ? (JSON.parse(kept) as T) : undefined;
  }

  keep(key: string, value: unknown): void {
    this.putMeta.run(`kept:${key}`, JSON.stringify(value));
  }

  firewall(): FirewallEntry[] {
    const kept = this.meta('firewall');
    return kept ? (JSON.parse(kept) as FirewallEntry[]) : [];
  }

  saveFirewall(entries: readonly FirewallEntry[]): void {
    this.putMeta.run('firewall', JSON.stringify(entries));
  }

  /** Copies the database to a dated file in `directory`, keeping the newest `keep`. */
  async backup(directory: string, keep: number): Promise<string> {
    mkdirSync(directory, { recursive: true });
    const stamp = new Date(this.now()).toISOString().replace(/[:.]/g, '-');
    const target = join(directory, `accounts-${stamp}-${randomUUID()}.db`);
    await copyBackup(this.db, target);
    const old = readdirSync(directory)
      .filter((name) => /^accounts-.*\.db$/.test(name))
      .sort()
      .reverse()
      .slice(keep);
    for (const name of old) rmSync(join(directory, name), { force: true });
    return target;
  }

  /**
   * A backup kept for a reason, which the rotation of accounts-<time>.db never takes: before an
   * update of UOJS, say. The newest keepLast kept for that reason are kept, older ones taken away.
   */
  async backupKept(directory: string, reason: string, keepLast: number): Promise<string> {
    mkdirSync(directory, { recursive: true });
    const target = join(directory, keptName(reason));
    await copyBackup(this.db, target);
    pruneKept(directory, reason, keepLast);
    return target;
  }

  close(): void {
    this.db.close();
  }

  /**
   * Lays what a newer database of this service has over this one, as a restore does: accounts it
   * has at a later revision, or has and this one has not; its deletions, which take away the
   * accounts they deleted; its admins and its firewall; and its revision count. What this one has
   * that the newer lost (an account not deleted there, a setting) stays.
   */
  private takeNewer(newer: LoginDatabase): { accounts: number; deletions: number } {
    let accounts = 0;
    let deletions = 0;
    this.inTransaction(() => {
      const ours = new Map(this.accounts().map((one) => [one.username.toLowerCase(), one]));
      const stones = this.tombstones();
      for (const [key, stone] of newer.tombstones()) {
        const kept = stones.get(key);
        if (kept && (kept.revision ?? 0) >= (stone.revision ?? 0)) continue;
        const live = ours.get(key);
        // The account it deleted: the same one, or one older than the deletion.
        const same =
          live &&
          (stone.accountId
            ? live.accountId === stone.accountId
            : (live.accountRevision ?? 0) < (stone.revision ?? Number.MAX_SAFE_INTEGER));
        const username = (
          newer.db.prepare('SELECT username FROM deleted WHERE key = ?').get(key) as {
            username: string;
          }
        ).username;
        if (same) {
          this.dropAccount.run(key);
          ours.delete(key);
          deletions++;
        }
        this.putDeleted.run(
          key,
          username,
          new Date(this.now()).toISOString(),
          stone.revision ?? null,
          stone.accountId ?? null,
        );
      }
      const stonesNow = this.tombstones();
      for (const account of newer.accounts()) {
        const key = account.username.toLowerCase();
        const live = ours.get(key);
        const stone = stonesNow.get(key);
        if (live && (live.accountRevision ?? 0) >= (account.accountRevision ?? 0)) continue;
        // Deleted here after the newer database wrote it: it stays deleted.
        if (!live && stone && (stone.revision ?? 0) > (account.accountRevision ?? 0)) continue;
        this.saveAccount(sharedOfRecord(account));
        accounts++;
      }
      const admins = newer.admins();
      if (admins) this.saveAdmins(admins);
      this.saveFirewall(newer.firewall());
      this.lastRevision = Math.max(this.lastRevision, newer.revision);
      this.putMeta.run('revision', String(this.lastRevision));
    });
    return { accounts, deletions };
  }

  /**
   * Puts the database in `dataDir` back from a backup, as the service starts and before it opens
   * it. The database as it is is first kept as a backup of its own (kept-before-restore-...), so
   * the restore can be undone. What it has that is newer than the backup is then laid over it
   * (takeNewer): a restore brings back what was lost, and never undoes a later change: an account
   * deleted since stays deleted, a ban or password set since stays set, an admin taken away stays
   * away. Throws, leaving the database as it was, if the backup is not there or cannot be read.
   */
  static restore(
    dataDir: string,
    backup: string,
    log: Logger,
    now: () => number = Date.now,
  ): { kept: string | null; accounts: number; deletions: number } {
    const name = basename(backup);
    const folder = join(dataDir, 'backups');
    const from = join(folder, name);
    if (!LOGIN_BACKUP_FILE.test(name) || !existsSync(from))
      throw new Error(
        `There is no backup called "${backup}" in ${folder}. The service's backups are its accounts-<time>.db and kept-<reason>-<time>.db files.`,
      );
    const file = join(dataDir, 'accounts.db');
    const incoming = `${file}.restoring`;
    rmSync(incoming, { force: true });
    copyFileSync(from, incoming);
    let kept: string | null = null;
    let merged = { accounts: 0, deletions: 0 };
    const restored = LoginDatabase.open(incoming, now);
    try {
      if (existsSync(file)) {
        let current: LoginDatabase | undefined;
        try {
          current = LoginDatabase.open(file, now);
        } catch (error) {
          log.warn(
            `the accounts database as it is could not be read (${error instanceof Error ? error.message : String(error)}): ${name} is taken as it is, and the shards bring back what is newer as they join`,
          );
        }
        if (current) {
          try {
            if (current.id !== restored.id)
              throw new Error(
                `${name} is another login service's database: the shards that joined this one would take it for a new service. Restore one of this service's own backups.`,
              );
            kept = `kept-before-restore-${new Date(now()).toISOString().replace(/[:.]/g, '-')}.db`;
            // Through SQLite, so that what is still in the write-ahead log is in it.
            current.db.exec(`VACUUM INTO '${join(folder, kept).replaceAll("'", "''")}'`);
            merged = restored.takeNewer(current);
          } finally {
            current.close();
          }
        }
      }
      restored.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
    } catch (error) {
      restored.close();
      rmSync(incoming, { force: true });
      for (const extra of ['-wal', '-shm']) rmSync(`${incoming}${extra}`, { force: true });
      throw error;
    }
    restored.close();
    for (const extra of ['-wal', '-shm']) {
      rmSync(`${file}${extra}`, { force: true });
      rmSync(`${incoming}${extra}`, { force: true });
    }
    renameSync(incoming, file);
    log.info(
      `the accounts were restored from ${name}${kept ? `; the database as it was is kept as ${kept}` : ''}${merged.accounts + merged.deletions > 0 ? `, and what it had that was newer was kept: ${merged.accounts} accounts, ${merged.deletions} deletions` : ''}`,
    );
    return { kept, ...merged };
  }
}

/** An account as read back from the database, as it is written. */
function sharedOfRecord(account: AccountRecord): SharedAccount {
  const { characters: _characters, ...shared } = account;
  return shared;
}
