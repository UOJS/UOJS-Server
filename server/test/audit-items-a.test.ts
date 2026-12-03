import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { TALISMAN_SLAYERS } from '../scripts/game/items/_talismans.ts';
import type { LootRevamp } from '../scripts/game/items/loot-revamp.ts';
import type { Food } from '../scripts/game/items/food.ts';
import { HouseSystem } from './support/engines.ts';
import { scene } from './support/scene.ts';

/**
 * Items that belong to no one system: food that is scenery, a door that shuts
 * itself, a shrine's menu, a talisman's wolf slayer, and luck for loot.
 */

const [HAM, DOOR, ANKH, RING] = [0x09c9, 0x0675, 0x0003, 0x108a];
const [DAGGER, CORPSE, HIDES] = [0x0f52, 0x2006, 0x1079];

async function world(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  return { s, being, thing, service, ground };
}

describe('food', () => {
  test('food lying loose is eaten; food that is part of the scenery is not', async () => {
    const { s, being, thing, service, ground } = await world();
    const diner = s.person(1, 'Diner', 30, 30);
    const food = service<Food>('food');
    being(diner).save('hunger', 5);
    const laid = ground(HAM, 31, 30);
    thing(laid).setFixed(true);
    s.scripts.use(diner, laid);
    assert.equal(food.hungerOf(being(diner)), 5, 'a laid table feeds nobody');
    assert.ok(thing(laid).exists);
    const loose = ground(HAM, 30, 31);
    s.scripts.use(diner, loose);
    assert.equal(food.hungerOf(being(diner)), 10, 'a ham fills by five');
    assert.equal(thing(loose).exists, false);
  });
});

describe('what food fills by and leaves', () => {
  test('a pumpkin fills by eight; a bowl of carrots by two, and leaves its bowl', async () => {
    const { s, being, service } = await world();
    const diner = s.person(1, 'Diner', 30, 30);
    const food = service<Food>('food');
    const [PUMPKIN, BOWL_OF_CARROTS, WOODEN_BOWL] = [0x0c6a, 0x15f9, 0x15f8];
    being(diner).save('hunger', 2);
    s.scripts.use(diner, s.give(diner, PUMPKIN));
    assert.equal(food.hungerOf(being(diner)), 10);
    s.scripts.use(diner, s.give(diner, BOWL_OF_CARROTS));
    assert.equal(food.hungerOf(being(diner)), 12);
    const pack = s.world.items.equippedOn(diner.serial, 21)!;
    const held = s.world.items.childrenOf(pack.serial).map((item) => item.itemId);
    assert.ok(held.includes(WOODEN_BOWL), 'its empty bowl is left in the pack');
    assert.ok(!held.includes(BOWL_OF_CARROTS));
  });
});

describe('dice', () => {
  test('rolled, the dice tell everyone who sees the roller what they show', async () => {
    const { s } = await world();
    const gambler = s.person(1, 'Gambler', 30, 30);
    const onlooker = s.person(2, 'Onlooker', 31, 30);
    s.scripts.use(gambler, s.give(gambler, 0x0fa7));
    // The client's words with words of the server's before or after them (0xCC), by number.
    const said = (who: Mobile): number[] =>
      s.packets(who, 0xcc).map((packet) => packet.readUInt32BE(14));
    for (const who of [gambler, onlooker])
      assert.deepEqual(said(who).slice(-4), [1042713, 1042714, 1042715, 1042716], who.name);
  });
});

describe('carving', () => {
  for (const [era, hides] of [
    ['se', 10],
    ['ml', 11],
  ] as const)
    test(`a human skins ${hides} hides of ten in ${era}`, async () => {
      const { s, thing, ground } = await world(era);
      const hunter = s.person(1, 'Hunter', 30, 30);
      const body = ground(CORPSE, 31, 30);
      thing(body).set('carves', { hides: 10 });
      s.scripts.use(hunter, s.give(hunter, DAGGER));
      s.pick(hunter, body);
      const skinned = s.world.items
        .childrenOf(body.serial)
        .filter((item) => item.itemId === HIDES)
        .reduce((sum, item) => sum + item.amount, 0);
      assert.equal(skinned, hides);
      assert.equal(s.clilocs(hunter).at(-1), 500471); // You skin it, and the hides are now in the corpse.
    });
});

describe('doors', () => {
  test('a door shut by hand and opened again has its whole twenty seconds', async () => {
    const { s, thing, ground } = await world();
    s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
    const porter = s.person(1, 'Porter', 30, 30);
    const door = thing(ground(DOOR, 31, 30));
    const open = (): boolean => s.scripts.engine.doorIsOpen(door) === true;
    const use = (): void => {
      s.clock.advance(1000);
      s.scripts.use(porter, s.world.items.get(door.serial)!);
    };
    use();
    assert.equal(open(), true);
    s.clock.advance(14_000);
    use(); // shut by hand at fifteen seconds
    assert.equal(open(), false);
    use(); // and opened again at sixteen
    assert.equal(open(), true);
    s.clock.advance(6_000);
    assert.equal(open(), true, 'the first opening’s twenty seconds are up, but it was opened anew');
    s.clock.advance(15_000);
    assert.equal(open(), false, 'twenty seconds after it was last opened it shuts itself');
  });
});

describe('a shrine', () => {
  test('locking karma from the shrine’s menu says so', async () => {
    const { s, being, ground } = await world('aos');
    const pilgrim = s.person(1, 'Pilgrim', 30, 30);
    const ankh = ground(ANKH, 31, 30);
    const fame = s.world.services.get('fame') as unknown as {
      karmaLocked(who: Being): boolean;
    };
    // The living have no window at an ankh: Lock Karma (3006196) is on its menu, as in the game.
    const shrines = s.world.services.get('shrines') as unknown as {
      thingMenu(viewer: Being, thing: unknown): { cliloc: number; run(): void }[];
    };
    const menu = shrines.thingMenu(being(pilgrim), s.scripts.thing(ankh));
    menu.find((entry) => entry.cliloc === 3006196)!.run();
    assert.equal(fame.karmaLocked(being(pilgrim)), true);
    assert.equal(s.clilocs(pilgrim).at(-1), 1060192); // Your karma has been locked.
  });
});

describe('talismans', () => {
  test('a wolf slayer says "Wolf Slayer"', () => {
    assert.equal(TALISMAN_SLAYERS.get('wolf')?.cliloc, 1075462);
    assert.equal(TALISMAN_SLAYERS.get('bear')?.cliloc, 1072504);
  });
});

describe('luck for loot', () => {
  test('it counts what is laid on someone besides what they wear: a whole set’s luck', async () => {
    const { s, being, thing, service } = await world('hs');
    const lucky = s.person(1, 'Lucky', 30, 30);
    lucky.map = 1;
    const ring = s.world.items.create(RING, { kind: 'equipped', parent: lucky.serial, layer: 8 });
    thing(ring).set('properties', { luck: 100 });
    const loot = service<LootRevamp>('loot-revamp');
    assert.equal(loot.luckOf(being(lucky)), 100);
    being(lucky).data['laid set myrmidon'] = { luck: 500 };
    assert.equal(loot.luckOf(being(lucky)), 600);
  });
});
