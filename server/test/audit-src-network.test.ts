import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import type { Socket } from 'node:net';
import { UoClient } from '@uojs/client';
import { AccountStore, type AccountRecord } from '../src/accounts/account-store.ts';
import { AccountSecurity, type FirewallEntry } from '../src/accounts/security.ts';
import { Connection, type ServerContext } from '../src/network/connection.ts';
import { askRestore, backupsDir, restoreIfAsked } from '../src/storage/backups.ts';
import { SCHEMA_VERSION, SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { startTestServer, type TestServer } from './support/client.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const quiet = {
  info() {},
  debug() {},
  warn() {},
  error() {},
  recent: () => [],
  setLevel() {},
  onProblem() {},
};

describe('the world database', () => {
  const folders: string[] = [];
  const folder = async (): Promise<string> => {
    const made = await mkdtemp(join(tmpdir(), 'uojs-audit-'));
    folders.push(made);
    return made;
  };
  /** The serials of the items a world read from a database holds. */
  const saved = (path: string): number[] => {
    const store = SqliteStore.open(path);
    const world = new World(TEST_MAPS);
    store.load(world);
    store.close();
    return [...world.items.all()].map((item) => item.serial).sort((a, b) => a - b);
  };

  after(async () => {
    for (const one of folders) await rm(one, { recursive: true, force: true });
  });

  test('an item that goes into something that is not saved and comes out again before a save keeps its row', async () => {
    const path = join(await folder(), 'world.db');
    const store = SqliteStore.open(path);
    const world = new World(TEST_MAPS);
    const ground = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
    const gem = world.items.create(0x0f10, ground);
    const crate = world.items.create(0x0e3d, ground, 1, 0, true);
    store.flush(world);
    assert.deepEqual(saved(path), [gem.serial]);

    // Into the crate, which is not saved, and out of it, all between two saves.
    world.items.move(gem, { kind: 'container', parent: crate.serial, x: 1, y: 1 });
    assert.equal(gem.transient, true);
    world.items.move(gem, ground);
    assert.equal(gem.transient, undefined);
    store.flush(world);
    store.close();
    assert.deepEqual(saved(path), [gem.serial]);
  });

  test('an item changed and then deleted before a save is not put back', async () => {
    const path = join(await folder(), 'world.db');
    const store = SqliteStore.open(path);
    const world = new World(TEST_MAPS);
    const ground = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
    const kept = world.items.create(0x0f10, ground);
    const gone = world.items.create(0x0f11, ground);
    store.flush(world);
    world.items.delete(gone);
    // Marked as changed after it was deleted, as code that still holds it may.
    world.changes.item(gone);
    store.flush(world);
    store.close();
    assert.deepEqual(saved(path), [kept.serial]);
  });

  test('a record that cannot be written is passed over, told once and tried again, and everything else is saved', async () => {
    const path = join(await folder(), 'world.db');
    const store = SqliteStore.open(path);
    const world = new World(TEST_MAPS);
    const ground = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
    const good = world.items.create(0x0f10, ground);
    const bad = world.items.create(0x0eed, ground);
    // Half a coin: not a whole number, which the table will not take.
    world.items.setAmount(bad, 12.5);
    assert.equal(store.flush(world) > 0, true);
    assert.equal(store.problems.length, 1);
    assert.match(store.problems[0] ?? '', new RegExp(`^item ${bad.serial} could not be saved`));
    // It is kept to be tried again, and listed as unsaved; the next save tries it and does not tell it again.
    assert.deepEqual([...world.changes.items], [bad]);
    assert.deepEqual([...store.unsaved.keys()], [`item ${bad.serial}`]);
    const since = store.unsaved.get(`item ${bad.serial}`)?.since;
    store.flush(world);
    assert.deepEqual(store.problems, []);
    assert.equal(store.unsaved.get(`item ${bad.serial}`)?.since, since);
    // Made whole, it is saved as anything else is, and is no longer unsaved.
    world.items.setAmount(bad, 12);
    store.flush(world);
    assert.deepEqual(store.problems, []);
    assert.equal(store.unsaved.size, 0);
    assert.equal(world.changes.size, 0);
    store.close();
    assert.deepEqual(saved(path), [good.serial, bad.serial]);
  });

  test('a backup is not named as one until it is whole, and the one just made is never pruned', async () => {
    const dir = await folder();
    const store = SqliteStore.open(join(dir, 'world.db'));
    const world = new World(TEST_MAPS);
    world.items.create(0x0f10, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
    store.flush(world);
    const backups = join(dir, 'backups');
    const made = await store.backup(backups, 0);
    store.close();
    assert.equal(existsSync(made), true);
    assert.deepEqual(
      (await readdir(backups)).filter((name) => name.endsWith('.partial')),
      [],
    );
    assert.equal(saved(made).length, 1);
  });

  test('a restore puts the backup in the place of the world in one step, leaving nothing half copied', async () => {
    const dir = await folder();
    const path = join(dir, 'world.db');
    let store = SqliteStore.open(path);
    let world = new World(TEST_MAPS);
    const first = world.items.create(0x0f10, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
    store.flush(world);
    const made = await store.backup(backupsDir(dir), 5);
    world.items.create(0x0f11, { kind: 'world', map: 0, x: 11, y: 10, z: 0 });
    store.flush(world);
    store.close();
    assert.equal(saved(path).length, 2);

    askRestore(dir, made.slice(backupsDir(dir).length + 1), 'the test');
    const done = await restoreIfAsked(dir, quiet, SCHEMA_VERSION);
    assert.equal(done?.restored, made.slice(backupsDir(dir).length + 1));
    assert.deepEqual(saved(path), [first.serial]);
    assert.equal(existsSync(`${path}.restoring`), false);
    // The world as it was is kept, with both.
    assert.equal(saved(join(backupsDir(dir), done?.kept ?? '')).length, 2);
    store = SqliteStore.open(path);
    world = new World(TEST_MAPS);
    store.load(world);
    store.close();
  });
});

describe('accounts', () => {
  test('two first logins racing for one new name: only the one whose password made it gets in', async () => {
    const accounts = new AccountStore([], () => undefined);
    const [one, two] = await Promise.all([
      accounts.authenticate('newcomer', 'first-password', true),
      accounts.authenticate('newcomer', 'other-password', true),
    ]);
    assert.equal(accounts.size, 1);
    assert.deepEqual([one.ok, two.ok].sort(), [false, true]);
    // The password that made it is the one it has.
    const winner = one.ok ? 'first-password' : 'other-password';
    const loser = one.ok ? 'other-password' : 'first-password';
    assert.equal((await accounts.authenticate('newcomer', winner, false)).ok, true);
    assert.equal((await accounts.authenticate('newcomer', loser, false)).ok, false);
  });

  test('an account keeps the address it was made from, however many it logs in from after', () => {
    let firewall: readonly FirewallEntry[] = [];
    const security = new AccountSecurity(
      { entries: () => firewall, set: (entries) => void (firewall = entries) },
      () => ({
        accountsPerAddress: 1,
        connectionsPerAddress: 0,
        throttleFailedLogins: true,
        addressLimitExempt: [],
      }),
    );
    const account: AccountRecord = {
      username: 'roamer',
      salt: '',
      hash: '',
      banned: false,
      created: new Date().toISOString(),
      characters: [],
    };
    for (let i = 0; i < 120; i++) security.logAccess(account, `10.0.${i >> 8}.${i & 0xff}`);
    assert.equal(account.loginAddresses?.length, 50);
    assert.equal(account.loginAddresses?.[0], '10.0.0.0');
    assert.equal(account.loginAddresses?.[49], '10.0.0.119');
    // So it still counts for the address that made it.
    assert.equal(security.mayCreateAccount('10.0.0.0', [account]), false);
  });
});

describe('a connection that is not read', () => {
  test('is let go once too much waits for it, and the others are still written', async () => {
    const turn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const fake = (
      writableLength: number,
      write: (bytes: Buffer) => void,
    ): { socket: Socket; ended: string[] } => {
      const ended: string[] = [];
      const socket = {
        remoteAddress: '127.0.0.1',
        destroyed: false,
        writableLength,
        setNoDelay: () => undefined,
        setTimeout: () => undefined,
        on: () => undefined,
        write,
        end: () => void ended.push('end'),
        destroy() {
          ended.push('destroy');
          this.destroyed = true;
        },
      };
      return { socket: socket as unknown as Socket, ended };
    };
    const ctx = { log: quiet } as unknown as ServerContext;
    const closed: Connection[] = [];
    const written: number[][] = [];
    const stuck = fake(0x300000, () => assert.fail('nothing more is written to it'));
    const broken = fake(0, () => {
      throw new Error('the socket would not take it');
    });
    const well = fake(0, (bytes) => void written.push([...bytes]));
    const first = new Connection(stuck.socket, ctx, (conn) => void closed.push(conn));
    const second = new Connection(broken.socket, ctx, (conn) => void closed.push(conn));
    const third = new Connection(well.socket, ctx, (conn) => void closed.push(conn));
    first.send(Buffer.from([1]));
    second.send(Buffer.from([2]));
    third.send(Buffer.from([3]));
    await turn();
    assert.deepEqual(closed, [first, second]);
    assert.deepEqual([stuck.ended, broken.ended, well.ended], [['destroy'], ['destroy'], []]);
    assert.deepEqual(written, [[3]]);
    // And it goes on being written, turn after turn.
    third.send(Buffer.from([4]));
    await turn();
    assert.deepEqual(written, [[3], [4]]);
  });
});

/** What a client may ask for, played by the headless client on the test map. */
describe('what a client may ask for', () => {
  let ts: TestServer;
  let uoDataDir: string;
  const clients: UoClient[] = [];
  const MAGERY = 25;

  const login = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: ts.port });
    clients.push(client);
    await client.login(account, 'secret');
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    ts = await startTestServer({ uoDataDir, maps: TEST_MAPS, startCities: TEST_CITIES });
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await ts.stop();
    await rm(uoDataDir, { recursive: true, force: true });
  });

  test('a starting skill chosen twice gives no skill, and stats past what creation offers are not given', async () => {
    const greedy = await login('greedy');
    await greedy.createCharacter({
      name: 'Greedy',
      str: 60,
      dex: 60,
      int: 60,
      skills: [
        [MAGERY, 50],
        [MAGERY, 50],
      ],
      skinHue: 0x8001,
    });
    const mobile = ts.server.ctx.world.mobiles.get(greedy.player?.serial ?? 0);
    assert.ok(mobile);
    // A choice with a skill named twice is no choice at all: the character starts with no skill.
    assert.equal(mobile.skills[MAGERY] ?? 0, 0);
    assert.deepEqual([mobile.str, mobile.dex, mobile.int], [10, 10, 10]);
    // A skin that is no human's is the first of theirs.
    assert.equal(mobile.hue, 0x83ea);
  });

  test("a player's words are never shown as the game's own, whatever kind the packet says", async () => {
    const speaker = await login('speaker');
    await speaker.createCharacter({ name: 'Speaker' });
    const listener = await login('listener');
    await listener.createCharacter({ name: 'Listener' });
    // 1 is a system message and 6 a label; 2 an emote and 9 a yell, which a client does make.
    speaker.say('the server is going down', 1);
    speaker.say('a name over my head', 6);
    speaker.say('*waves*', 2);
    speaker.say('HELP', 9);
    await speaker.ping();
    await listener.ping();
    const kinds = new Map(
      listener.heard
        .filter((line) => line.serial === speaker.player?.serial)
        .map((line) => [line.text, line.type]),
    );
    assert.equal(kinds.get('the server is going down'), 0);
    assert.equal(kinds.get('a name over my head'), 0);
    assert.equal(kinds.get('*waves*'), 2);
    assert.equal(kinds.get('HELP'), 9);
  });

  test('something far away is not named for the asking, and something near is', async () => {
    const looker = await login('looker');
    await looker.createCharacter({ name: 'Looker' });
    const { world } = ts.server.ctx;
    const here = world.mobiles.get(looker.player?.serial ?? 0);
    assert.ok(here);
    const near = world.items.create(0x0f52, {
      kind: 'world',
      map: here.map,
      x: here.x + 1,
      y: here.y,
      z: here.z,
    });
    const far = world.items.create(0x0f52, {
      kind: 'world',
      map: here.map,
      x: here.x + 60,
      y: here.y,
      z: here.z,
    });
    world.items.setData(far, { name: 'a secret thing' });
    assert.notEqual(await looker.look(near.serial), undefined);
    assert.equal(await looker.look(far.serial), undefined);
  });
});
