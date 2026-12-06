import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { PropsView } from '../scripts/game/_props-view.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { testRoles } from './support/roles.ts';

/**
 * The live map as a way to travel and to reach anything: the patch looked
 * at, with its creatures by serial and your own character; the items lying
 * there; and where someone or something is, set from Properties.
 */

const MAPS = [...TEST_MAPS, { id: 1, name: 'Trammel', fileIndex: 1, width: 64, height: 64 }];

async function setUp() {
  const s = scene(MAPS);
  await s.scripts.load(null);
  const gm = s.person(1, 'Gamemaster', 30, 30);
  gm.accessLevel = 1;
  const boss = s.person(9, 'Boss', 35, 35);
  boss.accessLevel = 2;
  const pat = s.person(2, 'Patricia', 32, 30);
  // The game master is in the game on the account "gm"; Patricia on "pat".
  const sessions = new Map<number, { mobile: Mobile; account: { username: string } }>([
    [1, { mobile: gm, account: { username: 'gm' } }],
    [2, { mobile: pat, account: { username: 'pat' } }],
  ]);
  const panel = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions,
      roles: testRoles({}, undefined, 'gm'),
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
  const staff = { level: 1, account: 'gm' };
  const read = async (path: string, query: Record<string, string>) =>
    (await panel.reads[path]!('gm', new URLSearchParams(query), staff)) as Record<string, unknown>;
  const set = (serial: number, name: string, value: string) =>
    panel.actions['/api/props/set']!.run({ serial, name, value }, 'gm', { staff });
  return { s, gm, boss, pat, panel, read, set };
}

interface AreaCreature {
  serial: number;
  name: string;
  kind: string;
  x: number;
  y: number;
}

describe('the patch of the map looked at', () => {
  test('creatures in the patch with their serials, names and kinds; every player on the map; your own character', async () => {
    const { s, gm, read } = await setUp();
    const near = s.npcs.spawn('skeleton', { map: 0, x: 20, y: 20, z: 0 }, 0)!;
    const far = s.npcs.spawn('skeleton', { map: 0, x: 60, y: 60, z: 0 }, 0)!;
    assert.ok(near && far);
    const area = await read('/api/world/area', {
      map: '0',
      x0: '10',
      y0: '10',
      x1: '40',
      y1: '40',
    });
    const creatures = area['creatures'] as AreaCreature[];
    assert.deepEqual(
      creatures.map((one) => one.serial),
      [near.serial],
    );
    assert.equal(creatures[0]!.kind, 'skeleton');
    assert.equal(creatures[0]!.name, near.name);
    assert.equal(area['total'], 1);
    assert.deepEqual((area['players'] as { name: string }[]).map((one) => one.name).sort(), [
      'Gamemaster',
      'Patricia',
    ]);
    assert.deepEqual(area['you'], {
      serial: gm.serial,
      name: 'Gamemaster',
      map: 0,
      x: 30,
      y: 30,
      z: gm.z,
    });
    // Without a patch: the players and you, no creatures.
    const bare = await read('/api/world/area', { map: '0' });
    assert.equal(bare['area'], null);
    assert.deepEqual(bare['creatures'], []);
    // Too wide a patch, a patch back to front, and a map not open are refused.
    await assert.rejects(
      async () => read('/api/world/area', { x0: '0', y0: '0', x1: '5000', y1: '10' }),
      /1024 tiles a side/,
    );
    await assert.rejects(
      async () => read('/api/world/area', { x0: '10', y0: '10', x1: '5', y1: '5' }),
      /top left/,
    );
    await assert.rejects(async () => read('/api/world/area', { map: '7' }), /no map 7 open/);
  });

  test('the items lying in a patch, loose things first; not what is carried', async () => {
    const { s, pat, read } = await setUp();
    const coin = s.world.items.create(0x0eed, { kind: 'world', map: 0, x: 12, y: 14, z: 0 }, 5);
    const scenery = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 13, y: 14, z: 0 });
    s.world.items.setFixed(scenery, true);
    s.world.items.create(0x0eed, { kind: 'world', map: 0, x: 50, y: 50, z: 0 });
    s.give(pat, 0x0f52);
    const found = await read('/api/world/items', {
      map: '0',
      x0: '10',
      y0: '10',
      x1: '20',
      y1: '20',
    });
    const items = found['items'] as {
      serial: number;
      name: string;
      x: number;
      y: number;
      amount: number;
      fixed: boolean;
    }[];
    assert.equal(found['total'], 2);
    assert.deepEqual(
      items.map((one) => [one.serial, one.x, one.y, one.fixed]),
      [
        [coin.serial, 12, 14, false],
        [scenery.serial, 13, 14, true],
      ],
    );
    assert.equal(items[0]!.amount, 5);
    assert.ok(items[0]!.name);
    // A patch must be said, and is 256 tiles a side at most.
    await assert.rejects(async () => read('/api/world/items', { map: '0' }), /x0/);
    await assert.rejects(
      async () => read('/api/world/items', { x0: '0', y0: '0', x1: '300', y1: '10' }),
      /256 tiles a side/,
    );
  });
});

describe('where someone or something is, set from Properties', () => {
  const lineOf = (view: PropsView, name: string) =>
    view.groups.flatMap((group) => group.lines).find((one) => one.name === name);

  test("a mobile: its location, one part of it, and its map, each moved by the world's teleporting", async () => {
    const { s, pat, read, set } = await setUp();
    const view = (await read('/api/props', { serial: String(pat.serial) })) as unknown as PropsView;
    assert.ok(lineOf(view, 'location')?.set, 'the location may be set');
    assert.ok(lineOf(view, 'map')?.set, 'the map may be set');
    assert.equal(await set(pat.serial, 'location', '40, 41'), 'location has been set.');
    assert.deepEqual([pat.x, pat.y], [40, 41]);
    await set(pat.serial, 'x', '44');
    await set(pat.serial, 'y', '45');
    assert.deepEqual([pat.x, pat.y], [44, 45]);
    await set(pat.serial, 'location', '20, 21, 5');
    assert.deepEqual([pat.x, pat.y, pat.z], [20, 21, 5]);
    await set(pat.serial, 'map', 'Trammel');
    assert.deepEqual([pat.map, pat.x, pat.y], [1, 20, 21]);
    await set(pat.serial, 'map', '0');
    assert.equal(pat.map, 0);
    // A creature too.
    const skeleton = s.npcs.spawn('skeleton', { map: 0, x: 20, y: 20, z: 0 }, 0)!;
    await set(skeleton.serial, 'location', '25, 26');
    assert.deepEqual([skeleton.x, skeleton.y], [25, 26]);
    // What is not a spot, off the map, or a map not open is refused, and they stay.
    assert.throws(() => set(pat.serial, 'location', 'north'), /x, y or x, y, z/);
    assert.throws(() => set(pat.serial, 'location', '400, 10'), /off the map/);
    assert.throws(() => set(pat.serial, 'map', 'Malas'), /no map "Malas" open/);
    assert.throws(() => set(pat.serial, 'z', '300'), /-128 to 127/);
    assert.deepEqual([pat.map, pat.x, pat.y], [0, 20, 21]);
  });

  test('one of your rank or higher is not moved', async () => {
    const { boss, set } = await setUp();
    assert.throws(() => set(boss.serial, 'location', '10, 10'), /your own rank or higher/);
    assert.deepEqual([boss.x, boss.y], [35, 35]);
  });

  test('an item lying in the world moves through the item index; one in a container says why not', async () => {
    const { s, pat, read, set } = await setUp();
    const coin = s.world.items.create(0x0eed, { kind: 'world', map: 0, x: 12, y: 14, z: 0 }, 5);
    const lying = (await read('/api/props', {
      serial: String(coin.serial),
    })) as unknown as PropsView;
    assert.ok(lineOf(lying, 'location')?.set);
    assert.ok(lineOf(lying, 'map')?.set);
    await set(coin.serial, 'location', '30, 31');
    assert.deepEqual(coin.place, {
      kind: 'world',
      map: 0,
      x: 30,
      y: 31,
      z: coin.place.kind === 'world' ? coin.place.z : 0,
    });
    assert.deepEqual(
      s.world.items.at(0, 30, 31).map((one) => one.serial),
      [coin.serial],
    );
    assert.deepEqual(s.world.items.at(0, 12, 14), []);
    await set(coin.serial, 'map', 'Trammel');
    assert.equal(coin.place.kind === 'world' && coin.place.map, 1);

    const dagger = s.give(pat, 0x0f52);
    const packed = (await read('/api/props', {
      serial: String(dagger.serial),
    })) as unknown as PropsView;
    assert.equal(
      lineOf(packed, 'location')?.set,
      undefined,
      'what is carried has no location to set',
    );
    assert.equal(lineOf(packed, 'map')?.set, undefined);
    assert.throws(() => set(dagger.serial, 'location', '30, 31'), /carried by Patricia/);
    assert.throws(() => set(dagger.serial, 'map', '1'), /carried by Patricia/);
    assert.equal(dagger.place.kind, 'container');

    // In a container lying on the ground: said so.
    const chest = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 15, y: 15, z: 0 });
    const inChest = s.world.items.create(0x0eed, {
      kind: 'container',
      parent: chest.serial,
      x: 1,
      y: 1,
    });
    assert.throws(() => set(inChest.serial, 'x', '20'), /It is in .*only what lies in the world/);
  });
});
