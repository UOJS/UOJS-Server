import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { describe, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { ChangeLog } from '../src/storage/change-log.ts';
import { Journal } from '../src/storage/journal.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { Profiler } from '../src/profiler.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * The store's own thread (SqliteStore.writeApart): while the server runs, saves, the journal's
 * batches, backups and checkpoints are written there, and the game's thread only gathers what
 * changed. Whatever becomes of the thread, or of the server, what is on disk is the whole world as
 * it stood at one save, and nothing told to be saved is lost.
 */

const waitFor = async (done: () => boolean, ms = 10_000): Promise<boolean> => {
  const until = Date.now() + ms;
  while (!done() && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 20));
  return done();
};

/** A world with many things lying about, each with enough of its own to fill the -wal file well past SQLite's limit. */
function worldWithThings(count: number): World {
  const world = new World(TEST_MAPS);
  for (let i = 0; i < count; i++) {
    const item = world.items.create(0x0eed, {
      kind: 'world',
      map: 0,
      x: 10 + (i % 50),
      y: 10,
      z: 0,
    });
    item.data = { name: `${'x'.repeat(400)}${i}` } as never;
    world.changes.item(item);
  }
  return world;
}

/** Stops and closes a store the test may have closed already, so a failed assertion is the one told. */
const stopQuietly = async (store: SqliteStore): Promise<void> => {
  await store.stopWriting().catch(() => undefined);
  try {
    store.close();
  } catch {
    // Already closed.
  }
};

/**
 * Runs a test with a folder of its own for its database, then stops and closes every store it
 * opened and removes the folder. Should the test fail, that is what is told, even if the folder
 * cannot then be removed; should it pass, a folder that cannot be removed fails it.
 */
const inFolder = async (
  body: (path: string, opened: SqliteStore[]) => Promise<void>,
): Promise<void> => {
  const dir = mkdtempSync(join(tmpdir(), 'uojs-store-'));
  const opened: SqliteStore[] = [];
  let failure: { error: unknown } | undefined;
  try {
    await body(join(dir, 'world.db'), opened);
  } catch (error) {
    failure = { error };
  }
  for (const store of opened) await stopQuietly(store);
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch (error) {
    if (!failure) throw error;
  }
  if (failure) throw failure.error;
};

/** The size of the database file itself: it grows only when a checkpoint copies into it. */
const mainSize = (path: string): number => statSync(path).size;

/** The world as it is on disk, read on a connection of its own. */
const onDisk = (path: string): World => {
  const again = SqliteStore.open(path);
  const loaded = new World(TEST_MAPS);
  again.load(loaded);
  again.close();
  return loaded;
};

/** Ends a store's thread as a fault would. */
const killThread = (store: SqliteStore): Promise<number> =>
  (
    store as unknown as { thread: { worker: { terminate(): Promise<number> } } }
  ).thread.worker.terminate();

describe("the store's own thread", () => {
  test('saves and checkpoints are written there, and the world is whole when opened again', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      const troubles: string[] = [];
      store.writeApart(60_000, (why) => troubles.push(why));
      const before = mainSize(path);
      const world = worldWithThings(12_000);
      assert.equal((await store.saveApart(world)).rows, 12_000);
      assert.equal(world.changes.size, 0);
      // Well past SQLite's own limit, and the save copied none of it into the database.
      assert.equal(mainSize(path), before, 'the save did not checkpoint');

      // Asked, the thread copies all of it.
      assert.equal(store.checkpointNow(), true);
      assert.ok(await waitFor(() => store.checkpoints.runs === 1), 'the thread checkpointed');
      assert.ok(store.checkpoints.walPages > 1000);
      assert.equal(store.checkpoints.copiedPages, store.checkpoints.walPages, 'all of it copied');
      assert.ok(mainSize(path) > before);

      // More saved after, then stopped as a server stops: all of it is there when opened again.
      const more = world.items.create(0x0eed, { kind: 'world', map: 0, x: 5, y: 5, z: 0 });
      world.changes.item(more);
      await store.saveApart(world);
      await store.stopWriting();
      assert.equal(store.checkpointNow(), false, 'the thread is gone');
      assert.deepEqual(troubles, [], 'stopping is not trouble');
      const last = world.items.create(0x0eed, { kind: 'world', map: 0, x: 6, y: 5, z: 0 });
      store.flush(world);
      store.close();
      const loaded = onDisk(path);
      assert.equal(loaded.items.size, world.items.size);
      assert.ok(loaded.items.get(more.serial) && loaded.items.get(last.serial));
    });
  });

  test('what changes while a save is being written is the next save’s, and stands', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      store.writeApart();
      const world = worldWithThings(3_000);
      const [kept, gone] = [...world.items.all()];
      const first = store.saveApart(world);
      assert.throws(() => store.flush(world), /thread of its own/);
      kept!.amount = 7;
      world.changes.item(kept!);
      world.items.delete(gone!);
      // Asked for three times at once, and each is done only with those changes on disk.
      const rest = [store.saveApart(world), store.saveApart(world), store.saveApart(world)];
      await Promise.all(rest);
      await first;
      const loaded = onDisk(path);
      assert.equal(loaded.items.get(kept!.serial)?.amount, 7);
      assert.equal(loaded.items.get(gone!.serial), undefined);
      assert.equal(loaded.items.size, 2_999);
    });
  });

  test('what the database will not take is passed over, told once, and saved when it is mended', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      store.writeApart();
      const world = worldWithThings(3);
      const [half, odd, fine] = [...world.items.all()];
      half!.hue = 1.5;
      odd!.amount = (() => 1) as never;
      await store.saveApart(world);
      assert.deepEqual(
        store.newlyUnsaved
          .splice(0)
          .map(({ what }) => what)
          .sort(),
        [`item ${half!.serial}`, `item ${odd!.serial}`].sort(),
      );
      assert.deepEqual(
        [...onDisk(path).items.all()].map((one) => one.serial),
        [fine!.serial],
      );
      await store.saveApart(world);
      assert.deepEqual(store.newlyUnsaved, [], 'told once');
      assert.equal(store.unsaved.size, 2);
      half!.hue = 1;
      odd!.amount = 1;
      await store.saveApart(world);
      assert.equal(store.unsaved.size, 0);
      assert.equal(onDisk(path).items.size, 3);
    });
  });

  test('a save that fails keeps every change for the next', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      store.writeApart();
      const world = worldWithThings(20);
      await store.saveApart(world);
      const [one, two, three] = [...world.items.all()];
      // Another program holds the database for longer than is waited for it.
      const holder = new DatabaseSync(path);
      holder.exec('BEGIN IMMEDIATE');
      one!.amount = 2;
      world.changes.item(one!);
      world.items.delete(two!);
      const failing = store.saveApart(world);
      three!.amount = 3;
      world.changes.item(three!);
      await assert.rejects(failing, /locked/);
      holder.exec('ROLLBACK');
      holder.close();
      await store.saveApart(world);
      const loaded = onDisk(path);
      assert.equal(loaded.items.get(one!.serial)?.amount, 2);
      assert.equal(loaded.items.get(two!.serial), undefined);
      assert.equal(loaded.items.get(three!.serial)?.amount, 3);
    });
  });

  test("a backup is made, and the journal's minutes closed, while saves go on", async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      const journal = Journal.open(dirname(path));
      store.startJournal(journal);
      store.writeApart();
      const world = worldWithThings(8_000);
      await store.saveApart(world);
      const [one] = [...world.items.all()];
      let copied = false;
      const backup = store.backup(join(dirname(path), 'backups'), 5).then((file) => {
        copied = true;
        return file;
      });
      let saves = 0;
      while (!copied && saves < 5_000) {
        one!.amount = ++saves;
        world.changes.item(one!);
        await store.saveApart(world);
        if (saves === 3) assert.ok((await store.closeBatchApart()) >= 8_000);
      }
      assert.ok(saves > 3 && copied, `a backup done while ${saves} saves were`);
      assert.equal(onDisk(await backup).items.size, 8_000);
      one!.amount = 9_999;
      world.changes.item(one!);
      await store.saveApart(world);
      await store.closeBatchApart();
      const last = journal.batches().at(-1)!;
      const row = journal.rows(last.seq).find(({ t, k }) => t === 'items' && k[0] === one!.serial);
      assert.equal(row?.r?.['amount'], 9_999);
      // And batches past their time go.
      await store.closeBatchApart(Date.now() + 1000);
      assert.equal(journal.batches().length, 0);
      journal.close();
    });
  });

  test("the Performance read says where the last save's time went, and how the checkpoints go", async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      store.writeApart(60_000);
      await store.saveApart(worldWithThings(50));
      store.checkpointNow();
      assert.ok(await waitFor(() => store.checkpoints.runs === 1));
      const s = scene();
      const api = buildApi({
        ctx: {
          world: s.world,
          scripts: s.scripts,
          npcs: s.npcs,
          combat: s.combat,
          accounts: { all: () => [], get: () => undefined },
          sessions: new Map(),
          profiler: new Profiler(),
          loop: { tickMs: 50, stats: { lastMs: 1, maxMs: 2, overruns: 0 } },
          saveStats: store.stats,
        } as never,
        store: undefined as never,
        settings: undefined as never,
        metrics: undefined as never,
        audit: undefined as never,
        access: undefined as never,
        webhooks: undefined as never,
        startedAt: Date.now(),
        endSessionsOf: () => undefined,
        shutdown: undefined,
      });
      const read = () =>
        api.reads['/api/performance']!('boss' as never, new URLSearchParams()) as {
          save: {
            lastParts: Record<string, number>;
            lastCounts: Record<string, number>;
            checkpoints: Record<string, unknown>;
            writing: Record<string, unknown>;
          };
        };
      const { save } = read();
      assert.equal(save.lastCounts['items'], 50);
      assert.ok('handOver' in save.lastParts && 'check' in save.lastParts);
      assert.equal(save.writing['apart'], true);
      assert.equal(save.writing['runs'], 1);
      assert.equal(save.writing['stopped'], null);
      assert.equal(save.checkpoints['apart'], true);
      assert.equal(save.checkpoints['everyMs'], 60_000);
      assert.equal(save.checkpoints['runs'], 1);
      assert.equal(save.checkpoints['stopped'], null);
      // Stopped as a server stops: no longer apart.
      await store.stopWriting();
      assert.equal(read().save.checkpoints['apart'], false);
      assert.equal(read().save.writing['apart'], false);
      assert.equal(read().save.checkpoints['everyMs'], null);
    });
  });

  test('a batch has every save asked for before it, even where the thread stops under them', async () => {
    await inFolder(async (path, opened) => {
      for (const kill of [false, true]) {
        const store = SqliteStore.open(path);
        opened.push(store);
        const journal = Journal.open(dirname(path));
        store.startJournal(journal);
        store.writeApart();
        const world = worldWithThings(0);
        store.load(world);
        const [one] =
          world.items.size > 0 ? [...world.items.all()] : [...worldWithThings(1).items.all()];
        if (world.items.size === 0) world.items.add(one!);
        const amounts = kill ? [10, 11] : [20, 21];
        const asked = amounts.map((amount) => {
          one!.amount = amount;
          world.changes.item(one!);
          return store.saveApart(world);
        });
        const batch = store.closeBatchApart();
        if (kill) void killThread(store);
        await Promise.all([...asked, batch]);
        const row = journal
          .rows(journal.batches().at(-1)!.seq)
          .find(({ t, k }) => t === 'items' && k[0] === one!.serial);
        assert.equal(row?.r?.['amount'], amounts[1]);
        await store.stopWriting();
        store.close();
        journal.close();
      }
    });
  });

  test('a backup cut short by the server stopping is not begun again, and leaves nothing', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      store.writeApart();
      await store.saveApart(worldWithThings(60_000));
      const backups = join(dirname(path), 'backups');
      // It may be done before it can be cut short, where the disk is quick: whole, then, and nothing beside it.
      let made: string | undefined;
      let why: unknown;
      const backup = store.backup(backups, 5).then(
        (file) => void (made = file),
        (error: unknown) => void (why = error),
      );
      const partial = (): boolean => readdirSync(backups).some((name) => name.endsWith('.partial'));
      while (!partial() && !made && !why) await new Promise((resolve) => setImmediate(resolve));
      await store.stopWriting(0);
      await backup;
      if (!made) assert.match(String(why), /stopping/);
      // Cut short just as it was done, the whole of it may be there though it was never told; nothing else is.
      const left = readdirSync(backups);
      assert.ok(!partial(), 'nothing half made is left');
      if (made) assert.deepEqual(left, [basename(made)]);
      else assert.ok(left.length <= 1, left.join(', '));
    });
  });

  test('should the thread stop, what it was writing is saved on the game’s, and it is said why', async () => {
    await inFolder(async (path, opened) => {
      const store = SqliteStore.open(path);
      opened.push(store);
      const troubles: string[] = [];
      store.writeApart(60_000, (why) => troubles.push(why));
      const world = worldWithThings(12_000);
      const saving = store.saveApart(world);
      const ending = killThread(store);
      const more = world.items.create(0x0eed, { kind: 'world', map: 0, x: 5, y: 5, z: 0 });
      await saving;
      await ending;
      assert.ok(await waitFor(() => troubles.length > 0), 'told');
      assert.match(troubles[0]!, /thread that saves the world stopped/);
      assert.match(store.checkpoints.stopped ?? '', /stopped/);
      assert.equal(store.writing.running, false);
      await store.saveApart(world);
      assert.equal(onDisk(path).items.size, 12_001);
      assert.ok(onDisk(path).items.get(more.serial));
      // A backup too is made where there is no thread.
      const file = await store.backup(join(dirname(path), 'backups'), 5);
      assert.equal(onDisk(file).items.size, 12_001);
    });
  });

  test('a server killed while it saves loses nothing it was told is saved, and leaves no save half done', async () => {
    await inFolder(async (path) => {
      const dir = dirname(path);
      for (let round = 0; round < 6; round++) {
        const child = spawn(
          process.execPath,
          [join(import.meta.dirname, 'support/save-until-killed.ts'), dir],
          { stdio: ['ignore', 'pipe', 'inherit'] },
        );
        const gone = new Promise((resolve) => child.on('close', resolve));
        let said = '';
        child.stdout.setEncoding('utf8').on('data', (text: string) => (said += text));
        const told = (): number => Number(said.split('\n').at(-2) ?? 0);
        assert.ok(await waitFor(() => said.split('\n').length > 4, 30_000), 'it saves');
        await new Promise((resolve) => setTimeout(resolve, 7 * round));
        child.kill('SIGKILL');
        await gone;
        const world = onDisk(path);
        const [one, other] = [...world.items.all()];
        assert.equal(one!.amount + other!.amount, 1000, 'both purses are of one save');
        assert.ok(
          other!.amount === told() || other!.amount === told() + 1,
          `told of ${told()}, and ${other!.amount} is on disk`,
        );
        for (const kept of world.scriptData.get('filler')!.values())
          assert.equal((kept as { at: number }).at, other!.amount, 'all of that save is there');
      }
    });
  });
});

describe('changes put back', () => {
  test('what has been marked since stands', () => {
    const now = new ChangeLog();
    const spawner = (id: number, count: number) => ({ id, count }) as never;
    now.spawner(spawner(1, 1));
    now.spawner(spawner(2, 1));
    now.spawnerDeleted(3);
    now.creature(10);
    now.creatureDeleted(11);
    now.script('games', 'one');
    const taken = now.take();
    assert.equal(now.size, 0);
    assert.equal(taken.size, 6);
    const newer = spawner(1, 5);
    now.spawner(newer);
    now.spawnerDeleted(2);
    now.creatureDeleted(10);
    now.putBack(taken);
    assert.deepEqual([...now.spawners], [newer]);
    assert.deepEqual([...now.deletedSpawners].sort(), [2, 3]);
    assert.deepEqual([...now.creatures], []);
    assert.deepEqual([...now.deletedCreatures].sort(), [10, 11]);
    assert.equal(now.scriptData.size, 1);
  });
});
