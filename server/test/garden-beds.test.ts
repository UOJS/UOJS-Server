import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { readGump } from '@uojs/protocol';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('garden-beds');

/** Raised garden beds (High Seas, Publish 70.0.4): a house's add-on whose plots plants grow in without care. */

const FERTILE_DIRT = 0x0f81;
const DAY = 23 * 3600 * 1000;
const DIRT_WINDOW = 0x7f8f;

interface Plants {
  stateOf(thing: Thing):
    | {
        status: number;
        bed?: { piece: number };
        growth?: { fertile: boolean; hits: number; availableResources: number };
      }
    | undefined;
  grow(plant: Thing, force?: boolean): void;
  potBed(pieces: readonly number[]): Thing[];
}

/** The test map's house at 40, 40 (inside 39..41 by 39..41, its door at 40, 42), and a small bed at 39, 39. */
async function garden() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const owner = s.person(1, 'Owner', 40, 46);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const useThing = (m: Mobile, thing: Thing): void =>
    void s.scripts.use(m, s.world.items.get(thing.serial)!);
  const home = being(owner).give('stone-and-plaster house deed', 1)!;
  useThing(owner, home);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  s.world.relocate(owner, { x: 41, y: 40, z: 0 });
  /** The buttons that answer of the window last sent to someone: where each stands and its number. */
  const buttons = (m: Mobile): { x: number; y: number; id: number }[] => {
    const packet = [...s.packets(m, 0xb0), ...s.packets(m, 0xdd)].at(-1)!;
    return [...readGump(packet).layout.matchAll(/\{\s*button\s+([^}]*)\}/gi)]
      .map((found) => found[1]!.trim().split(/\s+/).map(Number))
      .filter((args) => args[4] === 1 && args[6]! > 0)
      .map((args) => ({ x: args[0]!, y: args[1]!, id: args[6]! }));
  };
  const press = (m: Mobile, button: number, kind?: number): void => {
    const found = [...m.gumps.entries()]
      .filter(
        ([, g]) => kind === undefined || (g.typeId & 0xffff) === kind || g.typeId === kind + 0x5000,
      )
      .at(-1);
    assert.ok(found, 'a window is open');
    answerGump(m, found[0], found[1].typeId, { button, switches: [], text: new Map() });
  };
  const deed = being(owner).give('raised garden bed deed', 1)!;
  useThing(owner, deed);
  // Small: the last of the four.
  press(owner, buttons(owner)[3]!.id);
  s.pick(owner, { x: 39, y: 39 });
  const pieces = [...s.world.items.all()].filter(
    (item) => item.itemId >= 19234 && item.itemId <= 19242 && item.place.kind === 'world',
  );
  const seed = (m: Mobile, type = 'campion flowers', hue = 'plain'): Thing => {
    const made = being(m).give('seed')!;
    made.set('plantType', type);
    made.set('plantHue', hue);
    return made;
  };
  const sow = (m: Mobile, one: Thing, plot: ItemRecord): void => {
    useThing(m, one);
    s.pick(m, plot);
  };
  const growing = (): Thing[] =>
    [...s.world.items.all()]
      .filter((item) => item.data?.kind === 'plant' && item.place.kind === 'world')
      .map((item) => s.scripts.thing(item));
  const plants = s.world.services.get('plants') as unknown as Plants;
  const setList = (key: 'coOwners' | 'friends', who: Mobile): void => {
    const at = `house:${house.serial}`;
    const kept = s.world.scriptData.get('houses')?.get(at) as Record<string, number[]>;
    s.world.setScriptData('houses', at, { ...kept, [key]: [...(kept[key] ?? []), who.serial] });
  };
  return {
    s,
    owner,
    being,
    house,
    pieces,
    seed,
    sow,
    growing,
    plants,
    press,
    buttons,
    useThing,
    setList,
  };
}

describe('raised garden beds', () => {
  test('a small bed has four plots; a seed in one grows a stage a day without care, ill of nothing', async () => {
    const { s, owner, pieces, seed, sow, growing, plants } = await garden();
    assert.deepEqual(pieces.map((one) => one.itemId).sort(), [19234, 19235, 19238, 19239]);
    const plot = pieces[0]!;
    sow(owner, seed(owner), plot);
    assert.equal(s.clilocs(owner).at(-1), 1150442);
    const [plant] = growing();
    assert.ok(plant?.fixed);
    assert.equal(plant.graphic, 0x0913);
    assert.equal(plants.stateOf(plant)?.status, 1);
    sow(owner, seed(owner), plot);
    assert.equal(s.clilocs(owner).at(-1), 1150367, 'one to a plot');
    const looks: number[] = [];
    const realNow = Date.now;
    for (let day = 1; day <= 8; day++) {
      Date.now = () => realNow() + day * (DAY + 60_000);
      try {
        plants.grow(plant);
      } finally {
        Date.now = realNow;
      }
      looks.push(plant.graphic);
      const { status }: { status: number } = plants.stateOf(plant)!;
      assert.equal(status, 1 + day);
    }
    assert.deepEqual(looks.slice(0, 5), [0x0c7e, 0x0c7e, 0x0c62, 0x0c62, 0x0c62]);
  });

  test('fertile dirt in the pack is asked after, and twenty taken if wanted', async () => {
    const { s, owner, pieces, seed, sow, growing, plants, press } = await garden();
    const dirt = s.give(owner, FERTILE_DIRT, 34);
    sow(owner, seed(owner), pieces[0]!);
    assert.equal(growing().length, 0, 'asked first');
    press(owner, 1, DIRT_WINDOW);
    assert.equal(plants.stateOf(growing()[0]!)?.growth?.fertile, true);
    assert.equal(dirt.amount, 14);
    sow(owner, seed(owner), pieces[1]!);
    press(owner, 1, DIRT_WINDOW);
    assert.equal(s.clilocs(owner).at(-1), 1150366, 'not enough left');
    assert.equal(growing().length, 1);
  });

  test('a co-owner plants and tends their own, the owner every one, a stranger none; the bed stays while they grow', async () => {
    const {
      s,
      owner,
      being,
      pieces,
      seed,
      sow,
      growing,
      plants,
      press,
      buttons,
      useThing,
      setList,
    } = await garden();
    const friend = s.person(2, 'Stranger', 41, 39);
    sow(friend, seed(friend), pieces[0]!);
    assert.equal(s.clilocs(friend).at(-1), 500364);
    setList('coOwners', friend);
    sow(friend, seed(friend), pieces[0]!);
    sow(owner, seed(owner), pieces[1]!);
    const theirs = growing().find((one) => plants.stateOf(one)?.bed?.piece === pieces[0]!.serial)!;
    const own = growing().find((one) => plants.stateOf(one)?.bed?.piece === pieces[1]!.serial)!;
    useThing(friend, own);
    assert.equal(s.clilocs(friend).at(-1), 1150511, 'not their plot');
    // An axe does not take up a bed with plants in it.
    const axe = being(owner).give(0x0f43, 1)!;
    useThing(owner, axe);
    s.pick(owner, pieces[2]!);
    assert.equal(s.clilocs(owner).at(-1), 1150383);
    // The owner empties both: a seed still in the ground comes back.
    for (const one of [theirs, own]) {
      useThing(owner, one);
      press(owner, buttons(owner).at(-1)!.id);
      press(owner, 3);
      assert.equal(one.exists, false);
    }
    const seeds = being(owner)
      .pack!.contents()
      .filter((one) => one.kind === 'seed');
    assert.equal(
      seeds.reduce((n, one) => n + one.amount, 0),
      2,
    );
    useThing(owner, axe);
    s.pick(owner, pieces[2]!);
    assert.ok(
      being(owner)
        .pack!.contents()
        .some((one) => one.kind === 'raised garden bed deed'),
      'taken up again',
    );
  });

  test('a bed packed away as its house is made anew leaves its plants in bowls', async () => {
    const { s, owner, pieces, seed, sow, growing, plants } = await garden();
    sow(owner, seed(owner), pieces[0]!);
    const plant = growing()[0]!;
    assert.deepEqual(
      plants.potBed(pieces.map((one) => one.serial)).map((one) => one.serial),
      [plant.serial],
    );
    assert.equal(plant.graphic, 0x1602, 'a bowl of dirt');
    assert.equal(plant.fixed, false);
    assert.equal(plants.stateOf(plant)?.bed, undefined);
    sow(owner, seed(owner), pieces[0]!);
    assert.equal(s.clilocs(owner).at(-1), 1150442, 'the plot is free');
  });

  test('a plant set to decorative goes to the pack and frees its plot', async () => {
    const { s, owner, being, pieces, seed, sow, growing, plants, useThing, press, buttons } =
      await garden();
    sow(owner, seed(owner), pieces[0]!);
    const plant = growing()[0]!;
    const kept = plant.data['plant'] as { status: number };
    plant.set('plant', { ...kept, status: 9 });
    useThing(owner, plant);
    press(owner, 1); // Reproduction.
    press(owner, buttons(owner).find((one) => one.x === 212 && one.y === 67)!.id);
    press(owner, 3);
    assert.equal(plants.stateOf(plant)?.status, 10);
    assert.equal(plants.stateOf(plant)?.bed, undefined);
    assert.ok(plant.isWithin(being(owner).pack!) && !plant.fixed);
    sow(owner, seed(owner), pieces[0]!);
    assert.equal(s.clilocs(owner).at(-1), 1150442, 'planted again');
  });
});
