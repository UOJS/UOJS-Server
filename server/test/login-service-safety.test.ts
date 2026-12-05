import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { AccountStore, type SharedAccount } from '../src/accounts/account-store.ts';
import { LoginServiceClient, type ShardSide } from '../src/accounts/login-service-client.ts';
import { renameAccountRecords } from '../src/accounts/rename-account.ts';
import { createLogger } from '../src/log.ts';
import { defaultLoginConfig, type LoginConfig } from '../src/login/config.ts';
import { LoginDirectory, NOT_SAVED } from '../src/login/directory.ts';
import { LoginDatabase } from '../src/login/login-db.ts';
import { LoginService } from '../src/login/login-service.ts';
import {
  LoginServiceError,
  UNREACHABLE,
  type JoinResponse,
  type ServiceEvent,
} from '../src/login/protocol.ts';

/**
 * What keeps the login service's accounts safe: one service to a data folder, a change written
 * before it takes effect, an older database never undoing newer changes, the accounts tool's
 * rename finding every record of the account, and an unanswered change said to be unknown.
 */

const SERVER_DIR = fileURLToPath(new URL('../', import.meta.url));
const silent = createLogger('silent');

const configFor = (dataDir: string): LoginConfig => ({
  ...defaultLoginConfig,
  port: 0,
  servicePort: 0,
  panelPort: null,
  apiPort: null,
  secret: 'a-secret-long-enough',
  dataDir,
  logLevel: 'silent',
  backupIntervalMinutes: 0,
});

/** Starts a login service on `dataDir` in another process, as a second one would be. */
const fromAnotherProcess = (dataDir: string): string => {
  const tried = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { LoginService } from './src/login/login-service.ts';
       import { defaultLoginConfig } from './src/login/config.ts';
       try {
         const service = new LoginService({ ...defaultLoginConfig, port: 0, servicePort: 0, panelPort: null,
           apiPort: null, secret: 'a-secret-long-enough', logLevel: 'silent', backupIntervalMinutes: 0,
           dataDir: ${JSON.stringify(dataDir)} });
         await service.stop();
         console.log('took it');
       } catch (error) { console.log(error.constructor.name + ': ' + error.message); }`,
    ],
    { cwd: SERVER_DIR, encoding: 'utf8', timeout: 60_000 },
  );
  return `${tried.stdout}${tried.stderr}`.trim();
};

describe('one login service to a data folder', () => {
  test('a second service is refused while one has the folder, and takes it once it stops', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-login-lock-'));
    try {
      let service = new LoginService(configFor(dataDir));
      await service.listen();
      await service.directory.create('wren', 'secret');
      const said = fromAnotherProcess(dataDir);
      assert.match(
        said,
        /^LoginDataInUseError: The data folder .* is in use by another login service/,
      );
      assert.match(said, new RegExp(`process ${process.pid}`));
      // The refused one wrote nothing: the account is the first service's, as it made it.
      assert.ok(service.directory.accounts.get('wren'));

      // A restart in place (login/main.ts) takes it again in the same process.
      await service.stop();
      await service.stop();
      service = new LoginService(configFor(dataDir));
      await service.listen();
      assert.ok(service.directory.accounts.get('wren'), 'the accounts are there after the restart');
      await service.stop();

      // Stopped, it is free for another process.
      assert.equal(fromAnotherProcess(dataDir), 'took it');
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});

/** A connected shard, as the directory sees it: the events it is told. */
const listen = (directory: LoginDirectory, name: string): ServiceEvent[] => {
  const told: ServiceEvent[] = [];
  directory.arrive(
    { name, address: '127.0.0.1', port: 2593, era: 'ej', eraName: 'Endless Journey' },
    (event) => {
      if (event.type === 'account' || event.type === 'account-deleted') told.push(event);
    },
  );
  return told;
};

describe('a change the login service cannot write', () => {
  test('is not made: memory keeps what is written, staff are told nothing changed, shards hear nothing', async () => {
    const db = LoginDatabase.open(':memory:');
    try {
      const directory = new LoginDirectory(db, defaultLoginConfig, silent);
      await directory.create('wren', 'old password');
      const before = { ...directory.accounts.get('wren')! };
      const told = listen(directory, 'Alpha');
      const save = db.saveAccount.bind(db);
      const drop = db.deleteAccount.bind(db);
      const full = (): never => {
        throw new Error('database or disk is full');
      };
      db.saveAccount = full;
      db.deleteAccount = full;

      const notSaved = (error: unknown): boolean =>
        error instanceof LoginServiceError && error.status === 503 && error.message === NOT_SAVED;
      await assert.rejects(directory.setPassword('wren', 'new password'), notSaved);
      await assert.rejects(
        directory.update('wren', { banned: true, tags: [{ name: 'a', value: 'b' }] }),
        notSaved,
      );
      await assert.rejects(directory.remove('wren'), notSaved);
      await assert.rejects(directory.create('robin', 'a password'), notSaved);

      const wren = directory.accounts.get('wren')!;
      assert.deepEqual({ ...wren }, before, 'the account in memory is as it was written');
      assert.equal(
        directory.accounts.get('robin'),
        undefined,
        'the account not written is not made',
      );
      assert.deepEqual(told, [], 'the shards are told of nothing');
      // A login is still good; the address it came from is not noted, as it could not be written.
      const login = await directory.login('wren', 'old password', '10.0.0.1');
      assert.equal(login.ok, true);
      assert.equal(directory.accounts.get('wren')?.loginAddresses, undefined);

      // Once it can write again, the change is made, and told.
      db.saveAccount = save;
      db.deleteAccount = drop;
      await directory.update('wren', { banned: true });
      assert.equal(db.accounts().find((one) => one.username === 'wren')?.banned, true);
      assert.equal(told.length, 1);
    } finally {
      db.close();
    }
  });

  test('the store puts an account back as it was when its save throws', () => {
    let failing = true;
    const store = new AccountStore(
      [
        {
          username: 'wren',
          salt: 's',
          hash: 'h',
          banned: false,
          created: '2026-01-01',
          characters: [null],
          tags: [{ name: 'kept', value: 'yes' }],
        },
      ],
      () => {
        if (failing) throw new Error('SQLITE_BUSY');
      },
      () => {
        if (failing) throw new Error('SQLITE_BUSY');
      },
    );
    const wren = store.get('wren')!;
    assert.throws(() =>
      store.change(wren, (account) => {
        account.banned = true;
        delete account.tags;
        account.comments = [{ by: 'gm', text: 'x', time: 't' }];
      }),
    );
    assert.deepEqual(wren, {
      username: 'wren',
      salt: 's',
      hash: 'h',
      banned: false,
      created: '2026-01-01',
      characters: [null],
      tags: [{ name: 'kept', value: 'yes' }],
    });
    assert.throws(() => store.forget('wren'));
    assert.equal(store.get('wren'), wren, 'not forgotten where it could not be deleted');
    failing = false;
    store.change(wren, (account) => void (account.banned = true));
    assert.equal(wren.banned, true);
  });

  test('a shard is told by the service that nothing changed', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-login-full-'));
    const service = new LoginService(configFor(dataDir));
    try {
      await service.listen();
      await service.directory.create('wren', 'secret');
      const id = service.directory.accounts.get('wren')!.accountId;
      const client = new LoginServiceClient(
        `http://127.0.0.1:${service.ports.service}`,
        'a-secret-long-enough',
        {} as ShardSide,
      );
      const db = service['db'];
      db.saveAccount = () => {
        throw new Error('database or disk is full');
      };
      await assert.rejects(
        client.update('wren', { banned: true }, id),
        (error: unknown) =>
          error instanceof LoginServiceError && error.status === 503 && error.message === NOT_SAVED,
      );
      assert.deepEqual(await client.setPassword('wren', 'another', id), { problem: NOT_SAVED });
      assert.equal(service.directory.accounts.get('wren')?.banned, false);
    } finally {
      await service.stop();
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});

/**
 * A shard's copy of the service's accounts, kept as login-service-client.ts keeps it: what the
 * join gave, then each change it is told of.
 */
class ShardCopy {
  accounts = new Map<string, SharedAccount>();
  seen = 0;
  serviceId: string | null = null;

  readonly name: string;

  constructor(name: string) {
    this.name = name;
  }

  joinRequest(withSeen: boolean) {
    return {
      shard: this.name,
      serviceId: this.serviceId,
      accountIdentities: true,
      ...(withSeen && this.seen > 0 ? { seen: this.seen } : {}),
      accounts: [...this.accounts.values()].map((one) => structuredClone(one)),
      firewall: [],
      roles: [],
      endpoints: { reads: [], actions: {} },
    };
  }

  take(answer: JoinResponse): void {
    assert.equal(answer.ok, true, JSON.stringify(answer));
    if (!answer.ok) return;
    for (const name of answer.deleted) this.accounts.delete(name.toLowerCase());
    for (const account of answer.accounts) {
      this.accounts.set(account.username.toLowerCase(), structuredClone(account));
      this.seen = Math.max(this.seen, account.accountRevision ?? 0);
    }
    this.serviceId = answer.serviceId;
  }

  told(event: ServiceEvent): void {
    if (event.type === 'account') {
      this.accounts.set(event.account.username.toLowerCase(), structuredClone(event.account));
      this.seen = Math.max(this.seen, event.account.accountRevision ?? 0);
    } else if (event.type === 'account-deleted') {
      this.accounts.delete(event.username.toLowerCase());
      this.seen = Math.max(this.seen, event.accountRevision ?? 0);
    }
  }

  /** Arrives on the directory, and joins. */
  join(directory: LoginDirectory, withSeen = true): JoinResponse {
    directory.arrive(
      { name: this.name, address: '127.0.0.1', port: 2593, era: 'ej', eraName: 'Endless Journey' },
      (event) => this.told(event),
    );
    const answer = directory.join(this.joinRequest(withSeen));
    this.take(answer);
    return answer;
  }
}

/** A service's data folder, with a clock that moves only when told. */
const setUp = async () => {
  const dataDir = await mkdtemp(join(tmpdir(), 'uojs-login-rollback-'));
  let at = Date.UTC(2026, 11, 1);
  const clock = {
    now: () => at,
    pass: (ms = 60_000) => void (at += ms),
  };
  const file = join(dataDir, 'accounts.db');
  const open = () => {
    const db = LoginDatabase.open(file, clock.now);
    return { db, directory: new LoginDirectory(db, defaultLoginConfig, silent) };
  };
  /** Puts a backup in place of the database by hand, as one copying files would. */
  const copyBack = (backup: string) => {
    for (const extra of ['', '-wal', '-shm']) rmSync(`${file}${extra}`, { force: true });
    copyFileSync(backup, file);
  };
  return { dataDir, file, clock, open, copyBack };
};

describe('an older login database', () => {
  test('put back by hand, takes the newer changes from the shards instead of undoing them', async () => {
    const { dataDir, clock, open, copyBack } = await setUp();
    try {
      let { db, directory } = open();
      for (const name of ['alice', 'bob', 'carol']) {
        await directory.create(name, 'a password');
        clock.pass();
      }
      const alpha = new ShardCopy('Alpha');
      alpha.join(directory);
      const backup = await db.backup(join(dataDir, 'backups'), 5);

      // After the backup: a ban, a deletion, a new account and a new password, each told to the shard.
      clock.pass();
      await directory.update('alice', { banned: true });
      clock.pass();
      await directory.remove('bob');
      clock.pass();
      await directory.create('dave', 'a password');
      clock.pass();
      await directory.setPassword('carol', 'a new password');
      const carolHash = directory.accounts.get('carol')!.hash;
      db.close();

      copyBack(backup);
      clock.pass();
      ({ db, directory } = open());
      assert.equal(directory.accounts.get('alice')?.banned, false, 'the backup has her unbanned');
      assert.ok(directory.accounts.get('bob'), 'and bob not deleted');
      // Made on the service after it was put back, before the shard joined again: it stays.
      clock.pass();
      await directory.create('erin', 'a password');
      const beta = listen(directory, 'Beta');

      clock.pass();
      // A shard that has restarted since knows only what its accounts say.
      const answer = alpha.join(directory, false);
      assert.equal(answer.ok, true);
      const names = (answer.ok ? answer.accounts : []).map((one) => one.username).sort();
      assert.deepEqual(names, ['alice', 'carol', 'dave', 'erin']);
      assert.equal(directory.accounts.get('alice')?.banned, true, 'the ban is not lifted');
      assert.equal(
        directory.accounts.get('bob'),
        undefined,
        'the deleted account is not brought back',
      );
      assert.ok(db.deleted().has('bob'));
      assert.ok(directory.accounts.get('dave'), 'the account made since is no clash');
      assert.equal(directory.accounts.get('carol')?.hash, carolHash, 'the new password holds');
      // The other shards are told, as of any change.
      assert.ok(beta.some((one) => one.type === 'account-deleted' && one.username === 'bob'));
      assert.ok(
        beta.some(
          (one) => one.type === 'account' && one.account.username === 'alice' && one.account.banned,
        ),
      );
      // Changes from now on are numbered after what the shard had, so the shards take them.
      clock.pass();
      await directory.update('alice', { banned: false });
      assert.equal(alpha.accounts.get('alice')?.banned, false);
      db.close();

      // It was written: a restart has it so.
      ({ db, directory } = open());
      assert.equal(directory.accounts.get('bob'), undefined);
      assert.equal(directory.accounts.get('carol')?.hash, carolHash);
      db.close();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('a deletion that was the last change is known from what the running shard was told', async () => {
    const { dataDir, clock, open, copyBack } = await setUp();
    try {
      let { db, directory } = open();
      await directory.create('alice', 'a password');
      clock.pass();
      await directory.create('bob', 'a password');
      const alpha = new ShardCopy('Alpha');
      alpha.join(directory);
      const backup = await db.backup(join(dataDir, 'backups'), 5);
      clock.pass();
      await directory.remove('bob');
      db.close();
      copyBack(backup);
      clock.pass();
      ({ db, directory } = open());
      alpha.join(directory);
      assert.equal(directory.accounts.get('bob'), undefined);
      assert.equal(alpha.accounts.has('bob'), false);
      db.close();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('an account made while a shard was away is not taken for deleted', async () => {
    const { dataDir, clock, open } = await setUp();
    try {
      const { db, directory } = open();
      await directory.create('alice', 'a password');
      const alpha = new ShardCopy('Alpha');
      alpha.join(directory);
      // Alpha goes away; Beta stays and sees the changes.
      const away = alpha.joinRequest(true);
      directory.arrive(
        { name: 'Beta', address: '127.0.0.1', port: 2594, era: 'ej', eraName: 'Endless Journey' },
        () => undefined,
      );
      clock.pass();
      await directory.create('frank', 'a password');
      clock.pass();
      const answer = directory.join({ ...away, shard: 'Alpha2' });
      assert.equal(answer.ok, true);
      assert.ok(directory.accounts.get('frank'));
      assert.ok((answer.ok ? answer.accounts : []).some((one) => one.username === 'frank'));
      db.close();
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('restored through the service keeps the database as it was, and what it had that was newer', async () => {
    const { dataDir, file, clock, open } = await setUp();
    try {
      let { db, directory } = open();
      for (const name of ['alice', 'bob', 'carol']) {
        await directory.create(name, 'a password');
        clock.pass();
      }
      directory.admins.set('carol', 'admin');
      const backup = await db.backup(join(dataDir, 'backups'), 5);
      clock.pass();
      await directory.update('alice', { banned: true });
      clock.pass();
      await directory.remove('bob');
      clock.pass();
      await directory.create('dave', 'a password');
      directory.admins.set('carol', '');
      // Lost from the database meanwhile, with no deletion written: the restore brings it back.
      const raw = new DatabaseSync(file);
      raw.prepare('DELETE FROM accounts WHERE key = ?').run('carol');
      raw.close();
      db.close();

      assert.throws(
        () => LoginDatabase.restore(dataDir, 'accounts-not-there.db', silent, clock.now),
        /There is no backup called/,
      );
      clock.pass();
      const done = LoginDatabase.restore(dataDir, backup, silent, clock.now);
      assert.ok(
        done.kept && existsSync(join(dataDir, 'backups', done.kept)),
        'the database as it was is kept',
      );
      assert.match(done.kept!, /^kept-before-restore-/);
      ({ db, directory } = open());
      assert.equal(directory.accounts.get('alice')?.banned, true, 'a ban made since stays');
      assert.equal(directory.accounts.get('bob'), undefined, 'a deletion made since stays');
      assert.ok(db.deleted().has('bob'));
      assert.ok(directory.accounts.get('dave'), 'an account made since stays');
      assert.ok(directory.accounts.get('carol'), 'what was lost is back');
      assert.equal(directory.admins.roleOf('carol'), '', 'an admin taken away stays away');
      db.close();

      // A restore of another service's database is refused, and the database left as it was.
      const other = LoginDatabase.open(join(dataDir, 'backups', 'elsewhere.db'));
      other.close();
      copyFileSync(
        join(dataDir, 'backups', 'elsewhere.db'),
        join(dataDir, 'backups', 'accounts-elsewhere.db'),
      );
      assert.throws(
        () => LoginDatabase.restore(dataDir, 'accounts-elsewhere.db', silent, clock.now),
        /another login service's database/,
      );
      ({ db, directory } = open());
      assert.ok(directory.accounts.get('dave'));
      db.close();
      assert.equal(
        readdirSync(dataDir).some((name) => name.endsWith('.restoring')),
        false,
        'nothing half-restored is left',
      );
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('a service started to restore one does so before it opens its accounts', async () => {
    const { dataDir, clock, open } = await setUp();
    try {
      const { db, directory } = open();
      await directory.create('alice', 'a password');
      const backup = await db.backup(join(dataDir, 'backups'), 5);
      clock.pass();
      await directory.create('bob', 'a password');
      db.close();
      const service = new LoginService(configFor(dataDir), { restore: backup, now: clock.now });
      try {
        assert.ok(service.directory.accounts.get('alice'));
        assert.ok(service.directory.accounts.get('bob'), 'newer than the backup, so kept');
        assert.ok(
          readdirSync(join(dataDir, 'backups')).some((name) =>
            name.startsWith('kept-before-restore-'),
          ),
        );
      } finally {
        await service.stop();
      }
    } finally {
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});

describe("the accounts tool's rename", () => {
  test('renames the account wherever the scripts keep its name, whatever its capitals, and nothing else', () => {
    const db = new DatabaseSync(':memory:');
    db.exec(`
      CREATE TABLE script_data (system TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (system, key));
      CREATE TABLE items (serial INTEGER PRIMARY KEY, data TEXT);
    `);
    const put = (system: string, key: string, value: unknown) =>
      db
        .prepare('INSERT INTO script_data VALUES (?, ?, ?)')
        .run(system, key, JSON.stringify(value));
    put('factions', 'banned:bob', 1700);
    put('factions', 'member:7', { account: 'Bob', name: 'Bob', faction: 'minax' });
    put('factions', 'faction:minax', {
      election: { candidates: [{ serial: 7, votes: ['Bob', 'Ann'] }] },
    });
    put('schedule', 'cooldowns:bob', { daily: 5 });
    put('currencies', 'b|gold|a:bob', 40);
    put('currencies', 'w|gold', ['a:bob', 's:12']);
    put('young', 'account:Bob', { seconds: 30 });
    put('young', 'character:7', 'Bob');
    put('veteran-rewards', 'chosen:Bob', 2);
    put('account-vaults', 'tokens:Bob', 3);
    put('bulk-orders', 'endlessDay:Bob', 20);
    put('city-loyalty', 'election:britain', {
      candidates: [
        {
          serial: 7,
          name: 'Bob',
          account: 'Bob',
          endorsements: [{ serial: 9, account: 'Bob' }],
          votes: [{ serial: 9, account: 'Ann' }],
        },
      ],
    });
    put('new-magincia', 'plot:0:1', { accounts: { '7': 'Bob', '9': 'Ann' }, winnerAccount: 'Bob' });
    put('magincia-bazaar', 'stall:0:1', {
      ownerAccount: 'Bob',
      ownerName: 'Bob',
      bids: [{ account: 'Bob', gold: 5 }],
    });
    put('magincia-bazaar', 'reserves', { Bob: 100, Ann: 5 });
    put('help', 'pages', [{ account: 'Bob', senderName: 'Bob', text: 'Bob is stuck' }]);
    put('forsaken-foes', 'sandBought', { Bob: 3 });
    put('cleanup-britannia', 'exchange', { Bob: 30 });
    put('gem-rush', 'account:Bob', { best: 9 });
    put('gem-rush', 'season-2026-12', { Bob: { serial: 7, name: 'Bob', points: 3, runs: 1 } });
    put('gem-rush', 'season-champions', [
      { season: '2026-11', top: [{ owner: 'Bob', name: 'Bob', place: 1 }] },
    ]);
    put('britannian-survivors', 'account:bob', { shards: 4 });
    // Not places that keep an account's name: the same word stays as it is.
    put('notes', 'about', 'Bob');
    put('quests', 'giver:Bob', { name: 'Bob' });
    put('factions', 'banned:bobby', 1);
    const item = (serial: number, data: unknown) =>
      db.prepare('INSERT INTO items VALUES (?, ?)').run(serial, JSON.stringify(data));
    item(1, { props: { account: 'bob', charges: 2 } });
    item(2, { name: 'Bob', props: { mannequinAccount: 'Bob' } });
    item(3, { props: { account: 'Ann' } });
    item(4, { name: 'Bob' });

    const renamed = renameAccountRecords(db, 'Bob', 'Robert');
    const rows = Object.fromEntries(
      (
        db.prepare('SELECT system, key, value FROM script_data').all() as {
          system: string;
          key: string;
          value: string;
        }[]
      ).map((row) => [`${row.system} ${row.key}`, JSON.parse(row.value) as unknown]),
    );
    assert.equal(rows['factions banned:robert'], 1700);
    assert.deepEqual(rows['factions member:7'], {
      account: 'Robert',
      name: 'Bob',
      faction: 'minax',
    });
    assert.deepEqual(rows['factions faction:minax'], {
      election: { candidates: [{ serial: 7, votes: ['Robert', 'Ann'] }] },
    });
    assert.deepEqual(rows['schedule cooldowns:robert'], { daily: 5 });
    assert.equal(rows['currencies b|gold|a:robert'], 40);
    assert.deepEqual(rows['currencies w|gold'], ['a:robert', 's:12']);
    assert.deepEqual(rows['young account:Robert'], { seconds: 30 });
    assert.equal(rows['young character:7'], 'Robert');
    assert.equal(rows['veteran-rewards chosen:Robert'], 2);
    assert.equal(rows['account-vaults tokens:Robert'], 3);
    assert.equal(rows['bulk-orders endlessDay:Robert'], 20);
    assert.deepEqual(rows['city-loyalty election:britain'], {
      candidates: [
        {
          serial: 7,
          name: 'Bob',
          account: 'Robert',
          endorsements: [{ serial: 9, account: 'Robert' }],
          votes: [{ serial: 9, account: 'Ann' }],
        },
      ],
    });
    assert.deepEqual(rows['new-magincia plot:0:1'], {
      accounts: { '7': 'Robert', '9': 'Ann' },
      winnerAccount: 'Robert',
    });
    assert.deepEqual(rows['magincia-bazaar stall:0:1'], {
      ownerAccount: 'Robert',
      ownerName: 'Bob',
      bids: [{ account: 'Robert', gold: 5 }],
    });
    assert.deepEqual(rows['magincia-bazaar reserves'], { Robert: 100, Ann: 5 });
    assert.deepEqual(rows['help pages'], [
      { account: 'Robert', senderName: 'Bob', text: 'Bob is stuck' },
    ]);
    assert.deepEqual(rows['forsaken-foes sandBought'], { Robert: 3 });
    assert.deepEqual(rows['cleanup-britannia exchange'], { Robert: 30 });
    assert.deepEqual(rows['gem-rush account:Robert'], { best: 9 });
    assert.deepEqual(rows['gem-rush season-2026-12'], {
      Robert: { serial: 7, name: 'Bob', points: 3, runs: 1 },
    });
    assert.deepEqual(rows['gem-rush season-champions'], [
      { season: '2026-11', top: [{ owner: 'Robert', name: 'Bob', place: 1 }] },
    ]);
    assert.deepEqual(rows['britannian-survivors account:robert'], { shards: 4 });
    assert.equal(rows['notes about'], 'Bob');
    assert.deepEqual(rows['quests giver:Bob'], { name: 'Bob' });
    assert.equal(rows['factions banned:bobby'], 1);
    for (const gone of ['factions banned:bob', 'young account:Bob', 'currencies b|gold|a:bob'])
      assert.equal(rows[gone], undefined, `${gone} is renamed, not copied`);

    const items = Object.fromEntries(
      (
        db.prepare('SELECT serial, data FROM items').all() as { serial: number; data: string }[]
      ).map((row) => [row.serial, JSON.parse(row.data) as unknown]),
    );
    assert.deepEqual(items[1], { props: { account: 'Robert', charges: 2 } });
    assert.deepEqual(items[2], { name: 'Bob', props: { mannequinAccount: 'Robert' } });
    assert.deepEqual(items[3], { props: { account: 'Ann' } });
    assert.deepEqual(items[4], { name: 'Bob' });
    assert.equal(renamed.items, 2);
    assert.equal(renamed.records.length, 22);
    db.close();
  });
});

describe('a change the login service does not answer in time', () => {
  /** A service that takes the request and never answers it. */
  const silentService = async (): Promise<{ server: Server; url: string }> => {
    const server = createServer(() => undefined);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
  };

  test('is said to be not known yet, with where to look, not that nothing changed', async () => {
    const { server, url } = await silentService();
    try {
      const client = new LoginServiceClient(url, 'a-secret-long-enough', {} as ShardSide, {
        requestMs: 200,
      });
      await assert.rejects(client.remove('wren', 'id'), (error: unknown) => {
        assert.ok(error instanceof LoginServiceError);
        assert.equal(error.status, 504);
        assert.match(error.message, /not known yet whether the account wren was deleted/);
        assert.match(error.message, /Accounts page/);
        return true;
      });
      const password = await client.setPassword('wren', 'secret', 'id');
      assert.ok('problem' in password);
      assert.match(password.problem, /not known yet whether the password of wren was changed/);
      await assert.rejects(
        client.update('wren', { banned: true }, 'id'),
        /not known yet whether the change to wren was made/,
      );
    } finally {
      server.closeAllConnections();
      server.close();
    }
  });

  test('a service that cannot be reached at all changed nothing, and is said so', async () => {
    const { server, url } = await silentService();
    server.close();
    const client = new LoginServiceClient(url, 'a-secret-long-enough', {} as ShardSide, {
      requestMs: 2000,
    });
    await assert.rejects(
      client.remove('wren', 'id'),
      (error: unknown) =>
        error instanceof LoginServiceError && error.status === 503 && error.message === UNREACHABLE,
    );
    assert.deepEqual(await client.setPassword('wren', 'secret', 'id'), { problem: UNREACHABLE });
  });
});
