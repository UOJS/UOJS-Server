import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, SkillLock } from '../src/world/skills.ts';
import { scrollOf } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [FLETCHING, SMITHING, INSCRIPTION, MINING, LUMBERJACKING] = [
  skill('Bowcraft and Fletching'),
  skill('Blacksmithy'),
  skill('Inscription'),
  skill('Mining'),
  skill('Lumberjacking'),
];
const FLETCHERS_TOOLS = 0x1022,
  TONGS = 0x0fbb,
  PEN = 0x0fbf,
  PICKAXE = 0x0e86,
  HATCHET = 0x0f43;
const BOARD = 0x1bd7,
  LOG = 0x1bdd,
  FEATHER = 0x1bd1,
  SHAFT = 0x1bd4,
  ARROW = 0x0f3f,
  BOW = 0x13b2,
  INGOT = 0x1bf2,
  ORE = 0x19b9,
  DAGGER = 0x0f52,
  BUCKLER = 0x1b73,
  BLANK = 0x0ef3;
const ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  TREE = 0x0cca,
  MOUNTAIN = 220;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  chance(by: Being, trade: string, recipe: Recipe): number;
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  repair(by: Being, tool: Thing, thing: Thing): void;
}

function workshop() {
  const s = scene();
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const count = (mobile: Mobile, graphic: number): number => {
    const sum = (parent: number): number =>
      s.world.items
        .childrenOf(parent)
        .reduce(
          (total, item) => total + (item.itemId === graphic ? item.amount : sum(item.serial)),
          0,
        );
    return sum(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0);
  };
  const find = (mobile: Mobile, graphic: number): ItemRecord | undefined =>
    s.world.items
      .childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0)
      .find((item) => item.itemId === graphic);
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting.recipes(trade).find((r) => r.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  /** Makes a thing with a tool, waits for the work to be done, and returns what the maker was told. */
  const make = (mobile: Mobile, tool: ItemRecord, trade: string, label: string): string[] => {
    const before = s.told(mobile).length;
    crafting.make(s.scripts.being(mobile), s.scripts.thing(tool), trade, recipe(trade, label));
    s.clock.advance(2600);
    return s.told(mobile).slice(before);
  };
  return { s, crafting, count, find, recipe, make };
}

describe('the trades', () => {
  test('a fletcher makes shafts, arrows and bows from wood, as far as skill and materials go', () => {
    const { s, crafting, count, find, recipe, make } = workshop();
    const fletcher = s.person(1, 'Wat', 30, 30, { [FLETCHING]: 100 });
    const tools = s.give(fletcher, FLETCHERS_TOOLS);
    s.give(fletcher, BOARD, 20);
    s.give(fletcher, FEATHER, 12);

    // Shafts and arrows are made as many at a time as there is material for.
    assert.deepEqual(make(fletcher, tools, 'BowFletching', 'shaft'), ['You create 20 of them.']);
    assert.deepEqual([count(fletcher, BOARD), count(fletcher, SHAFT)], [0, 20]);
    assert.deepEqual(make(fletcher, tools, 'BowFletching', 'arrow'), ['You create 12 of them.']);
    assert.deepEqual(
      [count(fletcher, SHAFT), count(fletcher, FEATHER), count(fletcher, ARROW)],
      [8, 0, 12],
    );
    assert.deepEqual(make(fletcher, tools, 'BowFletching', 'arrow'), [
      'You do not have enough feathers to make that.',
    ]);
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'craft.made')
        .map((e) => [e.data['item'], e.data['amount'], e.data['exceptional']]),
      [
        ['shaft', 20, false],
        ['arrow', 12, false],
      ],
    );

    // Logs are as good as boards. A master's bow may be exceptional: more lasting, and known by its maker.
    s.give(fletcher, LOG, 14);
    assert.deepEqual(
      withLuck(0, () => make(fletcher, tools, 'BowFletching', 'bow')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const fine = find(fletcher, BOW);
    assert.ok(fine);
    assert.deepEqual(
      [fine.data?.name, fine.data?.props],
      [
        'exceptional bow (crafted by Wat)',
        { hits: 37, maxHits: 37, quality: 'exceptional', maker: 'Wat', crafted: true },
      ],
    );
    s.world.items.delete(fine);
    assert.deepEqual(
      withLuck(0.99, () => make(fletcher, tools, 'BowFletching', 'bow')),
      ['You create the item.'],
    );
    // Made by a player, which it is known for (it melts down to more).
    assert.deepEqual(
      [count(fletcher, LOG), find(fletcher, BOW)?.data?.props],
      [0, { crafted: true }],
    );

    // Skill decides: nothing below the least a thing asks, half a chance at just that, and a failure wastes half the wood.
    const novice = s.person(2, 'Nob', 31, 30);
    const novicesTools = s.give(novice, FLETCHERS_TOOLS);
    s.give(novice, BOARD, 30);
    assert.equal(
      crafting.chance(s.scripts.being(novice), 'BowFletching', recipe('BowFletching', 'bow')),
      0,
    );
    assert.deepEqual(make(novice, novicesTools, 'BowFletching', 'bow'), [
      'You do not have the skill to make that.',
    ]);
    novice.skills[FLETCHING] = 300;
    assert.equal(
      crafting.chance(s.scripts.being(novice), 'BowFletching', recipe('BowFletching', 'bow')),
      0.5,
    );
    assert.deepEqual(
      withLuck(0.9, () => make(novice, novicesTools, 'BowFletching', 'bow')),
      ['You failed to create the item, and some of your materials are lost.'],
    );
    assert.equal(count(novice, BOARD), 27);

    // A tool lasts fifty uses, and each is one whether or not it came off.
    assert.equal(novicesTools.data?.props?.['uses'], 49);
    s.scripts.thing(novicesTools).set('uses', 1);
    assert.deepEqual(
      withLuck(0, () => make(novice, novicesTools, 'BowFletching', 'shaft')),
      ['You have worn out your tool!', 'You create 27 of them.'],
    );
    assert.equal(s.world.items.get(novicesTools.serial), undefined);
  });

  test('using a tool opens its trade: groups, then what each holds, then the making', () => {
    const { s, count } = workshop();
    const fletcher = s.person(1, 'Wat', 30, 30, { [FLETCHING]: 100 });
    const tools = s.give(fletcher, FLETCHERS_TOOLS);
    s.give(fletcher, BOARD, 5);
    const press = (button: number): void => {
      const [serial, open] = [...fletcher.gumps.entries()].at(-1) ?? [];
      assert.ok(serial !== undefined && open, 'no window is open');
      s.answer(fletcher, serial, open.typeId, button);
    };
    assert.equal(s.scripts.use(fletcher, tools), true);
    assert.equal(fletcher.gumps.size, 1);
    // The first group is Materials (the window's first group button), and the first thing in it a shaft (its first make button).
    press(1);
    press(2);
    s.clock.advance(2600);
    assert.deepEqual(
      [count(fletcher, SHAFT), s.told(fletcher).at(-1)],
      [5, 'You create 5 of them.'],
    );
    // The list comes back for the next thing.
    assert.equal(fletcher.gumps.size, 1);
  });

  test("Mondain's Legacy's stone anvil is an anvil to a smith, either way it faces", () => {
    for (const stone of [0x2dd5, 0x2dd6]) {
      const { s, make } = workshop();
      const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
      const tongs = s.give(smith, TONGS);
      s.give(smith, INGOT, 10);
      s.world.items.create(stone, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
      // A grandmaster's dagger, whose chance is well beyond certain, always comes out exceptional.
      assert.deepEqual(
        withLuck(0.99, () => make(smith, tongs, 'Blacksmithy', 'dagger')),
        ["You create an exceptional quality item and affix your maker's mark."],
      );
    }
  });

  test('a recipe of no scroll is known to all, and one with 25 less skill allowed is tried at that', () => {
    const { s, crafting, recipe } = workshop();
    const smith = s.scripts.being(s.person(1, 'Hob', 30, 30, { [SMITHING]: 30 }));
    const dagger = recipe('Blacksmithy', 'dagger');
    const craft = crafting as unknown as {
      knows(by: Being, recipe: Recipe): boolean;
      canTry(by: Being, trade: string, recipe: Recipe): boolean;
    };
    assert.equal(craft.knows(smith, dagger), true);
    // The dagger asks -0.4: lifted to 50, with 25 allowed off, 25 is enough to try it.
    const harder = { ...dagger, skill: [50, 100] as const, minSkillOffset: 25 };
    assert.equal(craft.canTry(smith, 'Blacksmithy', harder), true);
    assert.equal(crafting.chance(smith, 'Blacksmithy', harder) > 0, true);
    assert.equal(craft.canTry(smith, 'Blacksmithy', { ...harder, minSkillOffset: 0 }), false);
    // One that wants a scroll is not known until it is learnt, but by staff.
    const scrolled = { ...dagger, recipe: 300 };
    assert.equal(craft.knows(smith, scrolled), false);
    smith.save('recipes', [dagger.label]);
    assert.equal(craft.knows(smith, scrolled), true);
  });

  test('a smith needs an anvil and a forge, makes arms, and mends what is worn', () => {
    const { s, crafting, find, make } = workshop();
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const tongs = s.give(smith, TONGS);
    s.give(smith, INGOT, 40);
    assert.deepEqual(make(smith, tongs, 'Blacksmithy', 'dagger'), [
      'You must be near an anvil and a forge to smith items.',
    ]);
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    assert.deepEqual(make(smith, tongs, 'Blacksmithy', 'dagger'), [
      'You must be near an anvil and a forge to smith items.',
    ]);
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    // Made at sixty, a plain one (about sixty in a hundred of it exceptional: a chance of 1.21 less sixty points).
    smith.skills[SMITHING] = 600;
    assert.deepEqual(
      withLuck(0.99, () => make(smith, tongs, 'Blacksmithy', 'dagger')),
      ['You create the item.'],
    );
    smith.skills[SMITHING] = 1000;
    const dagger = find(smith, DAGGER);
    assert.ok(dagger);

    // A buckler of exceptional make is eight points the better armour.
    assert.deepEqual(
      withLuck(0, () => make(smith, tongs, 'Blacksmithy', 'buckler')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const buckler = find(smith, BUCKLER);
    assert.ok(buckler);
    assert.deepEqual([s.world.content.armor.get(BUCKLER), s.world.armourOf(buckler)], [7, 15]);

    // Mending: a thing in good order needs none; a worn one is made whole, at the cost (this time) of a point of what it can ever be.
    const mend = (luck: number): string | undefined => {
      withLuck(luck, () =>
        crafting.repair(s.scripts.being(smith), s.scripts.thing(tongs), s.scripts.thing(dagger)),
      );
      return s.told(smith).at(-1);
    };
    assert.equal(mend(0), 'That item is in full repair.');
    s.scripts.thing(dagger).set('hits', 10);
    s.scripts.thing(dagger).set('maxHits', 31);
    assert.equal(mend(0), 'You repair the item.');
    assert.deepEqual(dagger.data?.props, { crafted: true, hits: 30, maxHits: 30 });
    // With the dice high the mending costs nothing, and a master does not fail at a job this size.
    s.scripts.thing(dagger).set('hits', 20);
    assert.equal(mend(0.99), 'You repair the item.');
    assert.deepEqual(dagger.data?.props, { crafted: true, hits: 30, maxHits: 30 });
    assert.deepEqual(s.events.filter((e) => e.type === 'craft.repaired').length, 2);
    // Not a thing to mend.
    crafting.repair(
      s.scripts.being(smith),
      s.scripts.thing(tongs),
      s.scripts.thing(s.give(smith, INGOT)),
    );
    assert.equal(s.told(smith).at(-1), 'You cannot repair that.');
  });

  test('a smith works a coloured metal with the skill for it: coloured, named, better armour before Age of Shadows and resistances, luck and harm of other kinds from it on', () => {
    const { s, crafting, make } = workshop();
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 80 });
    const tongs = s.give(smith, TONGS);
    const pack = s.scripts.thing(s.world.items.equippedOn(smith.serial, 21) as ItemRecord);
    pack.add('golden ingots', 40);
    const chooseGolden = (): void => {
      smith.record.props = { ...smith.record.props };
      s.scripts.being(smith).data['craft metal'] = 'golden';
    };
    chooseGolden();
    // Golden takes eighty-five.
    assert.deepEqual(make(smith, tongs, 'Blacksmithy', 'buckler'), [
      'You have no idea how to work this metal.',
    ]);
    smith.skills[SMITHING] = 1000;
    // A buckler is far below a grandmaster: it always comes out exceptional.
    assert.deepEqual(
      withLuck(0.99, () => make(smith, tongs, 'Blacksmithy', 'buckler')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const buckler = pack.contents().find((thing) => thing.graphic === BUCKLER);
    assert.ok(buckler);
    assert.deepEqual(
      [
        buckler.hue,
        buckler.data['material'],
        buckler.data['armourBonus'],
        buckler.data['resists'],
        buckler.data['properties'],
      ],
      [
        0x8a5,
        'golden',
        // Golden's ten, and eight more for an exceptional make.
        18,
        // Golden's resistances before Publish 81 (2, 2, 3 and 3 from High Seas on).
        { physical: 1, fire: 1, cold: 2, energy: 2 },
        { luck: 40, lowerRequirements: 30 },
      ],
    );
    assert.equal(s.world.armourOf(s.world.items.get(buckler.serial) as ItemRecord), 7 + 10 + 8);
    // Iron is plain ingots, which the smith has none of.
    s.scripts.being(smith).data['craft metal'] = undefined;
    assert.deepEqual(make(smith, tongs, 'Blacksmithy', 'dagger'), [
      'You do not have enough ingots to make that.',
    ]);

    // A copper dagger deals a tenth of its harm as poison and a fifth as energy.
    pack.add('copper ingots', 10);
    s.scripts.being(smith).data['craft metal'] = 'copper';
    assert.deepEqual(
      withLuck(0.99, () => make(smith, tongs, 'Blacksmithy', 'dagger')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const dagger = pack.contents().find((thing) => thing.graphic === DAGGER);
    assert.deepEqual(dagger?.data['damageKinds'], { poison: 10, energy: 20 });
    void crafting;
  });

  test('from Age of Shadows on a runic hammer gives what it makes of its own metal magic properties', () => {
    const { s, make } = workshop();
    s.world.setEra('aos', { by: 'a test', backup: null });
    return s.scripts.load(null).then(() => {
      s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
      const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
      const pack = s.scripts.thing(s.world.items.equippedOn(smith.serial, 21) as ItemRecord);
      pack.add('valorite runic hammer', 1);
      pack.add('valorite ingots', 20);
      const hammer = pack.contents().find((thing) => thing.kind === 'valorite runic hammer');
      assert.ok(hammer);
      s.scripts.being(smith).data['craft metal'] = 'valorite';
      assert.deepEqual(
        withLuck(0.99, () =>
          make(smith, s.world.items.get(hammer.serial) as ItemRecord, 'Blacksmithy', 'dagger'),
        ),
        ["You create an exceptional quality item and affix your maker's mark."],
      );
      const dagger = pack.contents().find((thing) => thing.graphic === DAGGER);
      const properties = (dagger?.data['properties'] ?? {}) as Record<string, number>;
      const resists = (dagger?.data['resists'] ?? {}) as Record<string, number>;
      // Valorite gives five (a slayer and harm of another kind count among them), on top of the metal's own share of each kind of harm.
      const kinds = (dagger?.data['damageKinds'] ?? {}) as Record<string, number>;
      const metal: Record<string, number> = { fire: 10, cold: 20, poison: 10, energy: 20 };
      const elemental = Object.keys(kinds).some((kind) => kinds[kind] !== metal[kind]) ? 1 : 0;
      const given =
        Object.keys(properties).length -
        (properties['spellChanneling'] && properties['castSpeed'] === -1 ? 1 : 0) +
        Object.keys(resists).length +
        (dagger?.data['slayer'] ? 1 : 0) +
        elemental;
      assert.equal(given, 5, JSON.stringify(dagger?.data));
      for (const [kind, share] of Object.entries(metal)) assert.ok((kinds[kind] ?? 0) >= share);
      assert.deepEqual(s.scripts.errors, []);
    });
  });

  test('Durability Bonus from a runic hammer makes a piece more lasting, its condition told already or not', async () => {
    const { s, make } = workshop();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const pack = s.scripts.thing(s.world.items.equippedOn(smith.serial, 21) as ItemRecord);
    pack.add('valorite runic hammer', 1);
    pack.add('valorite ingots', 20);
    const hammer = pack.contents().find((thing) => thing.kind === 'valorite runic hammer');
    assert.ok(hammer);
    s.scripts.being(smith).data['craft metal'] = 'valorite';
    // The hammer gives this and nothing else.
    const magic = s.scripts
      .being(smith)
      .engine.service<{ enchant(thing: Thing): void }>('magic-items');
    assert.ok(magic);
    magic.enchant = (thing) => thing.set('properties', { durabilityBonus: 60 });
    withLuck(0.99, () =>
      make(smith, s.world.items.get(hammer.serial) as ItemRecord, 'Blacksmithy', 'dagger'),
    );
    const dagger = pack.contents().find((thing) => thing.graphic === DAGGER);
    // 80, a fifth more for a fine piece (96), and three fifths of the 80 for the bonus.
    assert.deepEqual([dagger?.data['hits'], dagger?.data['maxHits']], [144, 144]);
  });

  for (const era of ['aos', 'hs'] as const)
    test(`Durability Bonus on loot lasts longer, though its condition was told before the magic (${era})`, async () => {
      const { s } = workshop();
      s.world.setEra(era, { by: 'a test', backup: null });
      await s.scripts.load(null);
      const finder = s.person(1, 'Hob', 30, 30);
      const magic = s.scripts.being(finder).engine.service<{
        enchant(
          thing: Thing,
          kind: string,
          magic: { properties: number; intensity: [number, number] },
        ): void;
      }>('magic-items');
      assert.ok(magic);
      let seen = 0;
      for (let i = 0; i < 400 && seen < 3; i++) {
        const sword = s.scripts.thing(s.give(finder, DAGGER));
        sword.set('hits', 50);
        sword.set('maxHits', 50);
        magic.enchant(sword, 'weapon', { properties: 5, intensity: [50, 100] });
        const properties = (sword.data['properties'] ?? {}) as Record<string, number>;
        const bonus = properties['durabilityBonus'] ?? 0;
        // What is brittle or antique has a durability of its own.
        if (!properties['brittle'] && !properties['antique']) {
          if (bonus > 0) seen++;
          const lasts = Math.trunc((50 * (100 + bonus)) / 100);
          assert.deepEqual([sword.data['hits'], sword.data['maxHits']], [lasts, lasts]);
        }
        sword.remove();
      }
      assert.equal(seen, 3, 'some had the bonus');
    });

  test('loot rid of its magic and given more lasts as it did, not longer each time', async () => {
    const { s } = workshop();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const finder = s.person(1, 'Hob', 30, 30);
    const loot = s.scripts.being(finder).engine.service<{
      clear(thing: Thing): void;
      generate(thing: Thing, options: { budget: number; noDrawback: boolean }): void;
    }>('loot-revamp');
    assert.ok(loot);
    const sword = s.scripts.thing(s.give(finder, DAGGER));
    sword.set('hits', 31);
    sword.set('maxHits', 47);
    let seen = 0;
    for (let i = 0; i < 400; i++) {
      loot.generate(sword, { budget: 700, noDrawback: true });
      if (Number(sword.data['maxHits']) > 47) seen++;
      loot.clear(sword);
      assert.deepEqual([sword.data['hits'], sword.data['maxHits']], [31, 47]);
    }
    assert.ok(seen > 0, 'some had the bonus');
  });

  test('an exceptional piece rid of its magic lasts as it did, and a brittle one no longer lasts 255', async () => {
    const { s } = workshop();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const finder = s.person(1, 'Hob', 30, 30);
    const loot = s.scripts.being(finder).engine.service<{
      clear(thing: Thing): void;
      generate(thing: Thing, options: { budget: number }): void;
    }>('loot-revamp');
    assert.ok(loot);
    const sword = s.scripts.thing(s.give(finder, DAGGER));
    sword.set('quality', 'exceptional');
    sword.set('properties', { durabilityBonus: 60 });
    sword.set('hits', 144);
    sword.set('maxHits', 144);
    loot.clear(sword);
    assert.deepEqual([sword.data['hits'], sword.data['maxHits']], [96, 96]);
    // One only marked brittle, as reforging may, keeps the durability and wear it had.
    sword.set('properties', { brittle: 1 });
    sword.set('hits', 40);
    loot.clear(sword);
    assert.deepEqual([sword.data['hits'], sword.data['maxHits']], [40, 96]);
    let seen = 0;
    for (let i = 0; i < 3000 && seen < 2; i++) {
      loot.generate(sword, { budget: 700 });
      const properties = (sword.data['properties'] ?? {}) as Record<string, number>;
      const given = Boolean(properties['brittle'] || properties['antique']);
      if (given) {
        seen++;
        assert.equal(sword.data['maxHits'], 255);
      }
      loot.clear(sword);
      if (given) assert.notEqual(sword.data['maxHits'], 255);
    }
    assert.equal(seen, 2, 'some were brittle or antique');
  });

  test('reforging that gives a Durability Bonus makes the piece last longer', async () => {
    const { s } = workshop();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const finder = s.person(1, 'Hob', 30, 30);
    const forge = s.scripts.being(finder).engine.service<{
      reforge(thing: Thing, material: string, options: readonly string[]): unknown;
    }>('runic-reforging');
    assert.ok(forge);
    let seen = 0;
    for (let i = 0; i < 600 && seen < 3; i++) {
      const sword = s.scripts.thing(s.give(finder, DAGGER));
      sword.set('quality', 'exceptional');
      sword.set('hits', 60);
      sword.set('maxHits', 60);
      forge.reforge(sword, 'valorite', []);
      const properties = (sword.data['properties'] ?? {}) as Record<string, number>;
      const bonus = properties['durabilityBonus'] ?? 0;
      if (bonus > 0) seen++;
      assert.equal(sword.data['maxHits'], Math.trunc((60 * (120 + bonus)) / 120));
      sword.remove();
    }
    assert.equal(seen, 3, 'some had the bonus');
  });

  test('what a shop has made as a craftsman would lasts by its Durability Bonus too', async () => {
    const { s } = workshop();
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const finder = s.person(1, 'Hob', 30, 30);
    const magic = s.scripts.being(finder).engine.service<{
      enchant(thing: Thing, kind: string, magic: object, luck: number, crafted: boolean): void;
    }>('magic-items');
    assert.ok(magic);
    let seen = 0;
    for (let i = 0; i < 400 && seen < 3; i++) {
      const sword = s.scripts.thing(s.give(finder, DAGGER));
      sword.set('hits', 50);
      sword.set('maxHits', 50);
      magic.enchant(sword, 'weapon', { properties: 5, intensity: [50, 100] }, 0, true);
      const properties = (sword.data['properties'] ?? {}) as Record<string, number>;
      const bonus = properties['durabilityBonus'] ?? 0;
      if (bonus > 0) seen++;
      assert.equal(sword.data['maxHits'], Math.trunc((50 * (100 + bonus)) / 100));
      sword.remove();
    }
    assert.equal(seen, 3, 'some had the bonus');
  });

  test('from Age of Shadows on a bowyer mends bows, and only what bowcraft makes; before it, only a smith mends', () => {
    const { s, crafting } = workshop();
    const bowyer = s.person(1, 'Wat', 30, 30, { [FLETCHING]: 100 });
    const tools = s.give(bowyer, FLETCHERS_TOOLS);
    const bow = s.give(bowyer, BOW);
    const dagger = s.give(bowyer, DAGGER);
    for (const worn of [bow, dagger])
      s.world.items.setData(worn, { props: { hits: 10, maxHits: 40 } });
    const mend = (thing: ItemRecord): string | undefined => {
      withLuck(0.99, () =>
        crafting.repair(s.scripts.being(bowyer), s.scripts.thing(tools), s.scripts.thing(thing)),
      );
      return s.told(bowyer).at(-1);
    };
    assert.equal(mend(bow), 'You cannot repair that.');
    s.world.setEra('aos', { by: 'a test', backup: null });
    assert.equal(mend(bow), 'You repair the item.');
    assert.deepEqual(bow.data?.props, { hits: 40, maxHits: 40 });
    assert.equal(mend(dagger), 'You cannot repair that using this type of tool.');
  });

  test('a scribe writes a scroll from the book, with what the spell takes and the mana of casting it', () => {
    const { s, crafting, count, make } = workshop();
    const scribe = s.person(1, 'Ann', 30, 30, { [INSCRIPTION]: 100 });
    const pen = s.give(scribe, PEN);
    s.give(scribe, BLANK, 3);
    const FIREBALL = scrollOf(18);
    // A scroll for each spell of the book, and the runebook.
    assert.equal(crafting.recipes('Inscription').length, 65);
    const fireball = crafting.recipes('Inscription').find((r) => r.label === 'Fireball scroll');
    assert.deepEqual(
      [fireball?.group, fireball?.skill, fireball?.graphic, fireball?.needs.map((n) => n.amount)],
      ['Third circle', [3.5, 53.5], FIREBALL, [1, 1]],
    );
    // Each circle's least skill, and fifty points on: Clumsy's, Agility's and Energy Vortex's.
    assert.deepEqual(
      ['Clumsy scroll', 'Agility scroll', 'Energy Vortex scroll'].map(
        (label) => crafting.recipes('Inscription').find((r) => r.label === label)?.skill,
      ),
      [
        [-25, 25],
        [-10.8, 39.2],
        [75, 125],
      ],
    );
    const mana = scribe.mana;
    assert.deepEqual(make(scribe, pen, 'Inscription', 'Fireball scroll'), ['You create the item.']);
    assert.deepEqual(
      [count(scribe, FIREBALL), count(scribe, BLANK), scribe.mana, count(scribe, 0x0f7a)],
      [1, 2, mana - 9, 9],
    );
    scribe.mana = 3;
    assert.deepEqual(make(scribe, pen, 'Inscription', 'Fireball scroll'), [
      'You do not have enough mana to inscribe that spell.',
    ]);
    // Only what is in the book can be copied out of it.
    scribe.mana = 100;
    for (const item of s.world.items.childrenOf(s.world.items.equippedOn(1, 21)?.serial ?? 0))
      if (item.itemId === 0x0efa) s.world.items.delete(item);
    assert.deepEqual(make(scribe, pen, 'Inscription', 'Fireball scroll'), [
      'You do not have that spell!',
    ]);
  });
});

describe('how often a thing comes out exceptional', () => {
  test('from the chance uncapped: a smith of a hundred less forty-five points, one below 95 less sixty; a bowyer half the chance less ten', () => {
    const { s, make } = workshop();
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const [FINE, PLAIN] = ['You create an exceptional quality item.', 'You create the item.'];
    // A grandmaster's bears their mark.
    const MARKED = "You create an exceptional quality item and affix your maker's mark.";
    // A buckler (-25 to 25) is two and a half times certain to a grandmaster: always exceptional.
    const master = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    const tongs = s.give(master, TONGS);
    s.give(master, INGOT, 40);
    assert.deepEqual(
      [0.01, 0.99].map((luck) =>
        withLuck(luck, () => make(master, tongs, 'Blacksmithy', 'buckler')),
      ),
      [[MARKED], [MARKED]],
    );
    // A dagger (-0.4 to 49.6) at forty: a chance of 0.808, and 0.208 of it exceptional (a little more once a try has taught a point).
    const adept = s.person(2, 'Jon', 30, 31, { [SMITHING]: 40 });
    const hammer = s.give(adept, TONGS);
    s.give(adept, INGOT, 40);
    assert.deepEqual(
      [0.19, 0.23].map((luck) =>
        withLuck(luck, () => make(adept, hammer, 'Blacksmithy', 'dagger')),
      ),
      [[FINE], [PLAIN]],
    );
    // A bow (30 to 70, half a chance at the least) at a hundred: a chance of 1.375, half of it less ten points exceptional, 0.5875.
    const bowyer = s.person(3, 'Wat', 31, 31, { [FLETCHING]: 100 });
    const tools = s.give(bowyer, FLETCHERS_TOOLS);
    s.give(bowyer, BOARD, 14);
    assert.deepEqual(
      [0.58, 0.59].map((luck) => withLuck(luck, () => make(bowyer, tools, 'BowFletching', 'bow'))),
      [[MARKED], [PLAIN]],
    );
  });

  test("only a grandmaster puts a maker's mark on it, by base skill; the rest are known as exceptional alone", () => {
    const { s, find, make } = workshop();
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const adept = s.person(1, 'Jon', 30, 30, { [SMITHING]: 99.9 });
    const tongs = s.give(adept, TONGS);
    s.give(adept, INGOT, 40);
    assert.deepEqual(
      withLuck(0, () => make(adept, tongs, 'Blacksmithy', 'buckler')),
      ['You create an exceptional quality item.'],
    );
    const plain = find(adept, BUCKLER);
    assert.deepEqual(
      [plain?.data?.name, plain?.data?.props?.['quality'], plain?.data?.props?.['maker']],
      ['exceptional buckler', 'exceptional', undefined],
    );
    s.world.items.delete(plain!);
    const fine = s.events.filter((e) => e.type === 'craft.made').at(-1);
    assert.deepEqual([fine?.data['exceptional'], fine?.data['marked']], [true, false]);
    // At a hundred it bears the mark: the maker's name kept on it, and in its name.
    s.scripts.being(adept).setSkill('Blacksmithy', 100);
    assert.deepEqual(
      withLuck(0, () => make(adept, tongs, 'Blacksmithy', 'buckler')),
      ["You create an exceptional quality item and affix your maker's mark."],
    );
    const marked = find(adept, BUCKLER);
    assert.deepEqual(
      [marked?.data?.name, marked?.data?.props?.['maker']],
      ['exceptional buckler (crafted by Jon)', 'Jon'],
    );
    assert.equal(s.events.filter((e) => e.type === 'craft.made').at(-1)?.data['marked'], true);
  });
});

describe('gathering', () => {
  const setup = () => {
    const w = workshop();
    const { s } = w;
    // Mountainside to the east of x 40, and one tree.
    s.world.map(0).tiles = {
      contains: () => true,
      landId: (x: number) => (x >= 40 ? MOUNTAIN : 3),
      landZ: () => 0,
      staticsAt: (x: number, y: number) => (x === 35 && y === 30 ? [{ id: TREE, z: 0 }] : []),
    } as never;
    /** Uses a tool on a spot and waits for the work to be done. */
    const work = (
      mobile: Mobile,
      tool: ItemRecord,
      at: { x: number; y: number },
      seconds = 3.3,
    ): string | undefined => {
      const before = s.told(mobile).length;
      s.scripts.use(mobile, tool);
      s.pick(mobile, at);
      s.clock.advance(seconds * 1000);
      return s.told(mobile).slice(before).at(-1);
    };
    return { ...w, work };
  };

  test('nobody digs from the saddle', () => {
    const { s, count, work } = setup();
    const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
    const pick = s.give(miner, PICKAXE);
    // Riding is asked of the mounts' system: on a mount, the dig is not begun.
    const mounts = s.world.services.get('mounts') as unknown as {
      isMounted(who: unknown): boolean;
    };
    const real = mounts.isMounted;
    mounts.isMounted = () => true;
    try {
      s.scripts.use(miner, pick);
      assert.equal(s.clilocs(miner).at(-1), 501864, "You can't dig while riding or flying.");
    } finally {
      mounts.isMounted = real;
    }
    assert.equal(
      withLuck(0.99, () => work(miner, pick, { x: 40, y: 30 })),
      'You dig some ore and put it in your backpack.',
    );
    assert.equal(count(miner, ORE), 2);
  });

  test("a stroke is had with no cursor where a system aims the tool (harvestAt), with the cursor's checks", () => {
    const { s, count } = setup();
    const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
    const pick = s.scripts.thing(s.give(miner, PICKAXE));
    const being = s.scripts.being(miner);
    const gathering = s.world.services.get('gathering') as unknown as {
      harvestAt(by: unknown, tool: unknown, picked: { spot?: { x: number; y: number } }): boolean;
    };
    // Too far: refused as the cursor refuses it, and nothing begun.
    assert.equal(gathering.harvestAt(being, pick, { spot: { x: 45, y: 30 } }), false);
    assert.equal(s.told(miner).at(-1), 'That is too far away.');
    assert.equal(s.world.items.get(pick.serial) !== undefined, true);
    // Within reach: begun at once, with no cursor, and dug as a pick would.
    const begun = withLuck(0.99, () => {
      const ok = gathering.harvestAt(being, pick, { spot: { x: 40, y: 30 } });
      s.clock.advance(3300);
      return ok;
    });
    assert.equal(begun, true);
    assert.equal(miner.targetRequest, undefined);
    assert.equal(count(miner, ORE), 2);
    // Mounted: refused even though aimed already, as the cursor's own checks are kept.
    const mounts = s.world.services.get('mounts') as unknown as {
      isMounted(who: unknown): boolean;
    };
    const real = mounts.isMounted;
    mounts.isMounted = () => true;
    try {
      assert.equal(gathering.harvestAt(being, pick, { spot: { x: 40, y: 30 } }), false);
      assert.equal(s.clilocs(miner).at(-1), 501864);
    } finally {
      mounts.isMounted = real;
    }
  });

  test('ore is dug from a mountainside, a bank at a time, and smelted at a forge', () => {
    const { s, count, find, work: anyWork } = setup();
    // With the dice held high every bank is iron.
    const work = (...args: Parameters<typeof anyWork>): ReturnType<typeof anyWork> =>
      withLuck(0.99, () => anyWork(...args));
    const miner = s.person(1, 'Dig', 39, 30, { [MINING]: 100 });
    const pick = s.give(miner, PICKAXE);
    assert.equal(work(miner, pick, { x: 38, y: 30 }), 'There is no metal here to mine.');
    assert.equal(work(miner, pick, { x: 44, y: 30 }), 'That is too far away.');
    assert.equal(
      work(miner, pick, { x: 40, y: 30 }),
      'You dig some ore and put it in your backpack.',
    );
    assert.deepEqual([count(miner, ORE), pick.data?.props?.['uses']], [2, 49]);
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'resource.gathered')
        .map((e) => [e.data['what'], e.data['amount']]),
      [['ore', 2]],
    );

    // A bank holds ten to thirty-four, and then there is no more until it fills again.
    s.scripts.thing(pick).set('uses', 1000);
    let said: string | undefined;
    for (let digs = 0; digs < 40 && said !== 'There is no metal here to mine.'; digs++)
      said = work(miner, pick, { x: 41, y: 31 });
    const dug = count(miner, ORE);
    assert.ok(dug >= 10 && dug <= 34, `dug ${dug}`);
    assert.equal(
      work(miner, pick, { x: 40, y: 29 }),
      'There is no metal here to mine.',
      'the whole bank is spent, not the one tile',
    );
    s.clock.advance(21 * 60_000);
    assert.equal(
      work(miner, pick, { x: 40, y: 30 }),
      'You dig some ore and put it in your backpack.',
    );

    // Smelting wants a forge near, and a miner who knows how.
    const ore = find(miner, ORE);
    assert.ok(ore);
    const smelt = (): string | undefined => {
      s.scripts.use(miner, ore);
      return s.told(miner).at(-1);
    };
    assert.equal(smelt(), 'You must be near a forge to smelt ore.');
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 39, y: 31, z: 0 });
    miner.skills[MINING] = 100;
    assert.equal(smelt(), 'You have no idea how to smelt this strange ore!');
    miner.skills[MINING] = 1000;
    const [piled, had] = [ore.amount, count(miner, ORE)];
    assert.equal(
      smelt(),
      'You smelt the ore removing the impurities and put the metal in your backpack.',
    );
    assert.deepEqual([count(miner, ORE), count(miner, INGOT)], [had - piled, piled * 2]);
  });

  test('a coloured vein gives its metal to a miner with the skill for it, and iron to one without; coloured ore smelts to coloured ingots', () => {
    const { s, count, work } = setup();
    const colours = (mobile: Mobile): string[] => [
      ...new Set(
        s.world.items
          .childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0)
          .flatMap((item) => (item.itemId === ORE && item.data?.kind ? [item.data.kind] : [])),
      ),
    ];
    const novice = s.person(1, 'Ned', 39, 30, { [MINING]: 60 });
    // Held at sixty, or a few hundred digs would teach the novice the five points dull copper wants.
    novice.skillLocks[MINING] = SkillLock.locked;
    const master = s.person(2, 'Meg', 39, 40, { [MINING]: 100 });
    for (const miner of [novice, master])
      s.scripts.thing(s.give(miner, PICKAXE)).set('uses', 10_000);
    const [npick, mpick] = [novice, master].map((miner) =>
      s.world.items
        .childrenOf(s.world.items.equippedOn(miner.serial, 21)?.serial ?? 0)
        .find((item) => item.itemId === PICKAXE),
    );
    assert.ok(npick && mpick);
    // Banks fill again after twenty minutes at most, each a vein afresh: dig a few hundred times, over many fillings.
    for (let round = 0; round < 120; round++) {
      work(novice, npick, { x: 40, y: 30 });
      work(master, mpick, { x: 40, y: 40 });
      s.clock.advance(21 * 60_000);
    }
    assert.deepEqual(
      colours(novice).filter((kind) => kind !== 'dull copper ore'),
      [],
      'too little skill for anything but iron and dull copper',
    );
    assert.equal(colours(novice).length, 0, 'sixty is short of dull copper too');
    assert.ok(colours(master).length > 0, 'a master finds coloured ore');
    assert.ok(count(master, ORE) > 0);

    // Smelted at a forge: as much skill as the metal takes to mine, and ingots of its colour.
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 39, y: 41, z: 0 });
    const pack = s.scripts.thing(s.world.items.equippedOn(master.serial, 21) as ItemRecord);
    pack.add('valorite ore', 3);
    const valorite = pack.contents().find((thing) => thing.kind === 'valorite ore');
    assert.ok(valorite);
    // Three, and any the master dug: the pile tops up.
    const ore = valorite.amount;
    master.skills[MINING] = 980;
    s.scripts.use(master, s.world.items.get(valorite.serial) as ItemRecord);
    assert.equal(s.told(master).at(-1), 'You have no idea how to smelt this strange ore!');
    // 125, past the 124 where smelting valorite can no longer burn it away: at 120 one try in twelve fails.
    master.skills[MINING] = 1250;
    s.scripts.use(master, s.world.items.get(valorite.serial) as ItemRecord);
    const ingots = pack.contents().find((thing) => thing.kind === 'valorite ingots');
    assert.deepEqual([ingots?.amount, ingots?.hue], [ore * 2, 0x8ab]);
  });

  test('wood is cut from a tree, ten logs at a stroke, by those with the skill for it', () => {
    const { s, count, work } = setup();
    const jack = s.person(1, 'Jack', 34, 30, { [LUMBERJACKING]: 100 });
    const hatchet = s.give(jack, HATCHET);
    assert.equal(work(jack, hatchet, { x: 34, y: 31 }), "There's not enough wood here to harvest.");
    assert.equal(work(jack, hatchet, { x: 35, y: 30 }), 'You put some logs into your backpack.');
    assert.equal(count(jack, LOG), 10);
    // Walking off before the tree is cut gets nothing.
    s.scripts.use(jack, hatchet);
    s.pick(jack, { x: 35, y: 30 });
    s.world.relocate(jack, { x: 20, y: 30, z: 0 });
    s.clock.advance(3300);
    assert.deepEqual(
      [count(jack, LOG), s.told(jack).at(-1)],
      [10, 'You have moved too far away to continue chopping.'],
    );
    // The unskilled mostly hack in vain.
    const lout = s.person(2, 'Lout', 34, 30);
    const axe = s.give(lout, HATCHET);
    assert.equal(
      withLuck(0.5, () => work(lout, axe, { x: 35, y: 30 })),
      'You hack at the tree for a while, but fail to produce any useable wood.',
    );
  });
});
