import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import type {
  Being,
  Creature,
  Recipe,
  Thing,
  TooltipLine,
  Weapon,
} from '../src/scripting/index.ts';
import { lootPack } from '../src/scripting/loot.ts';
import { loadContent, type Content } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import { equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import swampDragon from '../scripts/game/creatures/mounts/swamp-dragon.ts';
import { lootArms } from '../scripts/game/items/_loot-arms.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * What the eras before Samurai Empire have of ServUO's that was missed while
 * building it: Age of Shadows' recipes (and what they make), Necromancy
 * scrolls in loot, magic loot made of each era's own arms, and the weapon
 * tooltip's skill line.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, CARPENTRY, TINKERING, INSCRIPTION, ARMS_LORE, TAILORING, FLETCHING] = [
  skill('Blacksmithy'),
  skill('Carpentry'),
  skill('Tinkering'),
  skill('Inscription'),
  skill('Arms Lore'),
  skill('Tailoring'),
  skill('Bowcraft and Fletching'),
];
const TONGS = 0x0fbb,
  SAW = 0x1034,
  TINKER_TOOLS = 0x1eb8,
  PEN = 0x0fbf,
  ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  INGOT = 0x1bf2,
  BOARD = 0x1bd7,
  BLANK = 0x0ef3;

/**
 * ServUO's arms, as their item scripts have them (game/items/catalogue), with
 * the content folder's recipes: read in Samurai Empire, the latest era built,
 * so that every earlier era's are there.
 */
const REAL: Content = await (async () => {
  const s = scene();
  s.world.content = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s.world.content;
})();

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

/** A world in an era, with the content folder's recipes and arms. */
async function world(era: EraKey) {
  const s = scene();
  s.scripts.builtin(swampDragon);
  s.world.content = {
    ...s.world.content,
    crafts: REAL.crafts,
    weapons: REAL.weapons,
    armor: REAL.armor,
    resists: REAL.resists,
  } satisfies Content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const labels = (trade: string): string[] => crafting.recipes(trade).map((one) => one.label);
  const packOf = (mobile: Mobile): Thing =>
    s.scripts.thing(s.world.items.equippedOn(mobile.serial, 21) as ItemRecord);
  const make = (mobile: Mobile, tool: ItemRecord, trade: string, label: string): void => {
    const found = crafting.recipes(trade).find((one) => one.label === label);
    assert.ok(found, `no recipe for ${label}`);
    // The dice held until it is made, two and a half seconds on: the roll for it falls then.
    withLuck(0.5, () => {
      crafting.make(being(mobile), s.scripts.thing(tool), trade, found);
      s.clock.advance(2600);
    });
  };
  return { s, crafting, being, labels, packOf, make };
}

describe("Age of Shadows' recipes", () => {
  test("ServUO's `if (Core.AOS)` recipes are made from Age of Shadows on, and never before", async () => {
    const aosOnly: [string, string][] = [
      ['Blacksmithy', 'bone harvester'],
      ['Blacksmithy', 'crescent blade'],
      ['Blacksmithy', 'scythe'],
      ['Blacksmithy', 'chaos shield'],
      ['Blacksmithy', 'order shield'],
      ['Blacksmithy', 'dragon barding deed'],
      ['BowFletching', 'composite bow'],
      ['BowFletching', 'repeating crossbow'],
      ['Carpentry', 'fishing pole'],
      ['Carpentry', 'player bulletin board east'],
      ['Carpentry', 'player bulletin board south'],
      ['Tailoring', 'flower garland'],
      ['Tailoring', 'fur cape'],
      ['Tailoring', 'gilded dress'],
      ['Tinkering', 'smithy hammer'],
      ['Inscription', 'bulk order book'],
    ];
    for (const era of ['t2a', 'lbr', 'aos', 'se'] as const) {
      const { labels } = await world(era);
      const aos = era === 'aos' || era === 'se';
      for (const [trade, label] of aosOnly)
        assert.equal(labels(trade).includes(label), aos, `${era}: ${trade} ${label}`);
      // A tinker makes the smith's hammer before Age of Shadows, and the smithy hammer (the weapon) from it on; a sledge hammer either way.
      assert.equal(labels('Tinkering').includes('smith hammer'), !aos, `${era}: smith hammer`);
      assert.equal(labels('Tinkering').includes('sledge hammer'), true, `${era}: sledge hammer`);
      // What was always made still is.
      assert.ok(labels('Blacksmithy').includes('broadsword'), era);
    }
  });

  test("what they make is what ServUO's makes: a bone harvester, a bulletin board, a bulk order book, a dragon barding deed", async () => {
    const { s, make, packOf } = await world('aos');
    s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
    const maker = s.person(1, 'Maker', 30, 30, {
      [SMITHING]: 120,
      [CARPENTRY]: 120,
      [TINKERING]: 100,
      [INSCRIPTION]: 120,
      [TAILORING]: 100,
      [FLETCHING]: 100,
    });
    const pack = packOf(maker);
    const has = (test: (thing: Thing) => boolean): Thing | undefined => pack.contents().find(test);
    s.give(maker, INGOT, 1000);
    s.give(maker, BOARD, 100);
    s.give(maker, BLANK, 20);
    make(maker, s.give(maker, TONGS), 'Blacksmithy', 'bone harvester');
    assert.ok(has((thing) => thing.graphic === 0x26bb && thing.arms?.weapon !== undefined));
    make(maker, s.give(maker, TONGS), 'Blacksmithy', 'dragon barding deed');
    assert.ok(has((thing) => thing.kind === 'dragon barding deed'));
    make(maker, s.give(maker, SAW), 'Carpentry', 'player bulletin board east');
    const board = has((thing) => thing.kind === 'player bulletin board east');
    assert.ok(board);
    // ServUO's board has no quality: never "exceptional".
    assert.equal(board.data['quality'], undefined);
    make(maker, s.give(maker, PEN), 'Inscription', 'bulk order book');
    assert.ok(has((thing) => thing.kind === 'bulk order book'));
    make(maker, s.give(maker, TINKER_TOOLS), 'Tinkering', 'smithy hammer');
    const smithy = has((thing) => thing.graphic === 0x13e3);
    assert.equal(smithy?.data['asWeapon'], true, 'the smithy hammer is the weapon');
    assert.deepEqual(s.scripts.errors, []);
  });
});

interface Barding {
  of(dragon: Being): { material?: string; exceptional: boolean; crafter?: string; hp: number };
}
interface Tooltips {
  item(thing: Thing): TooltipLine[];
  being(who: Being): TooltipLine[];
}

/** A world in Age of Shadows with a tamed swamp dragon and its owner, and a deed to armour it. */
async function stable() {
  const { s, being, packOf } = await world('aos');
  const owner = s.person(1, 'Owner', 30, 30, { [ARMS_LORE]: 100 });
  const made = s.scripts.engine.makeCreature('swampdragon', { map: 0, x: 31, y: 30, z: 0 }, 0);
  const dragon = made && s.world.mobiles.get(made.serial);
  assert.ok(dragon?.npc);
  s.pets().adopt(being(dragon) as Creature, being(owner));
  s.clock.advance(250);
  const deed = (fill: Record<string, unknown> = {}): ItemRecord => {
    const made = being(owner).give('dragon barding deed');
    assert.ok(made);
    for (const [key, value] of Object.entries(fill)) made.set(key, value);
    return s.world.items.get(made.serial)!;
  };
  const barding = s.world.services.get('dragon-barding') as unknown as Barding;
  const tooltips = s.world.services.get('tooltips') as unknown as Tooltips;
  const lines = (mobile: Mobile): [number, string | undefined][] =>
    tooltips.being(being(mobile)).map((line) => [line.cliloc, line.args]);
  const place = (by: Mobile, item: ItemRecord, on: Mobile): number | undefined => {
    s.scripts.use(by, item);
    s.pick(by, on);
    return s.clilocs(by).at(-1);
  };
  const theDragon = (): Mobile =>
    [...s.world.mobiles.values()].find((one) => one.npc && one.name === 'a swamp dragon')!;
  return { s, being, packOf, owner, dragon, deed, barding, lines, place, theDragon };
}

describe('dragon barding, from Age of Shadows on', () => {
  test("a deed armours its owner's tamed swamp dragon: drawn armoured in the metal's colour, more resistant, with armour points", async () => {
    const { s, being, owner, dragon, deed, barding, lines, place } = await stable();
    const exceptional = deed({ material: 'shadow iron', quality: 'exceptional', maker: 'Smith' });
    assert.equal(place(owner, exceptional, dragon), 1053027); // You place the barding on your swamp dragon...
    assert.equal(s.world.items.get(exceptional.serial), undefined, 'the deed is used up');
    assert.deepEqual([dragon.body, dragon.hue], [0x31f, 0x966]);
    // Five times the metal's armour resistance of each kind (at least 5, 3, 2, 3, 2), one more each for exceptional:
    // shadow iron's before Publish 81, 2, 1 and 5 energy (7 from High Seas on).
    assert.deepEqual(being(dragon).resistMod('barding'), {
      physical: 30,
      fire: 20,
      cold: 15,
      poison: 20,
      energy: 30,
    });
    assert.deepEqual(barding.of(being(dragon)), {
      material: 'shadow iron',
      exceptional: true,
      crafter: 'Smith',
      hp: 17000,
    });
    assert.deepEqual(lines(dragon).slice(-2), [
      [1060853, 'Smith'], // armor exceptionally crafted by ~1_val~
      [1115719, '17000'], // armor points: ~1_val~
    ]);
    // Not twice.
    assert.equal(place(owner, deed(), dragon), 1053025); // That is not an unarmored swamp dragon.
  });

  test('only on a tamed swamp dragon of their own, from the pack', async () => {
    const { s, owner, dragon, deed, place } = await stable();
    const stranger = s.person(2, 'Stranger', 31, 31);
    const theirs = s.scripts.being(stranger).give('dragon barding deed')!;
    assert.equal(place(stranger, s.world.items.get(theirs.serial)!, dragon), 1053026); // ...a tamed swamp dragon that you own.
    const horse = s.npcs.spawn('horse', { map: 0, x: 29, y: 30, z: 0 }, 0)!;
    assert.equal(place(owner, deed(), horse), 1053025);
    assert.deepEqual([dragon.body, dragon.hue], [0x31a, 0x851]);
  });

  test('ridden, it takes a tenth of what a creature does its rider (a fifth exceptional), until it is worn through', async () => {
    const { s, being, owner, dragon, deed, barding, lines, place, theDragon } = await stable();
    place(owner, deed(), dragon);
    const monster = s.npcs.spawn('horse', { map: 0, x: 29, y: 30, z: 0 }, 0)!;
    const other = s.person(3, 'Other', 29, 31);
    assert.ok(s.scripts.usedBeing(owner, dragon), 'got on');
    const mount = s.world.items.equippedOn(owner.serial, 25);
    assert.equal(mount?.itemId, 0x3ebe);
    const engine = s.scripts.engine;
    // Any harm, a blow or a spell alike.
    assert.equal(engine.adjusted('harm', being(owner), being(monster), 100), 90);
    assert.equal(engine.adjusted('harm', being(owner), being(monster), 50), 45);
    // A player's harm is all the rider's.
    assert.equal(engine.adjusted('harm', being(owner), being(other), 100), 100);
    // Got down, it is armoured still, the points it took off.
    assert.ok(s.scripts.usedBeing(owner, owner), 'got down');
    s.clock.advance(250);
    const back = theDragon();
    assert.deepEqual([back.body, back.hue], [0x31f, 0]);
    assert.equal(barding.of(being(back)).hp, 10000 - 10 - 5);
    assert.deepEqual(lines(back).at(-1), [1115719, '9985']);
    assert.equal(being(back).resistMod('barding')?.physical, 25);

    // Worn through: gone, and the dragon bare.
    assert.ok(s.scripts.usedBeing(owner, back));
    assert.equal(engine.adjusted('harm', being(owner), being(monster), 100_000), 90_000);
    assert.equal(s.clilocs(owner).at(-1), 1053031); // Your dragon's barding has been destroyed!
    assert.equal(s.world.items.equippedOn(owner.serial, 25)?.itemId, 0x3ebd);
    assert.equal(engine.adjusted('harm', being(owner), being(monster), 100), 100);
    assert.ok(s.scripts.usedBeing(owner, owner));
    s.clock.advance(250);
    const bare = theDragon();
    assert.deepEqual([bare.body, bare.hue], [0x31a, 0x851]);
    assert.equal(being(bare).resistMod('barding'), undefined);
  });

  test("it takes its share of any harm, however it comes: a blow, harm with nobody behind it (a trap), poison; never of a player's", async () => {
    const { s, being, owner, dragon, deed, place } = await stable();
    place(owner, deed(), dragon);
    const monster = s.npcs.spawn('horse', { map: 0, x: 29, y: 30, z: 0 }, 0)!;
    const other = s.person(3, 'Other', 29, 31);
    assert.ok(s.scripts.usedBeing(owner, dragon), 'got on');
    const id = s.scripts.thing(s.world.items.equippedOn(owner.serial, 25)!).data['mount'] as number;
    // What the ridden dragon's barding has left, as it is kept by its number as a pet.
    const points = (): number | undefined =>
      (
        s.world.scriptData.get('dragon-barding')?.get('barding') as
          Record<string, { hp: number }> | undefined
      )?.[id]?.hp;
    owner.hitsMax = 1000;
    owner.hits = 1000;
    // What a creature does, through the one way harm is done.
    being(owner).damage(100, being(monster));
    assert.deepEqual([owner.hits, points()], [910, 9990]);
    // A trap's, a field's with nobody behind it: ServUO's from is null, and the mount is told all the same.
    being(owner).damage(100);
    assert.deepEqual([owner.hits, points()], [820, 9980]);
    // A player's, all the rider's.
    being(owner).damage(100, being(other));
    assert.deepEqual([owner.hits, points()], [720, 9980]);
    // Poison with nobody behind it: each bite shares as any harm does.
    assert.equal(being(owner).poison(4), true);
    const [hits, hp] = [owner.hits, points()];
    s.clock.advance(3100);
    const [lost, taken] = [hits - owner.hits, (hp ?? 0) - (points() ?? 0)];
    assert.ok(lost > 0 && taken > 0, 'the barding took some of the bite');
    assert.equal(taken, Math.trunc(((lost + taken) * 10) / 100));
  });

  test('its owner cuts it off with a blade; Arms Lore tells how worn it is; it is kept across a restart', async () => {
    const { s, being, owner, dragon, deed, barding, place } = await stable();
    place(owner, deed(), dragon);
    withLuck(0, () => {
      s.skills.use(owner, ARMS_LORE);
      s.pick(owner, dragon);
    });
    assert.equal(s.clilocs(owner).at(-1), 1053017); // as good as new
    // Kept by its number as a pet: the scripts read again, it is armoured still.
    await s.scripts.load(null);
    s.clock.advance(250);
    assert.equal(barding.of(being(dragon))?.hp, 10000);
    const stranger = s.person(2, 'Stranger', 31, 31);
    const strangers = s.give(stranger, 0x0f52);
    s.scripts.use(stranger, strangers);
    s.pick(stranger, dragon);
    assert.equal(s.clilocs(stranger).at(-1), 1053022); // You cannot remove barding from a swamp dragon you do not own.
    const dagger = s.give(owner, 0x0f52);
    s.scripts.use(owner, dagger);
    s.pick(owner, dragon);
    assert.deepEqual([dragon.body, dragon.hue], [0x31a, 0x851]);
    assert.equal(barding.of(being(dragon)), undefined);
  });

  test('before Age of Shadows there is no such deed', async () => {
    const { s } = await world('lbr');
    assert.equal(s.scripts.engine.named('dragon barding deed')?.kind, undefined);
  });
});

describe("Necromancy scrolls in loot, from Age of Shadows on, as ServUO's RandomScroll draws them", () => {
  const NECRO = 0x2260;
  const lines = (pack: 'low scrolls' | 'medium scrolls' | 'high scrolls') => {
    const [before, from] = lootPack(pack);
    assert.ok(before && from);
    assert.deepEqual([before.until, from.since], ['aos', 'aos']);
    const items = from.item as readonly (string | number)[];
    const necro = items.filter((one) => typeof one === 'number');
    return { before: before.item as readonly (string | number)[], items, necro };
  };

  test("before Age of Shadows only a mage's; from it, a necromancer's one time in five", () => {
    for (const pack of ['low scrolls', 'medium scrolls', 'high scrolls'] as const) {
      const { before, items, necro } = lines(pack);
      assert.ok(before.every((one) => typeof one === 'string' && one.endsWith(' scroll')));
      assert.equal(necro.length * 5, items.length, pack);
      // Each mage's scroll as likely as the others, and the same for the necromancer's.
      const counts = new Map<string | number, number>();
      for (const one of items) counts.set(one, (counts.get(one) ?? 0) + 1);
      const mage = [...counts].filter(([one]) => typeof one === 'string').map(([, n]) => n);
      const dark = [...counts].filter(([one]) => typeof one === 'number').map(([, n]) => n);
      assert.equal(new Set(mage).size, 1);
      assert.equal(new Set(dark).size, 1);
      assert.equal(mage.length, before.length);
    }
  });

  test('which: the first six, the next eight, and Wither alone; never Wraith Form or Exorcism', () => {
    const which = (pack: 'low scrolls' | 'medium scrolls' | 'high scrolls'): number[] =>
      [...new Set(lines(pack).necro as number[])].map((graphic) => graphic - NECRO);
    assert.deepEqual(which('low scrolls'), [0, 1, 2, 3, 4, 5]);
    assert.deepEqual(which('medium scrolls'), [6, 7, 8, 9, 10, 11, 12, 13]);
    assert.deepEqual(which('high scrolls'), [14]);
    // A pack of a creature's worth holds no scrolls of its own: a creature adds the scroll packs itself.
    for (const pack of [
      'poor',
      'meager',
      'average',
      'rich',
      'filthy rich',
      'ultra rich',
      'super boss',
    ] as const)
      assert.equal(
        lootPack(pack).some(
          (line) =>
            Array.isArray(line.item) && line.item.some((one) => String(one).endsWith(' scroll')),
        ),
        false,
        pack,
      );
  });

  test('a body from Age of Shadows on may hold one, a necromancer may read it', async () => {
    const { s } = await world('aos');
    // The dice at the last: the last of the necromancer's low ones, Horrific Beast.
    const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
    const graphic = withLuck(0.9999, () => {
      const line = lootPack('low scrolls')[1]!;
      const items = line.item as readonly (string | number)[];
      return items[Math.floor(Math.random() * items.length)];
    });
    assert.equal(graphic, NECRO + 5);
    assert.ok(s.scripts.thing(box).add(graphic as number, 1));
  });
});

/** ServUO's lists, as a fake engine sees them: every graphic the content knows. */
const listsFor = (era: EraKey, map = 0, tokuno = true) => {
  const order = ['t2a', 'uor', 'td', 'lbr', 'aos', 'se'];
  const weapons: number[] = [];
  const ranged: number[] = [];
  for (const [graphic, weapon] of REAL.weapons) (weapon.ranged ? ranged : weapons).push(graphic);
  const shields = [...REAL.armor.keys()].filter(
    (graphic) => graphic >= 0x1b72 && graphic <= 0x1bc4,
  );
  const armour = [...REAL.armor.keys()].filter((graphic) => !shields.includes(graphic));
  const engine = {
    era: { atLeast: (other: EraKey) => order.indexOf(era) >= order.indexOf(other) },
    armsGraphics: () => ({ weapons, ranged, armour, shields }),
  };
  return lootArms(engine as never, map, tokuno);
};

describe("magic loot is made of ServUO's lists for the era", () => {
  test('before Age of Shadows the first lists; from it, what it added; Tokuno adds Samurai Empire’s; never a later expansion’s', () => {
    const pre = listsFor('lbr');
    const aos = listsFor('aos');
    const se = listsFor('se');
    const tokuno = listsFor('se', 4);
    const chest = listsFor('se', 4, false);
    const sizes = (lists: ReturnType<typeof listsFor>) => [
      lists.weapon.length,
      lists.ranged.length,
      lists.armour.length,
      lists.hat.length,
      lists.shield.length,
      lists.jewel.length,
    ];
    // ServUO's ten Age of Shadows weapons, its smithy hammer and sledge hammer among them: 46, as its list has.
    assert.deepEqual(sizes(pre), [36, 3, 41, 14, 7, 4]);
    assert.deepEqual(sizes(aos), [46, 5, 41, 17, 9, 4]);
    assert.deepEqual(sizes(se), sizes(aos));
    assert.deepEqual(sizes(tokuno), [57, 6, 69, 19, 9, 4]);
    assert.deepEqual(sizes(chest), sizes(aos));
    assert.ok(aos.weapon.includes(0x26bb) && !pre.weapon.includes(0x26bb), 'a bone harvester');
    assert.ok(aos.shield.includes(0x1bc3) && !pre.shield.includes(0x1bc3), 'a chaos shield');
    assert.ok(tokuno.weapon.includes(0x27a2) && !se.weapon.includes(0x27a2), 'a no-dachi');
    // The content has many more (gargish, elven): none of them is loot.
    assert.ok(REAL.weapons.size > 100);
    for (const graphic of tokuno.weapon) assert.ok(graphic < 0x2800, graphic.toString(16));
  });

  test('from Age of Shadows on armour may be a hat, with a hat’s properties; before it a plain one', async () => {
    const { s } = await world('aos');
    const magic = s.world.services.get('magic-items') as unknown as {
      make(into: Thing, magic: object): Thing | undefined;
    };
    const box = s.scripts.thing(
      s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 }),
    );
    const armourOnly = { weapon: 0, ranged: 0, armour: 1, shield: 0, jewel: 0 };
    // The last of armour and hats together: the deer mask.
    const hat = withLuck(0.9999, () =>
      magic.make(box, { properties: 5, intensity: [0, 100], kinds: armourOnly }),
    );
    assert.equal(hat?.graphic, 0x1547);
    const keys = Object.keys((hat?.data['properties'] as object | undefined) ?? {});
    for (const key of keys)
      assert.ok(
        !['durabilityBonus', 'selfRepair', 'lowerRequirements', 'mageArmour'].includes(key),
      );
    assert.ok(
      keys.length + Object.keys((hat?.data['resists'] as object | undefined) ?? {}).length > 0,
    );

    const pre = await world('lbr');
    const old = pre.s.world.services.get('magic-items') as unknown as {
      make(into: Thing, magic: object): Thing | undefined;
      treasure(into: Thing): Thing | undefined;
    };
    const chest = pre.s.scripts.thing(
      pre.s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 }),
    );
    const plain = withLuck(0.9999, () =>
      old.make(chest, { properties: 1, intensity: [100, 100], kinds: armourOnly }),
    );
    // The last of the first lists' armour and hats: the tribal mask, with no magic.
    assert.equal(plain?.graphic, 0x154b);
    assert.equal(plain?.data['oldMagic'], undefined);
    // A "jewel" before Age of Shadows is any of the arms, magic as they are: here the first, an axe.
    const jewelOnly = { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 };
    const arms = withLuck(0, () =>
      old.make(chest, { properties: 1, intensity: [100, 100], kinds: jewelOnly }),
    );
    assert.equal(arms?.graphic, 0x0f49);
    assert.deepEqual(arms?.data['oldMagic'], { accuracy: 5, damage: 5, durability: 5 });
    // A treasure chest's arms are any of them alike (the hats after the weapons, bows and armour): a hat stays plain.
    const chestHat = withLuck(0.86, () => old.treasure(chest));
    assert.ok(listsFor('lbr').hat.includes(chestHat?.graphic ?? 0), chestHat?.graphic.toString(16));
    assert.equal(chestHat?.data['oldMagic'], undefined);
  });
});

describe('the skill a weapon is used with, in its tooltip', () => {
  test('Age of Shadows leaves it out for a weapon that fights with the best skill; Samurai Empire says it always', async () => {
    for (const [era, said] of [
      ['aos', false],
      ['se', true],
    ] as const) {
      const { s } = await world(era);
      const tooltips = s.world.services.get('tooltips') as unknown as Tooltips;
      const katana = (properties: Record<string, number>): number[] => {
        const item = s.world.items.create(0x13ff, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
        s.world.items.setData(item, { props: { properties } });
        return tooltips.item(s.scripts.thing(item)).map((line) => line.cliloc);
      };
      assert.equal(katana({ useBestSkill: 1 }).includes(1061172), said, era);
      assert.ok(katana({ hitChance: 5 }).includes(1061172), era);
    }
  });
});

describe("the smith's hammer and the sledge hammer: tools always, and from Age of Shadows on the smithy hammer and sledge hammer a tinker makes are weapons too", () => {
  const [SMITH_HAMMER, SLEDGE] = [0x13e3, 0x0fb5];
  const [MACING, TACTICS, ANATOMY] = [skill('Mace Fighting'), skill('Tactics'), skill('Anatomy')];

  test("the content has them as ServUO's SmithyHammer and SledgeHammerWeapon, weapons only from Age of Shadows; no other weapon changes", () => {
    const later = [...REAL.weapons]
      .filter(([, weapon]) => weapon.since !== undefined)
      .map(([graphic, weapon]) => [graphic, weapon.since])
      .sort((a, b) => (a[0] as number) - (b[0] as number));
    assert.deepEqual(later, [
      [SLEDGE, 'aos'],
      [SMITH_HAMMER, 'aos'],
    ]);
    const smithy = REAL.weapons.get(SMITH_HAMMER)!;
    assert.deepEqual(
      [smithy.skill, smithy.damage, smithy.speed, smithy.strength, smithy.action],
      [MACING, [13, 17], 40, 5, 11],
    );
    assert.deepEqual(smithy.aos, {
      damage: [13, 17],
      speed: 40,
      strength: 5,
      abilities: ['CrushingBlow', 'ParalyzingBlow'],
      // And from Mondain's Legacy on, its swing in seconds.
      ml: { damage: [13, 17], seconds: 3.25, strength: 5 },
    });
    const sledge = REAL.weapons.get(SLEDGE)!;
    assert.deepEqual([sledge.damage, sledge.speed, sledge.strength], [[13, 17], 40, 40]);
    // The smith's hammer's other look is the tool's alone, as ServUO's SmithyHammer has one graphic; a later expansion's hoe does not take the pickaxe over.
    assert.equal(REAL.weapons.get(0x13e4), undefined);
    assert.equal(REAL.weapons.get(0x0e86)?.since, undefined);
  });

  test('before Age of Shadows a tool held is bare hands; from it on a weapon, with its numbers and the strength it needs', async () => {
    for (const era of ['lbr', 'aos', 'se'] as const) {
      const { s, being } = await world(era);
      const aos = era !== 'lbr';
      // A smith's hammer as bought is a tool in every era: bare hands, held.
      const buyer = s.person(4, 'Buyer', 33, 30);
      s.world.items.create(SMITH_HAMMER, { kind: 'equipped', parent: buyer.serial, layer: 1 });
      assert.equal(being(buyer).weapon.skill, 'Wrestling', `${era}: the tool`);
      // The smithy hammer, made or found as the weapon.
      const smith = s.person(1, 'Smith', 30, 30);
      const hammer = s.world.items.create(SMITH_HAMMER, {
        kind: 'equipped',
        parent: smith.serial,
        layer: 1,
      });
      s.scripts.thing(hammer).set('asWeapon', true);
      const held = being(smith).weapon;
      assert.equal(held.skill, aos ? 'Mace Fighting' : 'Wrestling', era);
      if (aos) assert.deepEqual([held.aos?.damage, held.aos?.speed], [[13, 17], 40]);
      assert.equal(s.scripts.thing(hammer).arms?.weapon !== undefined, aos, era);
      const arms = s.scripts.engine.armsGraphics().weapons;
      assert.equal(arms.includes(SLEDGE) && arms.includes(SMITH_HAMMER), aos, era);
      // A sledge hammer wants forty strength as a weapon; as a tool, none.
      const weak = s.person(2, 'Weak', 31, 30);
      weak.str = 10;
      const sledge = s.give(weak, SLEDGE);
      s.scripts.thing(sledge).set('asWeapon', true);
      assert.equal(lift(s.world, weak, sledge.serial, 1), undefined);
      equip(s.world, weak, sledge.serial, 1, weak.serial);
      assert.equal(sledge.place.kind, aos ? 'container' : 'equipped', era);
      if (aos) assert.equal(s.clilocs(weak).at(-1), 500213); // You are not strong enough to equip that.
      // Another trade's tool is no smith's hammer for being a tool too: a saw held is bare hands.
      const carpenter = s.person(3, 'Carpenter', 32, 30);
      s.world.items.create(SAW, { kind: 'equipped', parent: carpenter.serial, layer: 1 });
      assert.equal(being(carpenter).weapon.skill, 'Wrestling', era);
    }
  });

  test('from Age of Shadows on it swings and lands as a mace: its damage, its speed', async () => {
    const { s, being } = await world('aos');
    const rules = s.world.services.get('combat-rules') as unknown as {
      blow(attacker: Being, target: Being, weapon: Weapon): number;
      swingMs(who: Being, weapon: Weapon): number;
    };
    const a = s.person(1, 'A', 30, 30, { [MACING]: 100, [TACTICS]: 100, [ANATOMY]: 100 });
    const b = s.person(2, 'B', 31, 30);
    a.str = 100;
    a.stam = 100;
    const sledge = s.world.items.create(SLEDGE, { kind: 'equipped', parent: a.serial, layer: 1 });
    s.scripts.thing(sledge).set('asWeapon', true);
    // (100 + 100) x 40 = 8000; 40000 / 8000 is 5, and half of that.
    assert.equal(rules.swingMs(being(a), being(a).weapon), 2500);
    // The least of 13 to 17, and 35 + 55 + 68.75 per cent of it on top: 13 + 20.
    assert.equal(
      withLuck(0, () => rules.blow(being(a), being(b), being(a).weapon)),
      33,
    );
  });

  test("it is still the smith's tool, held: its list opens and it makes, in every era", async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, crafting, being, packOf } = await world(era);
      s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
      s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
      const smith = s.person(1, 'Smith', 30, 30, { [SMITHING]: 100 });
      s.give(smith, INGOT, 100);
      const hammer = s.world.items.create(SMITH_HAMMER, {
        kind: 'equipped',
        parent: smith.serial,
        layer: 1,
      });
      s.scripts.use(smith, hammer);
      const words = (s.packets(smith, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
      // The game's crafting window, with its SMELT ITEM button (1044259).
      assert.match(words, / 1044259 /, era);
      const dagger = crafting.recipes('Blacksmithy').find((one) => one.label === 'dagger')!;
      withLuck(0.1, () =>
        crafting.make(being(smith), s.scripts.thing(hammer), 'Blacksmithy', dagger),
      );
      s.clock.advance(2600);
      assert.ok(
        packOf(smith)
          .contents()
          .some((thing) => thing.graphic === 0x0f52),
        `${era}: a dagger made`,
      );
      assert.equal(typeof s.scripts.thing(hammer).data['uses'], 'number', `${era}: worn by it`);
    }
  });

  test("from Age of Shadows on magic loot may be one, with a weapon's properties", async () => {
    const { s } = await world('aos');
    const magic = s.world.services.get('magic-items') as unknown as {
      make(into: Thing, magic: object): Thing | undefined;
    };
    const box = s.scripts.thing(
      s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 10, y: 10, z: 0 }),
    );
    const weaponOnly = { weapon: 1, ranged: 0, armour: 0, shield: 0, jewel: 0 };
    // The last of the weapons: the sledge hammer.
    const made = withLuck(0.9999, () =>
      magic.make(box, { properties: 5, intensity: [0, 100], kinds: weaponOnly }),
    );
    assert.equal(made?.graphic, SLEDGE);
    assert.equal(made?.data['asWeapon'], true, 'the weapon, not the tool');
    assert.ok(made?.arms?.weapon);
    // Some of a weapon's magic: here, with the dice at the last, its last ways (a slayer, elemental damage) among them.
    assert.ok(
      ['properties', 'slayer', 'damageKinds', 'skillBonuses'].some(
        (key) => made?.data[key] !== undefined,
      ),
      JSON.stringify(made?.data),
    );
  });
});
