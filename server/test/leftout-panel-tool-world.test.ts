import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { CATALOG } from '../src/api/catalog.ts';
import { EVENT_TYPES } from '../src/events.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * The panel's and the API's side of the 4 December left-out audit's work:
 * the mannequins and Salis the Ophidian Cook in GET /api/world, Salis placed
 * and taken away by POST /api/world/dish-best-served-cold, and the new
 * events in the catalogue.
 */

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096, since: 'uor' },
];

async function setUp(era: EraKey) {
  const s = scene(MAPS);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial: number) => `account${serial}`,
      accountCreated: () => Date.now(),
    },
  } as never);
  await s.scripts.load(null);
  s.clock.advance(2000);
  const { buildApi } = await import('../src/admin/admin-api.ts');
  const api = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      config: { uoDataDir: null, eraDataDirs: undefined },
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
      roles: testRoles({}, undefined, 'admin'),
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
  const read = async (path: string, query: Record<string, string> = {}) =>
    (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
      string,
      unknown
    >;
  const act = async (path: string, body: object) => {
    const answer = (await api.actions[path]!.run(body as never, 'boss')) as
      string | { message: string; data: Record<string, unknown> };
    return typeof answer === 'string' ? answer : answer.message;
  };
  return { s, read, act };
}

describe('the panel and API for the left-out audit', () => {
  test('before High Seas there are no mannequins or Salis, and she cannot be placed', async () => {
    const { read, act } = await setUp('sa');
    const world = await read('/api/world');
    assert.equal(world['mannequins'], null);
    assert.equal(world['dishBestServedCold'], null);
    await assert.rejects(act('/api/world/dish-best-served-cold', { action: 'place' }), {
      status: 409,
    });
  });

  test("from High Seas GET /api/world lists the mannequins and Salis's spawners, which staff take away and place", async () => {
    const { s, read, act } = await setUp('hs');
    let world = await read('/api/world');
    assert.deepEqual(world['mannequins'], []);
    assert.deepEqual(world['dishBestServedCold'], { placed: true });

    assert.match(
      await act('/api/world/dish-best-served-cold', { action: 'remove' }),
      /Took away 2 spawners/,
    );
    world = await read('/api/world');
    assert.deepEqual(world['dishBestServedCold'], { placed: false });
    assert.match(
      await act('/api/world/dish-best-served-cold', { action: 'place' }),
      /Placed 2 spawners/,
    );
    world = await read('/api/world');
    assert.deepEqual(world['dishBestServedCold'], { placed: true });
    await assert.rejects(act('/api/world/dish-best-served-cold', { action: 'nothing' }), {
      status: 400,
    });

    const told = s.world.events.since(0).map((e) => e.type);
    assert.ok(told.includes('dish-best-served-cold.removed'));
    assert.ok(told.includes('dish-best-served-cold.placed'));
    const types = (await read('/api/events/recent'))['types'] as Record<string, string>;
    for (const type of [
      'dish-best-served-cold.placed',
      'dish-best-served-cold.removed',
      'mannequins.placed',
      'mannequins.redeeded',
      'mannequins.described',
    ])
      assert.ok(types[type], `${type} is catalogued`);
  });

  test('the new events and the Salis action are in the catalogue', () => {
    for (const type of [
      'crafted-door.placed',
      'holiday-gift.jewel-taken',
      'starter-pack.redeemed',
      'starter-pack.collection-points',
      'sea-bosses.scroll',
      'enchanted-apple.eaten',
      'dish-best-served-cold.placed',
      'dish-best-served-cold.removed',
    ])
      assert.ok(EVENT_TYPES[type], `${type} is in EVENT_TYPES`);
    assert.equal(CATALOG['/api/world/dish-best-served-cold']?.area, 'world');
  });

  test("every event a game script announces is in the catalogue, or its script's own list", async () => {
    const { s } = await setUp('ej');
    const known = { ...EVENT_TYPES, ...s.scripts.apiEvents() };
    const root = join(import.meta.dirname, '..', 'scripts', 'game');
    const missing = new Set<string>();
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) walk(path);
        else if (name.endsWith('.ts')) {
          const text = readFileSync(path, 'utf8');
          const told = [...text.matchAll(/announce\(\s*['"]([a-z0-9-]+\.[a-z0-9.-]+)['"]/g)].map(
            (m) => m[1]!,
          );
          // A system's own, "<system>.<type>", where the file has one system.
          const systems = [...text.matchAll(/system\(\s*['"]([a-z0-9-]+)['"]/g)].map((m) => m[1]);
          if (systems.length === 1)
            for (const m of text.matchAll(/shard\.emit\(\s*['"]([a-z0-9.-]+)['"]/g))
              told.push(`${systems[0]}.${m[1]}`);
          for (const type of told) if (!(type in known)) missing.add(type);
        }
      }
    };
    walk(root);
    assert.deepEqual([...missing].sort(), []);
  });
});
