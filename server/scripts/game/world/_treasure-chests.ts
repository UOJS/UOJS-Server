import { client, type Engine, type Thing } from '@uojs/server/scripting';
import { oldProtectionBonus } from '../items/_old-magic.ts';
import type { LootRevamp } from '../items/loot-revamp.ts';

/**
 * The treasure chests of the dungeons and the camps, by level: what each
 * looks like, the Lockpicking it asks, the harm of its magic trap, and what
 * it is filled with. The dungeons' are kept at their spawn points
 * (game/world/treasure-chests.ts); a camp has a first-level one and a
 * third-level one (game/world/camps.ts).
 *
 * Each is locked: its lock tried from the Lockpicking it asks, and given way
 * to from between one and ten points under it (so a picker of that skill
 * always opens it), and trapped by magic with a harm of its level times one
 * to twenty-five. Filled:
 *
 * - First level: 30 to 100 gold, ten crossbow bolts, a piece of clothing, a
 *   weapon, a piece of armour or a shield, a jewel and one to three gems.
 * - The first level's lesser sort (`treasurelevel1h`): 10 to 40 gold, five
 *   bolts, shoes or sandals, and a bottle of ale or liquor or a jug of cider.
 * - Second level: 70 to 100 gold, ten arrows, a potion, maybe a reagent or
 *   two; half the time up to eight scrolls of the first five circles, and
 *   half the time up to six gems.
 * - Third level: 180 to 240 gold, ten arrows; up to two piles of reagents
 *   and two potions; two times in three up to twelve scrolls of the first six
 *   circles, and as likely up to nine gems; up to two wands; up to two pieces
 *   of arms or armour; and maybe a piece of clothing and a jewel.
 * - Fourth level: 200 to 400 gold, one to four blank scrolls; up to three
 *   piles of six to seventeen reagents, and three potions; three times in
 *   four eight to sixteen scrolls of the first six circles, and as likely
 *   seven to thirteen gems; up to three wands and three pieces of arms or
 *   armour; and maybe a piece of clothing and a jewel.
 *
 * Before Age of Shadows a third level's arms and armour may have magic of
 * the first two levels, a fourth's of the first three; from it they are
 * plain, until High Seas' random item generator, from which the arms, armour,
 * jewels and the deeper levels' clothing each have properties out of a budget
 * as a treasure map's chest gives them. From High Seas too (Publish 81) a
 * chest may hold an armour refinement component, one time in twelve or so.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts).
 */

/** A level of treasure chest, as the spawn files name it. */
export type TreasureKind =
  'treasurelevel1' | 'treasurelevel1h' | 'treasurelevel2' | 'treasurelevel3' | 'treasurelevel4';

export interface TreasureLevel {
  /** Its level, one to four (the lesser first is of the first). */
  level: number;
  /** What it may look like: crates, chests, and at the second level a keg or a barrel. */
  graphics: readonly number[];
  /** The Lockpicking it asks to try its lock, and at which the lock always gives way. */
  required: number;
}

export const TREASURE_LEVELS: Readonly<Record<TreasureKind, TreasureLevel>> = {
  treasurelevel1: { level: 1, graphics: [0x0e3c, 0x0e3e, 0x09a9], required: 52 },
  treasurelevel1h: { level: 1, graphics: [0x0e3c, 0x0e3e, 0x09a9], required: 56 },
  treasurelevel2: {
    level: 2,
    graphics: [0x0e3c, 0x0e3e, 0x09a9, 0x0e42, 0x09ab, 0x0e40, 0x0e7f, 0x0e77],
    required: 72,
  },
  treasurelevel3: { level: 3, graphics: [0x09ab, 0x0e40, 0x0e42], required: 84 },
  treasurelevel4: { level: 4, graphics: [0x0e40, 0x0e42, 0x09ab], required: 92 },
};

export const isTreasureKind = (kind: string): kind is TreasureKind => kind in TREASURE_LEVELS;

/** Inclusive at both ends. */
const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const pick = <T>(from: readonly T[]): T => from[Math.floor(Math.random() * from.length)] as T;

const CLOTHING = [
  0x1517, 0x1efd, 0x1f7b, 0x1fa1, 0x1ffd, 0x1541, 0x153d, 0x153b, 0x1f03, 0x1f00, 0x1f01, 0x1515,
  0x1539, 0x152e, 0x1537, 0x1516, 0x170d, 0x170f, 0x170b, 0x1711, 0x1540, 0x1544, 0x171a, 0x1713,
  0x1714, 0x1715, 0x1717, 0x171b, 0x171c, 0x1718,
];
const JEWELS = [0x108a, 0x1086, 0x1085, 0x1088, 0x1089, 0x1087];
const GEMS = [
  'amber',
  'amethyst',
  'citrine',
  'diamond',
  'emerald',
  'ruby',
  'sapphire',
  'star sapphire',
  'tourmaline',
];
const REAGENTS = [
  'black pearl',
  'bloodmoss',
  'garlic',
  'ginseng',
  'mandrake root',
  'nightshade',
  "spiders' silk",
  'sulfurous ash',
];
const POTIONS = [
  'agility potion',
  'strength potion',
  'refresh potion',
  'lesser cure potion',
  'lesser heal potion',
  'lesser poison potion',
  'cure potion',
  'heal potion',
  'nightsight potion',
  'lesser explosion potion',
];
const WANDS = [
  'clumsy wand',
  'feeblemind wand',
  'weakness wand',
  'mana drain wand',
  'magic arrow wand',
  'harm wand',
  'fireball wand',
  'lightning wand',
  'heal wand',
  'greater heal wand',
];
const BOLT = 0x1bfb,
  ARROW = 0x0f3f,
  SHOES = 0x170f,
  SANDALS = 0x170d;
const DRINKS = ['bottle of ale', 'bottle of liquor', 'jug of cider'];

/** Something of a list of graphics, made in a chest. */
function addOne(chest: Thing, graphics: readonly number[]): Thing | undefined {
  const graphic = graphics[Math.floor(Math.random() * graphics.length)];
  if (graphic === undefined) return undefined;
  const before = new Set(chest.contents().map((thing) => thing.serial));
  chest.add(graphic, 1);
  return chest.contents().find((thing) => !before.has(thing.serial));
}

/** The budget of a chest's piece for the random item generator: most often 100 to 600, now and then up to 1300. */
function itemBudget(): number {
  const roll = Math.floor(Math.random() * 100);
  const [least, most] =
    roll <= 1
      ? [500, 1300]
      : roll < 5
        ? [400, 1100]
        : roll < 25
          ? [350, 900]
          : roll < 50
            ? [250, 800]
            : [100, 600];
  return between(least, most);
}

/** Arms, armour, a jewel or clothing made in a chest, given properties from High Seas by the random item generator. */
function addLoot(engine: Engine, chest: Thing, graphics: readonly number[]): Thing | undefined {
  const made = addOne(chest, graphics);
  const revamp = engine.service<LootRevamp>('loot-revamp');
  if (made && revamp?.sortOf(made)) revamp.generate(made, { budget: itemBudget(), exact: true });
  return made;
}

/** Before Age of Shadows, a piece of arms or armour given magic of up to a level (each of its sorts from none to it). */
function oldMagic(engine: Engine, made: Thing, most: number): void {
  const magic: Record<string, number> = made.arms?.weapon
    ? { damage: between(0, most), accuracy: between(0, most), durability: between(0, most) }
    : { protection: between(0, most), durability: between(0, most) };
  const kept = Object.fromEntries(Object.entries(magic).filter(([, level]) => level > 0));
  if (Object.keys(kept).length === 0) return;
  made.set('oldMagic', kept);
  if (kept['protection']) made.set('armourBonus', oldProtectionBonus(kept['protection']));
  engine.service<{ name(thing: Thing): void }>('magic-items')?.name(made);
}

/** Up to so many pieces of arms or armour (one to `most`, less one), with magic before Age of Shadows of up to a level. */
function addArms(engine: Engine, chest: Thing, most: number, magicLevel: number): void {
  const arms = engine.armsGraphics();
  const all = [...arms.weapons, ...arms.ranged, ...arms.armour, ...arms.shields];
  for (let i = between(1, most); i > 1; i--) {
    if (engine.era.atLeast('aos')) {
      addLoot(engine, chest, all);
      continue;
    }
    const made = addOne(chest, all);
    if (made) oldMagic(engine, made, magicLevel);
  }
}

/** Wands at random, of up to so many (one to `most`, less one): an identification wand only before Age of Shadows. */
function addWands(engine: Engine, chest: Thing, most: number): void {
  const wands = engine.era.atLeast('aos') ? WANDS : [...WANDS, 'identification wand'];
  for (let i = between(1, most); i > 1; i--) {
    const wand = pick(wands);
    if (engine.named(wand)) chest.add(wand, 1);
  }
}

const scroll = (most: number): number => client.scrolls[between(0, most)] ?? 0x1f2e;

/** Fills a chest as treasure of its level is filled. */
export function fillTreasure(engine: Engine, chest: Thing, kind: TreasureKind): void {
  const arms = engine.armsGraphics();
  switch (kind) {
    case 'treasurelevel1':
      chest.add('gold', between(30, 100));
      chest.add(BOLT, 10);
      addOne(chest, CLOTHING);
      addLoot(engine, chest, [...arms.weapons, ...arms.ranged]);
      addLoot(engine, chest, [...arms.armour, ...arms.shields]);
      addLoot(engine, chest, JEWELS);
      for (let i = between(1, 3); i > 0; i--) chest.add(pick(GEMS), 1);
      break;
    case 'treasurelevel1h':
      chest.add('gold', between(10, 40));
      chest.add(BOLT, 5);
      chest.add(pick([SHOES, SANDALS]), 1);
      {
        const drink = pick(DRINKS);
        if (engine.named(drink)) chest.add(drink, 1);
      }
      break;
    case 'treasurelevel2':
      chest.add('gold', between(70, 100));
      chest.add(ARROW, 10);
      chest.add(pick(POTIONS), 1);
      for (let i = between(1, 2); i > 1; i--) chest.add(pick(REAGENTS), between(1, 2));
      if (Math.random() < 0.5) for (let i = between(1, 8); i > 0; i--) chest.add(scroll(39), 1);
      if (Math.random() < 0.5) for (let i = between(1, 6); i > 0; i--) chest.add(pick(GEMS), 1);
      break;
    case 'treasurelevel3':
      chest.add('gold', between(180, 240));
      chest.add(ARROW, 10);
      for (let i = between(1, 3); i > 1; i--) chest.add(pick(REAGENTS), between(1, 9));
      for (let i = between(1, 3); i > 1; i--) chest.add(pick(POTIONS), 1);
      if (Math.random() < 0.67) for (let i = between(1, 12); i > 0; i--) chest.add(scroll(47), 1);
      if (Math.random() < 0.67) for (let i = between(1, 9); i > 0; i--) chest.add(pick(GEMS), 1);
      addWands(engine, chest, 3);
      addArms(engine, chest, 3, 2);
      if (between(1, 2) > 1) addLoot(engine, chest, CLOTHING);
      if (between(1, 2) > 1) addLoot(engine, chest, JEWELS);
      break;
    case 'treasurelevel4':
      chest.add('gold', between(200, 400));
      chest.add('blank scroll', between(1, 4));
      for (let i = between(1, 4); i > 1; i--) chest.add(pick(REAGENTS), between(6, 17));
      for (let i = between(1, 4); i > 1; i--) chest.add(pick(POTIONS), 1);
      if (Math.random() < 0.75) for (let i = between(8, 16); i > 0; i--) chest.add(scroll(47), 1);
      if (Math.random() < 0.75) for (let i = between(7, 13); i > 0; i--) chest.add(pick(GEMS), 1);
      addWands(engine, chest, 4);
      addArms(engine, chest, 4, 3);
      if (between(1, 2) > 1) addLoot(engine, chest, CLOTHING);
      if (between(1, 2) > 1) addLoot(engine, chest, JEWELS);
      break;
  }
  // From High Seas (Publish 81), maybe an armour refinement component.
  engine
    .service<{ roll(into: Thing, rolls: number, chance: number): boolean }>('armour-refinement')
    ?.roll(chest, 1, 0.08);
}

/** Locks a chest and lays its magic trap, as its level has them. */
export function lockTreasure(
  locks: {
    lock(chest: Thing, strength?: number, hardest?: number, required?: number): void;
    trap(chest: Thing, harm: number, poison?: number, magic?: boolean): void;
  },
  chest: Thing,
  kind: TreasureKind,
  locked = true,
): void {
  const { level, required } = TREASURE_LEVELS[kind];
  if (locked) locks.lock(chest, required - between(1, 10), required, required);
  locks.trap(chest, level * between(1, 25), undefined, true);
}
