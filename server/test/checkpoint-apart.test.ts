import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { SqliteStore, walResetFixed } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { Profiler } from '../src/profiler.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';

/**
 * The world database's checkpoints on a thread of their own (SqliteStore.checkpointApart): a
 * save's commit no longer copies the -wal file into the database, the thread does, and what was
 * saved is all there when the database is opened again.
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

/** This Node's SQLite, and whether it checkpoints on a thread of its own: the tests for each kind. */
const sqlite = (
  new DatabaseSync(':memory:').prepare('SELECT sqlite_version() AS v').get() as { v: string }
).v;
const apart = walResetFixed(sqlite);

/** Stops and closes a store the test may have closed already, so a failed assertion is the one told. */
const stopQuietly = async (store: SqliteStore): Promise<void> => {
  await store.stopCheckpointing().catch(() => undefined);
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
  const dir = mkdtempSync(join(tmpdir(), 'uojs-checkpoint-'));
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

describe('checkpoints apart from saves', () => {
  test('only a SQLite with the WAL-reset fix checkpoints from another thread', () => {
    for (const [version, fixed] of [
      ['3.44.5', false],
      ['3.44.6', true],
      ['3.45.0', false],
      ['3.50.6', false],
      ['3.50.7', true],
      ['3.51.2', false],
      ['3.51.3', true],
      ['3.54.1', true],
      ['4.0.0', true],
    ] as const)
      assert.equal(walResetFixed(version), fixed, version);
  });

  test(
    'a SQLite without the fix keeps checkpointing inside saves, and it is said why',
    {
      skip: apart && `SQLite ${sqlite} has the fix`,
    },
    async () => {
      await inFolder(async (path, opened) => {
        const store = SqliteStore.open(path);
        opened.push(store);
        const troubles: string[] = [];
        store.checkpointApart(60_000, (why) => troubles.push(why));
        assert.match(troubles[0] ?? '', /WAL|damage/);
        assert.equal(store.checkpointNow(), false);
        const before = mainSize(path);
        store.flush(worldWithThings(12_000));
        assert.ok(mainSize(path) > before, 'the save checkpointed');
        store.close();
      });
    },
  );

  test(
    'a save leaves the -wal file to the thread, which copies it all; the world is whole when opened again',
    {
      skip: !apart && `SQLite ${sqlite} lacks the WAL-reset fix`,
    },
    async () => {
      await inFolder(async (path, opened) => {
        const store = SqliteStore.open(path);
        opened.push(store);
        const troubles: string[] = [];
        store.checkpointApart(60_000, (why) => troubles.push(why));
        assert.deepEqual(troubles, []);
        const before = mainSize(path);
        const world = worldWithThings(12_000);
        store.flush(world);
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
        store.flush(world);
        await store.stopCheckpointing();
        assert.equal(store.checkpointNow(), false, 'the thread is gone');
        assert.deepEqual(troubles, [], 'stopping is not trouble');
        store.close();
        const again = SqliteStore.open(path);
        opened.push(again);
        const loaded = new World(TEST_MAPS);
        again.load(loaded);
        assert.equal([...loaded.items.all()].length, [...world.items.all()].length);
        assert.ok(loaded.items.get(more.serial), 'what was saved last is there');
        again.close();
      });
    },
  );

  test(
    "the Performance read says where the last save's time went, and how the checkpoints go",
    { skip: !apart && `SQLite ${sqlite} lacks the WAL-reset fix` },
    async () => {
      await inFolder(async (path, opened) => {
        const store = SqliteStore.open(path);
        opened.push(store);
        store.checkpointApart(60_000);
        store.flush(worldWithThings(50));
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
            };
          };
        const { save } = read();
        assert.equal(save.lastCounts['items'], 50);
        assert.ok('commit' in save.lastParts && 'check' in save.lastParts);
        assert.equal(save.checkpoints['apart'], true);
        assert.equal(save.checkpoints['everyMs'], 60_000);
        assert.equal(save.checkpoints['runs'], 1);
        assert.equal(save.checkpoints['stopped'], null);
        // Stopped as a server stops: no longer apart.
        await store.stopCheckpointing();
        assert.equal(read().save.checkpoints['apart'], false);
        assert.equal(read().save.checkpoints['everyMs'], null);
      });
    },
  );

  test(
    'should the thread fail, SQLite checkpoints inside saves again, and it is said why',
    {
      skip: !apart && `SQLite ${sqlite} lacks the WAL-reset fix`,
    },
    async () => {
      await inFolder(async (path, opened) => {
        const store = SqliteStore.open(path);
        opened.push(store);
        const troubles: string[] = [];
        store.checkpointApart(60_000, (why) => troubles.push(why));
        await (
          store as unknown as { checkpointer: { worker: { terminate(): Promise<number> } } }
        ).checkpointer.worker.terminate();
        assert.ok(await waitFor(() => troubles.length > 0), 'told');
        assert.match(troubles[0]!, /checkpoint thread stopped/);
        assert.match(store.checkpoints.stopped ?? '', /stopped/);
        // A save past the limit is checkpointed by SQLite in its own commit, as before.
        const before = mainSize(path);
        store.flush(worldWithThings(12_000));
        assert.ok(mainSize(path) > before, 'the save checkpointed');
        store.close();
      });
    },
  );
});
