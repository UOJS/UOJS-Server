import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The trades' rules the audit found wrong or missing: the exceptional chance
 * worked out from the chance of making a thing before it is held to
 * certainty (the runebook too); tools and instruments made exceptional in
 * every era, and furniture from Time of Legends; the skill gained by where
 * the skill stands between a thing's least and most; altering refusing an
 * Antique thing, a Vice vs Virtue reward and a veteran's reward; and a spin
 * cut short by a restart handing over its yarn.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITH, TINKER, CARPENTRY, INSCRIPTION] = [
  skill('Blacksmithy'),
  skill('Tinkering'),
  skill('Carpentry'),
  skill('Inscription'),
];
const [ANVIL, FORGE, SOUL_FORGE, TONGS, TINKER_TOOLS, SAW, PEN] = [
  0x0faf, 0x0fb1, 0x4263, 0x0fbb, 0x1eb8, 0x1034, 0x0fbf,
];
const [KATANA, INGOTS, BOARDS, LAP_HARP, CHAIR, BLANK] = [
  0x13ff, 0x1bf2, 0x1bd7, 0x0eb2, 0x0b57, 0x0ef3,
];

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
      { from: 'katana', fromGraphics: [KATANA, 0x13fe], to: 'gargish katana', graphic: 0x48ba },
    ],
  },
  Tinkering: {
    skill: TINKER,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: "tinker's tools",
        graphic: TINKER_TOOLS,
        group: 'Tools',
        skill: [10, 60],
        needs: [{ label: 'iron ingot', graphics: [INGOTS], amount: 2 }],
      },
    ],
  },
  Carpentry: {
    skill: CARPENTRY,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: 'lap harp',
        graphic: LAP_HARP,
        group: 'Instruments',
        skill: [63.1, 113.1],
        needs: [{ label: 'board', graphics: [BOARDS], amount: 20 }],
      },
      {
        label: 'wooden chair',
        graphic: CHAIR,
        group: 'Furniture',
        skill: [21, 71],
        needs: [{ label: 'board', graphics: [BOARDS], amount: 13 }],
      },
    ],
  },
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  alter(by: Being, means: { tool: Thing } | { contract: Thing }, thing: Thing): void;
}

async function world(era: EraKey) {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: { ...s.world.content.crafts, ...CRAFTS },
  } as typeof s.world.content;
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  /** Makes a thing with the dice set, and gives back what was made and the last thing said of it. */
  const make = (
    m: Mobile,
    tool: ItemRecord,
    trade: string,
    label: string,
    luck: number,
    by = being(m),
  ) => {
    const before = new Set(by.pack!.contents().map((one) => one.serial));
    withLuck(luck, () => {
      crafting().make(by, s.scripts.thing(tool), trade, recipe(trade, label));
      s.clock.advance(2600);
    });
    return {
      told: s.told(m).at(-1),
      made: by.pack!.contents().find((one) => !before.has(one.serial)),
    };
  };
  return { s, crafting, being, recipe, make };
}

const PLAIN = 'You create the item.';
const MARKED = "You create an exceptional quality item and affix your maker's mark.";

describe('the exceptional chance, from the chance of making it uncapped', () => {
  test("a grandmaster's katana: a chance of 1.118, less forty-five points, is 0.668 exceptional (not 0.55)", async () => {
    const { s, make } = await world('lbr');
    const hob = s.person(1, 'Hob', 30, 30, { [SMITH]: 100 });
    const tongs = s.give(hob, TONGS);
    s.give(hob, INGOTS, 40);
    const fine = make(hob, tongs, 'Blacksmithy', 'katana', 0.6);
    assert.equal(fine.told, MARKED);
    assert.equal(fine.made?.data['quality'], 'exceptional');
    assert.equal(make(hob, tongs, 'Blacksmithy', 'katana', 0.7).told, PLAIN);
  });

  test("a grandmaster scribe's runebook: a chance of 1.1, less sixty points, is half exceptional (not four in ten), with a charge more", async () => {
    const { s, being, make } = await world('lbr');
    const scribe = s.person(1, 'Ann', 30, 30, { [INSCRIPTION]: 100 });
    const pen = s.give(scribe, PEN);
    s.give(scribe, BLANK, 16);
    s.give(scribe, 0x1f4c, 2);
    s.give(scribe, 0x1f60, 2);
    being(scribe).pack!.add('recall rune', 2, { apart: true });
    const fine = make(scribe, pen, 'Inscription', 'runebook', 0.45).made;
    assert.deepEqual([fine?.data['quality'], fine?.data['maxCharges']], ['exceptional', 10]);
    const plain = make(scribe, pen, 'Inscription', 'runebook', 0.55).made;
    assert.deepEqual([plain?.data['quality'], plain?.data['maxCharges']], [undefined, 9]);
  });
});

describe('what else may come out exceptional', () => {
  test("a tinker's tool, in every era: twice the uses (25 to 75 of a plain one) and the maker's mark", async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, make } = await world(era);
      const tinker = s.person(1, 'Tim', 30, 30, { [TINKER]: 100 });
      const tools = s.give(tinker, TINKER_TOOLS);
      s.give(tinker, INGOTS, 20);
      // At a hundred: a chance of 1.4, less forty-five points.
      const fine = make(tinker, tools, 'Tinkering', "tinker's tools", 0).made;
      assert.deepEqual(
        [fine?.data['quality'], fine?.data['maker'], fine?.data['uses']],
        ['exceptional', 'Tim', 50],
        era,
      );
      // At thirty, never.
      const novice = s.person(2, 'Nat', 30, 31, { [TINKER]: 30 });
      const theirs = s.give(novice, TINKER_TOOLS);
      s.give(novice, INGOTS, 20);
      const plain = make(novice, theirs, 'Tinkering', "tinker's tools", 0.5).made;
      assert.equal(plain?.data['quality'], undefined, era);
      assert.equal(plain?.data['uses'], 50, `${era}: halfway between 25 and 75`);
    }
  });

  test("a carpenter's instrument in every era; furniture only from Time of Legends", async () => {
    for (const era of ['lbr', 'aos', 'sa', 'tol'] as const) {
      const { s, make } = await world(era);
      const carpenter = s.person(1, 'Cal', 30, 30, { [CARPENTRY]: 100 });
      const saw = s.give(carpenter, SAW);
      s.give(carpenter, BOARDS, 200);
      const harp = make(carpenter, saw, 'Carpentry', 'lap harp', 0).made;
      assert.equal(harp?.data['quality'], 'exceptional', `${era}: the harp`);
      const chair = make(carpenter, saw, 'Carpentry', 'wooden chair', 0).made;
      assert.equal(
        chair?.data['quality'],
        era === 'tol' ? 'exceptional' : undefined,
        `${era}: the chair`,
      );
    }
  });
});

describe('the skill a try teaches', () => {
  test('is rolled on where the skill stands between the least and most, not on the chance of making it', async () => {
    const { s, being, make } = await world('lbr');
    // Halfway from ten to sixty, with half a chance at the least: a chance of 0.75, a skill share of 0.5.
    const tinker = s.person(1, 'Tim', 30, 30, { [TINKER]: 35 });
    const tools = s.give(tinker, TINKER_TOOLS);
    s.give(tinker, INGOTS, 20);
    const by = being(tinker);
    const asked: [string, number][] = [];
    const check = by.checkSkill.bind(by);
    by.checkSkill = (name: string, chance: number) => {
      asked.push([name, chance]);
      return check(name, chance);
    };
    make(tinker, tools, 'Tinkering', "tinker's tools", 0.1, by);
    assert.deepEqual(asked, [['Tinkering', 0.5]]);
  });
});

describe('altering', () => {
  test('refuses an Antique thing, a Vice vs Virtue reward and a veteran reward', async () => {
    // Time of Legends: Antique is High Seas', and Vice vs Virtue's rewards later still.
    const { s, crafting, being, make } = await world('tol');
    const hob = s.person(1, 'Hob', 30, 30, { [SMITH]: 100 });
    const tongs = s.give(hob, TONGS);
    s.give(hob, INGOTS, 40);
    s.world.items.create(SOUL_FORGE, { kind: 'world', map: 0, x: 32, y: 30, z: 0 });
    const alter = (thing: Thing): number | undefined => {
      crafting().alter(being(hob), { tool: s.scripts.thing(tongs) }, thing);
      return s.clilocs(hob).at(-1);
    };
    const katana = (): Thing => make(hob, tongs, 'Blacksmithy', 'katana', 0.99).made!;
    const antique = katana();
    antique.set('properties', { antique: 1 });
    assert.equal(alter(antique), 1094728, 'You may not alter that item.');
    const vvv = katana();
    vvv.set('vvv', true);
    assert.equal(alter(vvv), 1094728);
    const reward = katana();
    reward.set('rewardYear', 1);
    assert.equal(alter(reward), 1094728);
    assert.deepEqual([antique.exists, vvv.exists, reward.exists], [true, true, true]);
    // A plain one is altered.
    assert.equal(alter(katana()), 1094727, 'You have altered the item.');
  });
});

describe('spinning', () => {
  test('a spin cut short by a restart hands over its yarn as the server starts, or at the spinner’s return', async () => {
    const WHEEL = 0x1019,
      WOOL = 0x0df8,
      DARK_YARN = 0x0e1d;
    const s = scene();
    await s.scripts.load(null);
    const spinner = s.person(1, 'Ana', 30, 30);
    const wheel = s.world.items.create(WHEEL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 }, 1);
    s.scripts.thing(wheel).setFixed(true);
    const wool = s.give(spinner, WOOL, 2);
    s.world.items.setHue(wool, 0x21);
    s.scripts.use(spinner, wool);
    s.pick(spinner, wheel);
    assert.equal(wheel.itemId, WHEEL + 1, 'the wheel turns');
    assert.equal(wool.amount, 1, 'the fibre is taken');
    // The server stops before the yarn is spun.
    const again = s.restart();
    await again.scripts.load(null);
    assert.equal(again.world.items.get(wheel.serial)?.itemId, WHEEL, 'the wheel at rest');
    const back = again.enter(spinner.serial);
    // Three balls of the wool's colour (the test's world piles nothing up, so each lies apart).
    const yarn = again.world.items
      .childrenOf(again.world.items.equippedOn(back.serial, 21)!.serial)
      .filter((item) => item.itemId === DARK_YARN);
    assert.deepEqual(
      [
        yarn.reduce((sum, item) => sum + item.amount, 0),
        [...new Set(yarn.map((item) => item.hue))],
      ],
      [3, [0x21]],
    );
    // And once only.
    again.clock.advance(10_000);
    const again2 = again.restart();
    await again2.scripts.load(null);
    const third = again2.enter(spinner.serial);
    assert.deepEqual(
      again2.world.items
        .childrenOf(again2.world.items.equippedOn(third.serial, 21)!.serial)
        .filter((item) => item.itemId === DARK_YARN)
        .reduce((sum, item) => sum + item.amount, 0),
      3,
    );
  });
});
