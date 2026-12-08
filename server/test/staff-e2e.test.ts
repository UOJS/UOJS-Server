import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SCHEMA_VERSION, SqliteStore } from '../src/storage/sqlite-store.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const RABBIT = 205,
  CHICKEN = 0xd0,
  DAGGER = 0x0f52,
  GOLD = 0x0eed;

/** Staff commands, creatures and spawners, driven by the headless client on the test map. */
describe('staff commands and creatures', () => {
  let uoDataDir: string;
  let dataDir: string;
  let config: Config;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string, cityIndex = 0): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex,
      });
    return client;
  };
  /** Sends a command and waits for the server's replies to it. */
  const command = async (client: UoClient, line: string): Promise<string[]> => {
    const before = client.journal.length;
    client.say(line);
    await client.until(() => client.journal.length > before, `a reply to ${line}`);
    await client.ping();
    return client.journal.slice(before);
  };
  const creatures = (client: UoClient, body: number): number[] =>
    [...client.mobiles.values()].filter((m) => m.body === body).map((m) => m.serial);

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-staff-'));
    config = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      saveIntervalMs: 100,
      staffAccounts: { Boss: 'admin', helper: 'gm' },
    };
    server = await UoServer.create(config);
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a player typing a command is just talking', async () => {
    const player = await join_('pat');
    const listener = await join_('lee');
    player.say('[go 40 40');
    await listener.until(() => listener.heard.some((h) => h.text === '[go 40 40'), 'the speech');
    assert.deepEqual([player.position.x, player.position.y], [10, 10]);
    player.disconnect();
    listener.disconnect();
  });

  test('staff commands answer the one who typed them and nobody else hears', async () => {
    const gm = await join_('helper');
    const listener = await join_('lee');
    // ServUO's words for it.
    assert.deepEqual(await command(gm, '[where'), ['You are at 10 10 0 in Test.']);
    assert.match((await command(gm, '[nonsense'))[0] ?? '', /Unknown command/);
    // Admin-only commands look like they do not exist to a gm.
    assert.match((await command(gm, '[demolish'))[0] ?? '', /Unknown command/);
    assert.ok((await command(gm, '[help')).some((line) => line.startsWith('[go ')));
    await listener.ping();
    assert.equal(listener.heard.length, 0);
    listener.disconnect();
    gm.disconnect();
  });

  test('go moves a staff member, by coordinates or city, and others see them leave and arrive', async () => {
    const gm = await join_('helper');
    const near = await join_('lee');
    const far = await join_('fern', 1);
    const serial = gm.player?.serial ?? 0;
    await near.until(() => near.mobiles.has(serial), 'the gm to be seen');

    gm.say('[go far');
    await gm.until(() => gm.position.x === 50, 'the teleport');
    assert.deepEqual(gm.position, {
      x: 50,
      y: 50,
      z: 0,
      direction: gm.position.direction,
    });
    await near.until(() => !near.mobiles.has(serial), 'the gm to vanish');
    await far.until(() => far.mobiles.has(serial), 'the gm to appear');
    assert.ok(gm.mobiles.has(far.player?.serial ?? 0));
    assert.equal(gm.mobiles.has(near.player?.serial ?? 0), false);

    // Walking works straight away afterwards, and a stair tile is arrived at on top of the stair.
    assert.equal(await gm.walk([2, 2]), 2);
    gm.say('[go 10 12');
    await gm.until(() => gm.position.y === 12, 'the second teleport');
    assert.equal(gm.position.z, 2);
    assert.match((await command(gm, '[go 9999 9999'))[0] ?? '', /off the map/);
    for (const client of [gm, near, far]) client.disconnect();
  });

  test('add makes items, by name or number', async () => {
    const gm = await join_('helper');
    const pack = gm.backpack?.serial ?? 0;
    await gm.openContainer(pack);
    const daggers = gm.contentsOf(pack).filter((i) => i.itemId === DAGGER).length;

    assert.match((await command(gm, '[add dagger'))[0] ?? '', /Made item 3922 /);
    assert.match((await command(gm, '[add 0xeed 500'))[0] ?? '', /x500/);
    assert.equal(gm.contentsOf(pack).filter((i) => i.itemId === DAGGER).length, daggers + 1);
    assert.ok(gm.contentsOf(pack).some((i) => i.itemId === GOLD && i.amount === 500));
    assert.match((await command(gm, '[add nonsense'))[0] ?? '', /Nothing is called "nonsense"/);
    // By the name of a plain thing or a scripted kind, of however many words, with how many after it.
    assert.match((await command(gm, '[add black pearl 20'))[0] ?? '', /^Made black pearl /);
    assert.match((await command(gm, '[add recall rune'))[0] ?? '', /^Made recall rune/);
    gm.disconnect();
  });

  test('spawned creatures appear, move about, show their health, and clear removes them', async () => {
    const gm = await join_('helper');
    gm.say('[go 45 45');
    await gm.until(() => gm.position.x === 45, 'the teleport');
    await command(gm, '[spawn rabbit 4');
    await gm.until(() => creatures(gm, RABBIT).length === 4, 'the rabbits');

    const [rabbit = 0] = creatures(gm, RABBIT);
    assert.equal(gm.mobiles.get(rabbit)?.notoriety, 3);
    assert.equal(await gm.look(rabbit), 'a rabbit');
    assert.deepEqual(await gm.health(rabbit), {
      name: 'a rabbit',
      hits: 25,
      hitsMax: 25,
    });

    await gm.until(
      () =>
        creatures(gm, RABBIT).some(
          (s) => gm.mobiles.get(s)?.x !== 45 || gm.mobiles.get(s)?.y !== 45,
        ),
      'a rabbit to move',
      20_000,
    );

    assert.match((await command(gm, '[clear 10'))[0] ?? '', /Removed 4 creatures/);
    assert.equal(creatures(gm, RABBIT).length, 0);
    assert.match(
      (await command(gm, '[spawn dragonfly'))[0] ?? '',
      /There is no creature "dragonfly"/,
    );
    gm.disconnect();
  });

  test('a spawner keeps its creatures alive across clears and restarts, until deleted', async () => {
    let boss = await join_('boss');
    boss.say('[go 30 45');
    await boss.until(() => boss.position.x === 30, 'the teleport');
    assert.match((await command(boss, '[spawner chicken 2 3 1'))[0] ?? '', /Spawner 1: 2 chicken/);
    await boss.until(() => creatures(boss, CHICKEN).length === 2, 'the chickens');

    await command(boss, '[clear 10');
    assert.equal(creatures(boss, CHICKEN).length, 0);
    await boss.until(() => creatures(boss, CHICKEN).length === 2, 'the chickens to respawn');
    assert.match((await command(boss, '[spawners'))[0] ?? '', /^1: 2 chicken at 30, 45/);
    // Changed where it is, and kept so over the restart.
    assert.match(
      (await command(boss, '[setspawner 1 count=999'))[0] ?? '',
      /^Not changed: Type a whole number from 1 to 200/,
    );
    assert.match(
      (await command(boss, '[setspawner 1 count=3'))[0] ?? '',
      /^Spawner 1: 3 chicken within 3 tiles/,
    );
    await boss.until(() => creatures(boss, CHICKEN).length === 3, 'a third chicken');
    boss.disconnect();

    await server.stop();
    server = await UoServer.create(config);
    await server.listen();
    assert.equal(server.ctx.world.spawners.size, 1);
    assert.equal(server.ctx.world.spawners.get(1)?.count, 3);
    boss = await join_('boss');
    await boss.until(() => creatures(boss, CHICKEN).length === 3, 'the chickens after a restart');

    assert.match((await command(boss, '[delspawner 1'))[0] ?? '', /removed/);
    assert.equal(creatures(boss, CHICKEN).length, 0);
    assert.match((await command(boss, '[stats'))[0] ?? '', /0 creatures/);
    boss.disconnect();
    await server.stop();
    server = await UoServer.create(config);
    await server.listen();
    assert.equal(server.ctx.world.spawners.size, 0);
  });
});

describe('world database upgrades', () => {
  test('a version 1 database is upgraded in place, keeping its data and a copy of the original', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-upgrade-'));
    const path = join(dataDir, 'world.db');
    // The version 1 schema exactly as released, with one account and one item in it.
    const db = new DatabaseSync(path);
    db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT;
      CREATE TABLE accounts (key TEXT PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
        banned INTEGER NOT NULL, created TEXT NOT NULL, characters TEXT NOT NULL) STRICT;
      CREATE TABLE characters (serial INTEGER PRIMARY KEY, name TEXT NOT NULL, map INTEGER NOT NULL, x INTEGER NOT NULL,
        y INTEGER NOT NULL, z INTEGER NOT NULL, direction INTEGER NOT NULL, data TEXT NOT NULL) STRICT;
      CREATE TABLE items (serial INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, hue INTEGER NOT NULL, amount INTEGER NOT NULL,
        kind INTEGER NOT NULL, parent INTEGER, x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, extra INTEGER NOT NULL) STRICT;
      CREATE INDEX items_parent ON items(parent) WHERE parent IS NOT NULL;
      INSERT INTO accounts VALUES ('old', 'Old', '00', '00', 0, '2026-11-23T00:00:00.000Z', '[null,null,null,null,null]');
      INSERT INTO items VALUES (1073741825, 3821, 0, 77, 0, NULL, 5, 6, 0, 0);
      PRAGMA user_version = 1;
    `);
    db.close();

    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    assert.equal(server.ctx.accounts.get('old')?.username, 'Old');
    assert.equal(server.ctx.world.items.get(1073741825)?.amount, 77);
    // What it did, for the log: each step applied, and where the copy is.
    const upgrade = server.store.upgrade;
    assert.deepEqual(
      [upgrade?.from, upgrade?.to, upgrade?.copy],
      [1, SCHEMA_VERSION, `${path}.before-v${SCHEMA_VERSION}`],
    );
    assert.equal(upgrade?.steps.length, SCHEMA_VERSION - 1);
    assert.equal(upgrade?.steps[0], '2: spawners');
    server.ctx.world.addSpawner({
      kind: 'rabbit',
      count: 1,
      map: 0,
      x: 5,
      y: 5,
      z: 0,
      range: 2,
      respawnSeconds: 60,
    });
    await server.stop();

    const upgraded = new DatabaseSync(path);
    assert.equal(
      (
        upgraded.prepare('PRAGMA user_version').get() as {
          user_version: number;
        }
      ).user_version,
      SCHEMA_VERSION,
    );
    assert.equal(
      (
        upgraded.prepare('SELECT count(*) n FROM spawners').get() as {
          n: number;
        }
      ).n,
      1,
    );
    upgraded.close();
    assert.ok(existsSync(`${path}.before-v${SCHEMA_VERSION}`), 'no copy of the original was kept');
    // Opened again, it is current: nothing to upgrade or log.
    const again = SqliteStore.open(path);
    assert.deepEqual([again.isNew, again.upgrade], [false, undefined]);
    again.close();
    await rm(dataDir, { recursive: true, force: true });
  });
});
