import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';

/**
 * High Seas' account and town systems (part 9b) as the panel and the API see
 * them: what GET /api/world and a character's read give of the arenas, the
 * Fire Casino, the Huntmaster's Challenge, the Treasures of Doom, vendor
 * search, Honesty, the Ritual and the bulk orders' caching and bribes; the
 * staff actions on them; the vendor search read; and all of it refused
 * before High Seas.
 */

/** The scripts' own load errors, leaving out other parts' work in progress. */
const OURS =
  /arena|casino|huntmaster|doom|vendor-search|honesty|ritual|bulk-order|carey|elizabeth|owain/i;

async function shard(era: 'hs' | 'sa' = 'hs') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => OURS.test(String(one))),
    [],
  );
  const api = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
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
  const act = async (path: string, body: object): Promise<string> => {
    const said = await api.actions[path]!.run(body as never, 'boss');
    return typeof said === 'string' ? said : (said as { message: string }).message;
  };
  const read = async (path: string, query: Record<string, string> = {}) =>
    (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
      string,
      unknown
    >;
  return { s, act, read };
}

describe("High Seas' account and town systems in the API", () => {
  test('GET /api/world says how each stands', async () => {
    const { read } = await shard();
    const world = await read('/api/world');
    for (const key of [
      'arenas',
      'fireCasino',
      'huntmaster',
      'treasuresOfDoom',
      'vendorSearch',
      'honesty',
      'theRitual',
      'bulkOrders',
    ])
      assert.notEqual(world[key], null, `${key} is read`);
    const arenas = world['arenas'] as { arenas: { key: string }[] };
    assert.deepEqual(
      arenas.arenas.map((one) => one.key),
      ['lost-lands-trammel', 'lost-lands-felucca', 'haven', 'ocllo'],
    );
    assert.equal((world['treasuresOfDoom'] as { running: boolean }).running, false);
    assert.deepEqual((world['bulkOrders'] as { vendors: unknown[] }).vendors, []);
  });

  test("a character's read gives their arena stats, chips, Doom points and orders kept", async () => {
    const { s, act, read } = await shard();
    const hero = s.person(1, 'Hero', 10, 10);
    const character = async () => read('/api/character', { serial: String(hero.serial) });
    let c = await character();
    assert.deepEqual(c['arenas'], {
      survival: { wins: 0, losses: 0, draws: 0 },
      team: { wins: 0, losses: 0, draws: 0 },
      kills: 0,
      deaths: 0,
      openStats: true,
    });
    assert.equal(c['casinoChips'], 0);
    assert.deepEqual(c['treasuresOfDoom'], { points: 0, count: 0 });
    assert.deepEqual(c['bulkOrderCache'], {
      Blacksmith: { count: 3, nextAt: null },
      Tailoring: { count: 3, nextAt: null },
    });

    assert.match(
      await act('/api/world/fire-casino', { action: 'chips', serial: hero.serial, chips: 25 }),
      /25/,
    );
    assert.match(
      await act('/api/world/treasures-of-doom', {
        action: 'points',
        serial: hero.serial,
        points: 40,
      }),
      /40 points/,
    );
    assert.match(
      await act('/api/world/bulk-orders', {
        action: 'cache',
        serial: hero.serial,
        trade: 'Tailoring',
        count: 1,
      }),
      /1 tailoring order kept/,
    );
    c = await character();
    assert.equal(c['casinoChips'], 25);
    assert.deepEqual(c['treasuresOfDoom'], { points: 40, count: 0 });
    const kept = c['bulkOrderCache'] as Record<string, { count: number; nextAt: string | null }>;
    assert.equal(kept['Tailoring']!.count, 1);
    assert.ok(kept['Tailoring']!.nextAt, 'when the next comes');
    assert.equal(kept['Blacksmith']!.count, 3);
  });

  test('the staff actions answer, and refuse what they do not know', async () => {
    const { act } = await shard();
    assert.match(await act('/api/world/huntmaster', { action: 'reset' }), /./);
    assert.match(await act('/api/world/honesty', { action: 'clear' }), /Took away 0 lost items/);
    assert.match(await act('/api/world/the-ritual', { action: 'remove' }), /Took away/);
    assert.match(
      await act('/api/world/arenas', { action: 'reset', arena: 'haven' }),
      /rankings of Haven/,
    );
    await assert.rejects(act('/api/world/arenas', { action: 'reset', arena: 'yew' }), /no arena/);
    await assert.rejects(act('/api/world/arenas', { action: 'fly' }), /raise, lower/);
    await assert.rejects(act('/api/world/fire-casino', { action: 'chips', serial: 9, chips: 1 }), {
      status: 404,
    });
    await assert.rejects(act('/api/world/treasures-of-doom', { action: 'place' }), /not running/);
    await assert.rejects(
      act('/api/world/treasures-of-doom', { action: 'reward', serial: 9, key: 'x' }),
      { status: 404 },
    );
    await assert.rejects(act('/api/world/bulk-orders', { action: 'clear-scrutiny', vendor: 5 }), {
      status: 404,
    });
    await assert.rejects(act('/api/world/honesty', { action: 'fly' }), /place-boxes/);
  });

  test('GET /api/vendor-search searches the vendors, and says the criteria', async () => {
    const { read } = await shard();
    const found = (await read('/api/vendor-search', { name: 'katana', sort: 'low' })) as {
      results: unknown[];
      criteria: { key: string }[];
    };
    assert.deepEqual(found.results, []);
    assert.ok(found.criteria.length > 20);
    await assert.rejects(read('/api/vendor-search', { criteria: 'nonsense' }), /no criterion/);
    await assert.rejects(read('/api/vendor-search', { min: '-1' }), /whole number/);
    await assert.rejects(read('/api/vendor-search', { sort: 'up' }), /low or high/);
  });

  test('before High Seas there is none of it', async () => {
    const { act, read } = await shard('sa');
    const world = await read('/api/world');
    for (const key of [
      'arenas',
      'fireCasino',
      'huntmaster',
      'treasuresOfDoom',
      'vendorSearch',
      'honesty',
      'theRitual',
      'bulkOrders',
    ])
      assert.equal(world[key], null, `${key} is null`);
    for (const path of [
      '/api/world/arenas',
      '/api/world/fire-casino',
      '/api/world/huntmaster',
      '/api/world/treasures-of-doom',
      '/api/world/honesty',
      '/api/world/the-ritual',
      '/api/world/bulk-orders',
    ])
      await assert.rejects(act(path, { action: 'place' }), { status: 409 }, path);
    await assert.rejects(read('/api/vendor-search'), { status: 409 });
  });
});
