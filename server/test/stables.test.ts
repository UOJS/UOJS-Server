import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

const GOLD = 0x0eed;
const [TAMING, LORE, VET] = ['Animal Taming', 'Animal Lore', 'Veterinary'].map((name) =>
  SKILL_NAMES.indexOf(name),
) as [number, number, number];

interface Trade {
  heard(speaker: Being, text: string, keywords: readonly number[]): void;
  buy(buyer: Being, vendor: number, lines: readonly { serial: number; amount: number }[]): void;
}

async function yard() {
  const s = scene();
  await s.scripts.load(null);
  const trainer = s.npcs.spawn('animaltrainer', { map: 0, x: 30, y: 30, z: 0 }, 0);
  assert.ok(trainer);
  const master = s.person(1, 'Master', 31, 30);
  s.give(master, GOLD, 1000);
  const gold = (who: Mobile): number =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(who.serial, 21)?.serial ?? 0)
      .filter((i) => i.itemId === GOLD)
      .reduce((sum, i) => sum + i.amount, 0);
  const pets = (who: Mobile): Mobile[] =>
    [...s.world.mobiles.values()].filter((one) => one.npc?.master === who.serial);
  return { s, trainer, master, gold, pets };
}

describe('the animal trainer', () => {
  test("sells an animal as the buyer's pet, shown by its figurine", async () => {
    const { s, trainer, master, gold, pets } = await yard();
    const trade = s.world.services.get('trade') as unknown as Trade;
    trade.heard(s.scripts.being(master), 'vendor buy', []);
    const shelf = s.world.items.childrenOf(
      s.world.items.equippedOn(trainer.serial, 0x1a)?.serial ?? 0,
    );
    const horse = shelf.find((i) => i.itemId === 0x259a);
    assert.ok(horse, 'a horse is on the shelves, by its figurine');
    trade.buy(s.scripts.being(master), trainer.serial, [{ serial: horse.serial, amount: 1 }]);
    assert.equal(gold(master), 1000 - 550);
    assert.deepEqual(
      pets(master).map((one) => one.npc?.kind),
      ['horse'],
    );
  });

  test('stables a pet for thirty gold and gives it back when claimed; stalls by skill', async () => {
    const { s, master, gold, pets } = await yard();
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(horse);
    s.scripts.being(horse).rename('Dobbin');
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    s.say(master, 'stable');
    assert.ok(s.clilocs(master).includes(1042558));
    s.pick(master, horse);
    assert.equal(s.world.mobiles.has(horse.serial), false, 'gone to the stables');
    assert.equal(gold(master), 1000 - 30);
    assert.equal(s.pets().handsFull(s.scripts.being(master)), 0, "off its master's hands");
    s.say(master, 'stablecount');
    assert.equal(s.clilocs(master).at(-1), 1071250);
    s.say(master, 'claim');
    assert.deepEqual(
      pets(master).map((one) => one.name),
      ['Dobbin'],
    );
    assert.ok(s.clilocs(master).includes(1042559));
    s.say(master, 'claim');
    assert.equal(s.clilocs(master).at(-1), 502671);
    // Two stalls for the unskilled; five, and one more for each ten above ninety, for a master of all three.
    const { stallsFor } = s.world.services.get('stables') as unknown as {
      stallsFor(who: Being): number;
    };
    master.skills[TAMING] = master.skills[LORE] = master.skills[VET] = 1000;
    assert.equal(stallsFor(s.scripts.being(master)), 5 + 3);
  });
});

describe("a pet's menu", () => {
  interface Menus {
    chooseMenu(viewer: Being, serial: number, index: number): void;
  }
  test('its master has every order; a friend made from it may tell it to stay; nobody else has anything', async () => {
    const { s, master } = await yard();
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    const trade = s.world.services.get('trade') as unknown as Menus;
    const pets = s.world.services.get('pets') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number }[];
    };
    const service = (): { order: string; friends?: number[] } =>
      s.scripts.being(horse).data['service'] as { order: string; friends?: number[] };
    assert.deepEqual(
      pets.menu(s.scripts.being(master), s.scripts.being(horse)).map((e) => e.cliloc),
      [3006111, 3006108, 3006107, 3006112, 3006114, 3006110, 3006099, 3006113, 3006118],
    );
    trade.chooseMenu(s.scripts.being(master), horse.serial, 4); // Command: Stay
    assert.equal(service().order, 'stay');
    const friend = s.person(2, 'Friend', 31, 31);
    const stranger = s.person(3, 'Stranger', 31, 32);
    assert.deepEqual(pets.menu(s.scripts.being(stranger), s.scripts.being(horse)), []);
    trade.chooseMenu(s.scripts.being(master), horse.serial, 5); // Add Friend
    s.pick(master, friend);
    assert.deepEqual(service().friends, [friend.serial]);
    assert.deepEqual(
      pets.menu(s.scripts.being(friend), s.scripts.being(horse)).map((e) => e.cliloc),
      [3006108, 3006112, 3006114],
    );
    trade.chooseMenu(s.scripts.being(friend), horse.serial, 0); // Command: Follow
    assert.equal(service().order, 'follow');
  });

  test('a friend is made by the word too, "name friend", as before context menus; only by its master', async () => {
    const { s, master } = await yard();
    const horse = s.npcs.spawn('horse', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(horse);
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    const friends = (): number[] | undefined =>
      (s.scripts.being(horse).data['service'] as { friends?: number[] }).friends;
    const friend = s.person(2, 'Friend', 31, 31);
    s.say(master, `${horse.name} friend`);
    assert.equal(s.clilocs(master).at(-1), 502020, 'Whom do you wish to make a friend?');
    s.pick(master, friend);
    assert.deepEqual(friends(), [friend.serial]);
    // A friend may not make friends of it.
    s.say(friend, `${horse.name} friend`);
    assert.ok(!s.clilocs(friend).includes(502020), 'not asked whom');
    assert.deepEqual(friends(), [friend.serial]);
  });
});
