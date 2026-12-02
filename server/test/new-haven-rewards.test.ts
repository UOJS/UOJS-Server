import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import {
  NEW_HAVEN_ARTIFACTS,
  RECHARGE_SECONDS,
  SATCHEL_HUES,
  rechargedUses,
  spendRecharging,
} from '../scripts/game/features/new-haven/_rewards.ts';
import { scene } from './support/scene.ts';

/**
 * New Haven's quest rewards, from Mondain's Legacy on: the apprentices'
 * blessed arms, armour, jewels, tools, books and bags, and the craftsmen's
 * satchels and keepsakes; the Hammer of Hephaestus and Jacob's Pickaxe,
 * which recharge in place of wearing out.
 */

const ANVIL = 0x0faf,
  FORGE = 0x0fb1;

interface Crafting {
  open(by: Being, tool: Thing): void;
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}
interface Gathering {
  begin(by: Being, tool: Thing): void;
}

async function world(era: EraKey = 'ml') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const hero = s.person(1, 'Hero', 50, 50);
  const give = (kind: string): Thing => {
    const made = being(hero).give(kind, 1);
    assert.ok(made, kind);
    return made;
  };
  return { s, being, service, hero, give };
}

/** What a container holds, by graphic, each with how many in all (the test's client data piles nothing). */
const held = (thing: Thing): Record<number, number> => {
  const out: Record<number, number> = {};
  for (const one of thing.contents()) out[one.graphic] = (out[one.graphic] ?? 0) + one.amount;
  return out;
};

describe("New Haven's quest rewards", () => {
  test('each apprentice artifact is made on its plain thing, named, blessed and with its properties', async () => {
    const { give } = await world();
    for (const artifact of NEW_HAVEN_ARTIFACTS) {
      const made = give(artifact.key);
      assert.equal(made.graphic, artifact.graphic, artifact.key);
      assert.equal(made.data['cliloc'], artifact.cliloc, artifact.key);
      assert.equal(made.data['blessed'], true, artifact.key);
      assert.equal(made.hue, artifact.hues[0], artifact.key);
      assert.deepEqual(made.data['properties'], artifact.properties, artifact.key);
    }
    const leggings = give('bulwark leggings');
    assert.deepEqual(leggings.data['properties'], { regenStam: 1, regenMana: 1 });
    // A bracelet's resistances are its own, as a jewel has none.
    assert.deepEqual(give('bracelet of resilience').data['resists'], {
      fire: 5,
      cold: 5,
      poison: 5,
      energy: 5,
    });
    assert.equal(give('the dragons tail').data['maxHits'], 80);
    assert.equal(give('escutcheon de ariadne').hue, 0x8a5);
    assert.deepEqual(give('ember staff').data['properties'], {
      hitFireball: 15,
      // Mage Weapon -10 Skill: the emulators keep 20, shown as 30 less it.
      mageWeapon: 10,
      spellChanneling: 1,
      castSpeed: -1,
      lowerRequirements: 50,
    });
  });

  test('none of them before Mondain’s Legacy', async () => {
    const { being, hero } = await world('se');
    for (const kind of ['bulwark leggings', 'hammer of hephaestus', 'smiths satchel'])
      assert.equal(being(hero).give(kind, 1), undefined, kind);
  });

  test('the books: the first four circles with a silver slayer, and all of Necromancy', async () => {
    const { give } = await world();
    const hallowed = give('hallowed spellbook');
    assert.deepEqual(
      hallowed.engine.spellsIn(hallowed),
      Array.from({ length: 32 }, (_, i) => i + 1),
    );
    assert.equal(hallowed.data['slayer'], 'silver');
    assert.equal(hallowed.data['blessed'], true);
    const necro = give('complete necromancer spellbook');
    assert.deepEqual(
      hallowed.engine.spellsIn(necro),
      Array.from({ length: 17 }, (_, i) => 101 + i),
    );
    const book = give('red leather book');
    assert.equal(book.hue, 0x485);
    const kept = book.data['book'] as { pages: unknown[]; writable: boolean };
    assert.equal(kept.pages.length, 20);
    assert.equal(kept.writable, true);
  });

  test('the bags and the satchels hold what each trade’s apprentice starts with', async () => {
    const { give } = await world();
    const bombs = give('bag of smoke bombs');
    assert.equal(bombs.contents().length, 20);
    assert.ok(bombs.contents().every((one) => one.kind === 'smoke bomb'));
    assert.deepEqual(held(give('bag of necro reagents')), {
      0xf78: 50, // bat wings
      0xf8f: 50, // grave dust
      0xf7d: 50, // daemon blood
      0xf8e: 50, // nox crystal
      0xf8a: 50, // pig iron
    });
    const smith = give('smiths satchel');
    assert.ok(SATCHEL_HUES.includes(smith.hue));
    assert.equal(smith.graphic, 0x0e75);
    assert.deepEqual(held(smith), { 0x1bf2: 10, 0x13e3: 1 }); // iron ingots, a smith's hammer
    assert.deepEqual(held(give('lumberjacks satchel')), { 0xeed: 15, 0xf43: 1 }); // gold, a hatchet
    assert.deepEqual(held(give('miners quest satchel')), { 0xe86: 2 }); // two pickaxes
    assert.deepEqual(held(give('fletchers satchel')), { 0x1bd1: 10, 0x1022: 1 }); // feathers, fletcher's tools
    assert.deepEqual(held(give('carpenters satchel')), { 0x1bd7: 10, 0x1028: 1 }); // boards, a dovetail saw
    assert.equal(held(give('chefs satchel'))[0x97f], 1); // a skillet, with the sack of flour
    assert.equal(give('chefs satchel').contents().length, 2);
    const tinker = give('tinkers satchel');
    const kept = held(tinker);
    assert.equal(kept[0x1eb8], 1, 'tinker tools');
    const extra = Object.entries(kept).filter(([graphic]) => graphic !== String(0x1eb8));
    // And three springs, axles or hinges, a key or scissors.
    assert.equal(extra.length, 1);
    assert.ok(
      [
        [0x105d, 3],
        [0x105b, 3],
        [0x1055, 3],
        [0x100e, 1],
        [0xf9f, 1],
      ].some(([graphic, amount]) => extra[0]![0] === String(graphic) && extra[0]![1] === amount),
    );
    const ring = give('old ring');
    assert.deepEqual([ring.graphic, ring.hue, ring.data['cliloc']], [0x108a, 0x222, 1075524]);
    const necklace = give('old necklace');
    assert.deepEqual([necklace.hue, necklace.data['cliloc']], [0x222, 1075525]);
    const toolbox = give('amelias toolbox');
    assert.deepEqual(
      [toolbox.data['uses'], toolbox.hue, toolbox.data['blessed']],
      [500, 1895, true],
    );
  });

  test('a peppercorn fishsteak is eaten as a fish steak', async () => {
    const { s, being, hero, give } = await world();
    const steak = give('peppercorn fishsteak');
    assert.equal(steak.data['cliloc'], 1075557);
    const food = s.world.services.get('food') as unknown as { hungerOf(who: Being): number };
    const before = food.hungerOf(being(hero));
    s.scripts.use(hero, s.world.items.get(steak.serial)!);
    assert.equal(steak.exists, false, 'eaten');
    assert.equal(
      food.hungerOf(being(hero)),
      Math.min(20, before + 3),
      'as filling as a fish steak',
    );
  });

  test('the hammer and the pickaxe recharge in place of wearing out, and refuse use while spent', async (t) => {
    const { s, being, hero, give, service } = await world();
    // The tools recharge by the wall clock, which a restart of the shard does not set back.
    const real = Date.now;
    let wall = real();
    Date.now = () => wall;
    t.after(() => {
      Date.now = real;
    });
    const pass = (ms: number): void => {
      wall += ms;
      s.clock.advance(ms);
    };
    const hammer = give('hammer of hephaestus');
    assert.deepEqual(hammer.data['skillBonuses'], { Blacksmithy: 10 });
    assert.equal(hammer.data['blessed'], true);
    assert.equal(rechargedUses(hammer), 20);
    for (let i = 0; i < 20; i++) assert.equal(spendRecharging(being(hero), hammer), true);
    assert.equal(hammer.exists, true, 'not worn out');
    assert.equal(rechargedUses(hammer), 0);
    assert.equal(spendRecharging(being(hero), hammer), false);
    assert.ok(s.clilocs(hero).includes(1072306), 'You must wait a moment for it to recharge.');
    // Spent, it opens no list and is not taken in hand.
    const before = s.clilocs(hero).length;
    service<Crafting>('crafting').open(being(hero), hammer);
    assert.deepEqual(s.clilocs(hero).slice(before), [1072306]);
    assert.ok(hammer.engine.forbidden('equip', being(hero), hammer), 'not equipped while spent');
    // One use back each five minutes, never past twenty.
    pass(RECHARGE_SECONDS * 1000);
    assert.equal(rechargedUses(hammer), 1);
    pass(RECHARGE_SECONDS * 2000);
    assert.equal(rechargedUses(hammer), 3);
    assert.equal(
      hammer.engine.forbidden('equip', being(hero), hammer),
      undefined,
      'taken in hand once recharged',
    );
    pass(RECHARGE_SECONDS * 100_000);
    assert.equal(rechargedUses(hammer), 20);

    const pickaxe = give('jacobs pickaxe');
    assert.deepEqual(pickaxe.data['skillBonuses'], { Mining: 10 });
    for (let i = 0; i < 20; i++) spendRecharging(being(hero), pickaxe);
    assert.equal(pickaxe.exists, true);
    const asked = s.clilocs(hero).length;
    service<Gathering>('gathering').begin(being(hero), pickaxe);
    assert.deepEqual(s.clilocs(hero).slice(asked), [1072306]);
    // Ten back each five minutes, never past twenty.
    pass(RECHARGE_SECONDS * 1000);
    assert.equal(rechargedUses(pickaxe), 10);
    pass(RECHARGE_SECONDS * 3000);
    assert.equal(rechargedUses(pickaxe), 20);
  });

  test('a recharging tool regains its uses by the wall clock, whatever the game clock says', async (t) => {
    const { being, hero, give } = await world();
    const real = Date.now;
    let wall = real();
    Date.now = () => wall;
    t.after(() => {
      Date.now = real;
    });
    const hammer = give('hammer of hephaestus');
    for (let i = 0; i < 20; i++) spendRecharging(being(hero), hammer);
    assert.equal(rechargedUses(hammer), 0);
    // A shard stopped and started again: its own clock begins anew, the wall clock goes on.
    wall += RECHARGE_SECONDS * 2000;
    assert.equal(rechargedUses(hammer), 2);
  });

  test('making a thing with the hammer spends a use and never wears it out', async () => {
    const { s, being, hero, give, service } = await world();
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 51, y: 50, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 49, y: 50, z: 0 });
    being(hero).give('iron ingot', 500);
    const hammer = give('hammer of hephaestus');
    hammer.set('uses', 1);
    const crafting = service<Crafting>('crafting');
    const dagger = crafting.recipes('Blacksmithy').find((one) => one.label === 'dagger');
    assert.ok(dagger, 'a dagger to make');
    crafting.make(being(hero), hammer, 'Blacksmithy', dagger);
    s.clock.advance(5000);
    assert.equal(hammer.exists, true, 'not worn out');
    assert.equal(hammer.data['uses'], 0);
  });
});
