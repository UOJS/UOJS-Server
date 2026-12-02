import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import { graniteKind } from '../scripts/game/crafting/_materials.ts';
import { ML_CHAINS, ML_QUESTERS, ML_QUESTS } from '../scripts/game/quests/_ml-quests.ts';
import type { SoulForges } from '../scripts/game/crafting/soul-forges.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITH, TINKER, ALCHEMY, CARPENTRY, COOKING, INSCRIPTION] = [
  skill('Blacksmithy'),
  skill('Tinkering'),
  skill('Alchemy'),
  skill('Carpentry'),
  skill('Cooking'),
  skill('Inscription'),
];
const [ANVIL, FORGE, SOUL_FORGE, HAMMER, TINKER_TOOLS, SKILLET, FIRE] = [
  0x0faf, 0x0fb1, 0x4263, 0x13e3, 0x1eb8, 0x097f, 0x0de3,
];
const KATANA = 0x13ff,
  GARGISH_KATANA = 0x48ba,
  BLANK_SCROLL = 0x0ef3,
  INGOTS = 0x1bf2,
  SAND = 0x423a,
  GRANITE = 0x1779;

/** Some of Stygian Abyss's recipes and alterations, as the extractor gives them. */
const CRAFTS: Record<string, CraftTrade> = {
  Blacksmithy: {
    skill: SMITH,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'katana',
        graphic: KATANA,
        group: 'Bladed',
        skill: [44.1, 94.1],
        needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 8 }],
      },
    ],
    alters: [
      {
        from: 'katana',
        fromGraphics: [KATANA, 0x13fe],
        to: 'gargish katana',
        graphic: GARGISH_KATANA,
      },
      {
        from: 'skull longsword',
        fromGraphics: [0xa28a],
        to: 'gargish skull longsword',
        graphic: 0xa28b,
        since: 'tol',
      },
    ],
  },
  Tinkering: {
    skill: TINKER,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'round basket',
        graphic: 0x0990,
        group: 'Basket weaving',
        skill: [75, 100],
        needs: [
          { label: 'softened reeds', graphics: [0x4006], amount: 2 },
          { label: 'shaft', graphics: [0x1bd4], amount: 3 },
        ],
        since: 'sa',
        basketWeaving: true,
      },
    ],
  },
  Tailoring: {
    skill: skill('Tailoring'),
    chanceAtMin: 0,
    recipes: [
      {
        label: 'shoes',
        graphic: 0x170f,
        group: 'Footwear',
        skill: [16.5, 41.5],
        needs: [{ label: 'leather', graphics: [0x1081], amount: 6 }],
      },
    ],
    alters: [{ from: 'shoes', fromGraphics: [0x170f], to: 'leather talons', graphic: 0x41d8 }],
  },
  Glassblowing: {
    skill: ALCHEMY,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'glass sword',
        graphic: 0x090c,
        group: 'Weapons',
        skill: [55, 105],
        needs: [{ label: 'sand', graphics: [SAND], amount: 14 }],
        since: 'sa',
      },
    ],
  },
  Masonry: {
    skill: CARPENTRY,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'stone war sword',
        graphic: 0x0900,
        group: 'Weapons',
        skill: [55, 105],
        needs: [{ label: 'granite', graphics: [GRANITE], amount: 18 }],
        since: 'sa',
      },
    ],
  },
  Cooking: {
    skill: COOKING,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'bowl of rotworm stew',
        graphic: 0x2dba,
        group: 'Barbecue',
        skill: [0, 100],
        needs: [{ label: 'raw rotworm meat', graphics: [0x2db9], amount: 1 }],
        since: 'sa',
        recipe: 500,
        plain: true,
      },
    ],
  },
  Inscription: {
    skill: INSCRIPTION,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'gargoyle book100',
        graphic: 0x42b7,
        group: 'Other',
        skill: [60, 100],
        needs: [{ label: 'blank scroll', graphics: [BLANK_SCROLL], amount: 40 }],
        since: 'sa',
      },
    ],
  },
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  chance(by: Being, trade: string, recipe: Recipe): number;
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  repair(by: Being, tool: Thing, thing: Thing): void;
  enhance(by: Being, tool: Thing, thing: Thing): void;
  alter(by: Being, means: { tool: Thing } | { contract: Thing }, thing: Thing): void;
}

async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
    // The Royal City, and the Queen's palace within it, laid out on the test map.
    regions: [
      { name: "Queen's Palace", map: 0, kind: 'town', guarded: true, rects: [[100, 100, 10, 10]] },
      { name: 'Royal City', map: 0, kind: 'town', guarded: true, rects: [[90, 90, 40, 40]] },
    ],
  } as typeof s.world.content;
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const record = (one: Thing): ItemRecord => s.world.items.get(one.serial)!;
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const make = (m: Mobile, tool: Thing, trade: string, label: string) => {
    const [told, clilocs] = [s.told(m).length, s.clilocs(m).length];
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    crafting().make(being(m), tool, trade, recipe(trade, label));
    s.clock.advance(2600);
    return {
      told: s.told(m).slice(told),
      clilocs: s.clilocs(m).slice(clilocs),
      made: being(m)
        .pack!.contents()
        .find((one) => !before.has(one.serial)),
    };
  };
  /** Alters a thing, and says what the trader was told and what came of it. */
  const alter = (m: Mobile, means: { tool: Thing } | { contract: Thing }, what: Thing) => {
    const clilocs = s.clilocs(m).length;
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    crafting().alter(being(m), means, what);
    return {
      clilocs: s.clilocs(m).slice(clilocs),
      made: being(m)
        .pack!.contents()
        .find((one) => !before.has(one.serial)),
    };
  };
  const forges = (): SoulForges => s.world.services.get('soul-forges') as unknown as SoulForges;
  return { s, being, crafting, thing, record, recipe, ground, make, alter, forges };
}

describe("Stygian Abyss's recipes and the trades' extras", () => {
  test("baskets only for a grandmaster tinker who has read Stygian Abyss's book", async () => {
    const w = await world();
    const tinker = w.s.person(1, 'Tin', 30, 30, { [TINKER]: 100 });
    const me = w.being(tinker);
    const tools = w.thing(w.s.give(tinker, TINKER_TOOLS));
    me.pack!.add('softened reeds', 2);
    me.pack!.add('shaft', 3);
    // Not read: the client's words, and nothing made.
    assert.deepEqual(w.make(tinker, tools, 'Tinkering', 'round basket').clilocs, [1112253]);
    // The book: a grandmaster tinker's, from Stygian Abyss on.
    const book = me.give('basket weaving book')!;
    assert.equal(book.name, 'Making valuables with Basket Weaving');
    w.s.scripts.use(tinker, w.record(book));
    assert.match(w.s.told(tinker).at(-1)!, /^You have learned to make baskets\./);
    assert.equal(me.saved['basketWeaving'], true);
    const basket = withLuck(0, () => w.make(tinker, tools, 'Tinkering', 'round basket'));
    assert.equal(basket.made?.graphic, 0x0990);
    // Dry reeds are a bundle of shafts to look at, and are not shafts: a recipe asks for its own.
    const shafts = me.give('dry reeds', 3)!;
    assert.equal(shafts.graphic, 0x1bd5);
    me.pack!.add('softened reeds', 2);
    assert.match(
      w.make(tinker, tools, 'Tinkering', 'round basket').told.at(-1)!,
      /^You do not have enough shaft/,
    );
    // Before Stygian Abyss there is no such book.
    const early = await world('ml');
    assert.equal(early.s.scripts.engine.named('basket weaving book')?.kind, undefined);
  });

  test('glass and stone arms are made fine, mended and (stone) enhanced from Stygian Abyss on', async () => {
    const w = await world();
    const glassblower = w.s.person(1, 'Gla', 30, 30, { [ALCHEMY]: 100 });
    const me = w.being(glassblower);
    me.save('glassblowing', true);
    w.ground(FORGE, 31, 30);
    const pipe = me.give('blowpipe')!;
    me.pack!.add('sand', 14);
    const sword = withLuck(0, () => w.make(glassblower, pipe, 'Glassblowing', 'glass sword'));
    assert.deepEqual(sword.told, [
      "You create an exceptional quality item and affix your maker's mark.",
    ]);
    assert.equal(sword.made?.data['maker'], 'Gla');
    // Worn, it is mended at the forge; one of its condition is lost now and then.
    sword.made!.set('hits', 10);
    sword.made!.set('maxHits', 60);
    withLuck(0, () => w.crafting().repair(me, pipe, sword.made!));
    assert.equal(w.s.told(glassblower).at(-1), 'You repair the item.');
    assert.equal(sword.made!.data['hits'], sword.made!.data['maxHits']);
    // Before it, glass is never fine and never mended.
    const early = await world('ml');
    const old = early.s.person(1, 'Old', 30, 30, { [ALCHEMY]: 100 });
    const oldMe = early.being(old);
    oldMe.save('glassblowing', true);
    early.ground(FORGE, 31, 30);
    const oldPipe = oldMe.give('blowpipe')!;
    const swordLike = early.thing(early.s.give(old, 0x090c));
    swordLike.set('hits', 10);
    early.crafting().repair(oldMe, oldPipe, swordLike);
    assert.equal(early.s.told(old).at(-1), 'You cannot repair that.');
    // A mason mends and enhances stone from Stygian Abyss on, with coloured granite.
    const mason = w.s.person(2, 'Mas', 32, 32, { [CARPENTRY]: 100 });
    const mm = w.being(mason);
    mm.save('masonry', true);
    const mallet = w.thing(w.s.give(mason, 0x12b3));
    mm.pack!.add('granite', 18);
    const stone = withLuck(0, () => w.make(mason, mallet, 'Masonry', 'stone war sword'));
    assert.ok(stone.made?.arms?.weapon || stone.made?.graphic === 0x0900);
    mm.data['craft stone'] = 'dull copper';
    mm.pack!.add(graniteKind('dull copper'), 18);
    withLuck(0.5, () => w.crafting().enhance(mm, mallet, stone.made!));
    assert.equal(w.s.clilocs(mason).at(-1), 1061008); // You enhance the item with the properties of the special material.
    assert.equal(stone.made!.data['material'], 'dull copper');
  });

  test('a runic mallet and chisel gives stone it makes of its granite magic properties, from Stygian Abyss on', async () => {
    const w = await world();
    const mason = w.s.person(1, 'Mas', 32, 32, { [CARPENTRY]: 120 });
    const mm = w.being(mason);
    mm.save('masonry', true);
    const mallet = mm.pack!.add('valorite runic mallet and chisel', 1)!;
    assert.equal(mallet.graphic, 0x12b3);
    assert.equal(mallet.data['cliloc'], 1111803); // Valorite Runic Mallet and Chisel
    mallet.set('uses', 15);
    mm.data['craft stone'] = 'valorite';
    mm.pack!.add(graniteKind('valorite'), 18);
    const stone = withLuck(0, () => w.make(mason, mallet, 'Masonry', 'stone war sword')).made!;
    assert.equal(stone.data['material'], 'valorite');
    const given = Object.keys(
      (stone.data['properties'] as Record<string, number> | undefined) ?? {},
    ).length;
    assert.ok(given >= 2, JSON.stringify(stone.data));
    assert.equal(mallet.data['uses'], 14);
    // The soulforge masters' scroll boxes hold one, one time in twenty.
    const hero = w.s.person(2, 'Hero', 40, 40);
    let found: Thing | undefined;
    for (let i = 0; i < 2000 && !found; i++) {
      const box = w.being(hero).pack!.add('scroll box', 1)!;
      found = box.contents().find((one) => one.kind?.endsWith('runic mallet and chisel'));
      box.remove();
    }
    assert.ok(found, 'one in twenty');
    assert.ok([50, 45, 40, 35, 30, 25, 20, 15].includes(Number(found.data['uses'])));
  });

  test('the gargoyle books and the rotworm stew: a scroll from Jaacar, meat from a rotworm, eaten', async () => {
    const w = await world();
    // The scribe's gargoyle books, of a hundred pages.
    const scribe = w.s.person(1, 'Scr', 30, 30, { [INSCRIPTION]: 100 });
    const pen = w.thing(w.s.give(scribe, 0x0fbf));
    w.s.give(scribe, BLANK_SCROLL, 40);
    const book = withLuck(0, () => w.make(scribe, pen, 'Inscription', 'gargoyle book (100 pages)'));
    assert.equal(book.made?.graphic, 0x42b7);
    const books = w.s.world.services.get('books') as unknown as {
      read(book: Thing): { pages: unknown[] } | undefined;
    };
    assert.equal(books.read(book.made!)?.pages.length, 100);

    // Jaacar's reward box holds the stew's recipe scroll, which a cook learns from.
    assert.equal(RECIPE_SCROLLS.get(500)?.label, 'bowl of rotworm stew');
    // Jaacar gives it for "Bad Company", and "A Tangled Web" after.
    assert.deepEqual(ML_QUESTERS.get('jaacar')?.quests, ['bad company']);
    assert.deepEqual(ML_QUESTS.get('bad company')?.rewards, [
      { item: 'jaacar reward box', name: 'Bowl of Rotworm Stew Recipe' },
    ]);
    assert.equal(ML_QUESTS.get('bad company')?.since, 'sa');
    assert.deepEqual(ML_CHAINS.get('jaacar'), ['bad company', 'a tangled web']);
    const jaacar = w.s.scripts.engine.makeCreature('jaacar', { map: 0, x: 60, y: 60, z: 0 }, 0);
    assert.equal(jaacar?.name, 'Jaacar');
    const cook = w.s.person(2, 'Coo', 40, 40, { [COOKING]: 50 });
    const me = w.being(cook);
    const box = me.give('jaacar reward box')!;
    assert.equal(box.hue, 1266);
    const scroll = box.contents().find((one) => one.kind === 'recipe scroll');
    assert.equal(scroll?.data['recipe'], 500);
    me.pack!.add('raw rotworm meat', 1);
    const skillet = w.thing(w.s.give(cook, SKILLET));
    w.ground(FIRE, 41, 40);
    assert.deepEqual(w.make(cook, skillet, 'Cooking', 'bowl of rotworm stew').clilocs, [1072847]);
    w.s.scripts.use(cook, w.record(scroll!));
    assert.ok(w.s.clilocs(cook).includes(1073451)); // You have learned a new recipe
    const stew = withLuck(0, () => w.make(cook, skillet, 'Cooking', 'bowl of rotworm stew'));
    assert.equal(stew.made?.kind, 'bowl of rotworm stew');

    // A rotworm's body gives its own meat to a blade.
    const corpse = w.ground(0x2006, 41, 41);
    w.thing(corpse).set('carves', { meat: 2, creature: 'rotworm' });
    const dagger = w.s.give(cook, 0x0f52);
    w.s.scripts.use(cook, dagger);
    w.s.pick(cook, corpse);
    const meat = w.thing(corpse).contents();
    assert.deepEqual([...new Set(meat.map((one) => one.kind))], ['raw rotworm meat']);
    assert.equal(
      meat.reduce((sum, one) => sum + one.amount, 0),
      2,
    );

    // Eaten, it fills.
    me.save('hunger', 5);
    w.s.scripts.use(cook, w.record(stew.made!));
    assert.equal(stew.made!.exists, false);
  });

  test('the elixir of rebirth brings a bonded pet back', async () => {
    const w = await world();
    const owner = w.s.person(1, 'Own', 30, 30);
    const made = w.s.scripts.engine.makeCreature('nightmare', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const pets = w.s.world.services.get('pets') as unknown as {
      adopt(pet: Being, master: Being): void;
      bond(pet: Being): boolean;
      bondedDeath(pet: Being): boolean;
    };
    pets.adopt(made, w.being(owner));
    pets.bond(made);
    assert.ok(pets.bondedDeath(made));
    const elixir = w.being(owner).give('elixir of rebirth')!;
    assert.equal(elixir.hue, 0x48e);
    // Not on the living.
    w.s.scripts.use(owner, w.record(elixir));
    w.s.pick(owner, w.s.world.mobiles.get(owner.serial)!);
    assert.equal(w.s.clilocs(owner).at(-1), 1112764);
    w.s.scripts.use(owner, w.record(elixir));
    w.s.pick(owner, w.s.world.mobiles.get(made.serial)!);
    assert.equal(made.dead, false);
    assert.equal(elixir.exists, false);
  });

  test("Stygian Abyss's deeds and the soul forges", async () => {
    const w = await world();
    for (const deed of [
      'soul forge deed',
      'gargish couch east deed',
      'long table south deed',
      'ter mur dresser east deed',
      'large gargoyle bed south deed',
      'gargish cot south deed',
    ]) {
      const one = ADDONS.find((type) => type.deed === deed);
      assert.equal(one?.since, 'sa', deed);
      assert.ok(w.s.scripts.engine.named(deed)?.kind, deed);
    }
    assert.equal(ADDONS.find((type) => type.deed === 'soul forge deed')?.parts.length, 16);
    assert.equal(
      ADDONS.find((type) => type.deed === 'large gargoyle bed east deed')?.parts.length,
      9,
    );

    // A soul forge by any of its pieces; which by where it stands.
    const imbuer = w.s.person(1, 'Imb', 50, 50);
    assert.deepEqual(w.forges().check(w.being(imbuer)), { near: false, bonus: 0 });
    w.ground(SOUL_FORGE, 51, 50);
    assert.deepEqual(w.forges().check(w.being(imbuer)), { near: true, forge: 'other', bonus: 0 });
    const citizen = w.s.person(2, 'Cit', 120, 120);
    w.ground(SOUL_FORGE + 5, 121, 120);
    assert.deepEqual(w.forges().check(w.being(citizen)), {
      near: true,
      forge: 'royal city',
      bonus: 0.02,
    });
    // The Queen's: only for her nobles, by the loyalty Ter Mur bears them.
    const commoner = w.s.person(3, 'Com', 105, 105);
    w.ground(0x4277, 106, 105);
    assert.deepEqual(w.forges().check(w.being(commoner)), {
      near: true,
      forge: 'queen',
      bonus: 0,
      refused: 1113736,
    });
    w.s.world.services.set('queens-loyalty', { isNoble: () => true });
    assert.deepEqual(w.forges().check(w.being(commoner)), {
      near: true,
      forge: 'queen',
      bonus: 0.06,
    });
  });
});

describe("altering into a gargoyle's", () => {
  test('a grandmaster smith at a soul forge alters a katana, which keeps what it was', async () => {
    const w = await world();
    const smith = w.s.person(1, 'Smi', 30, 30, { [SMITH]: 100 });
    const me = w.being(smith);
    const hammer = w.thing(w.s.give(smith, HAMMER));
    w.ground(ANVIL, 31, 31);
    w.ground(FORGE, 29, 29);
    me.pack!.add(INGOTS, 8);
    const katana = withLuck(0, () => w.make(smith, hammer, 'Blacksmithy', 'katana')).made!;
    assert.equal(katana.data['quality'], 'exceptional');
    katana.setHue(0x973);
    katana.set('properties', { luck: 40 });
    // Not near a soul forge.
    assert.deepEqual(w.alter(smith, { tool: hammer }, katana).clilocs, [1111867]);
    w.ground(SOUL_FORGE, 32, 30);
    // Not in the pack.
    const lying = w.thing(w.ground(KATANA, 31, 30));
    assert.deepEqual(w.alter(smith, { tool: hammer }, lying).clilocs, [1094729]);
    // What nothing alters, and a Time of Legends' sword in Stygian Abyss.
    assert.deepEqual(w.alter(smith, { tool: hammer }, me.give(0x0f52)!).clilocs, [1094728]);
    assert.deepEqual(w.alter(smith, { tool: hammer }, me.give(0xa28a)!).clilocs, [1094728]);
    // An artifact of a kind of its own is not altered.
    const named = me.give('true spellblade');
    if (named?.kind) assert.deepEqual(w.alter(smith, { tool: hammer }, named).clilocs, [1094728]);
    const done = w.alter(smith, { tool: hammer }, katana);
    assert.deepEqual(done.clilocs, [1094727]); // You have altered the item.
    assert.equal(katana.exists, false);
    const gargish = done.made!;
    assert.equal(gargish.graphic, GARGISH_KATANA);
    assert.equal(gargish.hue, 0x973);
    assert.equal(gargish.data['maker'], 'Smi');
    assert.equal(gargish.data['quality'], 'exceptional');
    assert.deepEqual(gargish.data['properties'], { luck: 40 });
    assert.equal(gargish.data['altered'], true);
    assert.equal(gargish.name, 'exceptional gargish katana (crafted by Smi)');
    assert.ok(
      w.s.events.some((e) => e.type === 'craft.altered' && e.data['into'] === 'gargish katana'),
    );
    // Below a grandmaster, not.
    const journeyman = w.s.person(2, 'Jou', 31, 29, { [SMITH]: 99 });
    const jTool = w.thing(w.s.give(journeyman, HAMMER));
    const plain = w.being(journeyman).give(KATANA)!;
    assert.deepEqual(w.alter(journeyman, { tool: jTool }, plain).clilocs, [1111870]);
  });

  test('an alter service contract, written by a grandmaster, alters for anyone, once', async () => {
    const w = await world();
    const smith = w.s.person(1, 'Smi', 30, 30, { [SMITH]: 100 });
    const hammer = w.thing(w.s.give(smith, HAMMER));
    const scroll = w.thing(w.s.give(smith, BLANK_SCROLL));
    const written = w.alter(smith, { tool: hammer }, scroll);
    assert.deepEqual(written.clilocs, [1044154]); // You create the item.
    const contract = written.made!;
    assert.equal(contract.kind, 'alter service contract');
    assert.equal(contract.data['trade'], 'Blacksmithy');
    // Below a grandmaster, no contract.
    const novice = w.s.person(2, 'Nov', 30, 31, { [SMITH]: 80 });
    const nTool = w.thing(w.s.give(novice, HAMMER));
    assert.deepEqual(
      w.alter(novice, { tool: nTool }, w.thing(w.s.give(novice, BLANK_SCROLL))).clilocs,
      [1111869],
    );
    // A fighter with no skill uses it at a soul forge.
    const fighter = w.s.person(3, 'Fig', 40, 40);
    const theirs = w.being(fighter).give('alter service contract')!;
    theirs.set('trade', 'Blacksmithy');
    const katana = w.being(fighter).give(KATANA)!;
    assert.deepEqual(w.alter(fighter, { contract: theirs }, katana).clilocs, [1111867]);
    w.ground(SOUL_FORGE, 41, 40);
    // A tailor's contract does not alter a smith's thing.
    const tailors = w.being(fighter).give('alter service contract')!;
    tailors.set('trade', 'Tailoring');
    assert.deepEqual(w.alter(fighter, { contract: tailors }, katana).clilocs, [1094793]);
    const done = w.alter(fighter, { contract: theirs }, katana);
    assert.deepEqual(done.clilocs, [1094727]);
    assert.equal(done.made?.graphic, GARGISH_KATANA);
    assert.equal(theirs.exists, false, 'used up');
  });

  test('before Stygian Abyss nothing is altered, and the list offers no alteration', async () => {
    const w = await world('ml');
    const smith = w.s.person(1, 'Smi', 30, 30, { [SMITH]: 100 });
    const hammer = w.thing(w.s.give(smith, HAMMER));
    w.ground(SOUL_FORGE, 31, 30);
    const katana = w.being(smith).give(KATANA)!;
    assert.deepEqual(w.alter(smith, { tool: hammer }, katana).clilocs, [1094728]);
    assert.ok(katana.exists);
  });
});
