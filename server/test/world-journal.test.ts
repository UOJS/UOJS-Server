import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { defaultConfig } from '../src/config.ts';
import { createLogger } from '../src/log.ts';
import { UoServer } from '../src/server.ts';
import { askRestore, backupsDir, listBackups, restoreIfAsked } from '../src/storage/backups.ts';
import { Journal, baseFor, reach } from '../src/storage/journal.ts';
import { lookBack, readAt } from '../src/storage/look-back.ts';
import { SCHEMA_VERSION, SqliteStore } from '../src/storage/sqlite-store.ts';
import { Layer, type ItemData } from '../src/world/item.ts';
import type { CharacterRecord } from '../src/world/mobile.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * The change journal: what each save wrote is kept a minute at a time, so the world can be started
 * from any minute (a backup made before it, carried forward), and staff can look back at what a
 * character had then. Going back leaves the world it left behind out of every later reckoning.
 */

const quiet = createLogger('silent');
/** What the houses system writes on what it keeps, which the core does not name. */
type HouseKept = ItemData & { secure?: string; lockedDown?: number };
const MINUTE = 60_000;
const GOLD = 0x0eed;

function character(world: World, name: string): CharacterRecord {
  const record = {
    serial: world.nextMobileSerial++,
    name,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x: 10,
    y: 10,
    z: 0,
    direction: 0,
    str: 50,
    dex: 50,
    int: 10,
  } as CharacterRecord;
  world.addCharacter(record);
  return record;
}

/** A world with Pat and Pat's pack, its store journalled. */
async function shard() {
  const dir = await mkdtemp(join(tmpdir(), 'uojs-journal-'));
  const path = join(dir, 'world.db');
  const store = SqliteStore.open(path);
  const journal = Journal.open(dir);
  store.startJournal(journal);
  const world = new World(TEST_MAPS);
  const pat = character(world, 'Pat');
  const pack = world.items.create(0x0e75, {
    kind: 'equipped',
    parent: pat.serial,
    layer: Layer.backpack,
  });
  let clock = Date.parse('2026-12-04T12:00:00Z');
  /** A minute of play: saved, and the journal's batch closed at its end. */
  const minute = (): number => {
    store.flush(world);
    clock += MINUTE;
    store.closeBatch(clock);
    return clock;
  };
  /** The gold in Pat's pack, as a world loaded from disk has it. */
  const goldOnDisk = (): number[] => {
    const again = SqliteStore.open(path);
    const loaded = new World(TEST_MAPS);
    again.load(loaded);
    again.close();
    return loaded.items
      .childrenOf(pack.serial)
      .filter((one) => one.itemId === GOLD)
      .map((one) => one.amount)
      .sort((a, b) => a - b);
  };
  const close = async (): Promise<void> => {
    try {
      journal.close();
    } catch {
      // Closed already.
    }
    try {
      store.close();
    } catch {
      // Closed already.
    }
    await rm(dir, { recursive: true, force: true });
  };
  return { dir, path, store, journal, world, pat, pack, minute, goldOnDisk, close };
}

const into = (pack: { serial: number }) => ({
  kind: 'container' as const,
  parent: pack.serial,
  x: 50,
  y: 50,
});

describe('the change journal', () => {
  test('a minute at a time, each batch the rows as they ended it', async () => {
    const t = await shard();
    try {
      const coins = t.world.items.create(GOLD, into(t.pack), 100);
      t.minute();
      t.world.items.setAmount(coins, 150);
      t.store.flush(t.world);
      t.world.items.setAmount(coins, 175);
      t.minute();
      // A minute with nothing changed is no batch.
      t.minute();
      const batches = t.journal.batches();
      assert.equal(batches.length, 2);
      const second = t.journal.rows(batches[1]!.seq).find((row) => row.t === 'items');
      assert.equal(second?.r?.['amount'], 175, 'as it ended the minute, once');
      assert.equal(t.store.openBatch, batches[1]!.seq + 1);
    } finally {
      await t.close();
    }
  });

  test('the world is started from a minute: a backup before it, carried forward', async () => {
    const t = await shard();
    try {
      const coins = t.world.items.create(GOLD, into(t.pack), 100);
      t.minute();
      await t.store.backup(backupsDir(t.dir), 5);
      t.world.items.setAmount(coins, 200);
      const target = t.minute();
      t.world.items.create(GOLD, into(t.pack), 5);
      t.world.items.setAmount(coins, 1);
      t.minute();
      const moment = t.journal.momentAt(target)!;
      const base = baseFor(t.journal, backupsDir(t.dir), moment.seq, SCHEMA_VERSION);
      assert.ok(typeof base !== 'string', String(base));
      // The backup was made with nothing waiting, so it serves the minute before it as well.
      assert.deepEqual(reach(t.journal, backupsDir(t.dir), SCHEMA_VERSION)?.moments, 3);
      askRestore(t.dir, base.name, 'the test', {
        seq: moment.seq,
        at: new Date(moment.at).toISOString(),
      });
      t.store.close();
      t.journal.close();

      const done = await restoreIfAsked(t.dir, quiet, SCHEMA_VERSION);
      assert.equal(done?.moment, new Date(target).toISOString());
      assert.match(done?.kept ?? '', /^kept-before-rewind-/);
      assert.deepEqual(t.goldOnDisk(), [200], 'as it was at that minute');
      assert.equal(existsSync(`${t.path}.restoring`), false);

      // What came after is of the world left behind: gone from the journal, and so is the backup kept of it.
      const journal = Journal.open(t.dir);
      try {
        assert.equal(journal.has(moment.seq + 1), false);
        const kept = listBackups(t.dir).find((one) => one.name.startsWith('kept-before-rewind'));
        assert.ok(kept);
        const store = SqliteStore.open(t.path);
        store.startJournal(journal);
        assert.ok(store.openBatch! > moment.seq + 1, 'numbering carries on above the world left');
        store.close();
      } finally {
        journal.close();
      }
    } finally {
      await t.close();
    }
  });

  test('a backup of the world left behind is never carried forward', async () => {
    const t = await shard();
    try {
      const coins = t.world.items.create(GOLD, into(t.pack), 100);
      t.minute();
      await t.store.backup(backupsDir(t.dir), 5);
      t.world.items.setAmount(coins, 200);
      const target = t.minute();
      t.world.items.setAmount(coins, 300);
      t.minute();
      // A backup in the minutes to be left behind.
      await t.store.backup(backupsDir(t.dir), 5);
      t.world.items.setAmount(coins, 400);
      t.minute();
      const moment = t.journal.momentAt(target)!;
      const base = baseFor(t.journal, backupsDir(t.dir), moment.seq, SCHEMA_VERSION);
      assert.ok(typeof base !== 'string');
      askRestore(t.dir, base.name, 'the test', {
        seq: moment.seq,
        at: new Date(moment.at).toISOString(),
      });
      t.store.close();
      t.journal.close();
      await restoreIfAsked(t.dir, quiet, SCHEMA_VERSION);

      // Play on from there, and go to a minute of the new course.
      const store = SqliteStore.open(t.path);
      const journal = Journal.open(t.dir);
      store.startJournal(journal);
      const world = new World(TEST_MAPS);
      store.load(world);
      const again = world.items.childrenOf(t.pack.serial).find((one) => one.itemId === GOLD)!;
      world.items.setAmount(again, 250);
      store.flush(world);
      store.closeBatch(target + 10 * MINUTE);
      const later = journal.momentAt(target + 10 * MINUTE)!;
      const from = baseFor(journal, backupsDir(t.dir), later.seq, SCHEMA_VERSION);
      assert.ok(typeof from !== 'string', String(from));
      assert.equal(from.name, base.name, 'the backup from the course kept, not the one left');
      askRestore(t.dir, from.name, 'the test', {
        seq: later.seq,
        at: new Date(later.at).toISOString(),
      });
      store.close();
      journal.close();
      await restoreIfAsked(t.dir, quiet, SCHEMA_VERSION);
      assert.deepEqual(t.goldOnDisk(), [250]);
    } finally {
      await t.close();
    }
  });

  test('staff look back at what a character had, nothing in the world touched', async () => {
    const t = await shard();
    try {
      const coins = t.world.items.create(GOLD, into(t.pack), 100);
      const bag = t.world.items.create(0x0e76, into(t.pack));
      const gem = t.world.items.create(0x0f13, {
        kind: 'container',
        parent: bag.serial,
        x: 1,
        y: 2,
      });
      t.minute();
      await t.store.backup(backupsDir(t.dir), 5);
      t.world.items.setAmount(coins, 300);
      const target = t.minute();
      // Then lost: the gem gone, the gold spent.
      t.world.items.delete(gem);
      t.world.items.setAmount(coins, 3);
      t.minute();
      const moment = t.journal.momentAt(target)!;
      const looked = readAt(t.dir, backupsDir(t.dir), t.pat.serial, moment.seq, SCHEMA_VERSION);
      assert.ok(typeof looked !== 'string', String(looked));
      assert.equal(looked.character.name, 'Pat');
      const pack = looked.items.find((one) => one.serial === t.pack.serial)!;
      assert.equal(pack.layer, Layer.backpack);
      assert.equal(pack.contents.find((one) => one.serial === coins.serial)?.amount, 300);
      const inBag = pack.contents.find((one) => one.serial === bag.serial)!.contents;
      assert.deepEqual(
        inBag.map((one) => [one.serial, one.x, one.y]),
        [[gem.serial, 1, 2]],
      );
      // The same, off the game's thread.
      const off = await lookBack(
        t.dir,
        backupsDir(t.dir),
        t.pat.serial,
        moment.seq,
        SCHEMA_VERSION,
      );
      assert.deepEqual(off, looked);
      assert.match(
        String(readAt(t.dir, backupsDir(t.dir), 999, moment.seq, SCHEMA_VERSION)),
        /did not exist/,
      );
    } finally {
      await t.close();
    }
  });

  test('looking back shows their bank, and what was kept in the houses they owned', async () => {
    const t = await shard();
    try {
      const bank = t.world.items.create(0x09ab, {
        kind: 'equipped',
        parent: t.pat.serial,
        layer: Layer.bank,
      });
      const banked = t.world.items.create(GOLD, into(bank), 5000);
      const house = {
        serial: 0x40000100,
        multiId: 0x64,
        owner: t.pat.serial,
        name: "Pat's tower",
        map: 0,
        x: 20,
        y: 20,
        z: 0,
        fittings: [],
      };
      t.world.addHouse(house);
      const chest = t.world.items.create(0x0e43, { kind: 'world', map: 0, x: 21, y: 21, z: 7 });
      t.world.items.setData(chest, { secure: 'owner' } as HouseKept);
      const lamp = t.world.items.create(0x0a22, { kind: 'world', map: 0, x: 22, y: 21, z: 7 });
      t.world.items.setData(lamp, { lockedDown: t.pat.serial } as HouseKept);
      const ring = t.world.items.create(0x108a, {
        kind: 'container',
        parent: chest.serial,
        x: 3,
        y: 4,
      });
      t.world.setScriptData('houses', `house:${house.serial}`, {
        lockdowns: { [lamp.serial]: t.pat.serial },
        secures: { [chest.serial]: { level: 'owner' } },
      });
      t.minute();
      await t.store.backup(backupsDir(t.dir), 5);
      // A quiet minute: nothing changed since the backup, which serves the minute before it too.
      const target = t.minute();
      // Then the house fell, and all in it with it.
      t.world.deleteHouse(house.serial);
      t.world.setScriptData('houses', `house:${house.serial}`, undefined);
      t.world.items.delete(chest);
      t.world.items.delete(lamp);
      t.minute();
      const moment = t.journal.momentAt(target)!;
      const looked = readAt(t.dir, backupsDir(t.dir), t.pat.serial, moment.seq, SCHEMA_VERSION);
      assert.ok(typeof looked !== 'string', String(looked));
      assert.equal(looked.bank?.serial, bank.serial);
      assert.deepEqual(
        looked.bank?.contents.map((one) => [one.serial, one.amount]),
        [[banked.serial, 5000]],
      );
      assert.ok(
        !looked.items.some((one) => one.serial === bank.serial),
        'the bank is its own part',
      );
      assert.equal(looked.houses.length, 1);
      const [kept] = looked.houses;
      assert.equal(kept!.name, "Pat's tower");
      assert.deepEqual(
        kept!.items.map((one) => one.serial),
        [chest.serial, lamp.serial].sort((a, b) => a - b),
      );
      const inChest = kept!.items.find((one) => one.serial === chest.serial)!.contents;
      assert.deepEqual(
        inChest.map((one) => one.serial),
        [ring.serial],
      );
    } finally {
      await t.close();
    }
  });

  test('older batches go after the hours kept; older backups are thinned, not all removed', async () => {
    const t = await shard();
    try {
      t.world.items.create(GOLD, into(t.pack), 100);
      t.minute();
      assert.equal(t.journal.prune(Date.now() + MINUTE), 1);
      assert.equal(t.journal.batches().length, 0);

      // Hourly backups over a day: with one to keep and a journal of twelve hours, one in each six
      // hours within the twelve stays as well; older ones go.
      const dir = backupsDir(t.dir);
      mkdirSync(dir, { recursive: true });
      const HOUR = 3_600_000;
      for (let hours = 1; hours <= 24; hours++) {
        // Named as the server names them, so that the newer sorts later.
        const name = `world-old-${String(100 - hours)}.db`;
        writeFileSync(join(dir, name), '');
        const when = new Date(Date.now() - hours * HOUR + 60_000);
        utimesSync(join(dir, name), when, when);
      }
      await t.store.backup(dir, 1, 12 * HOUR);
      const left = readdirSync(dir)
        .filter((name) => name.startsWith('world-old-'))
        .sort();
      assert.deepEqual(left, ['world-old-93.db', 'world-old-99.db'], 'an hour old, and seven');
    } finally {
      await t.close();
    }
  });
});

describe('the journal through the API', () => {
  test('staff look back, make anew what was lost (not what is still there), and ask for a minute', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-journal-api-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    try {
      const { world } = server.ctx;
      const api = server.actions as unknown as {
        reads: Record<string, (by: string, q: URLSearchParams) => unknown>;
        actions: Record<string, { run(body: Record<string, unknown>, by: string): unknown }>;
      };
      const read = async (path: string, query: Record<string, string>) =>
        (await api.reads[path]!('boss', new URLSearchParams(query))) as Record<string, unknown>;
      const run = async (path: string, body: Record<string, unknown>) =>
        (await api.actions[path]!.run(body, 'boss')) as unknown;
      const tick = () => new Promise((resolve) => setTimeout(resolve, 5));
      const pat = character(world, 'Pat');
      const pack = world.items.create(0x0e75, {
        kind: 'equipped',
        parent: pat.serial,
        layer: Layer.backpack,
      });
      const coins = world.items.create(GOLD, into(pack), 100);
      const gem = world.items.create(0x0f13, into(pack));
      // A lamp locked down in Pat's house.
      world.addHouse({
        serial: 0x40000100,
        multiId: 0x64,
        owner: pat.serial,
        name: "Pat's tower",
        map: 0,
        x: 20,
        y: 20,
        z: 0,
        fittings: [],
      });
      const lamp = world.items.create(0x0a22, { kind: 'world', map: 0, x: 21, y: 21, z: 7 });
      world.items.setData(lamp, { lockedDown: pat.serial } as HouseKept);
      world.setScriptData('houses', 'house:1073742080', {
        lockdowns: { [lamp.serial]: pat.serial },
      });
      await server.ctx.save();
      await server.ctx.closeBatch!();
      await run('/api/backup', {});
      await tick();
      world.items.setAmount(coins, 300);
      await server.ctx.save();
      await server.ctx.closeBatch!();
      await tick();
      const then = new Date().toISOString();
      await tick();
      world.items.delete(gem);
      world.items.delete(lamp);
      world.items.setAmount(coins, 3);
      await server.ctx.save();

      const looked = await read('/api/characters/look-back', {
        serial: String(pat.serial),
        at: then,
      });
      const items = looked['items'] as {
        serial: number;
        now: string | null;
        contents: { serial: number; amount: number; now: string | null }[];
      }[];
      const inPack = items.find((one) => one.serial === pack.serial)!.contents;
      assert.equal(inPack.find((one) => one.serial === coins.serial)?.amount, 300);
      assert.equal(inPack.find((one) => one.serial === coins.serial)?.now, 'with Pat');
      assert.equal(inPack.find((one) => one.serial === gem.serial)?.now, null, 'gone since');

      await assert.rejects(
        async () =>
          run('/api/characters/recreate', { serial: pat.serial, at: then, items: [coins.serial] }),
        /still in the world, with Pat: move it back instead/,
      );
      const answer = (await run('/api/characters/recreate', {
        serial: pat.serial,
        at: then,
        items: [gem.serial],
      })) as { data: { items: { from: number; serial: number }[] } };
      const made = answer.data.items[0]!;
      assert.equal(made.from, gem.serial);
      assert.notEqual(made.serial, gem.serial, 'a new serial');
      assert.equal(world.items.get(made.serial)?.place.kind, 'container');
      assert.ok(world.events.since(0).some((event) => event.type === 'items.recreated'));

      // What was in a house is found there, and comes back no longer locked down.
      const houses = looked['houses'] as { name: string; items: { serial: number }[] }[];
      assert.deepEqual(
        houses.map((one) => [one.name, one.items.map((item) => item.serial)]),
        [["Pat's tower", [lamp.serial]]],
      );
      const fromHouse = (await run('/api/characters/recreate', {
        serial: pat.serial,
        at: then,
        items: [lamp.serial],
        bank: true,
      })) as { data: { items: { serial: number }[] } };
      const again = world.items.get(fromHouse.data.items[0]!.serial)!;
      assert.equal((again.data as HouseKept | undefined)?.lockedDown, undefined);
      const root = world.items.rootOf(again);
      assert.ok(root?.kind === 'mobile' && root.serial === pat.serial, 'in their bank');

      const backups = await read('/api/backups', {});
      assert.ok((backups['journal'] as { reach: unknown }).reach);
      assert.match(String(await run('/api/backups/restore', { at: then })), /started as it was at/);
      const asked = (await read('/api/backups', {}))['restoreAtStart'] as {
        moment?: { at: string };
      };
      assert.ok(asked.moment);
    } finally {
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });
});
