import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck, type Scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

const DAY = 23 * 3600 * 1000;
const PITCHER_OF_WATER = 0x1f9d;

interface PlantState {
  status: number;
  name: string;
  magincia?: { owner: number; contract?: number };
  growth?: Record<string, number | boolean | string>;
}
interface Plants {
  stateOf(thing: Thing): PlantState | undefined;
  grow(plant: Thing, force?: boolean): void;
  resistsPoison(who: Being, level: number): boolean;
  mayTend(plant: Thing, by: Being): boolean;
}

/** A world of an era on grass, with Magincia's region over it from High Seas, and houses. */
async function world(era: EraKey, creatures: readonly string[] = [], again?: Scene) {
  const s = again ?? scene();
  if (creatures.length > 0)
    for (const kind of await bestiary()) if (creatures.includes(kind.key)) s.scripts.builtin(kind);
  if (!again) s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  (s.world.content.regions as unknown[]).push({
    name: 'Magincia',
    map: 0,
    kind: 'town',
    guarded: true,
    rects: [[0, 0, 30, 30]],
    since: 'hs',
  });
  await s.scripts.load(null);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const plants = () => s.world.services.get('plants') as unknown as Plants;
  const use = (who: Mobile, it: Thing): void =>
    void s.scripts.use(who, s.world.items.get(it.serial)!);
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  return { s, being, plants, use, press };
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

test('a New Magincia mound left unplanted at a restart goes, and its planter may till again', async () => {
  const first = await world('hs');
  const pat = first.s.person(1, 'Pat', 20, 20);
  const hoe = first.being(pat).give('hoe')!;
  first.use(pat, hoe);
  first.s.pick(pat, { x: 20, y: 21 });
  first.s.clock.advance(1000);
  const mound = (s: Scene) =>
    s.world.items
      .at(0, 20, 21)
      .map((one) => s.scripts.thing(one))
      .find((one) => one.kind === 'plant');
  assert.ok(mound(first.s));
  const { s, use } = await world('hs', [], first.s.restart());
  assert.equal(mound(s), undefined, 'the mound outlasts no restart');
  const again = s.enter(pat.serial)!;
  use(again, s.scripts.thing(s.world.items.get(hoe.serial)!));
  s.pick(again, { x: 22, y: 21 });
  assert.equal(s.clilocs(again).at(-1), 1150492, 'You till a small area to plant.');
});

test('a dead New Magincia plant at a restart waits to be cleared, and then frees its planter', async () => {
  const first = await world('hs');
  const pat = first.s.person(1, 'Pat', 20, 20);
  const hoe = first.being(pat).give('hoe')!;
  first.use(pat, hoe);
  first.s.pick(pat, { x: 20, y: 21 });
  first.s.clock.advance(1000);
  const plant = first.s.world.items
    .at(0, 20, 21)
    .map((one) => first.s.scripts.thing(one))
    .find((one) => one.kind === 'plant')!;
  // Dead: twigs to be cleared in two minutes.
  const kept = plant.data['plant'] as { magincia: Record<string, unknown> };
  plant.set('plant', { ...kept, magincia: { ...kept.magincia, goesAt: Date.now() + 120_000 } });
  const { s, use } = await world('hs', [], first.s.restart());
  assert.ok(s.world.items.get(plant.serial), 'still there until it is cleared');
  const again = s.enter(pat.serial)!;
  const tool = () => s.scripts.thing(s.world.items.get(hoe.serial)!);
  use(again, tool());
  s.pick(again, { x: 22, y: 21 });
  assert.equal(s.clilocs(again).at(-1), 1150459, 'still waiting');
  laterBy(130_000, () => s.clock.advance(61_000));
  assert.equal(s.world.items.get(plant.serial), undefined, 'cleared away');
  use(again, tool());
  s.pick(again, { x: 22, y: 21 });
  assert.equal(s.clilocs(again).at(-1), 1150492, 'its planter may till again');
});

test('orange petals: from Stygian Abyss a deadly poison overcomes them one bite in four, with their icon gone', async () => {
  for (const era of ['ml', 'sa'] as const) {
    const { s, being, plants, use } = await world(era);
    const pat = s.person(1, 'Pat', 40, 40);
    const petals = being(pat).give('orange petals', 2)!;
    use(pat, petals);
    const icon = () => being(pat).buffs.some((one) => one.icon === 0x44a);
    assert.equal(icon(), era === 'sa', `${era}: the icon`);
    // A lucky bite is shrugged off in either era.
    assert.equal(
      withLuck(0.5, () => plants().resistsPoison(being(pat), 3)),
      true,
    );
    // An unlucky one overcomes them from Stygian Abyss only.
    const resisted = withLuck(0.1, () => plants().resistsPoison(being(pat), 3));
    assert.equal(resisted, era !== 'sa', era);
    if (era === 'sa') {
      assert.equal(s.clilocs(pat).at(-1), 1053093);
      assert.equal(icon(), false);
      assert.equal(plants().resistsPoison(being(pat), 1), false, 'spent');
    }
    // A lesser poison never overcomes them.
    if (era === 'ml')
      assert.equal(
        withLuck(0.1, () => plants().resistsPoison(being(pat), 2)),
        true,
      );
  }
});

test("under a gardener's contract nothing is poured on a plant, its dirt reads soft, and it grows as a healthy plant does", async () => {
  const { s, being, plants, use, press } = await world('hs');
  const pat = s.person(1, 'Pat', 20, 20);
  const plant = being(pat).drop('plant')!;
  plant.setFixed(true);
  const base = plants().stateOf(plant)!;
  const set = (status: number, growth: Record<string, unknown>) =>
    plant.set('plant', {
      status,
      type: 'fern',
      hue: 'red',
      showType: true,
      level: 'owner',
      magincia: { owner: pat.serial, ownerName: 'Pat', planted: Date.now(), contract: Date.now() },
      growth: { ...base.growth, ...growth },
    });
  set(3, { water: 0, hits: 20 });
  assert.match(plants().stateOf(plant)!.name, /soft dirt/);
  s.give(pat, PITCHER_OF_WATER);
  use(pat, plant);
  press(pat, 6);
  assert.equal(s.clilocs(pat).at(-1), 1150619, "You don't need to water it.");
  assert.equal(plants().stateOf(plant)!.growth!['water'], 0, 'nothing poured');
  // Healthy, it grows a stage; not healthy, it does not.
  set(3, { water: 2, hits: 20, next: 0 });
  laterBy(DAY + 1000, () => withLuck(0.99, () => plants().grow(plant)));
  assert.equal(plants().stateOf(plant)!.status, 4);
  set(3, { water: 2, hits: 1, next: 0 });
  laterBy(DAY + 1000, () => withLuck(0.99, () => plants().grow(plant)));
  assert.equal(plants().stateOf(plant)!.status, 3);
  assert.equal(plants().stateOf(plant)!.growth!['indicator'], 'not healthy');
});

test('a wild tiger carries a peculiar seed one time in three from Time of Legends, of a weighted group', async () => {
  const { s } = await world('tol', ['wildtiger']);
  const hunter = s.person(1, 'Hunter', 30, 30);
  const seedsFrom = (luck: number, x: number): Thing[] => {
    const tiger = s.npcs.spawn('wildtiger', { map: 0, x, y: 32, z: 0 }, 0)!;
    withLuck(luck, () => s.combat.kill(tiger, hunter));
    const body = s.world.items.at(0, x, 32).find((one) => one.itemId === 0x2006);
    return s.world.items
      .childrenOf(body?.serial ?? 0)
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.kind === 'seed');
  };
  const seeds = seedsFrom(0, 30);
  assert.equal(seeds.length, 1);
  // The first group, which every roll of nought falls in.
  assert.ok(
    ['flowering cactus', 'flax', 'foxglove', 'hops east', 'orfleur', 'cocoa tree'].includes(
      String(seeds[0]!.data['plantType']),
    ),
  );
  assert.equal(seedsFrom(0.5, 34).length, 0, 'two times in three none');
});

test('a plant locked down at Guild Members asks the house who its guild lets in', async () => {
  const { s, being, plants } = await world('se');
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  const plant = being(owner).give('plant')!;
  const item = s.world.items.get(plant.serial)!;
  s.world.items.move(item, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
  s.scripts.heard(owner, 'I wish to lock this down');
  s.pick(owner, item);
  assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
  plant.set('plant', { ...(plant.data['plant'] as object), level: 'guild' });
  const guildmate = s.person(2, 'Guildmate', 41, 41);
  const real = s.world.services.get('houses') as unknown as Record<string, unknown>;
  const asked: string[] = [];
  s.world.services.set('houses', {
    ...real,
    secureAccess: (by: Being, _house: number, level: string) => {
      asked.push(level);
      return by.serial === guildmate.serial;
    },
  } as never);
  assert.equal(plants().mayTend(plant, being(guildmate)), true);
  assert.deepEqual(asked, ['guild']);
});
