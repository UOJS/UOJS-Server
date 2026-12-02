import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { seedName } from '../scripts/game/features/plants/_data.ts';

const DAY = 23 * 3600 * 1000;
const PITCHER_OF_WATER = 0x1f9d;
const FERTILE_DIRT = 0x0f81;
const BOTTLE = 0x0f0e;

interface PlantState {
  status: number;
  type: string;
  hue: string;
  showType: boolean;
  level: string;
  health: string;
  name: string;
  growth?: Record<string, number | boolean | string>;
}
interface Plants {
  stateOf(thing: Thing): PlantState | undefined;
  grow(plant: Thing, force?: boolean): void;
  petalsOn(who: unknown): boolean;
  thingMenu(viewer: unknown, thing: Thing): { cliloc: number }[];
}

async function world(era?: EraKey, creatures: readonly string[] = []) {
  const s = scene();
  if (creatures.length > 0)
    for (const kind of await bestiary()) if (creatures.includes(kind.key)) s.scripts.builtin(kind);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  // A patch of dirt at 12, 14, furrows at 14, 14, sand at 16, 14 and a swamp at 18, 14.
  const land = terrain.tiles.landId.bind(terrain.tiles);
  const patches: Record<string, number> = {
    '12,14': 0x71,
    '14,14': 0x9,
    '16,14': 0x16,
    '18,14': 0x9c4,
  };
  terrain.tiles.landId = (x: number, y: number) => patches[`${x},${y}`] ?? land(x, y);
  await s.scripts.load(null);
  const plants = s.world.services.get('plants') as unknown as Plants;
  const being = (m: Mobile) => s.scripts.being(m);
  const thing = (serial: number) => s.scripts.thing(s.world.items.get(serial)!);
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  const use = (who: Mobile, it: Thing): void =>
    void s.scripts.use(who, s.world.items.get(it.serial)!);
  const packed = (who: Mobile, kind: string): Thing[] => {
    const all = (where: Thing | undefined): Thing[] =>
      (where?.contents() ?? []).flatMap((one) => [one, ...all(one)]);
    return all(being(who).pack).filter((one) => one.kind === kind);
  };
  /** A plant set up as wanted, in someone's pack. */
  const planted = (
    who: Mobile,
    status: number,
    type: string,
    hue: string,
    growth: Record<string, unknown> = {},
  ): Thing => {
    const plant = being(who).give('plant')!;
    const base = plants.stateOf(plant)!;
    plant.set('plant', {
      status,
      type,
      hue,
      showType: false,
      level: 'owner',
      growth: { ...base.growth, water: 2, hits: 10 + status * 2, ...growth },
    });
    return plant;
  };
  return { s, plants, being, thing, press, use, packed, planted };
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

describe('plants', () => {
  test('a plant bowl is filled from a patch of dirt, or from forty fertile dirt; grass and too little dirt will not do', async () => {
    const { s, plants, being, use, packed } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const bowl = being(who).give('plant bowl')!;
    use(who, bowl);
    assert.equal(s.clilocs(who).at(-1), 1061897, 'Choose a patch of dirt to scoop up.');
    s.pick(who, { x: 13, y: 12 });
    assert.equal(s.clilocs(who).at(-1), 1061893, 'grass is not fresh dirt');
    use(who, bowl);
    s.pick(who, { x: 12, y: 14 });
    assert.equal(s.clilocs(who).at(-1), 1061895, 'You fill the bowl with fresh dirt.');
    assert.equal(bowl.exists, false, 'the bowl is used up');
    const [dirt] = packed(who, 'plant');
    assert.ok(dirt);
    assert.equal(plants.stateOf(dirt)?.name, 'a bowl of hard dirt');
    assert.equal(plants.stateOf(dirt)?.growth?.['fertile'], false);

    // Fertile dirt: forty of it.
    const another = being(who).give('plant bowl')!;
    const few = s.scripts.thing(s.give(who, FERTILE_DIRT, 39));
    use(who, another);
    s.pick(who, s.world.items.get(few.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1061896, 'You need more dirt to fill a plant bowl!');
    const more = s.scripts.thing(s.give(who, FERTILE_DIRT, 45));
    use(who, another);
    s.pick(who, s.world.items.get(more.serial)!);
    assert.equal(more.amount, 5, 'forty taken');
    const fertile = packed(who, 'plant').find((one) => one.serial !== dirt.serial)!;
    assert.equal(plants.stateOf(fertile)?.growth?.['fertile'], true);

    // Out of reach.
    const third = being(who).give('plant bowl')!;
    use(who, third);
    s.pick(who, { x: 18, y: 14 });
    assert.equal(s.clilocs(who).at(-1), 502825, 'That location is too far away');
  });

  test('a seed goes in softened dirt; water from the window softens it, and growing takes the days ServUO takes', async () => {
    const { s, plants, being, use, press, packed } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const bowl = being(who).give('plant')!;
    const seed = being(who).give('seed')!;
    s.clock.advance(50);
    assert.ok(
      ['campion flowers', 'fern', 'tribarrel cactus'].includes(String(seed.data['plantType'])),
      'a first-generation seed',
    );
    assert.match(seed.name, / seed$/, 'named for its colour');
    use(who, seed);
    s.pick(who, s.world.items.get(bowl.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1061920, 'The dirt needs to be softened first.');

    // Water, from a pitcher in the pack, by the window's water button.
    const pitcher = s.scripts.thing(s.give(who, PITCHER_OF_WATER));
    use(who, bowl);
    press(who, 6);
    assert.equal(s.clilocs(who).at(-1), 1061858, 'You soften the dirt with water.');
    press(who, 6);
    assert.equal(plants.stateOf(bowl)?.growth?.['water'], 2);
    assert.equal(pitcher.data['quantity'], 3, 'two pourings out of the pitcher');
    assert.equal(plants.stateOf(bowl)?.name, 'a bowl of soft dirt');

    use(who, seed);
    s.pick(who, s.world.items.get(bowl.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1061922, 'You plant the seed in the bowl of dirt.');
    assert.equal(seed.exists, false);
    assert.equal(plants.stateOf(bowl)?.status, 1);
    assert.match(plants.stateOf(bowl)!.name, /^a bowl of soft dirt with a vibrant .+ seed$/);
    // Another seed will not go in.
    const second = being(who).give('seed')!;
    use(who, second);
    s.pick(who, s.world.items.get(bowl.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1080389, 'This bowl of dirt already has a seed in it!');

    // Not yet a day: it waits.
    plants.grow(bowl);
    assert.equal(plants.stateOf(bowl)?.growth?.['indicator'], 'delay');
    // A day on, kept watered and lucky with pests: a stage a day, to the ninth.
    for (let day = 1; day <= 8; day++) {
      laterBy(day * DAY + 1000, () => withLuck(0.99, () => plants.grow(bowl)));
      const now = plants.stateOf(bowl)!;
      assert.equal(now.status, 1 + day, `day ${day}`);
      assert.equal(now.growth?.['indicator'], 'grown');
      assert.equal(now.growth?.['water'], 2, 'neither dried out nor drowned');
    }
    const grown = plants.stateOf(bowl)!;
    assert.equal(
      grown.growth?.['pollinated'],
      true,
      'at the ninth stage it is pollinated by itself',
    );
    assert.equal(
      s.world.items.get(bowl.serial)!.itemId,
      { 'campion flowers': 0x0c83, fern: 0x0c9f, 'tribarrel cactus': 0x0d27 }[grown.type],
      'grown into its kind',
    );
    assert.match(grown.name, /^a vibrant .+ plant$/);
    void packed;
  });

  test('a plant out of the pack and not locked down does not grow; locked down, it grows within the minute it is due', async () => {
    const { s, plants, being, planted } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const loose = planted(who, 3, 'fern', 'plain');
    loose.place({ map: 0, x: 13, y: 12, z: 0 });
    laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(loose)));
    assert.equal(plants.stateOf(loose)?.growth?.['indicator'], 'invalid');
    assert.equal(plants.stateOf(loose)?.status, 3);

    const locked = planted(who, 3, 'fern', 'plain');
    locked.place({ map: 0, x: 14, y: 12, z: 0 });
    locked.setFixed(true);
    locked.set('lockedDown', who.serial);
    laterBy(DAY + 1000, () => withLuck(0.99, () => s.clock.advance(61_000)));
    assert.equal(plants.stateOf(locked)?.status, 4, 'it grew when its day came round');
    assert.equal(plants.stateOf(locked)?.growth?.['indicator'], 'grown');

    // One in the pack is looked at when its owner comes in.
    const carried = planted(who, 2, 'fern', 'plain');
    laterBy(DAY + 1000, () =>
      withLuck(0.99, () =>
        s.world.events.emit('player.enter', { serial: who.serial, name: who.name }),
      ),
    );
    assert.equal(plants.stateOf(carried)?.status, 3);
    void being;
  });

  test('potions: greater ones are poured and their bottles given back, weak ones refused, two of a kind at most; they cure what ails it', async () => {
    const { s, plants, being, use, press, planted } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const dirt = being(who).give('plant')!;
    being(who).give('greater heal potion');
    use(who, dirt);
    press(who, 9);
    assert.equal(
      s.clilocs(who).at(-1),
      1053066,
      'You should only pour potions on a plant or seed!',
    );

    const plant = planted(who, 4, 'fern', 'plain', { infestation: 2, fungus: 1 });
    being(who).give('heal potion');
    use(who, plant);
    s.clock.advance(1000);
    // Greater heal first: it is found in the pack.
    press(who, 9);
    assert.equal(s.clilocs(who).at(-1), 1053067, 'You pour the potion over the plant.');
    assert.equal(plants.stateOf(plant)?.growth?.['healPotion'], 1);
    assert.ok(
      being(who)
        .pack!.contents()
        .some((one) => one.graphic === BOTTLE && !one.kind),
      'the empty bottle back',
    );
    // Only a weak one left: refused when poured on it.
    press(who, 9);
    assert.ok(
      s.clilocs(who).includes(1061884),
      "You don't have any strong potions of that type in your pack.",
    );
    assert.equal(
      s.clilocs(who).at(-1),
      1060808,
      'Target the container you wish to use to water the plant.',
    );
    const weak = being(who)
      .pack!.contents()
      .find((one) => one.kind === 'heal potion')!;
    s.pick(who, s.world.items.get(weak.serial)!);
    assert.equal(
      s.clilocs(who).at(-1),
      1053068,
      'This potion is not powerful enough to use on a plant!',
    );

    // Two greater poisons kill the pests; a third will not go on.
    being(who).give('greater poison potion', 1);
    being(who).give('deadly poison potion', 1);
    being(who).give('greater poison potion', 1);
    press(who, 7);
    press(who, 7);
    press(who, 7);
    assert.equal(
      s.clilocs(who).at(-1),
      1053065,
      'The plant is already soaked with this type of potion!',
    );
    being(who).give('greater cure potion');
    press(who, 8);
    laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(plant)));
    const now = plants.stateOf(plant)!.growth!;
    assert.equal(now['infestation'], 0, 'the pests are dead');
    assert.equal(now['fungus'], 0, 'the fungus is gone');
    assert.equal(now['poisonPotion'], 0);
    assert.equal(now['poison'], 0, 'the poison potions were all needed');
  });

  test('ills hurt a plant until it dies: back to dirt before it is grown, dead twigs after', async () => {
    const { s, plants, planted } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const young = planted(who, 3, 'fern', 'plain', {
      infestation: 2,
      fungus: 2,
      poison: 2,
      disease: 2,
      water: 0,
      hits: 3,
    });
    laterBy(DAY + 1000, () => withLuck(0.5, () => plants.grow(young)));
    assert.equal(plants.stateOf(young)?.status, 0, 'a bowl of dirt again');
    assert.equal(plants.stateOf(young)?.growth?.['hits'], 10, 'with its health back');

    const old = planted(who, 8, 'fern', 'plain', { infestation: 2, fungus: 2, water: 4, hits: 3 });
    laterBy(DAY + 1000, () => withLuck(0.5, () => plants.grow(old)));
    assert.equal(plants.stateOf(old)?.status, 11, 'dead twigs');
    assert.equal(s.world.items.get(old.serial)!.itemId, 0x1b9d);
    assert.equal(plants.stateOf(old)?.name, 'twigs');
  });

  test('pollen crosses two grown plants; a ninth-stage plant bears seeds and, of the right colour, resources', async () => {
    const { s, plants, use, press, planted, packed } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const red = planted(who, 7, 'campion flowers', 'red');
    const blue = planted(who, 7, 'fern', 'blue');
    use(who, red);
    press(who, 1); // Reproduction
    press(who, 5); // Gather pollen
    assert.equal(
      s.clilocs(who).at(-1),
      1053054,
      'Target the plant you wish to cross-pollinate to.',
    );
    withLuck(0.5, () => s.pick(who, s.world.items.get(blue.serial)!));
    assert.equal(s.clilocs(who).at(-1), 1053076, 'You successfully cross-pollinate the plant.');
    const crossed = plants.stateOf(blue)!.growth!;
    assert.equal(crossed['pollinated'], true);
    assert.equal(crossed['seedType'], 'lilies', 'halfway between campion flowers and the fern');
    assert.equal(crossed['seedHue'], 'purple', 'red and blue make purple');
    // Already pollinated.
    press(who, 5);
    s.pick(who, s.world.items.get(blue.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1053072, 'This plant has already been pollinated!');

    // A mutated plant gives none.
    const black = planted(who, 7, 'fern', 'black');
    use(who, black);
    press(who, 1);
    press(who, 5);
    assert.equal(s.clilocs(who).at(-1), 1053050, 'You cannot gather pollen from a mutated plant!');

    // Bright red elephant ears at the ninth stage: a seed and red leaves a day.
    const ears = planted(who, 9, 'elephant ear plant', 'bright red', {
      pollinated: true,
      seedType: 'elephant ear plant',
      seedHue: 'bright red',
    });
    laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(ears)));
    assert.equal(plants.stateOf(ears)?.growth?.['availableSeeds'], 1);
    assert.equal(plants.stateOf(ears)?.growth?.['availableResources'], 1);
    assert.equal(plants.stateOf(ears)?.growth?.['leftResources'], 7);
    use(who, ears);
    press(who, 1);
    press(who, 8); // Gather seeds (with the decorative button, at the ninth stage)
    assert.equal(s.clilocs(who).at(-1), 1053063, 'You gather seeds from the plant.');
    const seed = packed(who, 'seed')[0]!;
    assert.equal(seed.data['showType'], true);
    assert.equal(seed.name, 'bright red elephant ear plant seed');
    press(who, 7); // Gather resources
    assert.equal(s.clilocs(who).at(-1), 1053059, 'You gather resources from the plant.');
    assert.equal(packed(who, 'red leaves').length, 1);
    press(who, 7);
    assert.equal(s.clilocs(who).at(-1), 1053056, 'This plant has no resources to gather!');
  });

  test('set to decorative it needs nothing again; emptied before it is a plant, the seed comes back with the bowl', async () => {
    const { s, plants, use, press, planted, packed } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const tall = planted(who, 9, 'snowdrops', 'yellow');
    use(who, tall);
    press(who, 1);
    press(who, 2); // Set to decorative
    press(who, 3); // Ok
    assert.equal(s.clilocs(who).at(-1), 1053077, 'You prune the plant.');
    assert.equal(plants.stateOf(tall)?.status, 10);
    assert.equal(plants.stateOf(tall)?.growth, undefined);
    assert.equal(plants.stateOf(tall)?.name, 'a decorative yellow snowdrops');
    const gumps = who.gumps.size;
    use(who, tall);
    assert.equal(who.gumps.size, gumps, 'a decorative plant opens nothing');

    const sapling = planted(who, 2, 'poppies', 'red');
    use(who, sapling);
    press(who, 12); // Empty the bowl
    press(who, 3); // Ok
    assert.equal(sapling.exists, false);
    assert.equal(packed(who, 'plant bowl').length, 1, 'the bowl back');
    const seed = packed(who, 'seed')[0];
    assert.equal(seed?.data['plantType'], 'poppies');
    assert.equal(seed?.data['plantHue'], 'red');
  });

  test("locked down in a house, a plant is its owner's to tend; from Age of Shadows on its access level lets others", async () => {
    const s = scene();
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
    s.world.setEra('aos', { by: 'a test', backup: null });
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    await s.scripts.load(null);
    const plants = s.world.services.get('plants') as unknown as Plants;
    const owner = s.person(1, 'Owner', 40, 46);
    const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const plant = s.scripts.being(owner).give('plant')!;
    plant.place({ map: 0, x: 41, y: 40, z: 0 });
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(plant.serial)!);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
    const visitor = s.person(2, 'Visitor', 40, 39);
    s.scripts.use(visitor, s.world.items.get(plant.serial)!);
    assert.equal(s.clilocs(visitor).at(-1), 1061856, 'only for the owner, until it is set');
    const menu = plants.thingMenu(s.scripts.being(owner), plant);
    assert.equal(menu[0]?.cliloc, 3006203, 'Set Access Level');
    assert.deepEqual(plants.thingMenu(s.scripts.being(visitor), plant), [], 'not for a visitor');
    (menu[0] as unknown as { run(): void }).run();
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    s.answer(owner, serial, open.typeId, 4); // Anyone
    assert.equal(plants.stateOf(plant)?.level, 'anyone');
    const before = visitor.gumps.size;
    s.scripts.use(visitor, s.world.items.get(plant.serial)!);
    assert.equal(visitor.gumps.size, before + 1, 'the plant window opens to anyone now');
  });

  test('red leaves seal a book; an orange petal keeps poison off; a green thorn in dirt brings up reagents, in sand a hole to the hive', async () => {
    const { s, plants, being, use } = await world();
    const who = s.person(1, 'Gardener', 12, 12);
    const leaves = being(who).give('red leaves')!;
    const book = s.scripts.thing(s.give(who, 0x0ff1));
    use(who, leaves);
    s.pick(who, s.world.items.get(book.serial)!);
    assert.equal(
      s.clilocs(who).at(-1),
      1061910,
      'You seal the ink to the page using wax from the red leaf.',
    );
    const books = s.world.services.get('books') as unknown as {
      read(book: Thing): { writable: boolean };
    };
    assert.equal(books.read(book).writable, false);

    const petal = being(who).give('orange petals')!;
    use(who, petal);
    assert.equal(s.clilocs(who).at(-1), 1061905, 'You eat the orange petal.');
    assert.equal(plants.petalsOn(being(who)), true);
    being(who).poison(3);
    s.clock.advance(5_000);
    assert.equal(being(who).poisoned, false, 'the deadly poison is shrugged off');
    assert.ok(
      s.clilocs(who).includes(1053092),
      'You feel yourself resisting the effects of the poison',
    );
    s.clock.advance(300_000);
    assert.equal(plants.petalsOn(being(who)), false, 'five minutes, and it wears off');

    const thorn = being(who).give('green thorns')!;
    use(who, thorn);
    s.pick(who, { x: 13, y: 12 });
    assert.equal(s.clilocs(who).at(-1), 1061913, 'useless on grass');
    use(who, thorn);
    s.pick(who, { x: 12, y: 14 });
    assert.equal(
      s.clilocs(who).at(-1),
      1061914,
      'You push the strange green thorn into the ground',
    );
    assert.equal(thorn.exists, false);
    const reagents = (): number =>
      [...s.world.items.all()].filter(
        (one) =>
          one.place.kind === 'world' &&
          [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d, FERTILE_DIRT].includes(
            one.itemId,
          ),
      ).length;
    s.clock.advance(30_000);
    assert.ok(reagents() >= 4, `the ground erupts with reagents: ${reagents()}`);
    const another = being(who).give('green thorns')!;
    use(who, another);
    assert.equal(
      s.clilocs(who).at(-1),
      1061908,
      'You must wait a while before planting another thorn.',
    );

    s.clock.advance(181_000);
    s.world.relocate(who, { x: 16, y: 12, z: 0 });
    use(who, another);
    s.pick(who, { x: 16, y: 14 });
    s.clock.advance(20_000);
    const hole = [...s.world.items.all()].find((one) => one.data?.['kind'] === 'solen hole');
    assert.ok(hole, 'the sand collapses into a hole');
    s.world.maps.set(0, {
      id: 0,
      name: 'Felucca',
      fileIndex: 0,
      width: 7168,
      height: 4096,
      tiles: undefined,
    });
    s.scripts.use(who, hole);
    assert.deepEqual([who.x, who.y], [5738, 1856], 'down into the solen hive');
  });

  test('seeds and fertile dirt come from bog things and earth elementals; gardeners sell plant bowls', async () => {
    const { s } = await world();
    for (const kind of await bestiary())
      if (['bogthing', 'earthelemental'].includes(kind.key)) s.scripts.builtin(kind);
    await s.scripts.load(null);
    const hunter = s.person(1, 'Hunter', 30, 30);
    const corpse = (kind: string, x: number) => {
      const made = s.npcs.spawn(kind, { map: 0, x, y: 32, z: 0 }, 0);
      assert.ok(made, kind);
      withLuck(0.5, () => s.combat.kill(made, hunter));
      const body = s.world.items.at(0, x, 32).find((one) => one.itemId === 0x2006);
      assert.ok(body, `a body for the ${kind}`);
      return s.world.items.childrenOf(body.serial);
    };
    const bog = corpse('bogthing', 30);
    const seeds = bog.filter((one) => one.data?.['kind'] === 'seed');
    assert.equal(seeds.length, 2, 'two seeds on a bog thing');
    assert.ok(
      ['campion flowers', 'fern', 'tribarrel cactus'].includes(
        String(seeds[0]!.data?.props?.['plantType']),
      ),
    );
    assert.ok(
      corpse('earthelemental', 34).some(
        (one) => one.itemId === FERTILE_DIRT && one.amount >= 1 && one.amount <= 4,
      ),
      'fertile dirt on an earth elemental',
    );
    const gardener = s.scripts.engine.makeCreature('gardener', { map: 0, x: 20, y: 20, z: 0 }, 0)!;
    assert.ok(
      gardener.shop?.sells.some((ware) => ware.item === 'plant bowl'),
      'a plant bowl for two gold',
    );
  });
});

/** Everything in someone's pack, however deep. */
function everything(pack: Thing | undefined): Thing[] {
  return (pack?.contents() ?? []).flatMap((one) => [one, ...everything(one)]);
}

describe("the peculiar plants (Publish 55, Mondain's Legacy) and Publish 64's gardening (Stygian Abyss)", () => {
  test('a peculiar seed: named so until it shows, never crossed; flax bears its own seeds, and gives cotton only from Stygian Abyss', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, plants, use, press, planted, packed } = await world(era);
      const who = s.person(1, 'Gardener', 12, 12);
      assert.equal(seedName('flax', 'plain', false), 'peculiar seed');
      assert.equal(seedName('cocoa tree', 'plain', false), 'fragrant seed');
      assert.equal(seedName('hops east', 'plain', true), 'plain hops seed');
      const flax = planted(who, 9, 'flax', 'plain');
      assert.equal(plants.stateOf(flax)?.name, 'a vibrant plain flax plant');
      use(who, flax);
      press(who, 1); // Reproduction
      press(who, 6); // Gather pollen (with the decorative button, at the ninth stage)
      assert.equal(s.clilocs(who).at(-1), 1053050, 'it never crosses');
      // The first look pollinates it of itself, the second bears its seed.
      laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(flax)));
      laterBy(2 * DAY + 2000, () => withLuck(0.99, () => plants.grow(flax)));
      const g = plants.stateOf(flax)!.growth!;
      assert.equal(g['seedType'], 'flax', 'it pollinates itself');
      assert.equal(g['availableSeeds'], 1);
      assert.equal(g['availableResources'], era === 'sa' ? 2 : 0, era);
      use(who, flax);
      press(who, 1);
      withLuck(0.99, () => press(who, 8)); // Gather seeds
      assert.equal(s.clilocs(who).at(-1), 1053063);
      assert.ok(packed(who, 'seed').some((one) => one.name === 'plain flax seed'));
      press(who, 7); // Gather resources
      assert.equal(
        everything(s.scripts.being(who).pack).filter((one) => one.graphic === 0x0df9).length,
        era === 'sa' ? 1 : 0,
        `cotton, ${era}`,
      );
    }
  });

  test("the cocoa tree's pulp from Mondain's Legacy; cypress bark and the sugar canes' sugar from Stygian Abyss; the hedges give nothing", async () => {
    const gives = async (era: EraKey, kind: string): Promise<number> => {
      const { s, plants, planted } = await world(era);
      const who = s.person(1, 'Gardener', 12, 12);
      const plant = planted(who, 9, kind, 'plain');
      laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(plant)));
      return Number(plants.stateOf(plant)!.growth!['availableResources']);
    };
    assert.equal(await gives('ml', 'cocoa tree'), 1);
    assert.equal(await gives('ml', 'twisted cypress'), 0);
    assert.equal(await gives('sa', 'twisted cypress'), 1);
    assert.equal(await gives('sa', 'sugar canes'), 1);
    assert.equal(await gives('sa', 'tall hedge'), 0);
    const { s, use, press, planted, packed, plants } = await world('sa');
    const who = s.person(1, 'Gardener', 12, 12);
    const canes = planted(who, 9, 'sugar canes', 'plain');
    laterBy(DAY + 1000, () => withLuck(0.99, () => plants.grow(canes)));
    use(who, canes);
    press(who, 1);
    press(who, 7);
    assert.equal(packed(who, 'sack of sugar').length, 1);
  });

  test('from Stygian Abyss a seed gathered is one time in twenty a Seed of Renewal', async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { s, use, press, planted, packed } = await world(era);
      const who = s.person(1, 'Gardener', 12, 12);
      const ears = planted(who, 9, 'fern', 'red', {
        pollinated: true,
        seedType: 'fern',
        seedHue: 'red',
        availableSeeds: 2,
      });
      use(who, ears);
      press(who, 1);
      withLuck(0.01, () => press(who, 8));
      assert.equal(
        everything(s.scripts.being(who).pack).filter((one) => one.graphic === 0x5736).length,
        era === 'sa' ? 1 : 0,
        era,
      );
      assert.equal(packed(who, 'seed').length, era === 'sa' ? 0 : 1, era);
    }
  });

  test("their creatures carry a seed of their group from Mondain's Legacy on; the sugar canes' only from Stygian Abyss", async () => {
    for (const era of ['se', 'ml', 'sa'] as const) {
      const { s } = await world(era, ['jukamage', 'titan']);
      const hunter = s.person(1, 'Hunter', 30, 30);
      const seedsOn = (kind: string, x: number, luck: number): Thing[] => {
        const made = s.npcs.spawn(kind, { map: 0, x, y: 32, z: 0 }, 0);
        assert.ok(made, kind);
        withLuck(luck, () => s.combat.kill(made, hunter));
        const body = s.world.items.at(0, x, 32).find((one) => one.itemId === 0x2006);
        return s.world.items
          .childrenOf(body?.serial ?? 0)
          .map((one) => s.scripts.thing(one))
          .filter((one) => one.kind === 'seed');
      };
      const titan = seedsOn('titan', 30, 0);
      assert.equal(titan.length, era === 'se' ? 0 : 1, era);
      if (era !== 'se') {
        assert.equal(titan[0]!.data['plantType'], 'flowering cactus', 'the first of its group');
        assert.equal(titan[0]!.data['showType'], false);
      }
      assert.equal(titan[0]?.name, era === 'se' ? undefined : 'peculiar seed');
      // The juka mage's group has the sugar canes only from Stygian Abyss; every group the cocoa tree.
      const group = (
        s.world.services.get('plants') as unknown as {
          seedGroup(kind: string): string[];
        }
      ).seedGroup('jukamage');
      assert.deepEqual(
        group,
        era === 'se'
          ? []
          : era === 'ml'
            ? ['straight cypress', 'tall hedge', 'hops south', 'cocoa tree']
            : ['straight cypress', 'tall hedge', 'hops south', 'sugar canes', 'cocoa tree'],
        era,
      );
    }
  });
});
