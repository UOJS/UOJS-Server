import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftRecipe } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { containerGump } from '../src/world/item-traits.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { NECROMANCER_SPELLBOOK, spellSet, withSpells } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, TAILORING, INSCRIPTION, MAGERY, NINJITSU, FLETCHING, COOKING] = [
  skill('Blacksmithy'),
  skill('Tailoring'),
  skill('Inscription'),
  skill('Magery'),
  skill('Ninjitsu'),
  skill('Bowcraft and Fletching'),
  skill('Cooking'),
];
const TONGS = 0x0fbb,
  PEN = 0x0fbf,
  FLETCHERS_TOOLS = 0x1022,
  SKILLET = 0x097f,
  ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  OVEN = 0x0461,
  INGOT = 0x1bf2,
  BOARD = 0x1bd7,
  BLANK = 0x0ef3,
  BUCKLER = 0x1b73,
  GRAVE_DUST = 0x0f8f,
  DAEMON_BLOOD = 0x0f7d,
  PITCHER = 0x1f9d,
  TEA_BASKET = 0x284b;
const SHURIKEN = 0x27ac,
  DARTS = 0x2806,
  BELT = 0x2790,
  FUKIYA = 0x27aa,
  NO_DACHI = 0x27a2;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  open(by: Being, tool: Thing): void;
}

/** A recipe of the content folder's shape, for a test's own trades. */
const recipe = (
  label: string,
  graphic: number,
  group: string,
  needs: { label: string; graphics: number[]; amount: number }[],
  more: Partial<CraftRecipe> = {},
): CraftRecipe => ({ label, graphic, group, skill: [0, 50], needs, ...more });

/** A world in an era, with Tokuno, and the Samurai Empire recipes a test needs among its trades. */
async function world(era: EraKey) {
  const s = scene();
  const tokuno = DEFAULT_MAPS.find((one) => one.id === 4)!;
  s.world.maps.set(4, { ...tokuno, tiles: undefined });
  const crafts = s.world.content.crafts;
  const ingots = { label: 'ingots', graphics: [INGOT], amount: 5 };
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...crafts,
      Blacksmithy: {
        ...crafts['Blacksmithy']!,
        recipes: [
          ...crafts['Blacksmithy']!.recipes,
          recipe('no dachi', NO_DACHI, 'Bladed', [ingots], { since: 'se' }),
          // The game's 45 to 95: a grandmaster's chance runs past certainty to 1.1, and an exceptional one is 0.65.
          recipe('shuriken', SHURIKEN, 'Bladed', [ingots], { since: 'se', skill: [45, 95] }),
        ],
      },
      BowFletching: {
        ...crafts['BowFletching']!,
        recipes: [
          ...crafts['BowFletching']!.recipes,
          recipe(
            'fukiya darts',
            DARTS,
            'Ammunition',
            [{ ...ingots, label: 'boards', graphics: [BOARD], amount: 1 }],
            {
              since: 'se',
              all: true,
            },
          ),
        ],
      },
      Tailoring: {
        skill: TAILORING,
        chanceAtMin: 0.5,
        recipes: [
          recipe(
            'goza mat east deed',
            0x14f0,
            'Misc',
            [{ label: 'cloth', graphics: [0x1766], amount: 25 }],
            { since: 'se' },
          ),
        ],
      },
      Cooking: {
        skill: COOKING,
        chanceAtMin: 0.5,
        recipes: [
          recipe(
            'green tea',
            0x284c,
            'Preparations',
            [
              { label: 'green tea basket', graphics: [TEA_BASKET], amount: 1 },
              { label: 'water', graphics: [PITCHER], amount: 1 },
            ],
            { since: 'se' },
          ),
        ],
      },
    },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const packOf = (mobile: Mobile): Thing =>
    s.scripts.thing(s.world.items.equippedOn(mobile.serial, 21) as ItemRecord);
  const labels = (trade: string): string[] => crafting.recipes(trade).map((one) => one.label);
  const make = (mobile: Mobile, tool: ItemRecord, trade: string, label: string): string[] => {
    const found = crafting.recipes(trade).find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    const before = s.told(mobile).length;
    crafting.make(being(mobile), s.scripts.thing(tool), trade, found);
    s.clock.advance(2600);
    return s.told(mobile).slice(before);
  };
  const forge = (): void => {
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  };
  return { s, crafting, being, packOf, labels, make, forge };
}

describe("Samurai Empire's crafting", () => {
  test("recipes marked since 'se' are made only from that expansion on", async () => {
    for (const [era, made] of [
      ['t2a', false],
      ['aos', false],
      ['se', true],
    ] as const) {
      const { labels } = await world(era);
      assert.equal(labels('Blacksmithy').includes('no dachi'), made, era);
      assert.equal(labels('Blacksmithy').includes('dagger'), true, era);
      // A goza mat's deed is made only where the game places goza mats (game/housing/).
      assert.equal(labels('Tailoring').includes('goza mat east deed'), made, era);
    }
  });

  test('a shuriken is one thing holding one, two if exceptional; fukiya darts hold as many as there was wood', async () => {
    const { s, packOf, make, forge } = await world('se');
    forge();
    const smith = s.person(1, 'Hanzo', 30, 30, { [SMITHING]: 100, [FLETCHING]: 100 });
    const tongs = s.give(smith, TONGS);
    s.give(smith, INGOT, 20);
    // Exceptional with the dice at nothing.
    withLuck(0, () => make(smith, tongs, 'Blacksmithy', 'shuriken'));
    const star = packOf(smith)
      .contents()
      .find((one) => one.graphic === SHURIKEN);
    assert.deepEqual(
      [star?.kind, star?.data['uses'], star?.data['quality']],
      ['shuriken', 2, 'exceptional'],
    );
    withLuck(0.99, () => make(smith, tongs, 'Blacksmithy', 'shuriken'));
    const plain = packOf(smith)
      .contents()
      .filter((one) => one.graphic === SHURIKEN)
      .map((one) => one.data['uses']);
    assert.deepEqual(plain, [2, 1]);

    const tools = s.give(smith, FLETCHERS_TOOLS);
    s.give(smith, BOARD, 7);
    assert.deepEqual(
      withLuck(0.99, () => make(smith, tools, 'BowFletching', 'fukiya darts')),
      ['You create 7 of them.'],
    );
    const darts = packOf(smith)
      .contents()
      .filter((one) => one.graphic === DARTS);
    assert.deepEqual(
      darts.map((one) => [one.kind, one.amount, one.data['uses']]),
      [['fukiya darts', 1, 7]],
    );
  });

  test('exceptional armour is given fifteen points of resistance from Samurai Empire on, fourteen in Age of Shadows', async () => {
    for (const [era, points] of [
      ['aos', 14],
      ['se', 15],
    ] as const) {
      const { s, packOf, make, forge } = await world(era);
      forge();
      const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
      const tongs = s.give(smith, TONGS);
      s.give(smith, INGOT, 20);
      assert.deepEqual(
        withLuck(0, () => make(smith, tongs, 'Blacksmithy', 'buckler')),
        ["You create an exceptional quality item and affix your maker's mark."],
      );
      const buckler = packOf(smith)
        .contents()
        .find((one) => one.graphic === BUCKLER);
      assert.deepEqual(buckler?.data['resists'], { physical: points }, era);
    }
  });

  test('an exceptional hat is given fifteen points of resistance from Samurai Empire on, fourteen in Age of Shadows', async () => {
    const KASA = 0x2798;
    for (const [era, points] of [
      ['aos', 14],
      ['se', 15],
    ] as const) {
      const { s, packOf, make } = await world(era);
      // A kasa is worn on the head, as the client's data has it.
      const traits = s.world.traits.bind(s.world);
      s.world.traits = (graphic: number) =>
        graphic === KASA ? { layer: 6, container: false, stackable: false } : traits(graphic);
      s.world.content = {
        ...s.world.content,
        crafts: {
          ...s.world.content.crafts,
          Tailoring: {
            skill: TAILORING,
            chanceAtMin: 0.5,
            recipes: [
              recipe('kasa', KASA, 'Hats', [{ label: 'cloth', graphics: [0x1766], amount: 12 }]),
            ],
          },
        },
      };
      const tailor = s.person(1, 'Aya', 30, 30, { [TAILORING]: 100 });
      const scissors = s.give(tailor, 0x0f9d);
      s.give(tailor, 0x1766, 12);
      assert.deepEqual(
        withLuck(0, () => make(tailor, scissors, 'Tailoring', 'kasa')),
        ["You create an exceptional quality item and affix your maker's mark."],
      );
      const kasa = packOf(tailor)
        .contents()
        .find((one) => one.graphic === KASA);
      assert.deepEqual(kasa?.data['resists'], { physical: points }, era);
    }
  });

  test("from Samurai Empire on a smith's list opens away from an anvil, though nothing is made there", async () => {
    for (const era of ['aos', 'se'] as const) {
      const { s, crafting, being, make } = await world(era);
      const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
      const tongs = s.give(smith, TONGS);
      s.give(smith, INGOT, 20);
      const windows = s.packets(smith, 0xdd).length + s.packets(smith, 0xb0).length;
      crafting.open(being(smith), s.scripts.thing(tongs));
      const opened = s.packets(smith, 0xdd).length + s.packets(smith, 0xb0).length > windows;
      assert.equal(opened, era === 'se', era);
      if (era === 'aos')
        assert.equal(s.told(smith).at(-1), 'You must be near an anvil and a forge to smith items.');
      else
        assert.deepEqual(make(smith, tongs, 'Blacksmithy', 'dagger'), [
          'You must be near an anvil and a forge to smith items.',
        ]);
    }
  });

  test('green tea is brewed at an oven, of a basket of leaves and water', async () => {
    const { s, packOf, make } = await world('se');
    const cook = s.person(1, 'Aiko', 30, 30, { [COOKING]: 100 });
    const skillet = s.give(cook, SKILLET);
    s.give(cook, TEA_BASKET);
    s.give(cook, PITCHER);
    assert.deepEqual(make(cook, skillet, 'Cooking', 'green tea'), []);
    assert.deepEqual(s.clilocs(cook).at(-1), 1044493); // You must be near an oven to do that.
    s.world.items.create(OVEN, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.deepEqual(
      withLuck(0.5, () => make(cook, skillet, 'Cooking', 'green tea')),
      ['You create the item.'],
    );
    assert.ok(
      packOf(cook)
        .contents()
        .some((one) => one.graphic === 0x284c),
    );
  });
});

describe("Samurai Empire's inscription", () => {
  test('a necromancer writes the scrolls of their book from Samurai Empire on, by its own skill and mana', async () => {
    const aos = await world('aos');
    assert.ok(!aos.labels('Inscription').includes('animate dead scroll'));
    assert.ok(!aos.labels('Inscription').includes('spellbook'));

    const { s, being, labels, make, packOf } = await world('se');
    const necro = labels('Inscription').filter((one) =>
      ['animate dead scroll', 'wraith form scroll', 'exorcism scroll'].includes(one),
    );
    // Exorcism's scroll is written only where the game has the spell.
    const exorcism = s.scripts.engine.spell(117) !== undefined;
    assert.deepEqual(necro, [
      'animate dead scroll',
      'wraith form scroll',
      ...(exorcism ? ['exorcism scroll'] : []),
    ]);
    const scribe = s.person(1, 'Kenji', 30, 30, { [INSCRIPTION]: 41 });
    const pen = s.give(scribe, PEN);
    s.give(scribe, BLANK, 2);
    s.give(scribe, GRAVE_DUST, 2);
    s.give(scribe, DAEMON_BLOOD, 2);
    assert.deepEqual(make(scribe, pen, 'Inscription', 'animate dead scroll'), [
      'You do not have that spell!',
    ]);
    const book = s.give(scribe, NECROMANCER_SPELLBOOK);
    s.world.items.setData(book, withSpells(spellSet([101])));
    scribe.mana = 22;
    assert.deepEqual(make(scribe, pen, 'Inscription', 'animate dead scroll'), [
      'You do not have enough mana to inscribe that spell.',
    ]);
    scribe.mana = 30;
    assert.deepEqual(make(scribe, pen, 'Inscription', 'animate dead scroll'), [
      'You create the item.',
    ]);
    assert.equal(scribe.mana, 7);
    assert.ok(
      packOf(scribe)
        .contents()
        .some((one) => one.graphic === 0x2260),
    );
    void being;
  });

  test('a spellbook is written of ten blank scrolls; a scribe of great Magery may give it properties', async () => {
    const { s, packOf, make } = await world('se');
    const scribe = s.person(1, 'Kenji', 30, 30, { [INSCRIPTION]: 130, [MAGERY]: 120 });
    const pen = s.give(scribe, PEN);
    s.give(scribe, BLANK, 10);
    const before = packOf(scribe)
      .contents()
      .filter((one) => one.graphic === 0x0efa)
      .map((one) => one.serial);
    // The dice at their highest: a legendary scribe's three properties.
    assert.deepEqual(
      withLuck(0.99, () => make(scribe, pen, 'Inscription', 'spellbook')),
      ['You create the item.'],
    );
    const book = packOf(scribe)
      .contents()
      .find((one) => one.graphic === 0x0efa && !before.includes(one.serial));
    assert.ok(book);
    assert.deepEqual(s.scripts.engine.spellsIn(book), []);
    assert.deepEqual(
      [book.data['properties'], book.data['slayer'] !== undefined, book.data['maker']],
      [{ regenMana: 2, lowerManaCost: 6 }, true, 'Kenji'],
    );
  });
});

describe("a ninja's throwing weapons", () => {
  test('a belt is loaded with shuriken, throws them by Ninjitsu at more than two paces, and is unloaded', async () => {
    const { s, being, packOf } = await world('se');
    const ninja = s.person(1, 'Ninja', 30, 30, { [NINJITSU]: 100 });
    const near = s.person(2, 'Near', 31, 30);
    const far = s.person(3, 'Far', 34, 30);
    const belt = s.give(ninja, BELT);
    const stars = s.give(ninja, SHURIKEN);
    s.world.items.setData(stars, { props: { uses: 12, poison: 1, poisonCharges: 3 } });
    const thing = s.scripts.thing(belt);
    const weapons = s.world.services.get('ninja-weapons') as unknown as {
      use(weapon: Thing, by: Being): void;
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    // Empty, it says so.
    weapons.use(thing, being(ninja));
    assert.equal(s.clilocs(ninja).at(-1), 1063297);
    // Loading from its menu: ten of the twelve, with three charges of poison.
    const [load, unload] = weapons.thingMenu(being(ninja), thing);
    assert.deepEqual([load?.cliloc, unload?.cliloc], [6222, 6223]);
    load!.run();
    s.pick(ninja, stars);
    assert.deepEqual(
      [thing.data['uses'], thing.data['poison'], thing.data['poisonCharges']],
      [10, 1, 3],
    );
    assert.deepEqual(s.scripts.thing(stars).data['uses'], 2);
    // Too close.
    weapons.use(thing, being(ninja));
    s.pick(ninja, near);
    assert.equal(s.clilocs(ninja).at(-1), 1063303);
    assert.equal(thing.data['uses'], 10);
    // A throw that lands a second later, and poisons.
    const hits = far.hits;
    withLuck(0, () => {
      weapons.use(thing, being(ninja));
      s.pick(ninja, far);
    });
    assert.equal(thing.data['uses'], 9);
    s.clock.advance(1100);
    assert.ok(far.hits < hits, 'the shuriken hurts');
    assert.ok(being(far).poisoned, 'and poisons');
    assert.equal(thing.data['poisonCharges'], 2);
    // Not again until two and a half seconds have passed.
    weapons.use(thing, being(ninja));
    assert.equal(s.clilocs(ninja).at(-1), 1063298);
    // Unloaded, what is left goes back into the pack with its poison.
    weapons.thingMenu(being(ninja), thing)[1]!.run();
    assert.equal(thing.data['uses'], 0);
    const back = packOf(ninja)
      .contents()
      .filter((one) => one.kind === 'shuriken' && one.serial !== stars.serial);
    assert.deepEqual(
      back.map((one) => [one.data['uses'], one.data['poison'], one.data['poisonCharges']]),
      [[9, 1, 2]],
    );
  });

  test('a fukiya takes only darts, and needs a free hand', async () => {
    const { s, being } = await world('se');
    const ninja = s.person(1, 'Ninja', 30, 30, { [NINJITSU]: 100 });
    const fukiya = s.scripts.thing(s.give(ninja, FUKIYA));
    const stars = s.give(ninja, SHURIKEN);
    const weapons = s.world.services.get('ninja-weapons') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { run(): void }[];
      use(weapon: Thing, by: Being): void;
    };
    weapons.thingMenu(being(ninja), fukiya)[0]!.run();
    s.pick(ninja, stars);
    assert.equal(s.clilocs(ninja).at(-1), 1063329); // You can only load fukiya darts
    const darts = s.give(ninja, DARTS);
    weapons.thingMenu(being(ninja), fukiya)[0]!.run();
    s.pick(ninja, darts);
    assert.equal(fukiya.data['uses'], 1);
    assert.equal(s.scripts.thing(darts).exists, false);
    // Both hands full: a dagger in one and a buckler in the other.
    assert.ok(being(ninja).putOn(s.scripts.thing(s.give(ninja, 0x0f52)), 1));
    assert.ok(being(ninja).putOn(s.scripts.thing(s.give(ninja, BUCKLER)), 2));
    weapons.use(fukiya, being(ninja));
    assert.equal(s.clilocs(ninja).at(-1), 1063327); // You must have a free hand to use a fukiya.
  });
});

describe("Samurai Empire's food, lights and things for a house", () => {
  test('the foods of Tokuno fill by two, and a bento box leaves its empty box', async () => {
    const { s, being, packOf } = await world('se');
    const eater = s.person(1, 'Eater', 30, 30);
    being(eater).save('hunger', 10);
    const bento = s.give(eater, 0x2836);
    s.scripts.use(eater, bento);
    assert.equal(being(eater).saved['hunger'], 12);
    assert.ok(
      packOf(eater)
        .contents()
        .some((one) => one.graphic === 0x2834),
    );
    s.scripts.use(eater, s.give(eater, 0x284d)); // miso soup
    assert.equal(being(eater).saved['hunger'], 14);
  });

  test('a paper lantern is lit and put out; wind chimes are turned on by the owner of the house alone', async () => {
    const { s } = await world('se');
    const owner = s.person(1, 'Owner', 30, 30);
    const lantern = s.world.items.create(0x24be, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.scripts.use(owner, lantern);
    assert.equal(s.world.items.get(lantern.serial)?.itemId, 0x24bd);
    s.scripts.use(owner, lantern);
    assert.equal(s.world.items.get(lantern.serial)?.itemId, 0x24be);
    const chimes = s.world.items.create(0x2832, { kind: 'world', map: 0, x: 31, y: 31, z: 0 });
    s.scripts.use(owner, chimes);
    assert.equal(s.clilocs(owner).at(-1), 502691); // You must be the owner to use this.
    // Turned on and locked down, they chime as someone comes within two paces, and not while they stay.
    s.world.items.setData(chimes, { props: { turnedOn: true, lockedDown: 1 } });
    const chimed = (): number =>
      s.packets(owner, 0x54).filter((p) => [0x505, 0x506, 0x507].includes(p.readUInt16BE(2)))
        .length;
    s.world.relocate(owner, { map: 0, x: 34, y: 30, z: 0 });
    s.scripts.stepped(owner);
    assert.equal(chimed(), 0);
    s.world.relocate(owner, { map: 0, x: 33, y: 31, z: 0 });
    s.scripts.stepped(owner);
    assert.equal(chimed(), 1);
    s.world.relocate(owner, { map: 0, x: 32, y: 31, z: 0 });
    s.scripts.stepped(owner);
    assert.equal(chimed(), 1);
  });

  test("Samurai Empire's chests and armoires open in their own windows", () => {
    assert.deepEqual(
      [0x280b, 0x2811, 0x2815, 0x2857, 0x285d].map(containerGump),
      [0x109, 0x10b, 0x10c, 0x105, 0x107],
    );
  });

  test('an egg bomb is a smoke bomb by another name, made as one', async () => {
    const aos = await world('aos');
    assert.equal(aos.s.scripts.engine.named('egg bomb')?.kind, undefined);
    const { s } = await world('se');
    assert.equal(s.scripts.engine.named('egg bomb')?.kind, 'egg bomb');
  });
});

describe("Tokuno's shops and loot", () => {
  test("a weaponsmith on Tokuno sells Samurai Empire's weapons; elsewhere, or before it, not", async () => {
    for (const [era, map, price] of [
      ['se', 4, 82],
      ['se', 0, undefined],
      ['aos', 4, undefined],
    ] as const) {
      const { s } = await world(era);
      s.npcs.spawn('weaponsmith', { map, x: 31, y: 30, z: 0 }, 0);
      const trade = s.world.services.get('trade') as unknown as {
        priceOf(graphic: number, kind?: string): number | undefined;
      };
      assert.equal(trade.priceOf(NO_DACHI), price, `${era} on map ${map}`);
      assert.equal(trade.priceOf(0x0f52), 21, 'a dagger anywhere');
    }
  });

  test("from Samurai Empire on a mage buys a necromancer's scrolls, Exorcism's for three gold", async () => {
    for (const [era, paid] of [
      ['aos', 0],
      ['se', 3],
    ] as const) {
      const { s } = await world(era);
      const seller = s.person(1, 'Seller', 30, 30);
      const mage = s.npcs.spawn('mage', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      const scroll = s.give(seller, 0x2270);
      const trade = s.world.services.get('trade') as unknown as {
        sell(seller: Being, vendor: number, lines: { serial: number; amount: number }[]): void;
      };
      const gold = (): number =>
        s.world.items
          .childrenOf(s.world.items.equippedOn(seller.serial, 21)!.serial)
          .filter((item) => item.itemId === 0x0eed)
          .reduce((sum, item) => sum + item.amount, 0);
      trade.sell(s.scripts.being(seller), mage.serial, [{ serial: scroll.serial, amount: 1 }]);
      assert.equal(gold(), paid, era);
    }
  });

  test("Samurai Empire's arms are loot only where the body lies on Tokuno", async () => {
    const { s } = await world('se');
    const dagger = s.world.content.weapons.get(0x0f52)!;
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        [0x0f52, dagger],
        [NO_DACHI, dagger],
      ]),
    };
    const magic = s.world.services.get('magic-items') as unknown as {
      make(
        into: Thing,
        magic: object,
        killer?: Being,
        exact?: boolean,
        tokunoArms?: boolean,
      ): Thing | undefined;
    };
    const lootOf = (map: number, tokunoArms = true): number => {
      const box = s.world.items.create(0x0e75, { kind: 'world', map, x: 10, y: 10, z: 0 });
      const kinds = { weapon: 1, ranged: 0, armour: 0, shield: 0, jewel: 0 };
      return withLuck(0.99, () =>
        magic.make(
          s.scripts.thing(box),
          { properties: 1, intensity: [0, 10], kinds },
          undefined,
          true,
          tokunoArms,
        ),
      )!.graphic;
    };
    assert.equal(lootOf(4), NO_DACHI);
    assert.equal(lootOf(0), 0x0f52);
    // A treasure chest never holds them.
    assert.equal(lootOf(4, false), 0x0f52);
  });

  test('luck counts up to 1200 in Age of Shadows and without a cap from Samurai Empire on', async () => {
    const properties: number[] = [];
    for (const era of ['aos', 'se'] as const) {
      const { s, being } = await world(era);
      const killer = s.person(1, 'Lucky', 30, 30);
      being(killer).data['laid test luck'] = { luck: 100_000 };
      const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
      const magic = s.world.services.get('magic-items') as unknown as {
        make(into: Thing, magic: object, killer?: Being): Thing | undefined;
      };
      const kinds = { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 };
      const made = withLuck(0.6, () =>
        magic.make(
          s.scripts.thing(box),
          { properties: 5, intensity: [0, 100], kinds },
          being(killer),
        ),
      );
      assert.ok(made);
      properties.push(
        Object.keys((made.data['properties'] as object | undefined) ?? {}).length +
          Object.keys((made.data['resists'] as object | undefined) ?? {}).length +
          Object.keys((made.data['skillBonuses'] as object | undefined) ?? {}).length,
      );
    }
    // Luck past the cap wins one more property in Samurai Empire.
    assert.deepEqual(properties, [2, 3]);
  });

  test("from Samurai Empire on Honor's Perfection on the target is luck on its loot", async () => {
    const properties: number[] = [];
    for (const era of ['aos', 'se'] as const) {
      const { s, being } = await world(era);
      // An honour whose Perfection is worth a great deal of luck on its one target.
      const killer = s.person(1, 'Honourable', 30, 30);
      const target = s.person(2, 'Target', 31, 30);
      const stranger = s.person(3, 'Stranger', 32, 30);
      s.world.services.set('honor', {
        luckBonus: (by: Being, victim: Being) =>
          by.serial === killer.serial && victim.serial === target.serial ? 100_000 : 0,
      } as never);
      const magic = s.world.services.get('magic-items') as unknown as {
        make(into: Thing, magic: object, killer?: Being): Thing | undefined;
      };
      const kinds = { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 };
      const loot = (): number => {
        const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
        const made = withLuck(0.6, () =>
          magic.make(
            s.scripts.thing(box),
            { properties: 5, intensity: [0, 100], kinds },
            being(killer),
          ),
        )!;
        return (
          Object.keys((made.data['properties'] as object | undefined) ?? {}).length +
          Object.keys((made.data['resists'] as object | undefined) ?? {}).length +
          Object.keys((made.data['skillBonuses'] as object | undefined) ?? {}).length
        );
      };
      // Not while the target lives.
      assert.equal(loot(), 2);
      s.combat.kill(target, killer);
      properties.push(loot());
      // Nor for anyone else's body.
      s.combat.kill(stranger, killer);
      assert.equal(loot(), 2);
    }
    assert.deepEqual(properties, [2, 3]);
  });

  test('a jewel may raise Bushido or Ninjitsu from Samurai Empire on', async () => {
    const raised: string[] = [];
    for (const era of ['aos', 'se'] as const) {
      const { s } = await world(era);
      const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
      const magic = s.world.services.get('magic-items') as unknown as {
        make(into: Thing, magic: object, killer?: Being, exact?: boolean): Thing | undefined;
      };
      const kinds = { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 };
      const made = withLuck(0.99, () =>
        magic.make(
          s.scripts.thing(box),
          { properties: 1, intensity: [0, 100], kinds },
          undefined,
          true,
        ),
      );
      raised.push(...Object.keys((made?.data['skillBonuses'] as object | undefined) ?? {}));
    }
    assert.deepEqual(raised, ['Spirit Speak', 'Ninjitsu']);
  });

  test('a treasure chest holds far more magic arms from Samurai Empire on', async () => {
    const counts: number[] = [];
    for (const era of ['aos', 'se'] as const) {
      const { s, being } = await world(era);
      const finder = s.person(1, 'Finder', 30, 30);
      const chest = s.world.items.create(0x0e40, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      const maps = s.world.services.get('treasure-maps') as unknown as {
        fill(chest: Thing, level: number, finder: Being): void;
      };
      withLuck(0.5, () => maps.fill(s.scripts.thing(chest), 1, being(finder)));
      counts.push(
        s.scripts
          .thing(chest)
          .contents()
          .filter(
            (one) =>
              one.data['properties'] ||
              one.data['resists'] ||
              one.data['skillBonuses'] ||
              one.data['slayer'],
          ).length,
      );
    }
    assert.deepEqual(counts, [6, 32]);
  });
});

describe('bulk orders from Samurai Empire on', () => {
  test('the wait is told in minutes', async () => {
    for (const [era, cliloc] of [
      ['aos', 1049039],
      ['se', 1072058],
    ] as const) {
      const { s, being } = await world(era);
      const smith = s.person(1, 'Smith', 30, 30, { [SMITHING]: 80 });
      being(smith).save('bodNextBlacksmith', Date.now() + 90 * 60_000);
      const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(vendor);
      const orders = s.world.services.get('bulk-orders') as unknown as {
        menu(viewer: Being, target: Being): { run(): void }[];
      };
      orders.menu(being(smith), being(vendor))[0]!.run();
      assert.equal(s.clilocs(smith).at(-1), cliloc, era);
    }
  });

  test('an order handed in ends the wait for the next', async () => {
    for (const [era, waits] of [
      ['aos', true],
      ['se', false],
    ] as const) {
      const { s, being } = await world(era);
      const smith = s.person(1, 'Smith', 30, 30, { [SMITHING]: 80 });
      const vendor = s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
      being(smith).save('bodNextBlacksmith', Date.now() + 90 * 60_000);
      const deed = being(smith).give('small bulk order', 1)!;
      deed.set('order', {
        trade: 'Blacksmith',
        amount: 10,
        exceptional: false,
        entries: [{ type: 'Dagger', graphic: 0x0f52, done: 10 }],
      });
      lift(s.world, smith, deed.serial, 1);
      drop(s.world, smith, deed.serial, 0, 0, 0, vendor.serial);
      assert.equal(s.clilocs(smith).at(-1), 1045132, era); // Thank you so much! Here is a reward for your effort.
      assert.equal(being(smith).saved['bodNextBlacksmith'] !== undefined, waits, era);
    }
  });
});

describe('scrolls of power from Samurai Empire on', () => {
  test('a champion may deal a scroll of Bushido or Ninjitsu', async () => {
    const last: string[] = [];
    for (const era of ['aos', 'se'] as const) {
      const s = scene();
      s.world.maps.set(0, {
        id: 0,
        name: 'Felucca',
        fileIndex: 0,
        width: 7168,
        height: 4096,
        tiles: undefined,
      });
      // Every creature a spawn may call for, as skeletons.
      const kinds = [
        'greatermongbat',
        'imp',
        'gargoyle',
        'harpy',
        'firegargoyle',
        'stonegargoyle',
        'daemon',
        'succubus',
        'scorpion',
        'giantspider',
        'terathandrone',
        'terathanwarrior',
        'dreadspider',
        'terathanmatriarch',
        'poisonelemental',
        'terathanavenger',
        'lizardman',
        'snake',
        'lavalizard',
        'ophidianwarrior',
        'drake',
        'ophidianarchmage',
        'dragon',
        'ophidianknight',
        'pixie',
        'shadowwisp',
        'kirin',
        'wisp',
        'centaur',
        'unicorn',
        'etherealwarrior',
        'serpentinedragon',
        'giantrat',
        'slime',
        'direwolf',
        'ratman',
        'hellhound',
        'ratmanmage',
        'ratmanarcher',
        'silverserpent',
        'ghoul',
        'shade',
        'spectre',
        'wraith',
        'bonemagi',
        'mummy',
        'skeletalmage',
        'boneknight',
        'lich',
        'skeletalknight',
        'lichlord',
        'rottingcorpse',
        'semidar',
        'mephitis',
        'rikktor',
        'lordoaks',
        'barracoon',
        'neira',
      ];
      s.world.content = {
        ...s.world.content,
        creatures: {
          ...s.world.content.creatures,
          ...Object.fromEntries(
            kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!]),
          ),
        },
      };
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const spawns = s.world.services.get('champion-spawns') as unknown as {
        generate(): number;
        status(): { id: string; active: boolean }[];
      };
      spawns.generate();
      const id = spawns.status().find((one) => one.active)!.id;
      s.clock.advance(1_000);
      const key = `spawn:${id}`;
      const state = s.world.scriptData.get('champion-spawns')?.get(key) as Record<string, unknown>;
      s.world.setScriptData('champion-spawns', key, { ...state, level: 15, kills: 40 });
      s.clock.advance(1_000);
      const championSerial = (
        s.world.scriptData.get('champion-spawns')?.get(key) as { champion?: number }
      ).champion;
      const champion = s.world.mobiles.get(championSerial ?? 0);
      assert.ok(champion, 'the champion has come');
      const hero = s.person(1, 'Hero', champion.x + 1, champion.y);
      s.world.relocate(hero, { x: champion.x + 1, y: champion.y, z: champion.z, map: 0 });
      // The dice at their highest: the last skill a scroll may be of.
      withLuck(0.999, () => s.combat.kill(champion, hero));
      const scrolls = s.world.items
        .childrenOf(s.world.items.equippedOn(hero.serial, 21)!.serial)
        .filter((item) => item.data?.kind === 'power scroll')
        .map((item) => String(item.data?.props?.['skill']));
      assert.equal(scrolls.length, 6, era);
      last.push(...new Set(scrolls));
    }
    assert.deepEqual(last, ['Spirit Speak', 'Bushido']);
  });
});
