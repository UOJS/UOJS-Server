import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { Layer } from '../src/world/item.ts';
import type { CharacterRecord } from '../src/world/mobile.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * What a save keeps whole across a restart: spawner numbers are never given out twice, time played
 * is not lost to a crash, a row damaged outside the server is left out without stopping the shard
 * (and without sweeping away what belongs to it), and what a character who no longer exists wore
 * is cleared.
 */

const folder = () => mkdtemp(join(tmpdir(), 'uojs-integrity-'));
const ground = { kind: 'world', map: 0, x: 10, y: 10, z: 0 } as const;
/** A character in the world, as made at character creation. */
const character = (world: World, name: string, x: number): CharacterRecord => {
  const record = {
    serial: world.nextMobileSerial++,
    name,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y: 10,
    z: 0,
    direction: 0,
    str: 50,
    dex: 50,
    int: 10,
  } as CharacterRecord;
  world.addCharacter(record);
  return record;
};
const spawner = { kind: 'orc', count: 1, map: 0, x: 10, y: 10, z: 0, range: 4, respawnSeconds: 60 };

describe('a save kept whole', () => {
  test('a spawner number is not given out again after a restart', async () => {
    const dir = await folder();
    try {
      const path = join(dir, 'world.db');
      let store = SqliteStore.open(path);
      let world = new World(TEST_MAPS);
      world.addSpawner(spawner);
      const last = world.addSpawner(spawner);
      store.flush(world);
      // The newest goes, as staff deleting it from the panel would; a system may still hold its number.
      world.deleteSpawner(last.id);
      store.flush(world);
      store.close();

      store = SqliteStore.open(path);
      world = new World(TEST_MAPS);
      store.load(world);
      assert.ok(world.addSpawner(spawner).id > last.id);
      store.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('a row that cannot be read is left out and kept, and the rest loads', async () => {
    const dir = await folder();
    try {
      const path = join(dir, 'world.db');
      let store = SqliteStore.open(path);
      let world = new World(TEST_MAPS);
      const pat = character(world, 'Pat', 10);
      const sam = character(world, 'Sam', 12);
      const patsShirt = world.items.create(0x1517, {
        kind: 'equipped',
        parent: pat.serial,
        layer: Layer.shirt,
      });
      const samsShirt = world.items.create(0x1517, {
        kind: 'equipped',
        parent: sam.serial,
        layer: Layer.shirt,
      });
      const bag = world.items.create(0x0e76, ground);
      world.items.setData(bag, { name: 'a bag of holding' });
      const inBag = world.items.create(
        0x0eed,
        { kind: 'container', parent: bag.serial, x: 40, y: 40 },
        5,
      );
      const loose = world.items.create(0x0eed, ground, 7);
      store.flush(world);
      store.close();

      // Damaged outside the server: Pat's record, the bag's properties, and a system's note.
      const db = new DatabaseSync(path);
      db.prepare("UPDATE characters SET data = '{broken' WHERE serial = ?").run(pat.serial);
      db.prepare("UPDATE items SET data = '{broken' WHERE serial = ?").run(bag.serial);
      db.prepare(
        "INSERT INTO script_data (system, key, value) VALUES ('fishing', 'record', '{broken')",
      ).run();
      db.close();

      store = SqliteStore.open(path);
      world = new World(TEST_MAPS);
      store.load(world);
      // The rest loads; what was damaged, and what belongs to it, is out of the world but not swept.
      assert.ok(world.characters.has(sam.serial));
      assert.equal(world.characters.has(pat.serial), false);
      assert.ok(world.items.get(samsShirt.serial));
      assert.ok(world.items.get(loose.serial));
      for (const gone of [patsShirt, bag, inBag])
        assert.equal(world.items.get(gone.serial), undefined);
      assert.deepEqual(
        [...store.unsaved.keys()].sort(),
        [
          `character ${pat.serial} (Pat)`,
          `item ${bag.serial}`,
          'what the fishing system keeps as record',
        ].sort(),
      );
      assert.match(
        store.unsaved.get(`item ${bag.serial}`)!.message,
        /could not be read when the shard started/,
      );
      // Saving leaves their rows as they were, and keeps them listed.
      world.items.setAmount(world.items.get(loose.serial)!, 8);
      store.flush(world);
      assert.equal(store.unsaved.size, 3);
      store.close();
      const after = new DatabaseSync(path);
      const count = (sql: string, ...args: number[]) =>
        (after.prepare(sql).get(...args) as { n: number }).n;
      assert.equal(
        count(
          'SELECT COUNT(*) AS n FROM items WHERE serial IN (?, ?, ?)',
          patsShirt.serial,
          bag.serial,
          inBag.serial,
        ),
        3,
      );
      assert.equal(count('SELECT COUNT(*) AS n FROM characters WHERE serial = ?', pat.serial), 1);
      after.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('an account that cannot be read stops the start, saying which', async () => {
    const dir = await folder();
    try {
      const path = join(dir, 'world.db');
      let store = SqliteStore.open(path);
      const world = new World(TEST_MAPS);
      store.flush(world);
      store.close();
      const db = new DatabaseSync(path);
      db.prepare(
        "INSERT INTO accounts (key, username, salt, hash, banned, created, characters) VALUES ('pat', 'pat', '', '', 0, '2026-12-04', '{broken')",
      ).run();
      db.close();
      store = SqliteStore.open(path);
      assert.throws(
        () => store.load(new World(TEST_MAPS)),
        /the account pat in the world database could not be read/,
      );
      store.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('what a character who no longer exists wore is cleared', async () => {
    const dir = await folder();
    try {
      const path = join(dir, 'world.db');
      let store = SqliteStore.open(path);
      let world = new World(TEST_MAPS);
      const pat = character(world, 'Pat', 10);
      const shirt = world.items.create(0x1517, {
        kind: 'equipped',
        parent: pat.serial,
        layer: Layer.shirt,
      });
      store.flush(world);
      store.close();
      // The character's row gone and its shirt's left behind, as a partial import once could.
      const db = new DatabaseSync(path);
      db.prepare('DELETE FROM characters WHERE serial = ?').run(pat.serial);
      db.close();

      store = SqliteStore.open(path);
      world = new World(TEST_MAPS);
      store.load(world);
      assert.equal(world.items.get(shirt.serial), undefined);
      assert.equal(store.swept.items, 1);
      store.flush(world);
      store.close();
      const after = new DatabaseSync(path);
      assert.equal(after.prepare('SELECT COUNT(*) AS n FROM items').get()!['n'], 0);
      after.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('time played is saved as it goes, so a crash does not lose it', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await folder();
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    let player: UoClient | undefined;
    try {
      await server.listen();
      player = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      await player.login('pat', 'secret');
      await player.createCharacter({ name: 'Pat', cityIndex: 1 });
      const mobile = [...server.ctx.world.mobiles.values()].find((m) => m.name === 'Pat');
      assert.ok(mobile);
      // Saved as they came in, so that what is below is the same whether or not the server's own save came first.
      await server.ctx.save();
      const before = mobile.record.playedMs ?? 0;
      // An hour in the world, without waiting one.
      mobile.enteredAt = server.ctx.loop.now() - 3_600_000;
      // Time alone is written once a minute, or with anything else of theirs that changes: here, at once.
      server.ctx.world.changes.character(mobile.serial);
      await server.ctx.save();
      await server.ctx.save();
      const saved = new DatabaseSync(join(dataDir, 'world.db'), { readOnly: true });
      const row = saved
        .prepare('SELECT data FROM characters WHERE serial = ?')
        .get(mobile.serial) as {
        data: string;
      };
      saved.close();
      const played = (JSON.parse(row.data) as { playedMs?: number }).playedMs ?? 0;
      // Counted once, however many saves.
      assert.ok(played - before >= 3_600_000 && played - before < 3_660_000, `${played - before}`);
    } finally {
      player?.disconnect();
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
