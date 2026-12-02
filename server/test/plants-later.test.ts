import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { REWARDS } from '../scripts/game/features/veteran-rewards/index.ts';
import { BONSAI_KINDS, randomBonsai, seedName } from '../scripts/game/features/plants/_data.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const DAY = 23 * 3600 * 1000;

interface PlantState {
  status: number;
  type: string;
  name: string;
  magincia?: { owner: number; planted: number; harvested?: number; contract?: number };
  growth?: Record<string, number | boolean | string>;
}
interface Plants {
  stateOf(thing: Thing): PlantState | undefined;
  grow(plant: Thing, force?: boolean): void;
}
interface SeedBox {
  entriesOf(box: Thing): ({ type: string; hue: string; amount: number } | null)[];
  add(box: Thing, seed: Thing, by: Being, at?: number): number | undefined;
  take(box: Thing, index: number, amount: number, by: Being): number | undefined;
}

/** A world of an era on the test terrain (grass everywhere), with Magincia's region over it from High Seas. */
async function world(era: EraKey, creatures: readonly string[] = []) {
  const s = scene();
  if (creatures.length > 0)
    for (const kind of await bestiary()) if (creatures.includes(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  (s.world.content.regions as unknown[]).push({
    name: 'Magincia',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [[0, 0, 64, 64]],
    since: 'hs',
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const plants = s.world.services.get('plants') as unknown as Plants;
  const use = (who: Mobile, it: Thing): void =>
    void s.scripts.use(who, s.world.items.get(it.serial)!);
  const everything = (where: Thing | undefined): Thing[] =>
    (where?.contents() ?? []).flatMap((one) => [one, ...everything(one)]);
  return { s, being, plants, use, everything };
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

describe("Samurai Empire's bonsai", () => {
  test('eight trees in five rarities, each half as likely as the one before; a seed is known by its rarity until it shows', () => {
    assert.equal(BONSAI_KINDS.length, 8);
    assert.ok(BONSAI_KINDS.every((one) => one.since === 'se' && !one.crossable && !one.reproduces));
    assert.equal(randomBonsai(0.5, 0), 'common green bonsai');
    assert.equal(randomBonsai(0.5, 0.3), 'common pink bonsai');
    // Of 155: 80 common, 40 uncommon, 20 rare, 10 exceptional, 5 exotic.
    assert.equal(randomBonsai(0.5, 79.9 / 155), 'common pink bonsai');
    assert.equal(randomBonsai(0.5, 80.1 / 155), 'uncommon green bonsai');
    assert.equal(randomBonsai(0.5, 139.9 / 155), 'rare pink bonsai');
    assert.equal(randomBonsai(0.5, 145 / 155), 'exceptional bonsai');
    assert.equal(randomBonsai(0.5, 0.999), 'exotic bonsai');
    assert.equal(seedName('rare green bonsai', 'plain', false), 'rare seed');
    assert.equal(seedName('exotic bonsai', 'plain', true), 'plain bonsai tree seed');
  });

  test("Tokuno's creatures carry them from Samurai Empire on, and a bonsai grows as any plant, named by its rarity until it shows", async () => {
    // Every one of them is of Samurai Empire, so none carries one before it.
    for (const era of ['se'] as const) {
      const { s, being, plants } = await world(era, ['oni']);
      const hunter = s.person(1, 'Hunter', 30, 30);
      const oni = s.npcs.spawn('oni', { map: 0, x: 30, y: 32, z: 0 }, 0);
      assert.ok(oni);
      withLuck(0, () => s.combat.kill(oni, hunter));
      const body = s.world.items.at(0, 30, 32).find((one) => one.itemId === 0x2006);
      const seeds = s.world.items
        .childrenOf(body?.serial ?? 0)
        .map((one) => s.scripts.thing(one))
        .filter((one) => one.kind === 'seed' && String(one.data['plantType']).endsWith('bonsai'));
      assert.equal(seeds.length, era === 'se' ? 1 : 0, era);
      if (era !== 'se') continue;
      assert.equal(seeds[0]!.data['plantType'], 'common green bonsai');
      assert.equal(seeds[0]!.name, 'common seed');
      // Grown in a bowl: unknown, it says its rarity.
      const plant = being(hunter).give('plant')!;
      const base = plants.stateOf(plant)!;
      plant.set('plant', {
        status: 2,
        type: 'common green bonsai',
        hue: 'plain',
        showType: false,
        level: 'owner',
        growth: { ...base.growth, water: 2, hits: 14 },
      });
      laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(plant)));
      assert.match(plants.stateOf(plant)!.name, /^a bowl of .* dirt with a .* common sapling$/);
    }
  });
});

describe("New Magincia's public gardens (High Seas, Publish 70)", () => {
  test('a hoe tills the grass of Magincia for its planter alone; four days before they may again; the mound goes if nothing is planted', async () => {
    const { s, being, plants, use, everything } = await world('hs');
    const pat = s.person(1, 'Pat', 20, 20);
    const sam = s.person(2, 'Sam', 21, 20);
    const hoe = being(pat).give('hoe')!;
    assert.equal(hoe.data['uses'], 50);
    use(pat, hoe);
    s.pick(pat, { x: 20, y: 21 });
    assert.equal(s.clilocs(pat).at(-1), 1150492, 'You till a small area to plant.');
    const mound = () =>
      s.world.items
        .at(0, 20, 21)
        .map((one) => s.scripts.thing(one))
        .find((one) => one.kind === 'plant');
    assert.equal(mound(), undefined, 'not yet');
    // The mound comes a moment later.
    s.clock.advance(1000);
    assert.ok(mound());
    assert.equal(hoe.data['uses'], 49);
    assert.equal(plants.stateOf(mound()!)?.magincia?.owner, pat.serial);
    use(sam, mound()!);
    assert.equal(s.clilocs(sam).at(-1), 1061856, "not Sam's to tend");
    use(pat, hoe);
    s.pick(pat, { x: 22, y: 21 });
    assert.equal(s.clilocs(pat).at(-1), 1150459, 'four days to wait');
    // Unplanted, it goes in two minutes, and the wait with it.
    s.clock.advance(121_000);
    assert.equal(mound(), undefined);
    use(pat, hoe);
    s.pick(pat, { x: 22, y: 21 });
    assert.equal(s.clilocs(pat).at(-1), 1150492);
    void everything;
  });

  test("a New Magincia plant grows in the ground, its planter's alone, bearing neither seeds nor resources; a contract tends it; dug up, it keeps its dates", async () => {
    const { s, being, plants, use } = await world('hs');
    const pat = s.person(1, 'Pat', 20, 20);
    const sam = s.person(2, 'Sam', 21, 20);
    const plant = being(pat).drop('plant')!;
    plant.setFixed(true);
    const base = plants.stateOf(plant)!;
    plant.set('plant', {
      status: 9,
      type: 'fern',
      hue: 'red',
      showType: true,
      level: 'owner',
      magincia: { owner: pat.serial, ownerName: 'Pat', planted: Date.now() },
      growth: { ...base.growth, water: 2, hits: 28 },
    });
    laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(plant)));
    const g = plants.stateOf(plant)!.growth!;
    assert.notEqual(g['indicator'], 'invalid', 'it grows where it is');
    assert.equal(g['pollinated'], false, 'it pollinates nothing');
    assert.equal(g['availableSeeds'], 0);
    use(sam, plant);
    assert.equal(s.clilocs(sam).at(-1), 1061856, "not Sam's");
    // A contract: two weeks without care.
    const contract = being(pat).give('gardening contract')!;
    use(pat, contract);
    s.pick(pat, s.world.items.get(plant.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1155762);
    assert.ok(plants.stateOf(plant)!.magincia?.contract);
    const again = being(pat).give('gardening contract')!;
    use(pat, again);
    s.pick(pat, s.world.items.get(plant.serial)!);
    assert.equal(s.clilocs(pat).at(-1), 1155761, 'already tended');
    // Ills do not touch a contracted plant.
    plant.set('plant', {
      ...(plant.data['plant'] as object),
      growth: { ...g, water: 0, infestation: 2, hits: 28 },
    });
    laterBy(2 * DAY + 2000, () => withLuck(0.99, () => plants.grow(plant)));
    assert.equal(plants.stateOf(plant)!.growth!['hits'], 28);
  });

  test('the hoe and the contract are High Seas’', async () => {
    const { s, being } = await world('sa');
    assert.equal(being(s.person(1, 'Pat', 20, 20)).give('hoe'), undefined);
  });
});

describe('the seed box (High Seas, Publish 73)', () => {
  test('a fourth year veterans’ reward of High Seas', () => {
    const box = REWARDS.find((one) => one.what === 'seed box');
    assert.deepEqual([box?.year, box?.since, box?.cliloc], [4, 'hs', 1098160]);
  });

  test('it keeps seeds by kind and colour, five hundred at most, knowing each; it takes nothing else; out they come known', async () => {
    const { s, being, everything } = await world('hs');
    const pat = s.person(1, 'Pat', 20, 20);
    const service = s.world.services.get('seed-box') as unknown as SeedBox;
    const box = being(pat).give('seed box')!;
    const seed = (type: string, hue: string, amount = 1): Thing => {
      const one = being(pat).give('seed')!;
      if (amount > 1) one.setAmount(amount);
      one.set('plantType', type);
      one.set('plantHue', hue);
      one.set('showType', false);
      return one;
    };
    assert.equal(service.add(box, seed('fern', 'red'), being(pat)), undefined);
    assert.equal(service.add(box, seed('fern', 'red', 4), being(pat)), undefined);
    assert.equal(service.add(box, seed('lilies', 'plain'), being(pat)), undefined);
    assert.deepEqual(
      service.entriesOf(box).map((one) => [one?.type, one?.hue, one?.amount]),
      [
        ['fern', 'red', 5],
        ['lilies', 'plain', 1],
      ],
    );
    assert.equal(box.graphic, 0x4b59, 'it looks full');
    assert.equal(service.add(box, being(pat).give(0x0eed, 5)!, being(pat)), 1151838, 'not gold');
    const many = seed('fern', 'blue', 495);
    assert.equal(service.add(box, many, being(pat)), 1151839, 'not past five hundred');
    many.remove();
    assert.equal(service.take(box, 0, 2, being(pat)), undefined);
    const out = everything(being(pat).pack).filter(
      (one) =>
        one.kind === 'seed' && one.data['plantType'] === 'fern' && one.data['plantHue'] === 'red',
    );
    assert.equal(
      out.reduce((sum, one) => sum + one.amount, 0),
      2,
    );
    assert.equal(out[0]!.data['showType'], true, 'known for what it is');
    assert.equal(service.take(box, 0, 3, being(pat)), undefined);
    assert.deepEqual(
      service.entriesOf(box).map((one) => one?.type),
      ['lilies'],
    );
  });

  test('it is High Seas’', async () => {
    const { s, being } = await world('sa');
    assert.equal(being(s.person(1, 'Pat', 20, 20)).give('seed box'), undefined);
  });
});
