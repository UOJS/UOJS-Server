import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { createLogger } from '../src/log.ts';
import { loadContent, type Content } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { booksOf } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas' 2014 holiday gift (Publish 88): the steam powered beverage maker
 * and the grinder, and the mugs of coffee, green tea and hot cocoa made with
 * them; the milk the chocolates and hot cocoa take; and the runebook's look
 * before Age of Shadows, a runebook still though drawn as a spellbook.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [COOKING, INSCRIPTION] = [skill('Cooking'), skill('Inscription')];
const SKILLET = 0x097f,
  PEN = 0x0fbf,
  BLANK = 0x0ef3,
  WATER_PITCHER = 0x1f9d,
  MILK_PITCHER = 0x09f0;

const REAL: Content = loadContent(
  join(import.meta.dirname, '..', 'content', 'generated'),
  createLogger('silent'),
);

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function world(era: EraKey = 'hs') {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: REAL.crafts } satisfies Content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const all = (mobile: Mobile, test: (one: Thing) => boolean): Thing[] => {
    const found: Thing[] = [];
    const walk = (box: Thing): void => {
      for (const one of box.contents()) {
        if (test(one)) found.push(one);
        walk(one);
      }
    };
    walk(thing(s.world.items.equippedOn(mobile.serial, 21)!));
    return found;
  };
  const make = (mobile: Mobile, tool: ItemRecord, trade: string, label: string): string[] => {
    const found = crafting.recipes(trade).find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label} in ${era}`);
    const before = s.told(mobile).length;
    withLuck(0.5, () => {
      crafting.make(being(mobile), thing(tool), trade, found);
      s.clock.advance(2600);
    });
    return s.told(mobile).slice(before);
  };
  const cook = s.person(1, 'Cook', 30, 30, { [COOKING]: 100, [INSCRIPTION]: 100 });
  return { s, crafting, being, thing, all, make, cook };
}

describe("the 2014 holiday gift's beverage maker and the mugs", () => {
  test('a mug of coffee, of green tea and of hot cocoa, made beside a steam powered beverage maker of High Seas; none before it', async () => {
    const before = await world('sa');
    for (const label of ['coffee mug', 'basket of green tea mug', 'hot cocoa mug'])
      assert.equal(
        before.crafting.recipes('Cooking').some((one) => one.label === label),
        false,
        label,
      );
    const w = await world();
    const skillet = w.s.give(w.cook, SKILLET);
    w.being(w.cook).give('coffee grounds', 1);
    w.s.give(w.cook, WATER_PITCHER, 1);
    // Away from a maker, it will not do.
    w.make(w.cook, skillet, 'Cooking', 'coffee mug');
    assert.ok(w.s.clilocs(w.cook).includes(1155732));
    w.s.world.items.create(0x9a96, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    w.make(w.cook, skillet, 'Cooking', 'coffee mug');
    const [coffee] = w.all(w.cook, (one) => one.kind === 'ceramic mug');
    assert.ok(coffee, 'a mug was made');
    assert.equal(coffee.data['content'], 'coffee');
    assert.equal(
      (w.s.world.services.get('beverages') as unknown as { nameOf(t: Thing): string }).nameOf(
        coffee,
      ),
      'a mug of coffee',
    );
    // Sipped at once.
    w.s.scripts.use(w.cook, w.s.world.items.get(coffee.serial)!);
    assert.ok(w.s.clilocs(w.cook).includes(1155739));
    assert.equal(coffee.data['quantity'], 0);
    // Hot cocoa takes milk, not water.
    w.s.give(w.cook, 0x103f, 1); // cocoa liquor
    w.being(w.cook).give('sack of sugar', 1);
    assert.ok(
      w.make(w.cook, skillet, 'Cooking', 'hot cocoa mug').some((line) => /enough milk/.test(line)),
    );
    w.s.give(w.cook, MILK_PITCHER, 1);
    w.make(w.cook, skillet, 'Cooking', 'hot cocoa mug');
    assert.ok(
      w.all(w.cook, (one) => one.kind === 'ceramic mug' && one.data['content'] === 'hot cocoa')
        .length,
    );
    // Green tea, of a green tea basket and water.
    w.s.give(w.cook, 0x284b, 1);
    w.s.give(w.cook, WATER_PITCHER, 1);
    w.make(w.cook, skillet, 'Cooking', 'basket of green tea mug');
    assert.ok(
      w.all(w.cook, (one) => one.kind === 'ceramic mug' && one.data['content'] === 'green tea')
        .length,
    );
    // The pitcher of milk gave one of its five.
    assert.equal(w.all(w.cook, (one) => one.graphic === MILK_PITCHER)[0]?.data['quantity'], 4);
  });

  test('the milk and white chocolates take a pitcher of milk, as the game had them', async () => {
    const w = await world('ml');
    const milk = w.s.world.content.crafts['Cooking']?.recipes.find(
      (one) => one.label === 'milk chocolate',
    );
    assert.deepEqual(milk?.needs.find((need) => need.label === 'milk')?.graphics, [
      MILK_PITCHER,
      0x09ad,
    ]);
  });

  test('the grinder grinds coffee pods into coffee grounds, locked down in a house', async () => {
    const w = await world();
    const grinder = w.being(w.cook).give('grinder', 1)!;
    assert.equal(grinder.data['blessed'], true);
    w.s.scripts.use(w.cook, w.s.world.items.get(grinder.serial)!);
    assert.ok(w.s.clilocs(w.cook).includes(1114298));
  });

  test('characters entering the game while it is given get the gift box once, in the bank, if old enough', async () => {
    const w = await world();
    const enter = (mobile: Mobile): void =>
      void w.s.world.events.emit('player.enter', { serial: mobile.serial, name: mobile.name });
    const gifts = (mobile: Mobile): Thing[] => {
      const bank = w.being(mobile).bankIfAny;
      return bank
        ? bank.contents().filter((one) => one.graphic === 0x232a || one.graphic === 0x232b)
        : [];
    };
    enter(w.cook);
    assert.equal(gifts(w.cook).length, 0, 'not while it is off');
    w.s.scripts.setSetting('system:holiday-gifts', 'enabled', true);
    // A character made today is too young.
    w.cook.record.createdAt = Date.now();
    enter(w.cook);
    assert.equal(gifts(w.cook).length, 0, 'too young');
    w.cook.record.createdAt = Date.now() - 31 * 24 * 60 * 60 * 1000;
    enter(w.cook);
    const [box] = gifts(w.cook);
    assert.ok(box, 'given');
    const inside = box.contents().map((one) => one.kind ?? '');
    assert.equal(inside.length, 4);
    assert.ok(
      inside.some((kind) => /^(green|blue|gold) marble fireplace deed$/.test(kind)),
      'a fireplace',
    );
    assert.deepEqual(inside.filter((kind) => !kind.includes('fireplace')).sort(), [
      'grinder',
      'power scroll book',
      'steam powered beverage maker',
    ]);
    enter(w.cook);
    assert.equal(gifts(w.cook).length, 1, 'once');
    assert.ok(w.s.events.some((e) => e.type === 'holiday-gift.given' && e.data['year'] === 2014));
  });
});

/**
 * A High Seas world with a house on it: a stone-and-plaster house whose centre
 * is at 40, 40, owned by the first person; inside are 39..41 by 39..41.
 */
async function home() {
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
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  owner.x = 40;
  owner.y = 41;
  const lying = (graphic: number): ItemRecord | undefined =>
    [...s.world.items.all()].find((item) => item.itemId === graphic && item.place.kind === 'world');
  return { s, owner, being, lying };
}

describe("the 2014 holiday gift's fireplace and power scroll book", () => {
  test('a marble fireplace faces south or east, and its owner lights and douses it; another may not', async () => {
    const { s, owner, being, lying } = await home();
    const deed = being(owner).give('green marble fireplace deed', 1)!;
    assert.equal(deed.data['cliloc'], 1155698);
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    answerGump(owner, serial, open.typeId, { button: 1, switches: [], text: new Map() }); // South
    await new Promise((done) => setImmediate(done));
    s.pick(owner, { x: 40, y: 39 });
    const centre = lying(0x9a5b);
    assert.ok(centre && lying(0x9a5c) && lying(0x9a5a), 'its three pieces stand, facing south');
    s.scripts.use(owner, centre);
    assert.equal(centre.itemId, 0x9a7b, 'lit');
    // Using a side piece douses it again.
    s.scripts.use(owner, lying(0x9a5c)!);
    assert.equal(centre.itemId, 0x9a5b, 'doused');
    const stranger = s.person(2, 'Stranger', 41, 41);
    s.scripts.use(stranger, centre);
    assert.ok(s.clilocs(stranger).includes(502092));
    assert.equal(centre.itemId, 0x9a5b);
  });

  test('the power scroll book takes power scrolls while locked down in a house, and gives them back one at a time', async () => {
    const { s, owner, being } = await home();
    const book = being(owner).give('power scroll book', 1)!;
    assert.deepEqual([book.data['blessed'], book.hue], [true, 1153]);
    const scroll = (skill: string, value: number): Thing => {
      const made = being(owner).give('power scroll', 1)!;
      made.set('skill', skill);
      made.set('value', value);
      return made;
    };
    const dropOn = (thing: Thing): void => {
      lift(s.world, owner, thing.serial, 1);
      drop(s.world, owner, thing.serial, 0, 0, 0, book.serial);
    };
    // Not locked down: refused.
    book.place({ map: 0, x: 40, y: 40, z: 0 });
    const first = scroll('Magery', 120);
    dropOn(first);
    assert.ok(s.clilocs(owner).includes(1151765));
    book.set('lockedDown', owner.serial);
    dropOn(first);
    assert.ok(s.clilocs(owner).includes(1155692));
    assert.equal(first.exists, false);
    // A stat scroll will not go in.
    const stat = being(owner).give('stat cap scroll', 1)!;
    dropOn(stat);
    assert.ok(s.clilocs(owner).includes(1155691));
    assert.equal(stat.exists, true);
    dropOn(scroll('Magery', 115));
    assert.deepEqual(book.data['scrolls'], [
      { skill: 'Magery', value: 120 },
      { skill: 'Magery', value: 115 },
    ]);
    // Opened, each sort of scroll is a button; one taken goes to the pack.
    s.scripts.use(owner, s.world.items.get(book.serial)!);
    const [serial, open] = [...owner.gumps.entries()].at(-1)!;
    answerGump(owner, serial, open.typeId, { button: 2, switches: [], text: new Map() });
    assert.ok(s.clilocs(owner).includes(1155690));
    assert.equal((book.data['scrolls'] as unknown[]).length, 1);
  });
});

describe('what a recipe asks of a plain thing', () => {
  test('crushed glass is crushed glass alone: coffee grounds, drawn alike, will not do', async () => {
    const w = await world();
    w.cook.skills[SKILL_NAMES.indexOf('Alchemy')] = 1200;
    const core = w.crafting.recipes('Alchemy').find((one) => one.label === 'nexus core');
    assert.ok(core, 'the nexus core is made from High Seas');
    for (const need of core.needs)
      if (need.label !== 'crushed glass') w.s.give(w.cook, need.graphics[0]!, need.amount);
    w.being(w.cook).give('coffee grounds', 5);
    const mortar = w.s.give(w.cook, 0x0e9b);
    assert.ok(
      w
        .make(w.cook, mortar, 'Alchemy', 'nexus core')
        .some((line) => /enough crushed glass/.test(line)),
    );
    w.s.give(w.cook, 0x573b, 5);
    w.make(w.cook, mortar, 'Alchemy', 'nexus core');
    assert.equal(
      w
        .all(w.cook, (one) => one.kind === 'coffee grounds')
        .reduce((sum, one) => sum + one.amount, 0),
      5,
      'the grounds are kept',
    );
    assert.equal(
      w.all(w.cook, (one) => one.graphic === 0x573b && one.kind !== 'coffee grounds').length,
      0,
    );
  });
});

describe('the runebook before Age of Shadows', () => {
  test('drawn as a spellbook, in its colour; a runebook still, and no spellbook to cast from', async () => {
    for (const [era, look] of [
      ['lbr', 0x0efa],
      ['aos', 0x22c5],
    ] as const) {
      const w = await world(era);
      w.s.give(w.cook, BLANK, 8);
      w.s.give(w.cook, 0x1f4c, 1);
      w.s.give(w.cook, 0x1f60, 1);
      // And a recall rune that is not marked.
      w.s.give(w.cook, 0x1f14, 1);
      const recipe = w.crafting.recipes('Inscription').find((one) => one.label === 'runebook');
      assert.equal(recipe?.graphic, look, era);
      w.make(w.cook, w.s.give(w.cook, PEN), 'Inscription', 'runebook');
      const [book] = w.all(w.cook, (one) => one.kind === 'runebook');
      assert.ok(book, `${era}: a runebook`);
      assert.equal(book.graphic, look, era);
      assert.equal(book.hue, 0x461, era);
      // The caster's spellbooks are their own: the runebook is none of them.
      const books = booksOf(w.s.world, w.cook).map((one) => one.serial);
      assert.equal(books.includes(book.serial), false, era);
      // Staff's runebook, made by its name, is drawn so too.
      const given = w.being(w.cook).give('runebook', 1)!;
      assert.deepEqual([given.kind, given.graphic], ['runebook', look], era);
    }
  });
});
