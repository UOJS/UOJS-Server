import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { scene, withLuck } from './support/scene.ts';
import { GRASS, WATER, testTerrain } from './support/terrain.ts';

/**
 * Treasure hunting as Publish 67 (August 2010) remade it, from Stygian Abyss
 * on: maps for every facet leading to spots chosen afresh, each facet's own
 * guardians, and the chests' new finds; and as it was before.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SHOVEL = 0x0f39;
const TOKUNO = 4;
const TER_MUR = 5;

interface TreasureMaps {
  make(into: Thing, level: number, facet: number): Thing | undefined;
  fill(chest: Thing, level: number, finder: Being): void;
  open(map: Thing, by: Being): void;
  beginDig(map: Thing, by: Being): void;
  special(chest: Thing, level: number, facet: number, which?: number): void;
  status(): { revamped: boolean; facets: { map: number; name: string; open: boolean }[] };
}

/** A stretch of open grass so many tiles a side, nothing standing on it. */
function grassland(size: number): TileMatrix {
  const blocks = size >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let block = 0; block < blocks * blocks; block++)
    for (let cell = 0; cell < 64; cell++) land.writeUInt16LE(GRASS, block * 196 + 4 + cell * 3);
  const index = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) index.writeInt32LE(-1, block * 12);
  return new TileMatrix(size, land, index, Buffer.alloc(0));
}

/** The test client's tiledata, with the imbuing ingredients piling as the real client's do. */
function withPiles(base: TileData): TileData {
  const piles = new Set([0x571c, 0x1767, 0x1765]);
  return new Proxy(base, {
    get(target, key) {
      if (key === 'itemFlag') return (id: number) => (piles.has(id) ? 0x800 : target.itemFlag(id));
      const value = Reflect.get(target, key) as unknown;
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

async function hunt(era?: 'aos' | 'sa') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = withPiles(terrain.data);
  s.world.map(0).tiles = terrain.tiles;
  // Tokuno, of open grass (its first stretches of open country lie within it), and Ter Mur, as the test map.
  s.world.maps.set(TOKUNO, {
    id: TOKUNO,
    name: 'Tokuno',
    fileIndex: TOKUNO,
    width: 256,
    height: 256,
    trammelRules: true,
    since: 'se',
    tiles: grassland(256),
  });
  s.world.maps.set(TER_MUR, {
    id: TER_MUR,
    name: 'Ter Mur',
    fileIndex: TER_MUR,
    width: 64,
    height: 64,
    trammelRules: true,
    since: 'sa',
    tiles: terrain.tiles,
  });
  s.scripts.builtin(
    creature('test drake', {
      name: 'a drake',
      bodies: [60],
      hits: [10, 10],
      damage: [1, 2],
      wrestling: 50,
      treasureLevel: 3,
      carves: { meat: 1 },
    }),
  );
  // Ter Mur's guardians of a level three chest, as skeletons of their names will do here.
  const skeleton = s.world.content.creatures['skeleton']!;
  s.world.content = {
    ...s.world.content,
    treasure: [{ x: 40, y: 30 }],
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(
        [
          ['leatherwolf', 'a leather wolf'],
          ['stoneslith', 'a stone slith'],
          ['toxicslith', 'a toxic slith'],
        ].map(([kind, name]) => [kind, { ...skeleton, name }]),
      ),
    },
  };
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const hunts = service<TreasureMaps>('treasure-maps');
  return { s, hunts, service };
}

const kindsIn = (chest: Thing): string[] => chest.contents().map((thing) => thing.kind ?? '');

describe('treasure maps before Stygian Abyss', () => {
  test('Britannia only, to the fixed spots; a chest holds spell scrolls and no imbuing ingredient', async () => {
    const { s, hunts } = await hunt('aos');
    const hunter = s.scripts.being(s.person(1, 'Hunter', 30, 30));
    const map = hunts.make(hunter.pack!, 3, TOKUNO);
    assert.ok(map);
    assert.equal(map.data['facet'], 1, 'a map asked for Tokuno is for Trammel');
    assert.deepEqual(map.data['chest'], [40, 30]);
    assert.equal(map.data['afresh'], undefined);
    // The name no longer says the facet (the tooltip's own line does).
    assert.equal(map.name, 'a tattered, adeptly drawn treasure map');
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    withLuck(0.5, () => hunts.fill(chest, 3, hunter));
    assert.ok(
      chest.contents().some((thing) => thing.graphic >= 0x1f2d && thing.graphic < 0x1f6d),
      'spell scrolls',
    );
    assert.ok(!kindsIn(chest).some((kind) => kind.startsWith('essence ')));
    assert.equal(hunts.status().revamped, false);
  });
});

describe('treasure maps from Stygian Abyss on (Publish 67)', () => {
  test('a map leads to a spot of open country chosen afresh, never water, a wall or a road', async () => {
    const { s, hunts } = await hunt('sa');
    const hunter = s.scripts.being(s.person(1, 'Hunter', 30, 30));
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const map = hunts.make(hunter.pack!, 2, 0);
      assert.ok(map);
      assert.equal(map.data['afresh'], true);
      const [x, y] = map.data['chest'] as [number, number];
      assert.ok(x >= 0 && x < 64 && y >= 0 && y < 64, `${x},${y} on the map`);
      assert.notDeepEqual([x, y], [20, 10], 'not the water');
      assert.notDeepEqual([x, y], [12, 10], 'not under the wall');
      assert.ok(!(x === 20 && y >= 30 && y <= 38), 'not under the long wall');
      seen.add(`${x},${y}`);
      map.remove();
    }
    assert.ok(seen.size > 10, 'and somewhere new each time');
    // A youthful map still leads to Haven's fixed spots (none here, so none is made).
    assert.equal(hunts.make(hunter.pack!, 0, 1), undefined);
  });

  test('a map for every facet: one carried by a creature killed on Tokuno is for Tokuno, its treasure there', async () => {
    const { s } = await hunt('sa');
    const hunter = s.person(1, 'Hunter', 160, 210);
    s.world.relocate(hunter, { map: TOKUNO, x: 160, y: 210, z: 0 });
    const drake = s.npcs.spawn('testdrake', { map: TOKUNO, x: 161, y: 210, z: 0 }, 0);
    assert.ok(drake);
    withLuck(0, () => s.combat.kill(drake, hunter));
    const body = s.world.items.at(TOKUNO, 161, 210).find((item) => item.itemId === 0x2006);
    assert.ok(body, 'a body');
    const map = s.world.items
      .childrenOf(body.serial)
      .map((item) => s.scripts.thing(item))
      .find((thing) => thing.kind === 'treasure map');
    assert.ok(map, 'with a map in it');
    assert.equal(map.data['facet'], TOKUNO);
    assert.equal(map.name, 'a tattered, adeptly drawn treasure map');
    const [x, y] = map.data['chest'] as [number, number];
    // Within Tokuno's first stretch of open country, the one luck of nothing picks.
    assert.ok(x >= 155 && x < 185 && y >= 207 && y < 247, `${x},${y}`);
    const bounds = map.data['bounds'] as number[];
    assert.equal(bounds[2]! - bounds[0]!, 300, 'three hundred tiles a side');
  });

  test("Ter Mur's guardians and two hundred tiles a side; the facet's own guardians rise about its chest", async () => {
    const { s, hunts } = await hunt('sa');
    const m = s.person(1, 'Hunter', 36, 30, {
      [skill('Cartography')]: 100,
      [skill('Mining')]: 100,
    });
    s.world.relocate(m, { map: TER_MUR, x: 36, y: 30, z: 0 });
    const hunter = s.scripts.being(m);
    const map = hunter.pack!.add('treasure map', 1)!;
    map.set('level', 3);
    map.set('facet', TER_MUR);
    map.set('chest', [40, 30]);
    map.set('afresh', true);
    map.set('decoder', m.serial);
    s.give(m, SHOVEL);
    hunts.beginDig(map, hunter);
    s.pick(m, { x: 38, y: 30 });
    for (let i = 0; i < 30; i++) s.clock.advance(1000);
    const chest = [...s.world.items.all()].find((i) => i.data?.kind === 'treasure chest');
    assert.ok(chest, 'the chest has risen on Ter Mur');
    const guardians = (chest.data?.props?.['guardians'] as number[]).map(
      (serial) => s.world.mobiles.get(serial)?.name ?? '',
    );
    assert.equal(guardians.length, 4);
    for (const name of guardians)
      assert.match(name, /^an? (leather wolf|stone slith|toxic slith) \(Guardian\)$/);
    // And a map of Ter Mur shows two hundred tiles a side.
    const shown = withLuck(0.5, () => hunts.make(hunter.pack!, 2, TER_MUR));
    assert.equal(shown, undefined, "Ter Mur's open country lies beyond this little map");
    assert.deepEqual(
      hunts.status().facets.map((one) => [one.name, one.open]),
      [
        ['Felucca', true],
        ['Trammel', false],
        ['Ilshenar', false],
        ['Malas', false],
        ['Tokuno', true],
        ['Ter Mur', true],
      ],
    );
  });

  test('a chest: no spell scrolls, an imbuing ingredient from level two (as many as its level), reagents and gold', async () => {
    const { s, hunts } = await hunt('sa');
    const hunter = s.scripts.being(s.person(1, 'Hunter', 30, 30));
    const chestAt = (x: number): Thing =>
      s.scripts.thing(s.world.items.create(0x0e40, { kind: 'world', map: 0, x, y: 30, z: 0 }));
    const three = chestAt(31);
    withLuck(0.5, () => hunts.fill(three, 3, hunter));
    assert.ok(
      !three.contents().some((thing) => thing.graphic >= 0x1f2d && thing.graphic < 0x1f6d),
      'no spell scrolls',
    );
    const ingredient = three
      .contents()
      .find((thing) => thing.kind === 'abyssal cloth' || thing.kind?.startsWith('essence '));
    assert.ok(ingredient, 'an imbuing ingredient');
    assert.equal(ingredient.amount, 3);
    assert.ok(three.contents().some((thing) => thing.graphic === 0x0eed && thing.amount === 15000));
    const REAGENTS = [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d];
    assert.ok(
      three.contents().some((thing) => REAGENTS.includes(thing.graphic)),
      'the reagents, put back days after the publish',
    );
    const one = chestAt(32);
    withLuck(0.5, () => hunts.fill(one, 1, hunter));
    assert.ok(
      !one
        .contents()
        .some((thing) => thing.kind === 'abyssal cloth' || thing.kind?.startsWith('essence ')),
      'none at level one',
    );
  });

  test("the deepest chests' artifacts: one time in forty at level six, one in two hundred at five", async () => {
    const { s, hunts } = await hunt('sa');
    const hunter = s.scripts.being(s.person(1, 'Hunter', 30, 30));
    const artifacts = [
      'forged pardon',
      'mana phasing orb',
      'runed sash of warding',
      'surge shield',
    ];
    const filled = (level: number, roll: number): string[] => {
      const chest = s.scripts.thing(
        s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 31, z: 0 }),
      );
      withLuck(roll, () => hunts.fill(chest, level, hunter));
      return kindsIn(chest).filter((kind) => artifacts.includes(kind));
    };
    assert.equal(filled(6, 0.02).length, 1);
    assert.equal(filled(6, 0.03).length, 0);
    assert.equal(filled(5, 0.004).length, 1);
    assert.equal(filled(5, 0.006).length, 0);
    assert.equal(filled(4, 0).length, 0, 'none shallower');
  });

  test('the special finds, and a scroll of transcendence only in Felucca', async () => {
    const { s, hunts } = await hunt('sa');
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    const found = (which: number | undefined, facet: number, roll = 0.5): string[] => {
      for (const thing of chest.contents()) thing.remove();
      withLuck(roll, () => hunts.special(chest, 3, facet, which));
      return kindsIn(chest);
    };
    assert.deepEqual(found(0, 0), ['creeping vine']);
    assert.deepEqual(found(1, 0), ['message in a bottle']);
    assert.deepEqual(found(2, 0), ['scroll of alacrity']);
    assert.deepEqual(found(3, 0), ['skeleton key']);
    assert.equal(
      found(4, 0).filter((kind) => kind === 'tasty treat').length,
      5,
      'five tasty treats',
    );
    const deeper = (() => {
      found(5, 0);
      return chest.contents().find((thing) => thing.kind === 'treasure map');
    })();
    assert.equal(deeper?.data['level'], 4, 'a map a level deeper');
    assert.deepEqual(found(6, 0), ['recipe scroll']);
    assert.deepEqual(found(7, 0), ['scroll of transcendence']);
    const sot = chest.contents()[0]!;
    assert.ok(Number(sot.data['value']) >= 0.1 && Number(sot.data['value']) <= 0.5);
    // Left to chance: the last of eight in Felucca, and of seven elsewhere.
    assert.deepEqual(found(undefined, 0, 0.99), ['scroll of transcendence']);
    assert.deepEqual(found(undefined, 1, 0.99), ['recipe scroll']);
  });

  test('a map of the fixed spots from before leads there thirty days, then must be decoded anew', async () => {
    const { s, hunts } = await hunt('aos');
    const m = s.person(1, 'Hunter', 30, 30, { [skill('Cartography')]: 100 });
    const hunter = s.scripts.being(m);
    const map = hunts.make(hunter.pack!, 2, 0)!;
    map.set('decoder', m.serial);
    map.set('blessed', true);
    s.world.setEra('sa', { by: 'a test', backup: null });
    hunts.open(map, hunter);
    assert.deepEqual(map.data['chest'], [40, 30], 'still where it was');
    assert.ok(Number(map.data['oldUntil']) > Date.now() + 29 * 24 * 3600 * 1000);
    map.set('oldUntil', Date.now() - 1);
    hunts.open(map, hunter);
    assert.equal(s.clilocs(m).at(-1), 503031, 'You did not decode this map...');
    assert.equal(map.data['afresh'], true);
    assert.equal(map.data['decoder'], undefined);
    assert.equal(map.data['blessed'], undefined);
    assert.equal(map.name, 'a tattered, expertly drawn treasure map');
    assert.equal(map.data['facet'], 0, 'for Felucca');
  });

  test('water is never open country', async () => {
    const { s } = await hunt('sa');
    const info = s.scripts.being(s.person(1, 'P', 30, 30)).engine;
    assert.equal(info.landInfo(GRASS).name, 'grass');
    assert.deepEqual(info.landInfo(WATER), { name: 'water', impassable: true });
  });

  test("POST /api/world/treasure-map and GET /api/world's treasureMaps", async () => {
    const { s } = await hunt('sa');
    const m = s.person(1, 'Hunter', 30, 30);
    const { buildApi } = await import('../src/admin/admin-api.ts');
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
    const act = async (body: Record<string, unknown>): Promise<string> =>
      ((r: unknown) => (typeof r === 'string' ? r : (r as { message: string }).message))(
        await api.actions['/api/world/treasure-map']!.run(body, 'boss'),
      );
    assert.match(
      await act({ serial: m.serial, level: 4 }),
      /^Put a tattered, cleverly drawn treasure map for Felucca in Hunter's pack\.$/,
    );
    assert.match(
      await act({ serial: m.serial, level: 2, map: TOKUNO }),
      /expertly drawn treasure map for Tokuno/,
    );
    await assert.rejects(
      act({ serial: m.serial, level: 2, map: TER_MUR }),
      /No spot of open country/,
    );
    await assert.rejects(act({ serial: m.serial, level: 9 }), /level/);
    const read = (await api.reads['/api/world']!('boss', new URLSearchParams())) as {
      treasureMaps: { revamped: boolean; facets: { name: string }[]; chests: number };
    };
    assert.equal(read.treasureMaps.revamped, true);
    assert.equal(read.treasureMaps.facets.length, 6);
    assert.equal(read.treasureMaps.chests, 0);
  });
});
