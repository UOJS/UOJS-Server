import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  RECIPE_SCROLLS,
  SATCHEL_RECIPES,
  satchelRecipe,
} from '../scripts/game/crafting/_recipes.ts';
import { RECIPE_ARTIFACTS } from '../scripts/game/crafting/_recipe-artifacts.ts';
import { ADDONS } from '../scripts/game/housing/addons.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, TINKERING, TAILORING, ALCHEMY, CARPENTRY, POISONING] = [
  skill('Blacksmithy'),
  skill('Tinkering'),
  skill('Tailoring'),
  skill('Alchemy'),
  skill('Carpentry'),
  skill('Poisoning'),
];
const TONGS = 0x0fbb,
  TINKER_TOOLS = 0x1eb8,
  SEWING_KIT = 0x0f9d,
  MORTAR = 0x0e9b,
  ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  INGOT = 0x1bf2,
  GEM = 0x3198,
  BONE = 0x0f7e,
  LEATHER = 0x1081,
  BOTTLE = 0x0f0e,
  BLOODMOSS = 0x0f7b;

const ingots = (amount: number) => ({ label: 'ingots', graphics: [INGOT], amount });
/** A few of the content folder's recipes that want a scroll, as the extractor gives them. */
const CRAFTS: Record<string, CraftTrade> = {
  Blacksmithy: {
    skill: SMITHING,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'true spellblade',
        graphic: 0x2d20,
        group: 'Bladed',
        skill: [75, 125],
        needs: [ingots(14), { label: 'gem', graphics: [GEM], amount: 1 }],
        since: 'ml',
        recipe: 300,
      },
      {
        label: 'bone machete',
        graphic: 0x2d35,
        group: 'Bladed',
        skill: [45, 95],
        needs: [ingots(20), { label: 'bones', graphics: [BONE], amount: 6 }],
        since: 'ml',
        recipe: 336,
      },
    ],
  },
  Tinkering: {
    skill: TINKERING,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'resilient bracer',
        graphic: 0x1086,
        group: 'Magic Jewlery',
        skill: [100, 125],
        needs: [ingots(2)],
        plain: true,
        since: 'ml',
        recipe: 452,
        minSkillOffset: 25,
      },
    ],
  },
  Tailoring: {
    skill: TAILORING,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: 'quiver of fire',
        graphic: 0x2fb7,
        group: 'Misc',
        skill: [65, 115],
        needs: [{ label: 'leather', graphics: [LEATHER], amount: 28 }],
        since: 'ml',
        recipe: 502,
      },
    ],
  },
  Alchemy: {
    skill: ALCHEMY,
    chanceAtMin: 0,
    recipes: [
      {
        label: 'invisibility potion',
        graphic: 0x0f0a,
        group: 'Enhancement',
        skill: [65, 115],
        needs: [
          { label: 'bottle', graphics: [BOTTLE], amount: 1 },
          { label: 'bloodmoss', graphics: [BLOODMOSS], amount: 4 },
        ],
        since: 'ml',
        recipe: 400,
      },
      {
        label: 'hovering wisp',
        graphic: 0x2100,
        group: 'Other',
        skill: [75, 125],
        needs: [{ label: 'captured essence', graphics: [0x318e], amount: 4 }],
        since: 'ml',
        recipe: 454,
        recipeUntil: 'ej',
      },
    ],
  },
  Carpentry: {
    skill: CARPENTRY,
    chanceAtMin: 0.5,
    recipes: [
      {
        label: 'elven dresser deed south',
        graphic: 0x14f0,
        group: 'Furniture',
        skill: [75, 100],
        needs: [{ label: 'boards', graphics: [0x1bd7], amount: 45 }],
        since: 'ml',
        recipe: 109,
      },
    ],
  },
};

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  chance(by: Being, trade: string, recipe: Recipe): number;
  canTry(by: Being, trade: string, recipe: Recipe): boolean;
  knows(by: Being, recipe: Recipe): boolean;
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}
interface Recipes {
  knows(who: Being, label: string): boolean;
  set(who: Being | number, recipe: number | 'all', learned: boolean, how?: object): number;
}

async function world(era: EraKey = 'ml') {
  const s = scene();
  s.world.content = { ...s.world.content, crafts: { ...s.world.content.crafts, ...CRAFTS } };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const crafting = (): Crafting => s.world.services.get('crafting') as unknown as Crafting;
  const recipes = (): Recipes => s.world.services.get('recipes') as unknown as Recipes;
  const recipe = (trade: string, label: string): Recipe => {
    const found = crafting()
      .recipes(trade)
      .find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    return found;
  };
  const record = (thing: Thing): ItemRecord => s.world.items.get(thing.serial)!;
  /** A recipe scroll in someone's pack, of a number. */
  const scroll = (m: Mobile, id: number): Thing => {
    const made = being(m).give('recipe scroll');
    assert.ok(made);
    made.set('recipe', id);
    return made;
  };
  /** Makes a thing, waits for the work, and says what was made: the newest thing in the pack. */
  const make = (m: Mobile, tool: ItemRecord, trade: string, label: string): Thing | undefined => {
    const before = new Set(
      being(m)
        .pack!.contents()
        .map((one) => one.serial),
    );
    crafting().make(being(m), s.scripts.thing(tool), trade, recipe(trade, label));
    s.clock.advance(2600);
    return being(m)
      .pack!.contents()
      .find((one) => !before.has(one.serial));
  };
  const smithy = (m: Mobile): void => {
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: m.x + 1, y: m.y, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: m.x, y: m.y + 1, z: 0 });
  };
  return { s, being, crafting, recipes, recipe, record, scroll, make, smithy };
}

describe("Mondain's Legacy's recipe scrolls", () => {
  test('the table: 95 scrolls, each satchel pool of them, and every scroll a kind to make', async () => {
    const { s } = await world();
    // Mondain's Legacy's 95, and Stygian Abyss's rotworm stew, which Jaacar gives (features/underworld/quests-jaacar.ts); Time of Legends' Valley of Eodon's twenty (tol-eodon.test.ts) its bulk orders' five (tol-bulk-orders.test.ts) Doom's rework's four (tol-doom-rework.test.ts) and the 2015 holiday gift's three chocolate nutcrackers (game/features/holiday-gifts/).
    const ml = [...RECIPE_SCROLLS.values()].filter((one) => one.since === 'ml');
    assert.equal(ml.length, 95);
    assert.deepEqual(
      [...RECIPE_SCROLLS.values()].filter((one) => one.since === 'sa').map((one) => one.id),
      [500],
    );
    assert.equal([...RECIPE_SCROLLS.values()].filter((one) => one.since === 'tol').length, 32);
    const pooled = new Set(Object.values(SATCHEL_RECIPES).flat());
    assert.deepEqual(
      ml.map((one) => one.id).filter((id) => !pooled.has(id)),
      [],
      "every scroll of Mondain's Legacy comes from some satchel",
    );
    // Every thing a scroll teaches is made as a kind of its own, but the two made by their look alone.
    const byLook = ['ornate elven chair', 'fancy elven armoire'];
    for (const one of ml)
      if (!byLook.includes(one.label))
        assert.ok(s.scripts.engine.named(one.label), `no kind for ${one.label}`);
    // The elven furniture's deeds place add-ons.
    for (const label of [
      'warrior statue south deed',
      'arcane book shelf deed east',
      'ornate elven chest south deed',
      'elven dresser deed south',
      'tall elven bed east deed',
      'stone anvil south deed',
    ])
      assert.ok(
        ADDONS.some((one) => one.deed === label && one.since === 'ml'),
        label,
      );
    // Their first pieces hold things, whatever the client data says.
    for (const graphic of [0x2d07, 0x3084, 0x3086, 0x3098, 0x309a, 0x30e4, 0x30e6])
      assert.equal(s.world.traits(graphic).container, true);
  });

  test('a scroll is learnt by one with the skill, refused to one without, and kept by one who knows it', async () => {
    const { s, being, recipes, scroll, record } = await world();
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 74.9 });
    const first = scroll(smith, 300);
    assert.deepEqual(first.ownTooltip, [{ cliloc: 1049644, args: '#1073513' }]);
    assert.equal(s.scripts.use(smith, record(first)), true);
    assert.ok(s.clilocs(smith).includes(1044153), 'no skill');
    assert.equal(first.exists, true);
    smith.skills[SMITHING] = 750;
    s.scripts.use(smith, record(first));
    assert.ok(s.clilocs(smith).includes(1073451), 'learnt');
    assert.equal(first.exists, false);
    assert.deepEqual(being(smith).saved['recipes'], ['true spellblade']);
    assert.equal(recipes().knows(being(smith), 'true spellblade'), true);
    const told = s.events.find((e) => e.type === 'recipe.learned');
    assert.deepEqual(
      [told?.data['recipe'], told?.data['item'], told?.data['trade'], told?.data['scroll']],
      [300, 'true spellblade', 'Blacksmithy', true],
    );
    const second = scroll(smith, 300);
    s.scripts.use(smith, record(second));
    assert.ok(s.clilocs(smith).includes(1073427), 'already known');
    assert.equal(second.exists, true);
  });

  test("the tinker's jewels are tried and learnt with 25 less skill than they show", async () => {
    const { s, being, crafting, recipe, scroll, record, make } = await world();
    const tinker = s.person(1, 'Tim', 30, 30, { [TINKERING]: 74.9 });
    const bracer = recipe('Tinkering', 'resilient bracer');
    assert.equal(crafting().canTry(being(tinker), 'Tinkering', bracer), false);
    const learning = scroll(tinker, 452);
    s.scripts.use(tinker, record(learning));
    assert.ok(s.clilocs(tinker).includes(1044153));
    tinker.skills[TINKERING] = 1000;
    s.scripts.use(tinker, record(learning));
    assert.ok(s.clilocs(tinker).includes(1073451));
    // At 100 the chance is that of 75 to 125: half.
    assert.equal(crafting().chance(being(tinker), 'Tinkering', bracer), 0.5);
    // Made, it is the jewel, with its own properties.
    const tools = s.give(tinker, TINKER_TOOLS);
    s.give(tinker, INGOT, 2);
    const made = withLuck(0, () => make(tinker, tools, 'Tinkering', 'resilient bracer'));
    assert.equal(made?.kind, 'resilient bracer');
    assert.deepEqual(
      [
        made?.hue,
        made?.data['cliloc'],
        made?.data['resists'],
        made?.data['skillBonuses'],
        made?.data['properties'],
      ],
      [
        0x488,
        1072933,
        { physical: 20 },
        { 'Resisting Spells': 15 },
        { hitsBonus: 5, regenHits: 2, defendChance: 10 },
      ],
    );
  });

  test('every such thing is listed to everyone, refused until learnt, and then made as itself', async () => {
    const { s, being, crafting, recipe, recipes, make, smithy } = await world();
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
    smithy(smith);
    const tongs = s.give(smith, TONGS);
    s.give(smith, INGOT, 40);
    s.give(smith, GEM, 2);
    const blade = recipe('Blacksmithy', 'true spellblade');
    assert.equal(crafting().knows(being(smith), blade), false);
    // Listed in the trade's window; its own window says it is not learnt (1073620).
    s.scripts.use(smith, tongs);
    const press = (button: number): void => {
      const [serial, open] = [...smith.gumps.entries()].at(-1)!;
      s.answer(smith, serial, open.typeId, button);
    };
    // The game's button numbers: a group is 1 + index * 7, a thing's own window 3 + index * 7.
    const all = crafting().recipes('Blacksmithy');
    press(1 + [...new Set(all.map((one) => one.group))].indexOf('Bladed') * 7);
    press(3 + all.filter((one) => one.group === 'Bladed').indexOf(blade) * 7);
    const layout = (s.packets(smith, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
    assert.match(layout, /resizepic 0 0 5054 530 417/, "the thing's own window");
    assert.match(layout, / 1073620 /, 'You have not learned this recipe.');
    // Refused.
    assert.equal(make(smith, tongs, 'Blacksmithy', 'true spellblade'), undefined);
    assert.ok(s.clilocs(smith).includes(1072847));
    // Learnt, it is made as the true spellblade, with its properties.
    recipes().set(being(smith), 300, true);
    // (A throw that makes it, and not an exceptional one: a grandmaster's chance of that is five in a hundred.)
    const made = withLuck(0.4, () => make(smith, tongs, 'Blacksmithy', 'true spellblade'));
    assert.equal(made?.kind, 'true spellblade');
    assert.deepEqual(
      [made?.graphic, made?.data['cliloc'], made?.data['properties'], made?.data['artifact']],
      [0x2d20, 1073513, { spellChanneling: 1, castSpeed: -1 }, true],
    );
    assert.ok(made?.arms?.weapon, 'a weapon, as an elven spellblade is');
  });

  test('a tailor makes the quiver of fire and an alchemist the potion of invisibility, each as itself', async () => {
    const { s, being, recipes, make } = await world();
    const tailor = s.person(1, 'Tam', 30, 30, { [TAILORING]: 120, [ALCHEMY]: 120 });
    recipes().set(being(tailor), 'all', true);
    const kit = s.give(tailor, SEWING_KIT);
    s.give(tailor, LEATHER, 28);
    const quiver = withLuck(0.99, () => make(tailor, kit, 'Tailoring', 'quiver of fire'));
    assert.deepEqual(
      [quiver?.kind, quiver?.hue, quiver?.data['quiver'], quiver?.data['cliloc']],
      ['quiver of fire', 0x4e7, 'quiver of fire', 1073109],
    );
    const mortar = s.give(tailor, MORTAR);
    s.give(tailor, BOTTLE, 1);
    s.give(tailor, BLOODMOSS, 4);
    const potion = withLuck(0.5, () => make(tailor, mortar, 'Alchemy', 'invisibility potion'));
    assert.deepEqual([potion?.kind, potion?.hue], ['invisibility potion', 0x48d]);
  });

  test('staff make them all; a bone machete learnt from Jamal before is known still; the wisp wants its scroll before EJ', async () => {
    const { s, being, crafting, recipe, make, smithy } = await world();
    const gm = s.person(1, 'Gm', 30, 30, { [SMITHING]: 100 });
    gm.accessLevel = 1;
    smithy(gm);
    const tongs = s.give(gm, TONGS);
    s.give(gm, INGOT, 20);
    s.give(gm, GEM, 1);
    assert.equal(make(gm, tongs, 'Blacksmithy', 'true spellblade')?.kind, 'true spellblade');
    // A label saved as the quest saved it is the recipe of scroll 336.
    const old = s.person(2, 'Old', 40, 40, { [SMITHING]: 60 });
    being(old).save('recipes', ['bone machete']);
    assert.equal(crafting().knows(being(old), recipe('Blacksmithy', 'bone machete')), true);
    assert.equal(crafting().knows(being(old), recipe('Blacksmithy', 'true spellblade')), false);
    // Before Endless Journey (Publish 103) the hovering wisp wants its scroll; from it, none.
    assert.equal(crafting().knows(being(old), recipe('Alchemy', 'hovering wisp')), false);
  });

  test('the hovering wisp wants its scroll through Time of Legends, and none from Endless Journey', async () => {
    for (const [era, known] of [
      ['tol', false],
      ['ej', true],
    ] as const) {
      const { s, being, crafting, recipe } = await world(era);
      const alchemist = s.person(1, 'Al', 30, 30);
      assert.equal(
        crafting().knows(being(alchemist), recipe('Alchemy', 'hovering wisp')),
        known,
        era,
      );
    }
  });

  test("Jamal's bone machete is learnt as the recipe of scroll 336, and told", async () => {
    const { s, being, recipes } = await world();
    const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 50 });
    assert.equal(recipes().set(being(smith), 336, true), 1);
    assert.deepEqual(being(smith).saved['recipes'], ['bone machete']);
    assert.equal(recipes().set(being(smith), 336, true), 0, 'once');
    assert.ok(s.events.some((e) => e.type === 'recipe.learned' && e.data['recipe'] === 336));
  });

  test('the satchels: a lesser recipe 32 times in 100, a greater once, the tinker one of four once', () => {
    const smith = SATCHEL_RECIPES['smiths craftsman satchel']!;
    const roll = (r: number, pick = 0) => satchelRecipe('smiths craftsman satchel', smith, r, pick);
    // Of 0 up to a hundredth, a greater (350 to 354); to a third, a lesser; past it, nothing.
    assert.equal(roll(0.005), 350);
    assert.equal(roll(0.01, 0.99), 354);
    assert.equal(roll(0.0101), 300);
    assert.equal(roll(0.33, 0.99), 336);
    assert.equal(roll(0.331), undefined);
    // The alchemist's hovering wisp is of the greater: once in a hundred.
    const alchemy = SATCHEL_RECIPES['alchemist craftsman satchel']!;
    assert.equal(satchelRecipe('alchemist craftsman satchel', alchemy, 0.005, 0), 454);
    assert.equal(satchelRecipe('alchemist craftsman satchel', alchemy, 0.2, 0.99), 402);
    // Of lesser alone (the alchemist's from Time of Legends on), a third.
    assert.equal(satchelRecipe('alchemist craftsman satchel', [400, 401, 402], 0.33, 0), 400);
    assert.equal(satchelRecipe('alchemist craftsman satchel', [400, 401, 402], 0.34, 0), undefined);
    // The tinker's: one of its four, once in a hundred, the scribe's compendium among them.
    const tinker = SATCHEL_RECIPES['tinkers craftsman satchel']!;
    assert.equal(satchelRecipe('tinkers craftsman satchel', tinker, 0.0099, 0.99), 453);
    assert.equal(satchelRecipe('tinkers craftsman satchel', tinker, 0.01, 0), undefined);
    // Counted over a million rolls: about 320,000 lesser and 10,000 greater.
    let lesser = 0;
    let greater = 0;
    for (let i = 0; i < 1_000_000; i++) {
      const id = roll(i / 1_000_000, 0.5);
      if (id === undefined) continue;
      if (id >= 350) greater++;
      else lesser++;
    }
    assert.deepEqual([lesser, greater], [320_000, 10_001]);
  });

  test("a satchel of one thing holds a scroll by chance; of two, none; a carpenter's an elven deed once in 200", async () => {
    const { s, being } = await world();
    const who = s.person(1, 'Ann', 30, 30);
    // Every roll a fifth: one thing (a talisman), then a lesser recipe.
    const one = withLuck(0.2, () => being(who).give('smiths craftsman satchel'));
    const held = one?.contents() ?? [];
    const scrolled = held.find((thing) => thing.kind === 'recipe scroll');
    assert.equal(held.length, 2);
    assert.equal(scrolled?.data['recipe'], 300 + Math.floor(0.2 * 37));
    // Every roll under 0.015: two things, so no scroll; a carpenter's has a deed besides.
    const two = withLuck(0.004, () => being(who).give('carpenters craftsman satchel'));
    const kinds = (two?.contents() ?? []).map((thing) => thing.kind);
    assert.ok(!kinds.includes('recipe scroll'));
    assert.ok(kinds.includes('warrior statue south deed'));
  });

  test('the arms, armour and jewels have their properties; the Runesabre is a Mage Weapon of -29', async () => {
    const { s, being } = await world();
    const who = s.person(1, 'Ann', 30, 30);
    const made = (key: string): Thing => {
      const thing = being(who).give(key);
      assert.ok(thing, key);
      return thing;
    };
    assert.equal(RECIPE_ARTIFACTS.length, 67);
    const sabre = made('runesabre');
    assert.deepEqual(
      [sabre.data['properties'], sabre.data['skillBonuses']],
      [{ mageWeapon: 29 }, { 'Resisting Spells': 5 }],
    );
    const blade = made('cold forged blade');
    assert.deepEqual([blade.hue, blade.data['damageKinds']], [1266, { cold: 100 }]);
    const coat = made('bramble coat');
    assert.equal(coat.data['elfOnly'], true);
    assert.deepEqual(coat.data['resists'], { physical: 5, fire: 5, cold: 5, poison: 5, energy: 5 });
    // Not counted an artifact where the game does not count it one; balanced.
    const bow = made('lightweight shortbow');
    assert.deepEqual([bow.data['artifact'], bow.data['properties']], [undefined, { balanced: 1 }]);
    const slayer = made('slayer longbow');
    assert.equal(typeof slayer.data['slayer'], 'string');
    assert.equal(made('butchers war cleaver').data['talismanSlayer'], 'bovine');
    const quiver = made('quiver of fire');
    assert.deepEqual([quiver.hue, quiver.data['quiver']], [0x4e7, 'quiver of fire']);
    const book = made('scrappers compendium');
    assert.deepEqual(book.data['properties'], {
      spellDamage: 25,
      lowerManaCost: 10,
      castSpeed: 1,
      castRecovery: 1,
    });
  });

  test('a potion of invisibility hides two seconds on, for thirty; harm while unseen ends the thirty', async () => {
    const { s, being, record } = await world();
    const who = s.person(1, 'Ann', 30, 30);
    const potion = being(who).give('invisibility potion');
    assert.ok(potion);
    assert.deepEqual([potion.hue, potion.data['cliloc']], [0x48d, 1072941]);
    s.scripts.use(who, record(potion));
    assert.equal(being(who).hidden, false);
    s.clock.advance(2100);
    assert.equal(being(who).hidden, true);
    const again = being(who).give('invisibility potion')!;
    s.scripts.use(who, record(again));
    assert.ok(s.clilocs(who).includes(1073185), 'already unseen');
    s.clock.advance(30_000);
    assert.equal(being(who).hidden, false);
    // A second drink; harm while unseen interrupts it.
    s.scripts.use(who, record(again));
    s.clock.advance(2100);
    assert.equal(being(who).hidden, true);
    s.combat.damage(who, 1);
    assert.ok(s.clilocs(who).includes(1073187), 'interrupted');
  });

  test('darkglow bites a tenth harder from afar; parasitic feeds a poisoner close by', async () => {
    const { s, being } = await world();
    const afflictions = s.world.services.get('afflictions') as unknown as {
      poison(who: Being, level: number, by: Being | undefined, sort?: string): boolean;
    };
    const far = s.person(1, 'Far', 30, 30);
    const victim = s.person(2, 'Vic', 33, 30);
    victim.hits = victim.hitsMax;
    assert.equal(afflictions.poison(being(victim), 2, being(far), 'darkglow'), true);
    s.clock.advance(3100);
    assert.ok(s.clilocs(far).includes(1072850), 'darkglow increases the harm');
    const near = s.person(3, 'Near', 40, 40);
    const fed = s.person(4, 'Fed', 41, 40);
    near.hits = 10;
    assert.equal(afflictions.poison(being(fed), 3, being(near), 'parasitic'), true);
    s.clock.advance(3100);
    assert.ok(near.hits > 10, 'healed by the bite');
    assert.ok(s.clilocs(near).includes(1060203));
    // The Poisoning skill puts darkglow on an infectious weapon with its sort.
    const poisoner = s.person(5, 'Pois', 50, 50, { [POISONING]: 100 });
    const spike = being(poisoner).give('true assassin spike')!;
    const potion = being(poisoner).give('darkglow potion')!;
    const poisoning = s.world.services.get('poisoning') as unknown as {
      apply(by: Being, potion: Thing, target: Thing): void;
    };
    withLuck(0, () => {
      poisoning.apply(being(poisoner), potion, spike);
      s.clock.advance(2100);
    });
    assert.deepEqual([spike.data['poison'], spike.data['poisonSort']], [2, 'darkglow']);
  });

  test('staff teach and take away through the API, online or not; the character read lists them', async () => {
    const { s, being } = await world();
    const who = s.person(1, 'Ann', 30, 30);
    const api = panel(s);
    const act = async (body: object): Promise<string> =>
      String(
        await api.actions['/api/characters/recipe']!.run({ serial: who.serial, ...body }, 'boss'),
      );
    assert.match(
      await act({ recipe: 502, learned: true }),
      /has learnt the recipe of the quiver of fire/,
    );
    assert.match(await act({ recipe: 502, learned: true }), /knows the recipe/);
    assert.ok(s.events.some((e) => e.type === 'recipe.learned' && e.data['by'] === 'boss'));
    await assert.rejects(act({ recipe: 9999, learned: true }), /Say which recipe/);
    await assert.rejects(act({ recipe: 502 }), /learned/);
    const read = async () =>
      (
        (await api.reads['/api/character']!(
          'boss' as never,
          new URLSearchParams({ serial: String(who.serial) }),
        )) as { recipes: { recipe: number; learned: boolean }[] }
      ).recipes;
    const listed = await read();
    assert.equal(listed.length, 95);
    assert.deepEqual(
      listed.filter((one) => one.learned).map((one) => one.recipe),
      [502],
    );
    assert.match(await act({ recipe: 'all', learned: true }), /has learnt 94 recipes/);
    assert.equal((await read()).filter((one) => one.learned).length, 95);
    assert.match(await act({ recipe: 'all', learned: false }), /has forgotten 95 recipes/);
    assert.equal(being(who).saved['recipes'], undefined);
    assert.ok(s.events.some((e) => e.type === 'recipe.forgotten'));
    // Out of the game: kept with the character.
    s.world.addCharacter({
      serial: 77,
      name: 'Offline',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    });
    await api.actions['/api/characters/recipe']!.run(
      { serial: 77, recipe: 336, learned: true },
      'boss',
    );
    assert.deepEqual(s.world.characters.get(77)?.props?.['recipes'], ['bone machete']);
  });

  test("refused before Mondain's Legacy, and the read says nothing of it", async () => {
    const { s } = await world('se');
    const who = s.person(1, 'Ann', 30, 30);
    const api = panel(s);
    await assert.rejects(
      Promise.resolve().then(() =>
        api.actions['/api/characters/recipe']!.run(
          { serial: who.serial, recipe: 300, learned: true },
          'boss',
        ),
      ),
      (error: { status?: number }) => error.status === 409,
    );
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as { recipes: unknown };
    assert.equal(read.recipes, null);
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
