import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [ALCHEMY, CARPENTRY, MINING] = [skill('Alchemy'), skill('Carpentry'), skill('Mining')];
const FORGE = 0x0fb1,
  MALLET = 0x12b3,
  PICKAXE = 0x0e86,
  GRANITE = 0x1779,
  SAND = 0x11ea,
  NEW_SAND = 0x423a,
  BOTTLE = 0x0f0e,
  MOUNTAIN = 220,
  SHORE = 22;

const sand = (amount: number) => ({ label: 'sand', graphics: [NEW_SAND], amount });
const granite = (amount: number) => ({ label: 'granite', graphics: [GRANITE], amount });
/** Some of the two trades' recipes, as the extractor gives them. */
const CRAFTS: Record<string, CraftTrade> = {
  Glassblowing: {
    skill: ALCHEMY,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'bottle',
        graphic: BOTTLE,
        group: 'Miscellaneous',
        skill: [52.5, 102.5],
        needs: [sand(1)],
        all: true,
      },
      {
        label: 'small flask',
        graphic: 0x182e,
        alsoGraphics: [0x182f, 0x1830, 0x1831],
        group: 'Miscellaneous',
        skill: [52.5, 102.5],
        needs: [sand(2)],
      },
      {
        label: 'ani small blue flask',
        graphic: 0x1844,
        group: 'Miscellaneous',
        skill: [60, 110],
        needs: [sand(5)],
      },
      {
        label: 'hollow prism',
        graphic: 0x2f5d,
        group: 'Miscellaneous',
        skill: [100, 150],
        needs: [sand(8)],
        since: 'ml',
        chanceAtMin: 0.5,
      },
      {
        label: 'glass sword',
        graphic: 0x090c,
        group: 'Glass Weapons',
        skill: [55, 105],
        needs: [sand(14)],
        since: 'sa',
      },
    ],
  },
  Masonry: {
    skill: CARPENTRY,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'vase',
        graphic: 0x0b46,
        group: 'Decorations',
        skill: [52.5, 102.5],
        needs: [granite(1)],
      },
      {
        label: 'statue south',
        graphic: 0x139a,
        group: 'Statues',
        skill: [60, 110],
        needs: [granite(3)],
      },
      {
        label: 'statue gargoyle east',
        graphic: 0x494e,
        group: 'Statues',
        skill: [54.5, 104.5],
        needs: [granite(20)],
        since: 'sa',
      },
      {
        label: 'medium stone table east deed',
        graphic: 0x14f0,
        group: 'Furniture',
        skill: [65, 115],
        needs: [granite(6)],
      },
      {
        label: 'ritual table deed',
        graphic: 0x14f0,
        group: 'Furniture',
        skill: [94.7, 103.5],
        needs: [granite(8)],
      },
      {
        label: 'stone anvil south deed',
        graphic: 0x14f0,
        group: 'Add-ons',
        skill: [78, 128],
        needs: [granite(20)],
        since: 'ml',
        recipe: 118,
      },
    ],
  },
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  chance(by: Being, trade: string, recipe: Recipe): number;
  knows(by: Being, recipe: Recipe): boolean;
  open(by: Being, tool: Thing): void;
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function world(era: EraKey = 'lbr') {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
    harvest: { ...s.world.content.harvest, sand: { land: [SHORE], fixtures: [] } },
  };
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  // The shore west of x 30, a mountainside east of x 40, plain ground between.
  s.world.map(0).tiles = {
    contains: () => true,
    landId: (x: number) => (x < 30 ? SHORE : x >= 40 ? MOUNTAIN : 3),
    landZ: () => 0,
    staticsAt: () => [],
  } as never;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  const labels = (trade: string): string[] =>
    crafting()
      .recipes(trade)
      .map((one) => one.label);
  const record = (thing: Thing): ItemRecord => s.world.items.get(thing.serial)!;
  /** Makes a thing, waits for the work, and says what was told and what was made. */
  const make = (
    m: Mobile,
    tool: Thing,
    trade: string,
    label: string,
  ): { told: string[]; clilocs: number[]; made: Thing | undefined } => {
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
  const pile = (m: Mobile, kind: string): number =>
    being(m)
      .pack!.contents()
      .filter((one) => one.kind === kind)
      .reduce((sum, one) => sum + one.amount, 0);
  return { s, being, crafting, recipe, labels, record, make, pile };
}

describe('glassblowing', () => {
  test('a grandmaster alchemist who has read the book blows glass of sand at a forge', async () => {
    const { s, being, crafting, labels, record, make, pile } = await world();
    // The era's recipes, the data's labels read as the client's words; nothing of Stygian Abyss.
    assert.deepEqual(labels('Glassblowing'), ['bottle', 'small flask', 'bubbling blue flask']);
    const alchemist = s.person(1, 'Ana', 30, 30, { [ALCHEMY]: 100 });
    const me = being(alchemist);
    const pipe = me.give('blowpipe')!;
    assert.deepEqual([pipe.graphic, pipe.hue], [0x0e8a, 0x3b9]);
    // A quarter staff to look at, and no weapon: a quarter staff of the same look is one.
    assert.equal(pipe.arms, undefined);
    assert.equal(s.world.weaponOf(record(pipe)), undefined);
    const staff = s.give(alchemist, 0x0e8a);
    assert.equal(s.scripts.thing(staff).arms?.weapon?.skill, 'Mace Fighting');

    // Not learnt: the list does not open, and nothing is made.
    crafting().open(me, pipe);
    assert.equal(s.clilocs(alchemist).at(-1), 1044634); // You haven't learned glassblowing.
    assert.deepEqual(make(alchemist, pipe, 'Glassblowing', 'small flask').clilocs, [1044634]);

    // The book: only a grandmaster learns from it, from the pack, once.
    const apprentice = s.person(2, 'Ben', 31, 31, { [ALCHEMY]: 99.9 });
    const lent = being(apprentice).give('glassblowing book')!;
    assert.equal(lent.name, 'Crafting Glass With Glassblowing');
    s.scripts.use(apprentice, record(lent));
    assert.equal(
      s.told(apprentice).at(-1),
      'Only a Grandmaster Alchemist can learn from this book.',
    );
    assert.ok(lent.exists, 'the book is kept');
    const book = me.give('glassblowing book')!;
    s.scripts.use(alchemist, record(book));
    assert.match(s.told(alchemist).at(-1)!, /^You have learned to make items from glass\./);
    assert.equal(book.exists, false, 'read, the book is gone');
    assert.equal(me.saved['glassblowing'], true);
    const again = me.give('glassblowing book')!;
    s.scripts.use(alchemist, record(again));
    assert.equal(s.told(alchemist).at(-1), 'You have already learned this information.');
    assert.ok(
      s.events.some(
        (e) => e.type === 'specialization.learned' && e.data['specialization'] === 'glassblowing',
      ),
    );

    // Learnt, but no forge near.
    for (let n = 0; n < 12; n++) me.pack!.add('sand', 1);
    assert.equal(pile(alchemist, 'sand'), 12);
    assert.deepEqual(make(alchemist, pipe, 'Glassblowing', 'small flask').clilocs, [1044628]); // You must be near a forge to blow glass.
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });

    // A flask takes two sand; sand of either look is sand.
    const flask = withLuck(0, () => make(alchemist, pipe, 'Glassblowing', 'small flask'));
    assert.deepEqual(flask.told, ['You create the item.']);
    assert.deepEqual(
      [flask.made?.kind, flask.made?.graphic, flask.made?.name],
      ['small flask', 0x182e, 'small flask'],
    );
    assert.equal(pile(alchemist, 'sand'), 10);
    // Bottles, as many as there is sand for; glass is never exceptional.
    const bottles = withLuck(0, () => make(alchemist, pipe, 'Glassblowing', 'bottle'));
    assert.deepEqual(bottles.told, ['You create 10 of them.']);
    assert.equal(pile(alchemist, 'sand'), 0);
    assert.equal(
      me
        .pack!.contents()
        .filter((one) => one.graphic === BOTTLE)
        .reduce((n, b) => n + b.amount, 0),
      10,
    );
    assert.deepEqual(make(alchemist, pipe, 'Glassblowing', 'bubbling blue flask').told, [
      'You do not have enough sand to make that.',
    ]);
    assert.ok(
      s.events.some(
        (e) =>
          e.type === 'craft.made' && e.data['trade'] === 'Glassblowing' && e.data['amount'] === 10,
      ),
    );

    // A grandmaster no more (by base skill) cannot blow glass, though it is still learnt.
    alchemist.skills[ALCHEMY] = 999;
    assert.deepEqual(make(alchemist, pipe, 'Glassblowing', 'small flask').clilocs, [1044634]);
  });

  test("the hollow prism is Mondain's Legacy's, half a chance at its least skill; nothing is blown before Publish 16", async () => {
    const ml = await world('ml');
    const alchemist = ml.s.person(1, 'Ana', 30, 30, { [ALCHEMY]: 100 });
    const prism = ml.recipe('Glassblowing', 'hollow prism');
    assert.equal(ml.crafting().chance(ml.being(alchemist), 'Glassblowing', prism), 0.5);
    assert.equal(
      ml
        .crafting()
        .chance(ml.being(alchemist), 'Glassblowing', ml.recipe('Glassblowing', 'bottle')),
      0.95,
    );

    const early = await world('td');
    assert.deepEqual(early.crafting().recipes('Glassblowing'), []);
    const before = early.s.person(1, 'Old', 30, 30, { [ALCHEMY]: 100 });
    const mallet = early.s.give(before, MALLET);
    early.crafting().open(early.being(before), early.s.scripts.thing(mallet));
    assert.equal(early.s.told(before).at(-1), 'Nobody here knows that trade.');
    assert.equal(early.s.scripts.engine.named('glassblowing book')?.kind, undefined);
  });
});

describe('masonry', () => {
  test('a grandmaster carpenter who has read the book carves granite, plain or coloured, and what is made takes its colour', async () => {
    const { s, being, labels, record, make } = await world();
    // Pre-AOS: neither the gargoyle statue nor a ritual table, which has no add-on here.
    assert.deepEqual(labels('Masonry'), ['vase', 'statue south', 'medium stone table east deed']);
    const mason = s.person(1, 'Mab', 30, 30, { [CARPENTRY]: 100 });
    const me = being(mason);
    const mallet = s.scripts.thing(s.give(mason, MALLET));
    assert.deepEqual(make(mason, mallet, 'Masonry', 'vase').clilocs, [1044633]); // You haven't learned masonry.
    const book = me.give('masonry book')!;
    assert.equal(book.name, 'Making Valuables With Stonecrafting');
    s.scripts.use(mason, record(book));
    assert.match(s.told(mason).at(-1)!, /^You have learned to make items from stone\./);

    // Plain granite: a plain vase, anywhere (no forge wanted). Granite weighs ten stones a piece before Mondain's Legacy.
    const piece = me.pack!.add('granite', 1)!;
    assert.deepEqual([piece.name, piece.data['weight']], ['high quality granite', 10]);
    const vase = withLuck(0, () => make(mason, mallet, 'Masonry', 'vase'));
    assert.deepEqual(
      [vase.told, vase.made?.graphic, vase.made?.hue],
      [['You create the item.'], 0x0b46, 0],
    );

    // Coloured granite is worked only by one with the skill for its colour, chosen as a smith chooses metal.
    for (let n = 0; n < 9; n++) me.pack!.add('valorite granite', 1);
    me.data['craft stone'] = 'valorite';
    mason.skills[CARPENTRY] = 1000;
    const statue = withLuck(0, () => make(mason, mallet, 'Masonry', 'statue south'));
    assert.deepEqual(
      [statue.made?.kind, statue.made?.name, statue.made?.hue, statue.made?.data['weight']],
      ['statue south', 'small statue (south)', 0x8ab, 10],
    );
    // Plain granite does not do for valorite.
    me.pack!.add('granite', 6);
    const table = withLuck(0, () => make(mason, mallet, 'Masonry', 'medium stone table east deed'));
    assert.equal(table.made?.kind, 'medium stone table east deed');
    assert.equal(table.made?.hue, 0x8ab, 'the deed is of the granite, and so the table it places');
    assert.equal(table.made?.data['blessed'], true, 'a deed is blessed before Age of Shadows');
    assert.deepEqual(make(mason, mallet, 'Masonry', 'vase').told, [
      'You do not have enough valorite granite to make that.',
    ]);
    assert.ok(
      ADDONS.some(
        (one) =>
          one.deed === 'medium stone table east deed' &&
          one.since === 'lbr' &&
          one.parts.length === 2,
      ),
    );
  });

  test("the stone anvils are Mondain's Legacy's, made by a mason who has learnt them from their scroll", async () => {
    const { s, being, crafting, recipe, record, make } = await world('ml');
    const mason = s.person(1, 'Mab', 30, 30, { [CARPENTRY]: 100 });
    const me = being(mason);
    me.save('masonry', true);
    const mallet = s.scripts.thing(s.give(mason, MALLET));
    const anvil = recipe('Masonry', 'stone anvil south deed');
    assert.equal(crafting().knows(me, anvil), false);
    for (let n = 0; n < 20; n++) me.pack!.add('granite', 1);
    assert.deepEqual(make(mason, mallet, 'Masonry', 'stone anvil south deed').clilocs, [1072847]); // You must learn that recipe from a scroll.
    const scroll = me.give('recipe scroll')!;
    scroll.set('recipe', 118);
    s.scripts.use(mason, record(scroll));
    assert.equal(crafting().knows(me, anvil), true);
    const made = withLuck(0, () => make(mason, mallet, 'Masonry', 'stone anvil south deed'));
    assert.equal(made.made?.kind, 'stone anvil south deed');
    // From Mondain's Legacy on a piece of granite weighs a stone.
    assert.equal(me.pack!.add('granite', 1)?.data['weight'], 1);
  });
});

describe('mining sand and granite', () => {
  /** Digs at a spot and waits, stroke by stroke, for the dig to be done. */
  const dig = (
    w: Awaited<ReturnType<typeof world>>,
    m: Mobile,
    tool: ItemRecord,
    at: { x: number; y: number },
    seconds = 10,
  ): { told: string | undefined; cliloc: number | undefined } => {
    const [told, clilocs] = [w.s.told(m).length, w.s.clilocs(m).length];
    w.s.scripts.use(m, tool);
    w.s.pick(m, at);
    w.s.clock.advance(seconds * 1000);
    return { told: w.s.told(m).slice(told).at(-1), cliloc: w.s.clilocs(m).slice(clilocs).at(-1) };
  };

  test('sand is dug from the shore only by a grandmaster miner who has read its book', async () => {
    const w = await world();
    const { s, being, record, pile } = w;
    const miner = s.person(1, 'Dig', 29, 30, { [MINING]: 100 });
    const pick = s.give(miner, PICKAXE);
    s.scripts.thing(pick).set('uses', 1000);
    assert.equal(dig(w, miner, pick, { x: 28, y: 30 }).cliloc, 501862); // You can't mine there.
    const book = being(miner).give('sand mining book')!;
    s.scripts.use(miner, record(book));
    assert.match(s.told(miner).at(-1)!, /^You have learned how to mine fine sand\./);
    // A dig takes six strokes: not done after five.
    s.scripts.use(miner, pick);
    s.pick(miner, { x: 28, y: 30 });
    s.clock.advance(8000);
    assert.equal(pile(miner, 'sand'), 0);
    s.clock.advance(2000);
    assert.equal(pile(miner, 'sand'), 1);
    assert.equal(s.clilocs(miner).at(-1), 1044631);
    const grain = being(miner)
      .pack!.contents()
      .find((one) => one.kind === 'sand')!;
    assert.deepEqual([grain.graphic, grain.hue], [SAND, 0], 'the pile in its old look');
    // A bank holds six to thirteen.
    let last: string | undefined;
    for (let n = 0; n < 15 && last !== 'There is no sand here to mine.'; n++)
      last = dig(w, miner, pick, { x: 27, y: 31 }).told;
    const dug = pile(miner, 'sand');
    assert.ok(dug >= 6 && dug <= 13, `dug ${dug}`);
    assert.ok(s.events.some((e) => e.type === 'resource.gathered' && e.data['what'] === 'sand'));
    // Only a grandmaster: by base skill.
    miner.skills[MINING] = 999;
    assert.equal(dig(w, miner, pick, { x: 28, y: 32 }).cliloc, 501862);
  });

  test("a miner who has read the stone book, set to ore and stone, digs granite of the vein's colour", async () => {
    const w = await world();
    const { s, being, record, pile } = w;
    const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
    const pick = s.give(miner, PICKAXE);
    s.scripts.thing(pick).set('uses', 1000);
    const trade = s.world.services.get('trade') as unknown as {
      showMenu(viewer: Being, serial: number): void;
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    // The menu, before the book: set to ore, and ore and stone not to be had.
    trade.chooseMenu(being(miner), pick.serial, 2);
    assert.equal(s.clilocs(miner).at(-1), undefined, 'a greyed entry does nothing');
    const gathering = s.world.services.get('gathering') as unknown as {
      setMineStone(by: Being, stone: boolean): boolean;
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; enabled?: boolean }[];
    };
    assert.deepEqual(
      gathering.thingMenu(being(miner), s.scripts.thing(pick)).map((e) => [e.cliloc, e.enabled]),
      [
        [6178, false],
        [6176, false],
        [6177, false],
      ],
    );
    assert.equal(gathering.setMineStone(being(miner), true), false);
    assert.equal(s.clilocs(miner).at(-1), 1054024);
    const book = being(miner).give('stone mining book')!;
    assert.equal(book.name, 'Mining For Quality Stone');
    s.scripts.use(miner, record(book));
    trade.chooseMenu(being(miner), pick.serial, 2); // Set to Ore and Stone
    assert.equal(s.clilocs(miner).at(-1), 1054022);
    assert.equal(being(miner).saved['mineStone'], true);
    assert.deepEqual(
      gathering.thingMenu(being(miner), s.scripts.thing(pick)).map((e) => [e.cliloc, e.enabled]),
      [
        [6179, false],
        [6176, true],
        [6177, false],
      ],
    );

    // With the dice low a dig that finds ore finds granite: plain, as a low roll gives iron of a coloured vein half the time.
    const plain = withLuck(0.01, () => dig(w, miner, pick, { x: 40, y: 30 }, 2));
    assert.equal(plain.cliloc, 1044606); // You carefully extract some workable stone from the ore vein!
    assert.deepEqual(
      [pile(miner, 'granite'), w.s.world.items.get(pick.serial) !== undefined],
      [1, true],
    );
    // Over many banks, fifteen digs in a hundred: some plain, some of the vein's colour, never ore's colour wrongly.
    for (let round = 0; round < 300; round++) {
      dig(w, miner, pick, { x: 40, y: 31 }, 2);
      s.clock.advance(21 * 60_000);
    }
    const pieces = being(miner)
      .pack!.contents()
      .filter((one) => one.graphic === GRANITE);
    const coloured = pieces.filter((one) => one.kind !== 'granite');
    assert.ok(coloured.length > 0, 'a coloured vein gives granite of its colour');
    for (const one of coloured)
      assert.equal(one.hue, s.scripts.engine.named(one.kind!)?.hue, `${one.kind} is of its colour`);
    assert.ok(
      s.events.some(
        (e) => e.type === 'resource.gathered' && e.data['what'] === 'granite' && e.data['metal'],
      ),
    );
    // Set back to ore: no more granite.
    trade.chooseMenu(being(miner), pick.serial, 1);
    assert.equal(s.clilocs(miner).at(-1), 1054020);
    const had = pieces.length;
    withLuck(0.01, () => dig(w, miner, pick, { x: 41, y: 31 }, 2));
    assert.equal(
      being(miner)
        .pack!.contents()
        .filter((one) => one.graphic === GRANITE).length,
      had,
    );
    assert.equal(s.clilocs(miner).at(-1) === 1044606, false);
  });
});

describe('the vendors and staff', () => {
  test('the glassblower and the stone crafter sell the books and tools from Publish 16 on', async () => {
    const { s } = await world();
    for (const [kind, wares] of [
      ['glassblower', ['glassblowing book', 'sand mining book', 'blowpipe']],
      ['stonecrafter', ['masonry book', 'stone mining book', 'mallet and chisel']],
    ] as const) {
      const keeper = s.npcs.spawn(kind, { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(keeper, `a ${kind} stands`);
      const sells = s.scripts.being(keeper).shop?.sells ?? [];
      for (const ware of wares)
        assert.ok(
          sells.some((line) => line.item === ware),
          `${kind} sells ${ware}`,
        );
    }
    const glassblower = s.npcs.spawn('glassblower', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    const sells = s.scripts.being(glassblower).shop!.sells;
    assert.deepEqual(
      sells
        // Its potions are named too, each being one of several in the same bottle.
        .filter((line) => typeof line.item === 'string' && !line.item.endsWith(' potion'))
        .map((line) => [line.item, line.price, line.buys]),
      [
        // From Stygian Abyss, as the game's glassblower sells it.
        ['skin tingeing tincture', 1255, undefined],
        ['glassblowing book', 10637, 5000],
        ['sand mining book', 10637, 5000],
        ['blowpipe', 21, 10],
      ],
    );
    // Bought, the shop's window lists them.
    const buyer = s.person(1, 'Buyer', 30, 30);
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(s.scripts.being(buyer), glassblower.serial, 0);
    const list = s.packets(buyer, 0x74).at(-1)?.toString('latin1') ?? '';
    assert.match(list, /Crafting Glass With Glassblowing/);
    assert.match(list, /Finding Glass-Quality Sand/);
  });

  test("the world's spawns stand the glassblower and the stone crafter in Ilshenar's gargoyle city, from Publish 16 on", async () => {
    for (const [era, raised] of [
      ['lbr', true],
      ['td', false],
    ] as const) {
      const { s } = await world(era);
      s.world.maps.set(2, {
        id: 2,
        name: 'Ilshenar',
        fileIndex: 2,
        width: 2304,
        height: 1600,
        trammelRules: true,
        since: 'uor',
        tiles: undefined,
      });
      const spawns = s.world.services.get('world-spawns') as unknown as {
        generate(): { spawners: number };
        remove(): number;
      };
      spawns.generate();
      const standing = [...s.world.spawners.values()]
        .filter((one) => one.map === 2)
        .map((one) => [one.kind, one.x, one.y, one.count]);
      assert.deepEqual(
        standing,
        raised
          ? [
              ['glassblower', 839, 578, 1],
              ['stonecrafter', 791, 634, 1],
            ]
          : [],
        era,
      );
      if (raised) assert.equal(spawns.remove(), 2);
    }
  });

  test('staff teach and take away the books, and the character view shows them', async () => {
    const { s, being } = await world();
    const who = s.person(1, 'Mab', 30, 30);
    const api = panel(s);
    const run = (body: Record<string, unknown>): Promise<unknown> =>
      Promise.resolve(
        api.actions['/api/characters/specialization']!.run({ serial: who.serial, ...body }, 'boss'),
      );
    assert.equal(
      await run({ specialization: 'masonry', learned: true }),
      'Mab has learnt Masonry.',
    );
    assert.equal(
      await run({ specialization: 'masonry', learned: true }),
      'Mab knows Masonry already.',
    );
    await assert.rejects(
      Promise.resolve().then(() => run({ specialization: 'tailoring', learned: true })),
    );
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as { specializations: Record<string, boolean> };
    assert.deepEqual(read.specializations, {
      glassblowing: false,
      masonry: true,
      sandMining: false,
      stoneMining: false,
      mineStone: false,
    });
    assert.equal(being(who).saved['masonry'], true);
    assert.equal(
      await run({ specialization: 'masonry', learned: false }),
      'Mab has forgotten Masonry.',
    );
    assert.ok(
      s.events.some((e) => e.type === 'specialization.forgotten' && e.data['by'] === 'boss'),
    );
  });
});

/** The panel's actions and reads, over a scene's world. */
function panel(s: ReturnType<typeof scene>) {
  return buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
    } as never,
    store: undefined as never,
    settings: undefined as never,
    metrics: undefined as never,
    audit: undefined as never,
    access: undefined as never,
    webhooks: undefined as never,
    startedAt: Date.now(),
    endSessionsOf: () => undefined,
    shutdown: undefined,
  });
}
