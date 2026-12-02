import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { COLLECTION } from '../scripts/game/features/collections/_data.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Treasure maps, plants and the Community Collections: what a walk through
 * their scripts put right (game/features/treasure-maps, plants, collections).
 */

/** A world of an era on the test terrain, with every script read. */
async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** Drops one thing of someone's onto another, as the client does. */
  const dropOnto = (m: Mobile, thing: Thing, onto: Thing): void => {
    lift(s.world, m, thing.serial, thing.amount);
    drop(s.world, m, thing.serial, 0, 0, 0, onto.serial);
  };
  return { s, being, dropOnto };
}

/** Runs with the wall clock moved on. */
function laterBy<T>(ms: number, run: () => T): T {
  const real = Date.now;
  Date.now = () => real() + ms;
  try {
    return run();
  } finally {
    Date.now = real;
  }
}

/** What a donation of a collection takes, by its label. */
function takes(collection: string, label: number): (thing: Thing) => boolean {
  const donation = COLLECTION.get(collection)!.donations.find((one) => one.label === label);
  assert.ok(donation && 'things' in donation.takes, `no donation ${label} in ${collection}`);
  return donation.takes.things;
}

describe('the Community Collections: what they take', () => {
  test('boards sawn of the coloured woods are taken as their wood, not as plain boards; a blank scroll of either look', async () => {
    const { s, being } = await world('ml');
    const pat = being(s.person(1, 'Pat', 20, 20));
    const oak = pat.give('oak board')!;
    assert.ok(takes('vesper museum', 1075052)(oak), 'oak boards, as oak');
    assert.ok(!takes('vesper museum', 1015101)(oak), 'not as plain boards');
    assert.ok(!takes('vesper museum', 1075053)(oak), 'nor as ash');
    assert.ok(takes('arts', 1075056)(pat.give('frostwood board')!), 'frostwood, at the library');
    const plain = pat.give('board')!;
    assert.ok(takes('vesper museum', 1015101)(plain));
    assert.ok(!takes('vesper museum', 1075052)(plain));
    for (const section of ['arts', 'wizards compendium', 'past treasures'])
      assert.ok(takes(section, 1044377)(pat.give('blank scroll')!), `a blank scroll, ${section}`);
  });

  test("Britannia's Waters takes lobsters and crabs from High Seas", () => {
    const waters = COLLECTION.get('britannias waters')!;
    const late = waters.donations.filter((one) => one.since !== undefined);
    assert.deepEqual(
      late.map((one) => [one.label, one.points, one.since]),
      [
        [1096491, 10, 'hs'],
        [1096490, 10, 'hs'],
      ],
    );
  });
});

describe('seeds', () => {
  const seedsOf = (who: Being): Thing[] =>
    (who.pack?.contents() ?? []).filter((one) => one.kind === 'seed');
  const seed = (who: Being, type: string, hue: string): Thing => {
    const made = who.give('seed')!;
    made.set('plantType', type);
    made.set('plantHue', hue);
    made.set('showType', true);
    return made;
  };

  test('from Stygian Abyss seeds of one kind and colour pile together; others do not', async () => {
    const { s, being, dropOnto } = await world('sa');
    const m = s.person(1, 'Pat', 20, 20);
    const pat = being(m);
    const first = seed(pat, 'fern', 'red');
    dropOnto(m, seed(pat, 'fern', 'red'), first);
    assert.deepEqual(
      seedsOf(pat).map((one) => one.amount),
      [2],
      'one pile of two',
    );
    dropOnto(m, seed(pat, 'fern', 'blue'), first);
    assert.deepEqual(
      seedsOf(pat)
        .map((one) => one.amount)
        .sort(),
      [1, 2],
      'another colour stays apart',
    );
  });

  test('before it they do not pile', async () => {
    const { s, being, dropOnto } = await world('ml');
    const m = s.person(1, 'Pat', 20, 20);
    const pat = being(m);
    const first = seed(pat, 'fern', 'red');
    dropOnto(m, seed(pat, 'fern', 'red'), first);
    assert.deepEqual(
      seedsOf(pat).map((one) => one.amount),
      [1, 1],
    );
  });
});

describe("New Magincia's gardens", () => {
  test('a plant that dies in the ground is cleared away in a few minutes', async () => {
    const { s, being } = await world('hs');
    const m = s.person(1, 'Pat', 20, 20);
    const plants = s.world.services.get('plants') as unknown as {
      stateOf(thing: Thing): { status: number; growth?: Record<string, unknown> } | undefined;
      grow(plant: Thing, force?: boolean): void;
    };
    const plant = being(m).drop('plant')!;
    plant.setFixed(true);
    const base = plants.stateOf(plant)!;
    plant.set('plant', {
      status: 9,
      type: 'fern',
      hue: 'red',
      showType: true,
      level: 'owner',
      magincia: { owner: m.serial, ownerName: 'Pat', planted: Date.now() },
      growth: { ...base.growth, water: 0, infestation: 2, fungus: 2, hits: 1 },
    });
    withLuck(0.5, () => plants.grow(plant, true));
    assert.equal(plants.stateOf(plant)!.status, 11, 'dead twigs');
    assert.ok(plant.exists, 'still there at first');
    laterBy(6 * 60_000, () => {
      for (let i = 0; i < 65; i++) s.clock.advance(1000);
    });
    assert.ok(!plant.exists, 'gone from the ground');
  });
});

describe('the Community Collections: dragon scales', () => {
  test('red scales, as the game makes them, are taken at Understanding Animals; scales of another colour are not', async () => {
    const { s, being } = await world('ml');
    const pat = being(s.person(1, 'Pat', 20, 20));
    const red = pat.give('red scales', 5)!;
    assert.equal(red.hue, 0x66d);
    assert.ok(takes('understanding animals', 1053137)(red));
    assert.ok(!takes('understanding animals', 1053137)(pat.give('blue scales', 5)!));
  });
});

describe('treasure chests of the sixth level', () => {
  interface Hunts {
    fill(chest: Thing, level: number, finder: Being): void;
  }
  const filled = async (era: EraKey, level: number): Promise<Thing[]> => {
    const { s, being } = await world(era);
    const hunter = being(s.person(1, 'Hunter', 30, 30));
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    (s.world.services.get('treasure-maps') as unknown as Hunts).fill(chest, level, hunter);
    return chest.contents().filter((one) => one.isContainer && one.hue === 1278);
  };

  test('from Age of Shadows one holds a minor artifact, in a backpack of its own colour', async () => {
    const packs = await filled('aos', 6);
    assert.equal(packs.length, 1);
    assert.equal(packs[0]!.contents().length, 1, 'the artifact');
    assert.equal((await filled('se', 6)).length, 1, 'and later');
    assert.equal((await filled('aos', 5)).length, 0, 'none shallower');
    assert.equal((await filled('lbr', 6)).length, 0, 'none before');
  });

  test("a youthful chest's guardians of another start of the shard are gone: whoever has their serials now does not keep it shut", async () => {
    const { s, being } = await world('aos');
    const hunter = being(s.person(1, 'Hunter', 30, 30));
    const other = s.person(2, 'Other', 32, 30);
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    s.world.items.setData(s.world.items.get(chest.serial)!, {
      kind: 'treasure chest',
      props: { level: 0, owner: hunter.serial, guardians: [other.serial], guardiansRun: -1 },
    });
    s.scripts.use(s.world.mobiles.get(hunter.serial)!, s.world.items.get(chest.serial)!);
    assert.ok(!s.clilocs(s.world.mobiles.get(hunter.serial)!).includes(1046448));
  });

  test("the seventh level's own find: a coffin's piece or a master skeleton key, one time in forty", async () => {
    const { s, being } = await world('hs');
    const hunter = being(s.person(1, 'Hunter', 30, 30));
    const chest = s.scripts.thing(
      s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }),
    );
    withLuck(0, () =>
      (s.world.services.get('treasure-maps') as unknown as Hunts).fill(chest, 7, hunter),
    );
    const own = chest
      .contents()
      .filter((one) => one.kind === 'coffin piece' || one.kind === 'master skeleton key');
    assert.equal(own.length, 1);
    assert.ok(
      !chest.contents().some((one) => one.kind === 'forged pardon'),
      'and none of the four artifacts with it',
    );
  });
});
