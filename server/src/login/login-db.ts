import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DatabaseSync, type StatementSync } from 'node:sqlite';
import { copyBackup } from '../storage/backups.ts';
import { securityOf, type AccountRecord, type SharedAccount } from '../accounts/account-store.ts';
import type { FirewallEntry } from '../accounts/security.ts';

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

  private constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) STRICT;
      CREATE TABLE IF NOT EXISTS accounts (
        key TEXT PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
        banned INTEGER NOT NULL, created TEXT NOT NULL,
        security TEXT                    -- JSON: staff's comments and tags, the addresses it logged in from and is kept to
      ) STRICT;
      CREATE TABLE IF NOT EXISTS deleted (key TEXT PRIMARY KEY, username TEXT NOT NULL, at TEXT NOT NULL) STRICT;
    `);
    this.putAccount = db.prepare(
      `INSERT INTO accounts (key, username, salt, hash, banned, created, security) VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (key) DO UPDATE SET username = excluded.username, salt = excluded.salt, hash = excluded.hash,
         banned = excluded.banned, created = excluded.created, security = excluded.security`,
    );
    this.dropAccount = db.prepare('DELETE FROM accounts WHERE key = ?');
    this.putDeleted = db.prepare(
      'INSERT INTO deleted (key, username, at) VALUES (?, ?, ?) ON CONFLICT (key) DO UPDATE SET at = excluded.at',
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
  }

  static open(path: string): LoginDatabase {
    mkdirSync(dirname(path), { recursive: true });
    const db = new DatabaseSync(path);
    db.exec('PRAGMA journal_mode = WAL');
    return new LoginDatabase(db);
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
            'comments' | 'tags' | 'loginAddresses' | 'addressRestrictions'
          >)
        : {}),
    }));
  }

  saveAccount(account: SharedAccount): void {
    const key = account.username.toLowerCase();
    this.putAccount.run(
      key,
      account.username,
      account.salt,
      account.hash,
      account.banned ? 1 : 0,
      account.created,
      securityOf({ ...account, characters: [] }),
    );
  }

  /** Deletes an account, and remembers its name as deleted. */
  deleteAccount(username: string): void {
    const key = username.toLowerCase();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.dropAccount.run(key);
      this.putDeleted.run(key, username, new Date().toISOString());
      const admins = this.admins();
      if (admins) this.saveAdmins(admins.filter((grant) => grant.account.toLowerCase() !== key));
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  /** The names of the accounts deleted, by their keys. */
  deleted(): Set<string> {
    return new Set(
      (this.db.prepare('SELECT key FROM deleted').all() as { key: string }[]).map((row) => row.key),
    );
  }

  /** The service's own admins, who manage what every shard shares; undefined before there were any. */
  admins(): { account: string; role: 'gm' | 'admin'; accountId?: string }[] | undefined {
    const kept = this.meta('admins');
    return kept
      ? (JSON.parse(kept) as { account: string; role: 'gm' | 'admin'; accountId?: string }[])
      : undefined;
  }

  saveAdmins(admins: { account: string; role: 'gm' | 'admin'; accountId?: string }[]): void {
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
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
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

  close(): void {
    this.db.close();
  }
}
