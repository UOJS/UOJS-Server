import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { RECIPES, type Distillery } from '../scripts/game/crafting/distillery.ts';
import { DRAGON_SCALES } from '../scripts/game/crafting/crafting.ts';
import { ingotKind } from '../scripts/game/crafting/_materials.ts';
import type { Beverages } from '../scripts/game/items/beverages.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The trades' later mending: a distillery's every liquor from the things the
 * game gives, a forge on another floor, runic hammers before Age of Shadows,
 * the gargoyle's pickaxe and the prospector's tool, a runebook's rune, dragon
 * armour of scales of a colour, a tinker mending a golem and a jewel, an
 * ancient smithy hammer held, and scissors on cloth turned the other way.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, MINING, TINKERING, INSCRIPTION, COOKING] = [
  skill('Blacksmithy'),
  skill('Mining'),
  skill('Tinkering'),
  skill('Inscription'),
  skill('Cooking'),
];
const TONGS = 0x0fbb,
  INGOT = 0x1bf2,
  ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  PICKAXE = 0x0e86,
  ORE = 0x19b9,
  SCALES = 0x26b4,
  DRAGON_CHEST = 0x2641,
  TINKER_TOOLS = 0x1eb8,
  PEN = 0x0fbf,
  BLANK = 0x0ef3,
  RUNE = 0x1f14,
  MOUNTAIN = 220;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  repair(by: Being, tool: Thing, thing: Thing): void;
  mendCreature(by: Being, tool: Thing, creature: Being): void;
}

/** Dragon armour as the extractor gives it: of red scales, by the data's word. */
const DRAGON: Record<string, CraftTrade> = {
  Blacksmithy: {
    skill: SMITHING,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'dragon chest',
        graphic: DRAGON_CHEST,
        group: 'Miscellaneous',
        skill: [85, 135],
        needs: [{ label: 'red scales', graphics: [SCALES], amount: 36 }],
      },
      {
        label: 'buckler',
        graphic: 0x1b73,
        group: 'Shields',
        skill: [-25, 25],
        needs: [{ label: 'iron ingot', graphics: [INGOT], amount: 10 }],
      },
    ],
  },
} as unknown as Record<string, CraftTrade>;

async function world(
  era: EraKey = 'lbr',
  options: { crafts?: Record<string, CraftTrade>; creatures?: readonly string[] } = {},
) {
  const s = scene();
  if (options.crafts)
    s.world.content = {
      ...s.world.content,
      crafts: { ...s.world.content.crafts, ...options.crafts },
    } as typeof s.world.content;
  if (options.creatures) {
    const wanted = new Set(options.creatures);
    for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  }
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const record = (one: Thing): ItemRecord => s.world.items.get(one.serial)!;
  const ground = (graphic: number, x: number, y: number, z = 0): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z });
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting.recipes(trade).find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  /** Has someone make a thing, pointing at something first where they are asked to, and says what came of it. */
  const make = (m: Mobile, tool: Thing, trade: string, label: string, pointAt?: ItemRecord) => {
    const told = s.told(m).length;
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    crafting.make(being(m), tool, trade, recipe(trade, label));
    if (pointAt) s.pick(m, pointAt);
    s.clock.advance(2600);
    return {
      told: s.told(m).slice(told),
      made: being(m)
        .pack!.contents()
        .find((one) => !before.has(one.serial)),
    };
  };
  return { s, being, crafting, thing, record, ground, recipe, make };
}

describe("High Seas' distillery", () => {
  test('every liquor is distilled from what the game gives: wort, bowls of corn and potatoes, berries, melons, honey, dates, water and wine', async () => {
    const w = await world('hs');
    const distiller = w.s.person(1, 'Dis', 30, 30, { [COOKING]: 100 });
    const d = w.being(distiller);
    const service = w.s.world.services.get('distillery') as unknown as Distillery;
    const beverages = w.s.world.services.get('beverages') as unknown as Beverages;
    // What each ingredient is in a pack, by the client's name for it in the menu.
    const give: Record<number, (amount: number) => void> = {
      1150275: (n) => void d.pack!.add('wheat wort', n),
      1025631: (n) => void d.pack!.add(0x15ff, n),
      1025634: (n) => void d.pack!.add(0x1602, n),
      1040001: (n) => void d.pack!.add('tribal berry', n),
      1023189: (n) => void d.pack!.add(0x0c74, n),
      1022540: (n) => void d.pack!.add(0x09ec, n),
      1025927: (n) => void d.pack!.add(0x1727, n),
      // Half a pitcher of water is three of a pitcher's five uses.
      1024088: () => void d.pack!.add(0x1f9d, 1, { apart: true }),
      1028091: (n) => {
        for (let i = 0; i < n; i++)
          beverages.fill(d.pack!.add(0x0ff6, 1, { apart: true })!, 'wine', 5);
      },
    };
    assert.equal(RECIPES.length, 10);
    for (const recipe of RECIPES) {
      const barrel = d.pack!.add('liquor barrel', 1, { apart: true })!;
      const yeasts = Array.from({ length: recipe.yeast }, () => {
        const one = d.pack!.add('yeast', 1, { apart: true })!;
        one.set('resistance', 5);
        return one;
      });
      for (const ingredient of recipe.ingredients) {
        const giver = give[ingredient.cliloc];
        assert.ok(
          giver,
          `${recipe.liquor}: an ingredient the test does not know (${ingredient.cliloc})`,
        );
        giver(ingredient.amount);
      }
      service.choose(d, { liquor: recipe.liquor, yeast: yeasts, strong: false });
      const before = w.s.clilocs(distiller).length;
      withLuck(0, () => service.distill(d, barrel));
      assert.deepEqual(
        w.s.clilocs(distiller).slice(before),
        [1150772],
        `${recipe.liquor}: You succeed at your distillation attempt.`,
      );
      assert.equal((barrel.data['liquor'] as { liquor: string }).liquor, recipe.liquor);
      barrel.remove();
    }
  });
});

describe('where a trade is worked', () => {
  test('an anvil and a forge on another floor are not near', async () => {
    const w = await world();
    const smith = w.s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const tongs = w.thing(w.s.give(smith, TONGS));
    w.s.give(smith, INGOT, 20);
    // Twenty above: the floor over the smith's head.
    const [anvil, forge] = [w.ground(ANVIL, 31, 30, 20), w.ground(FORGE, 30, 31, 20)];
    assert.deepEqual(w.make(smith, tongs, 'Blacksmithy', 'buckler').told, [
      'You must be near an anvil and a forge to smith items.',
    ]);
    w.thing(anvil).remove();
    w.thing(forge).remove();
    w.ground(ANVIL, 31, 30, 5);
    w.ground(FORGE, 30, 31, 0);
    const made = withLuck(0.99, () => w.make(smith, tongs, 'Blacksmithy', 'buckler'));
    assert.equal(made.made?.graphic, 0x1b73);
  });
});

describe('runic hammers before Age of Shadows', () => {
  test('a runic hammer is made in every era, and before Age of Shadows gives a weapon of its metal its magic, known at once', async () => {
    const w = await world();
    const smith = w.s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const me = w.being(smith);
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 31);
    const hammer = me.give('valorite runic hammer');
    assert.ok(hammer, 'the hammer exists before Age of Shadows');
    assert.equal(hammer.kind, 'valorite runic hammer');
    assert.ok(me.give('spined runic sewing kit'), 'and the sewing kit');
    me.data['craft metal'] = 'valorite';
    me.pack!.add(ingotKind('valorite'), 20);
    const dagger = withLuck(0.99, () => w.make(smith, hammer, 'Blacksmithy', 'dagger')).made;
    assert.ok(dagger, 'a dagger is made');
    assert.deepEqual(dagger.data['oldMagic'], { durability: 5, damage: 5, accuracy: 5 });
    assert.equal(dagger.data['identified'], true);
    assert.match(dagger.name, /indestructible, supremely accurate dagger of vanquishing/);
    // Of another metal than the hammer's, nothing.
    me.data['craft metal'] = undefined;
    w.s.give(smith, INGOT, 20);
    const plain = withLuck(0.99, () => w.make(smith, hammer, 'Blacksmithy', 'dagger')).made;
    assert.equal(plain?.data['oldMagic'], undefined);
    // A dull copper hammer's is durable and accurate, and no more.
    const dull = me.give('dull copper runic hammer')!;
    me.data['craft metal'] = 'dull copper';
    me.pack!.add(ingotKind('dull copper'), 20);
    const second = withLuck(0.99, () => w.make(smith, dull, 'Blacksmithy', 'dagger')).made;
    assert.deepEqual(second?.data['oldMagic'], { durability: 1, accuracy: 1 });
  });
});

describe("the gargoyle's pickaxe and the prospector's tool", () => {
  const mountain = async (creatures?: readonly string[]) => {
    const w = await world('lbr', creatures ? { creatures } : {});
    w.s.world.map(0).tiles = {
      contains: () => true,
      landId: (x: number) => (x >= 40 ? MOUNTAIN : 3),
      landZ: () => 0,
      staticsAt: () => [],
    } as never;
    const work = (m: Mobile, tool: ItemRecord, at: { x: number; y: number }): void => {
      w.s.scripts.use(m, tool);
      w.s.pick(m, at);
      w.s.clock.advance(3300);
    };
    const kinds = (m: Mobile): string[] =>
      w
        .being(m)
        .pack!.contents()
        .filter((one) => one.graphic === ORE)
        .map((one) => one.kind ?? 'iron');
    return { ...w, work, kinds };
  };

  test("a gargoyle's pickaxe digs a vein as the next metal up", async () => {
    const w = await mountain();
    const miner = w.s.person(1, 'Dig', 39, 30, { [MINING]: 120 });
    const me = w.being(miner);
    const pick = me.give("gargoyle's pickaxe")!;
    assert.ok(pick, "a gargoyle's pickaxe is a kind");
    const uses = Number(pick.data['uses']);
    assert.ok(uses >= 101 && uses <= 125, `uses ${uses}`);
    // With the dice held high the vein is iron: dug as dull copper, and no elemental rises.
    withLuck(0.99, () => w.work(miner, w.record(pick), { x: 40, y: 30 }));
    assert.equal(w.s.clilocs(miner).at(-1), 1007073, 'You dig some dull copper ore...');
    assert.ok(w.kinds(miner).some((kind) => kind.includes('dull copper')));
    assert.equal(pick.data['uses'], uses - 1);
    // A plain pickaxe in the same bank digs iron.
    const plain = w.s.give(miner, PICKAXE);
    withLuck(0.99, () => w.work(miner, plain, { x: 40, y: 30 }));
    assert.equal(w.s.told(miner).at(-1), 'You dig some ore and put it in your backpack.');
    // One a smith's order gave as a plain pickaxe by that name is one too.
    const named = w.thing(w.s.give(miner, PICKAXE));
    named.rename("gargoyle's pickaxe");
    withLuck(0.99, () => w.work(miner, w.record(named), { x: 40, y: 30 }));
    assert.equal(w.s.clilocs(miner).at(-1), 1007073);
  });

  test("now and then the coloured ore's elemental rises and goes for the miner", async () => {
    const elementals = [
      'dullcopperelemental',
      'shadowironelemental',
      'copperelemental',
      'bronzeelemental',
      'goldenelemental',
      'agapiteelemental',
      'veriteelemental',
      'valoriteelemental',
    ];
    const w = await mountain(elementals);
    const miner = w.s.person(1, 'Dig', 39, 30, { [MINING]: 120 });
    const me = w.being(miner);
    me.setRawStat('str', 300);
    const pick = me.give("gargoyle's pickaxe")!;
    const risen = (): Being | undefined =>
      me.nearby(3).find((one) => !one.isPlayer && one.kind.endsWith('elemental'));
    for (let digs = 0; digs < 600 && !risen(); digs++) {
      pick.set('uses', 1000);
      miner.hits = miner.hitsMax;
      w.work(miner, w.record(pick), { x: 40, y: 30 });
      if (risen()) break;
      // The bank fills again.
      if (digs % 5 === 4) w.s.clock.advance(21 * 60_000);
    }
    assert.ok(risen(), 'an elemental rose beside the miner');
  });

  test("a prospector's tool betters a bank's vein by one metal, once", async () => {
    const w = await mountain();
    const miner = w.s.person(1, 'Dig', 39, 30, { [MINING]: 120 });
    const me = w.being(miner);
    const tool = me.give("prospector's tool")!;
    assert.equal(tool.data['uses'], 50);
    const prospect = (what: Thing, at: { x: number; y: number }): number | undefined => {
      w.s.scripts.use(miner, w.record(what));
      w.s.pick(miner, at);
      return w.s.clilocs(miner).at(-1);
    };
    assert.equal(prospect(tool, { x: 38, y: 30 }), 1049048, 'no ore there');
    assert.equal(
      withLuck(0.99, () => prospect(tool, { x: 40, y: 30 })),
      1049050,
      'You sift through the ore and find dull copper can be mined there.',
    );
    assert.equal(tool.data['uses'], 49);
    assert.equal(prospect(tool, { x: 41, y: 31 }), 1049049, 'prospected already');
    assert.equal(tool.data['uses'], 49);
    // The bank now gives dull copper to a plain pickaxe.
    const pick = w.s.give(miner, PICKAXE);
    withLuck(0.99, () => w.work(miner, pick, { x: 40, y: 30 }));
    assert.equal(w.s.clilocs(miner).at(-1), 1007073);
    // One a smith's order gave, a sledge hammer by that name, prospects and opens no smith's list.
    const named = w.thing(w.s.give(miner, 0x0fb4));
    named.rename("prospector's tool");
    assert.equal(prospect(named, { x: 40, y: 30 }), 1049049);
    // The last use is the end of it.
    tool.set('uses', 1);
    miner.x = 47;
    miner.y = 40;
    assert.equal(
      withLuck(0.99, () => prospect(tool, { x: 48, y: 40 })),
      1049062,
      "You have used up your prospector's tool.",
    );
    assert.equal(tool.exists, false);
  });
});

describe('a runebook', () => {
  test('takes a recall rune that is not marked, which a marked one never is', async () => {
    const w = await world();
    const scribe = w.s.person(1, 'Scr', 30, 30, { [INSCRIPTION]: 100 });
    const me = w.being(scribe);
    const pen = w.thing(w.s.give(scribe, PEN));
    w.s.give(scribe, BLANK, 16);
    w.s.give(scribe, 0x1f4c, 2);
    w.s.give(scribe, 0x1f60, 2);
    const runes = (): ItemRecord[] =>
      w.s.world.items.childrenOf(w.record(me.pack!).serial).filter((one) => one.itemId === RUNE);
    assert.deepEqual(w.make(scribe, pen, 'Inscription', 'runebook').told, [
      'You do not have enough unmarked runes to make that.',
    ]);
    // A marked rune will not do.
    const marked = w.s.world.items.create(RUNE, {
      kind: 'container',
      parent: w.record(me.pack!).serial,
      x: 1,
      y: 1,
    });
    marked.data = { ...marked.data, name: 'home', mark: { map: 0, x: 10, y: 10, z: 0 } } as never;
    assert.deepEqual(w.make(scribe, pen, 'Inscription', 'runebook').told, [
      'You do not have enough unmarked runes to make that.',
    ]);
    me.pack!.add('recall rune', 1, { apart: true });
    assert.equal(runes().length, 2);
    // A fine one holds a charge more: ten for a grandmaster, nine otherwise.
    const fine = withLuck(0, () => w.make(scribe, pen, 'Inscription', 'runebook')).made;
    assert.ok(fine, 'a runebook is made');
    assert.equal(fine.data['maxCharges'], 10);
    assert.deepEqual(
      runes().map((one) => one.serial),
      [marked.serial],
      'the marked rune is kept',
    );
    me.pack!.add('recall rune', 1, { apart: true });
    const plain = withLuck(0.6, () => w.make(scribe, pen, 'Inscription', 'runebook')).made;
    assert.equal(plain?.data['maxCharges'], 9);
  });
});

describe('dragon armour', () => {
  test("is of the colour of scales the smith chose, red until then, and takes the colour's hue and resistances", async () => {
    const w = await world('aos', { crafts: DRAGON });
    const smith = w.s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const me = w.being(smith);
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 31);
    const tongs = w.thing(w.s.give(smith, TONGS));
    // (The test's world has no tile data to say scales pile up: each pile is made one and given its amount.)
    const pile = (amount: number, hue: number): Thing => {
      const made = me.pack!.add(SCALES, 1, { apart: true })!;
      made.setAmount(amount);
      made.setHue(hue);
      return made;
    };
    const white = pile(36, DRAGON_SCALES['white']!.hue);
    const blue = pile(40, DRAGON_SCALES['blue']!.hue);
    // Medusa's, of her own colour, are no dragon's.
    const medusa = pile(50, 2223);
    // Red until another is chosen, and there are none.
    assert.deepEqual(w.make(smith, tongs, 'Blacksmithy', 'dragon chest').told, [
      'You do not have enough red scales to make that.',
    ]);
    me.data['craft scales'] = 'blue';
    const chest = withLuck(0, () => w.make(smith, tongs, 'Blacksmithy', 'dragon chest'));
    assert.equal(chest.made?.graphic, DRAGON_CHEST);
    assert.equal(chest.made?.hue, DRAGON_SCALES['blue']!.hue);
    assert.deepEqual(chest.made?.data['resists'], {
      physical: 1,
      fire: 1,
      cold: 1,
      poison: -3,
      energy: 11,
    });
    assert.deepEqual([blue.amount, white.amount, medusa.amount], [4, 36, 50]);
    // Blue has four left, too few; the white are used once chosen.
    assert.deepEqual(w.make(smith, tongs, 'Blacksmithy', 'dragon chest').told, [
      'You do not have enough blue scales to make that.',
    ]);
    me.data['craft scales'] = 'white';
    withLuck(0, () => w.make(smith, tongs, 'Blacksmithy', 'dragon chest'));
    const made = me
      .pack!.contents()
      .filter((one) => one.graphic === DRAGON_CHEST && one.hue === DRAGON_SCALES['white']!.hue);
    assert.equal(made.length, 1);
    assert.equal((made[0]!.data['resists'] as Record<string, number>)['cold'], 11);
    assert.equal(white.exists, false);
    // Medusa's alone make nothing.
    blue.remove();
    assert.deepEqual(w.make(smith, tongs, 'Blacksmithy', 'dragon chest').told, [
      'You do not have enough white scales to make that.',
    ]);
  });
});

describe("a tinker's mending", () => {
  test('a golem is mended of ingots: six tenths of the skill at most, an ingot for every five, and a wait after', async () => {
    const w = await world('lbr', { creatures: ['golem'] });
    const tinker = w.s.person(1, 'Tin', 30, 30, { [TINKERING]: 100 });
    const me = w.being(tinker);
    const tools = w.thing(w.s.give(tinker, TINKER_TOOLS));
    const golem = w.s.scripts.engine.makeCreature('golem', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    assert.ok(golem, 'a golem');
    const said = (): number | undefined => w.s.clilocs(tinker).at(-1);
    w.crafting.mendCreature(me, tools, golem);
    assert.equal(said(), 1113613, "it doesn't appear to be damaged");
    golem.setHits(golem.hitsMax - 100);
    w.crafting.mendCreature(me, tools, golem);
    assert.equal(said(), 1113615, 'You need some iron or bronze ingots');
    w.s.give(tinker, INGOT, 30);
    const before = golem.hits;
    withLuck(0, () => w.crafting.mendCreature(me, tools, golem));
    assert.equal(said(), 1113616, 'You repair it.');
    assert.equal(golem.hits, before + 60);
    const ingots = me
      .pack!.contents()
      .filter((one) => one.graphic === INGOT)
      .reduce((sum, one) => sum + one.amount, 0);
    assert.equal(ingots, 30 - 12);
    withLuck(0, () => w.crafting.mendCreature(me, tools, golem));
    assert.equal(said(), 1113611, 'You must wait a moment');
    w.s.clock.advance(5000);
    withLuck(0, () => w.crafting.mendCreature(me, tools, golem));
    assert.equal(golem.hits, before + 100);
    // A smith's tongs mend no golem; nor do a tinker's tools a player.
    golem.setHits(golem.hitsMax - 10);
    w.crafting.mendCreature(me, w.thing(w.s.give(tinker, TONGS)), golem);
    assert.equal(said(), 500426, "You can't repair that.");
  });

  test('from Stygian Abyss a jewel with a condition is mended by a tinker', async () => {
    for (const [era, mended] of [
      ['sa', true],
      ['ml', false],
    ] as const) {
      const w = await world(era);
      const tinker = w.s.person(1, 'Tin', 30, 30, { [TINKERING]: 100 });
      const me = w.being(tinker);
      const tools = w.thing(w.s.give(tinker, TINKER_TOOLS));
      const ring = w.thing(w.s.give(tinker, 0x108a));
      ring.set('hits', 10);
      ring.set('maxHits', 30);
      withLuck(0, () => w.crafting.repair(me, tools, ring));
      assert.equal(
        w.s.told(tinker).at(-1),
        mended ? 'You repair the item.' : 'You cannot repair that.',
        era,
      );
      assert.equal(ring.data['hits'], mended ? ring.data['maxHits'] : 10, era);
    }
  });
});

describe('an ancient smithy hammer', () => {
  test('held in the hand while another tool does the work, it is the worse for each thing made', async () => {
    const w = await world();
    const smith = w.s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    w.ground(ANVIL, 31, 30);
    w.ground(FORGE, 30, 31);
    const tongs = w.thing(w.s.give(smith, TONGS));
    w.s.give(smith, INGOT, 40);
    const held = w.thing(
      w.s.world.items.create(0x13e4, { kind: 'equipped', parent: smith.serial, layer: 1 }),
    );
    held.set('skillBonuses', { Blacksmithy: 10 });
    held.set('uses', 2);
    withLuck(0.5, () => w.make(smith, tongs, 'Blacksmithy', 'buckler'));
    assert.equal(held.data['uses'], 1);
    withLuck(0.5, () => w.make(smith, tongs, 'Blacksmithy', 'buckler'));
    assert.equal(held.exists, false, 'its last use is the end of it');
  });
});

describe('scissors', () => {
  test('cut cloth turned either way into bandages, and a bolt whichever way it lies into cloth', async () => {
    const w = await world();
    const tailor = w.s.person(1, 'Tay', 30, 30, {});
    const me = w.being(tailor);
    const scissors = w.s.give(tailor, 0x0f9f);
    const count = (graphic: number): number =>
      me
        .pack!.contents()
        .filter((one) => one.graphic === graphic)
        .reduce((sum, one) => sum + one.amount, 0);
    const cut = (graphic: number, amount: number): void => {
      const pile = me.pack!.add(graphic, amount, { apart: true })!;
      w.s.scripts.use(tailor, scissors);
      w.s.pick(tailor, w.record(pile));
    };
    cut(0x1768, 1);
    assert.equal(count(0x0e21), 1);
    cut(0x1765, 1);
    assert.equal(count(0x0e21), 2);
    cut(0x0f97, 1);
    assert.ok(count(0x1766) > 0, 'a bolt lying another way is cut into cloth');
  });
});
