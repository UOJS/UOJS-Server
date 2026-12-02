import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { loadContent } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  ANCIENT_CREATURES,
  ANCIENT_TIERS,
  AQUARIUM_RECIPES,
  EVALUATION_SECONDS,
  FOOD,
  GASP_SECONDS,
  NET_CATCH,
  WATER,
  ancientCatch,
  mostLive,
  netCatch,
  nextFood,
  nextWater,
  rewardOf,
} from '../scripts/game/features/aquariums/_data.ts';
import type { Aquariums, Tank } from '../scripts/game/features/aquariums/index.ts';
import { scene, withLuck } from './support/scene.ts';
import { TileMatrix } from '../src/world/tile-matrix.ts';
import { GRASS, SIZE, WATER as SEA, buildMultiFiles, testTerrain } from './support/terrain.ts';

/**
 * The aquariums: Mondain's Legacy's tank with its creatures, food and water,
 * reckonings, events and rewards, fish bowls, the flake sphere and the
 * aquarium net; and Endless Journey's elegant aquariums of the carpenter's
 * recipes (Publish 106), the ancient net and its 53 creatures, and what an
 * ancient SOS's chest holds now.
 */

const FISHING = SKILL_NAMES.indexOf('Fishing');
const CARPENTRY = SKILL_NAMES.indexOf('Carpentry');
const HATCHET = 0x0f43;
const CRAFTS = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
).crafts;

/** Land to the west, sea from x 7 on. */
function sea(): TileMatrix {
  const blocks = SIZE >> 3;
  const land = Buffer.alloc(blocks * blocks * 196);
  for (let x = 0; x < SIZE; x++)
    for (let y = 0; y < SIZE; y++) {
      const cell = ((x >> 3) * blocks + (y >> 3)) * 196 + 4 + ((y & 7) * 8 + (x & 7)) * 3;
      land.writeUInt16LE(x <= 6 ? GRASS : SEA, cell);
      land.writeInt8(x <= 6 ? 0 : -5, cell + 2);
    }
  const staticIndex = Buffer.alloc(blocks * blocks * 12);
  for (let block = 0; block < blocks * blocks; block++) staticIndex.writeInt32LE(-1, block * 12);
  return new TileMatrix(SIZE, land, staticIndex, Buffer.alloc(0));
}

async function home(era: EraKey = 'ml') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.content = { ...s.world.content, crafts: CRAFTS };
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /aquarium|fishing/i.test(String(one.where))),
    [],
  );
  const owner = s.person(1, 'Owner', 40, 46, { [FISHING]: 100, [CARPENTRY]: 100 });
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  const being = (m: Mobile): Being => s.scripts.being(m);
  const tanks = (): Aquariums => s.world.services.get('aquariums') as unknown as Aquariums;
  /** Uses a tank's deed as its owner (choosing a facing, if asked): the cursor is up for where. */
  const place = (kind: string, _unused?: undefined, facing?: number): void => {
    const made = being(owner).give(kind, 1)!;
    tanks().useDeed(made, being(owner));
    if (facing !== undefined) {
      const [serial, open] = [...owner.gumps.entries()].at(-1)!;
      s.answer(owner, serial, open.typeId, facing + 1);
    }
  };
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const pieces = (): Thing[] =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.kind === 'aquarium piece' && one.exists);
  const head = (): Thing => pieces().find((one) => one.data['aquarium'] !== undefined)!;
  const tank = (): Tank => tanks().stateOf(head())!;
  return { s, owner, being, tanks, place, settle, pieces, head, tank };
}

describe("Mondain's Legacy's aquarium", () => {
  test('placed from its deed in its owner’s house, two pieces, thirty things, full and strong to begin', async () => {
    const h = await home();
    h.place('aquarium north deed');
    h.s.pick(h.owner, { x: 40, y: 39 });
    assert.equal(h.pieces().length, 2);
    const tank = h.tank();
    assert.equal(tank.food.state, FOOD.full);
    assert.equal(tank.water.state, WATER.strong);
    assert.equal(mostLive(FOOD.full, WATER.strong), 30);
    assert.ok(
      h
        .tanks()
        .tooltip(h.head())
        .some((one) => one.cliloc === 1074247),
    );
    assert.ok(h.s.events.some((one) => one.type === 'house.addon.placed'));
  });

  test('a creature in its bowl goes in and the bowl comes back; food and water are counted; taken out gasping, it dies in five minutes', async () => {
    const h = await home();
    h.place('aquarium north deed');
    h.s.pick(h.owner, { x: 40, y: 39 });
    const pack = h.being(h.owner).pack!;
    const bowl = pack.add('fish bowl', 1)!;
    bowl.set('fish', { kind: 'minoc blue fish', graphic: 0x3afe, hue: 0 });
    assert.equal(h.tanks().receive(h.head(), bowl, h.being(h.owner)), false, 'the bowl comes back');
    assert.equal(bowl.data['fish'], undefined);
    assert.equal(h.tank().held.length, 1);
    const food = pack.add('aquarium food', 1)!;
    assert.equal(h.tanks().receive(h.head(), food, h.being(h.owner)), true);
    assert.equal(h.tank().food.added, 1);
    const pitcher = pack.add(0x0ff8, 1)!;
    h.s.world.services.get('beverages');
    (
      h.s.world.services.get('beverages') as unknown as {
        fill(thing: Thing, drink: string, quantity: number): void;
      }
    ).fill(pitcher, 'water', 5);
    h.tanks().receive(h.head(), pitcher, h.being(h.owner));
    assert.equal(h.tank().water.added, 1);
    assert.ok(h.s.clilocs(h.owner).includes(1074260));
    // A stranger may not.
    const stranger = h.s.person(2, 'Stranger', 41, 40);
    const more = h.being(stranger).pack!.add('aquarium food', 1)!;
    assert.equal(h.tanks().receive(h.head(), more, h.being(stranger)), false);
    assert.ok(h.s.clilocs(stranger).includes(1073821));
    // Out of it, with no bowl to spare: into the pack, gasping.
    bowl.remove();
    h.tanks().examine(h.head(), h.being(h.owner));
    const [serial, open] = [...h.owner.gumps.entries()].at(-1)!;
    h.s.answer(h.owner, serial, open.typeId, 1);
    assert.ok(h.s.clilocs(h.owner).includes(1074512));
    const fish = pack.contents().find((one) => one.kind === 'minoc blue fish')!;
    assert.ok(
      h
        .tanks()
        .fishTooltip(fish)
        .some((one) => one.cliloc === 1074507),
      'Gasping for air',
    );
    h.s.clock.advance((GASP_SECONDS + 31) * 1000);
    assert.equal(fish.data['dead'], true);
    assert.equal(fish.graphic, 0x3b0c);
  });

  test('the reckoning: every other day the food and water are judged; kept short, it keeps fewer; a reward with a creature in it', async () => {
    assert.deepEqual(nextFood({ state: FOOD.full, maintain: 2, improve: 4, added: 0 }, 0), {
      state: FOOD.hungry,
      maintain: 3,
      improve: 5,
      added: 0,
    });
    assert.equal(
      nextFood({ state: FOOD.full, maintain: 2, improve: 4, added: 4 }, 0.9).state,
      FOOD.overfed,
    );
    assert.equal(nextFood({ state: FOOD.full, maintain: 2, improve: 4, added: 4 }, 0.9).improve, 0);
    assert.equal(
      nextWater({ state: WATER.strong, maintain: 2, improve: 0, added: 0 }, 0).state,
      WATER.healthy,
    );
    assert.equal(mostLive(FOOD.hungry, WATER.healthy), 30 - Math.floor(Math.pow(2, 1.75)));
    const h = await home();
    h.place('aquarium north deed');
    h.s.pick(h.owner, { x: 40, y: 39 });
    const bowl = h.being(h.owner).pack!.add('fish bowl', 1)!;
    bowl.set('fish', { kind: 'shrimp', graphic: 0x3b14, hue: 0 });
    h.tanks().receive(h.head(), bowl, h.being(h.owner));
    // The first day is a day between (high rolls: nothing hatches, nothing dies); the second judges it.
    withLuck(0.99, () => h.tanks().evaluate(h.head()));
    assert.equal(h.tank().evaluateDay, true);
    withLuck(0.99, () => h.tanks().evaluate(h.head()));
    assert.equal(h.tank().food.state, FOOD.hungry, 'unfed');
    assert.equal(h.tank().water.state, WATER.healthy, 'unwatered');
    assert.ok(h.tank().events.includes(1074368));
    assert.ok(h.tank().events.includes(1074370));
    assert.equal(h.tank().reward, true);
    const menu = h.tanks().thingMenu(h.being(h.owner), h.head());
    menu.find((one) => one.cliloc === 6237)!.run(); // Collect Reward
    assert.ok(h.s.clilocs(h.owner).includes(1074360));
    menu.find((one) => one.cliloc === 6239)!.run(); // View events
    assert.equal(h.tank().events.length, 1);
    assert.equal(rewardOf(1, 0.9).key, 'fish bones', 'one creature draws the first');
    assert.equal(rewardOf(30, 0.99).key, 'toy boat');
  });

  test('its day comes by the clock; a flake sphere keeps it seven days', async () => {
    const h = await home();
    h.place('aquarium north deed');
    h.s.pick(h.owner, { x: 40, y: 39 });
    const sphere = h.being(h.owner).pack!.add('aquarium flake sphere', 1)!;
    assert.equal(h.tanks().receive(h.head(), sphere, h.being(h.owner)), true);
    assert.equal(h.tank().vacation, 7);
    h.s.clock.advance((EVALUATION_SECONDS + 31) * 1000);
    assert.equal(h.tank().vacation, 6, 'a day gone by');
    assert.equal(h.tank().food.state, FOOD.full, 'kept as it was');
  });

  test('the aquarium net, by Fishing; with no bowl the creature dies in the pack', async () => {
    assert.equal(netCatch(5, 0, 0), undefined);
    assert.equal(netCatch(100, 0, 0.99)?.key, NET_CATCH[19]!.key);
    assert.equal(netCatch(50, 0, 0.99)?.key, NET_CATCH[9]!.key);
    assert.equal(netCatch(50, 0.9, 0)?.key, 'minoc blue fish', 'a miss is a minoc blue fish');
    const h = await home();
    const net = h.being(h.owner).pack!.add('aquarium fishing net', 1)!;
    const water = h.s.world.services.get('fishing') as unknown as { isWater(at: unknown): boolean };
    const real = water.isWater;
    water.isWater = () => true;
    try {
      h.tanks().useNet(net, h.being(h.owner));
      h.s.pick(h.owner, { x: 42, y: 42 });
      assert.ok(h.s.clilocs(h.owner).includes(1074492));
      withLuck(0, () => h.s.clock.advance(5100));
    } finally {
      water.isWater = real;
    }
    assert.ok(h.s.clilocs(h.owner).includes(1074490), 'flopped and died');
    assert.equal(net.exists, false);
    const fish = h
      .being(h.owner)
      .pack!.contents()
      .find((one) => one.kind === 'minoc blue fish');
    assert.equal(fish?.data['dead'], true);
  });

  test('chopped by its owner it is its deed again; from High Seas the deed keeps what was in it', async () => {
    const h = await home('hs');
    h.place('aquarium east deed');
    h.s.pick(h.owner, { x: 39, y: 40 });
    const bowl = h.being(h.owner).pack!.add('fish bowl', 1)!;
    bowl.set('fish', { kind: 'jellyfish', graphic: 0x3b0e, hue: 0 });
    h.tanks().receive(h.head(), bowl, h.being(h.owner));
    const axe = h.s.give(h.owner, HATCHET);
    h.s.scripts.use(h.owner, axe);
    h.s.pick(h.owner, h.s.world.items.get(h.head().serial)!);
    assert.equal(h.pieces().length, 0);
    const deed = h
      .being(h.owner)
      .pack!.contents()
      .find((one) => one.kind === 'aquarium east deed')!;
    assert.equal((deed.data['tank'] as Tank).held[0]?.kind, 'jellyfish');
    h.tanks().useDeed(deed, h.being(h.owner));
    h.s.pick(h.owner, { x: 39, y: 40 });
    assert.equal(h.tank().held[0]?.kind, 'jellyfish', 'placed again as it was');
  });

  test('none before Mondain’s Legacy', async () => {
    const h = await home('aos');
    assert.equal(h.tanks(), undefined);
  });
});

describe("Endless Journey's elegant aquariums and ancient creatures", () => {
  test('53 ancient creatures in five tiers by Fishing; each tier half as likely as the one below it', () => {
    assert.deepEqual(
      ANCIENT_TIERS.map((tier) => [tier.name, tier.fishing, tier.creatures.length]),
      [
        ['Common', 50, 10],
        ['Uncommon', 80, 10],
        ['Rare', 100, 11],
        ['Exceedingly Rare', 105, 11],
        ['Exotic', 115, 11],
      ],
    );
    assert.equal(ANCIENT_CREATURES.length, 53);
    assert.equal(new Set(ANCIENT_CREATURES.map((one) => one.key)).size, 53);
    assert.equal(ANCIENT_CREATURES.find((one) => one.key === 'moorish idol')?.cliloc, 1159079);
    assert.equal(ancientCatch(40, 0, 0, 0)?.key, 'minoc blue fish', 'below 50 a plain catch');
    assert.equal(ancientCatch(70, 0, 0.99, 0)?.key, 'sergeant major', 'only Common at 70');
    // At 120 the five tiers weigh 1, 1/2, 1/4, 1/8, 1/16 of 31/16.
    assert.equal(ancientCatch(120, 0, 0.5, 0)?.key, 'sergeant major');
    assert.equal(ancientCatch(120, 0, 0.6, 0)?.key, 'moorish idol');
    assert.equal(ancientCatch(120, 0, 0.99, 0)?.key, 'elkhorn coral');
  });

  test("the carpenter's recipes 153 to 155, and the fisherman's scrolls", async () => {
    assert.deepEqual(
      AQUARIUM_RECIPES.map((one) => [one.label, one.recipe, one.needs.map((n) => n.amount)]),
      [
        ['small elegant aquarium deed', 153, [20, 2, 5, 1]],
        ['wall mounted aquarium deed', 154, [50, 4, 10, 3]],
        ['large elegant aquarium deed', 155, [100, 8, 20, 5]],
      ],
    );
    const h = await home('ej');
    const crafting = h.s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly { label: string; recipe?: number; plain: boolean }[];
    };
    const small = crafting
      .recipes('Carpentry')
      .find((one) => one.label === 'small elegant aquarium deed');
    assert.equal(small?.recipe, 153);
    assert.equal(small?.plain, true);
    const scroll = h.being(h.owner).pack!.add('large elegant aquarium recipe', 1)!;
    assert.equal(scroll.data['recipe'], 155);
    const ml = await home('ml');
    const mlCrafting = ml.s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly { label: string }[];
    };
    assert.equal(
      mlCrafting.recipes('Carpentry').some((one) => one.label === 'small elegant aquarium deed'),
      false,
    );
  });

  test('the large elegant aquarium faces south or east as asked, of four pieces', async () => {
    const h = await home('ej');
    h.s.world.relocate(h.owner, { map: 0, x: 38, y: 43, z: 0 });
    h.place('large elegant aquarium deed', undefined, 0);
    await h.settle();
    h.s.pick(h.owner, { x: 41, y: 40 });
    assert.equal(h.pieces().length, 4);
    assert.equal(h.head().graphic, 41934, 'south');
    assert.equal(h.tank().deed, 'large elegant aquarium deed');
  });

  test("an ancient SOS's chest holds live rock and one or two ancient aquarium nets, and is named for its wreck", async () => {
    const s = scene();
    s.world.tileData = testTerrain().data;
    s.world.map(0).tiles = sea();
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const fisher = s.person(1, 'Fisher', 30, 30, { [FISHING]: 120 });
    const sos = s.scripts.being(fisher).give('sos', 1)!;
    sos.set('level', 4);
    sos.set('target', { map: 0, x: 40, y: 40 });
    const pole = s.give(fisher, 0x0dc0);
    s.scripts.use(fisher, pole);
    withLuck(0.95, () => {
      s.pick(fisher, { x: 32, y: 30 });
      s.clock.advance(8_100);
    });
    const chest = s.scripts.engine
      .thingsNear(s.scripts.being(fisher), 2)
      .find((thing) => thing.data['shipwrecked'] === true && thing.graphic !== 0x0dc0);
    assert.ok(chest, 'a chest at their feet');
    assert.ok(
      [0x0e41, 0x0e43, 0xa30a].includes(chest.graphic),
      'a white legacy or a barnacled chest',
    );
    const held = chest.contents();
    assert.equal(
      held.filter((one) => one.kind === 'live rock' || one.graphic === 0xa3e9).length,
      1,
    );
    const nets = held.filter((one) => one.kind === 'ancient aquarium fishing net').length;
    assert.ok(nets === 1 || nets === 2, `${nets} nets`);
    assert.match(chest.name, /Recovered from the Shipwreck of The /);
  });
});
