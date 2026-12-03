import { IMBUABLE_BY_KEY, WEIGHTS, maxOf, type ImbueSort } from '../crafting/_imbuing.ts';

/**
 * High Seas' loot, as plain data and functions (loot-revamp.ts and
 * game/crafting/runic-reforging.ts say what is done with them in the game): the random
 * item generator of Publish 73 (17 November 2011, in Shame), which Publish
 * 86 (25 September 2014) gave every creature, chest and quest reward, and the
 * Runic Reforging of Publish 74 (31 January 2012) that shares its names and
 * its tables.
 *
 * A thing is given properties out of a budget: a creature's by its fame, a
 * chest's by its richness, a runic tool's by its material. Each property
 * costs its Imbuing weight (what it weighs over its most, times its value),
 * and what is left of the budget buys the next. A budget of 550 or more is
 * "powerful": its properties may pass their usual most, to the steps each
 * has beyond it. Its weight, against what Imbuing lets the thing hold, says
 * how strong it is: a Minor, Lesser, Greater or Major Magic Item, or a
 * Lesser, Greater, Major or Legendary Artifact (a reforged one's own five).
 * A thing may be named for one of twelve packages, a prefix ("Mystic") or a
 * suffix ("of Sorcery") or both, each with properties of its own.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The sorts of thing loot is made of, as its tables tell them apart. */
export type LootSort = 'melee' | 'ranged' | 'armour' | 'shield' | 'hat' | 'jewel';

/**
 * What a property is on loot of a sort: the step its values go by, its most,
 * and, for a powerful budget, the steps it may reach beyond that.
 */
export interface LootEntry {
  readonly key: string;
  readonly step: number;
  readonly max: number;
  readonly over?: readonly number[];
}

const e = (key: string, step: number, max: number, over?: readonly number[]): LootEntry =>
  over ? { key, step, max, over } : { key, step, max };
const RESIST_KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
const HIT_AREAS = [
  'hitPhysicalArea',
  'hitFireArea',
  'hitColdArea',
  'hitPoisonArea',
  'hitEnergyArea',
] as const;
const HIT_SPELLS = ['hitMagicArrow', 'hitHarm', 'hitFireball', 'hitLightning'] as const;
/** The hit spells that count as one (a weapon has one of them): Hit Dispel among them. */
export const HIT_SPELL_GROUP: readonly string[] = [...HIT_SPELLS, 'hitDispel'];
export const HIT_AREA_GROUP: readonly string[] = HIT_AREAS;
export const EATERS = [
  'eaterKinetic',
  'eaterFire',
  'eaterCold',
  'eaterPoison',
  'eaterEnergy',
  'eaterDamage',
] as const;
/** A slayer, and one of the five skills a jewel may draw: places on a table, each a draw of its own. */
export const SLAYER = 'slayer';
export const SKILL = 'skill';

const OVER_HIT = [55, 60, 65, 70] as const;
const OVER_LUCK = [110, 120, 130, 140, 150] as const;
const OVER_DURABILITY = [110, 120, 130, 140, 150] as const;
const weaponCommon = (ranged: boolean): LootEntry[] => [
  e('defendChance', 1, ranged ? 25 : 15, ranged ? [30, 35] : [20]),
  e('hitChance', 1, ranged ? 25 : 15, ranged ? [30, 35] : [20]),
  e('regenHits', 3, 9),
  e('regenStam', 3, 9),
  e('regenMana', 3, 9),
  e('strBonus', 1, 5),
  e('dexBonus', 1, 5),
  e('intBonus', 1, 5),
  e('hitsBonus', 1, 5, [6, 7]),
  e('stamBonus', 1, 5),
  e('manaBonus', 1, 5),
  e('damageIncrease', 5, 50, OVER_HIT),
  ...(ranged ? [] : [e('swingSpeed', 5, 30, [35, 40])]),
  e('castSpeed', 1, 1),
  e('lowerManaCost', 1, 5),
  e('reflectPhysical', 1, 15),
  e('enhancePotions', 5, 15),
  e('luck', 10, ranged ? 120 : 100, ranged ? [130, 140, 150, 160, 170] : OVER_LUCK),
  e('spellChanneling', 1, 1),
  e('hitLeechHits', 10, 50),
  e('hitLeechStam', 10, 50),
  e('hitLeechMana', 10, 50),
  e('hitLowerAttack', 1, 50, OVER_HIT),
  e('hitLowerDefend', 1, 50, OVER_HIT),
  ...HIT_AREAS.map((key) => e(key, 1, 50, OVER_HIT)),
  ...HIT_SPELLS.map((key) => e(key, 1, 50, OVER_HIT)),
  e('hitDispel', 1, 50, OVER_HIT),
  ...(ranged ? [] : [e('useBestSkill', 1, 1)]),
  e('mageWeapon', 1, 10, [11, 12, 13, 14, 15]),
  e('durabilityBonus', 10, 100, OVER_DURABILITY),
  e('lowerRequirements', 10, 100),
  // Of a kind of harm: fire, cold, poison or energy, as much of the blow as it says.
  ...(['fire', 'cold', 'poison', 'energy'] as const).map((kind) => e(`kind:${kind}`, 10, 100)),
  e('velocity', 1, 50),
  e('balanced', 1, 1),
  ...(ranged
    ? []
    : [
        e('bloodDrinker', 1, 1),
        e('battleLust', 1, 1),
        e('splintering', 5, 20, [25, 30]),
        e('reactiveParalyze', 1, 1),
      ]),
  e('hitFatigue', 1, 70),
  e('hitManaDrain', 1, 70),
  ...RESIST_KINDS.map((kind) => e(`resist:${kind}`, 1, 15, [20])),
  e('selfRepair', 1, 5),
  e(SLAYER, 1, 1),
];
const wornCommon = (hat: boolean): LootEntry[] => [
  e('defendChance', 1, 5),
  e('hitChance', 1, 5),
  e('regenHits', 1, 2, [4]),
  e('regenStam', 1, 3, [4]),
  e('regenMana', 1, 2, [4]),
  e('strBonus', 1, 5),
  e('dexBonus', 1, 5),
  e('intBonus', 1, 5),
  e('hitsBonus', 1, 5, [6, 7]),
  e('stamBonus', 1, 8, [9, 10]),
  e('manaBonus', 1, 8, [9, 10]),
  e('lowerManaCost', 1, 8, [10]),
  e('lowerReagentCost', 1, 20, [25]),
  e('reflectPhysical', 1, 15, [20]),
  e('enhancePotions', 5, 5),
  e('luck', 10, 100, OVER_LUCK),
  e('nightSight', 1, 1),
  e('durabilityBonus', 10, 100, OVER_DURABILITY),
  e('lowerRequirements', 10, 100),
  ...(hat ? [] : [e('mageArmour', 1, 1)]),
  ...RESIST_KINDS.map((kind) => e(`resist:${kind}`, 1, 15, [20, 25, 30])),
  ...EATERS.map((key) => e(key, 1, 15)),
  e('castingFocus', 1, 3),
  e('selfRepair', 1, 5),
];
/** Every property loot of a sort may have, with its step, most and steps beyond. */
export const LOOT_TABLE: Readonly<Record<LootSort, readonly LootEntry[]>> = {
  melee: weaponCommon(false),
  ranged: weaponCommon(true),
  armour: wornCommon(false),
  hat: wornCommon(true),
  shield: [
    e('defendChance', 1, 15, [20]),
    e('hitChance', 1, 15, [20]),
    e('regenHits', 1, 2, [4]),
    e('regenStam', 1, 3, [4]),
    e('regenMana', 1, 2, [4]),
    e('strBonus', 1, 5),
    e('dexBonus', 1, 5),
    e('intBonus', 1, 5),
    e('hitsBonus', 1, 5, [6, 7]),
    e('stamBonus', 1, 5),
    e('manaBonus', 1, 5),
    e('damageIncrease', 5, 35),
    e('swingSpeed', 5, 5, [10]),
    e('castSpeed', 1, 1),
    e('lowerManaCost', 1, 5),
    e('reflectPhysical', 1, 15, [20]),
    e('luck', 10, 100, OVER_LUCK),
    e('spellChanneling', 1, 1),
    e('durabilityBonus', 10, 100, OVER_DURABILITY),
    e('lowerRequirements', 10, 100),
    ...RESIST_KINDS.map((kind) => e(`resist:${kind}`, 1, 15)),
    ...EATERS.map((key) => e(key, 1, 15)),
    e('reactiveParalyze', 1, 1),
    e('soulCharge', 5, 30),
    e('selfRepair', 1, 5),
  ],
  jewel: [
    e('defendChance', 1, 15, [20]),
    e('hitChance', 1, 15, [20]),
    e('regenMana', 1, 4),
    e('strBonus', 1, 8, [9, 10]),
    e('dexBonus', 1, 8, [9, 10]),
    e('intBonus', 1, 8, [9, 10]),
    e('stamBonus', 1, 5),
    e('manaBonus', 1, 5),
    e('damageIncrease', 5, 25, [30, 35]),
    e('swingSpeed', 5, 5, [10]),
    e('spellDamage', 1, 12, [14, 16, 18]),
    e('castRecovery', 1, 3, [4]),
    e('castSpeed', 1, 1),
    e('lowerManaCost', 1, 8, [10]),
    e('lowerReagentCost', 1, 20, [25]),
    e('enhancePotions', 5, 25, [30, 35]),
    e('luck', 10, 100, OVER_LUCK),
    e('nightSight', 1, 1),
    ...RESIST_KINDS.map((kind) => e(`resist:${kind}`, 1, 15, [20])),
    // Five places for a skill, so that skills are drawn as often as the game drew them.
    ...Array.from({ length: 5 }, () => e(SKILL, 5, 15, [20])),
  ],
};
export const lootEntry = (sort: LootSort, key: string): LootEntry | undefined =>
  LOOT_TABLE[sort].find((entry) => entry.key === key);

/** The skills a jewel may raise on loot (a gargoyle's ring or bracelet Throwing for Archery). */
export const LOOT_SKILLS: readonly string[] = [
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Wrestling',
  'Parrying',
  'Tactics',
  'Anatomy',
  'Healing',
  'Magery',
  'Meditation',
  'Evaluating Intelligence',
  'Resisting Spells',
  'Animal Taming',
  'Animal Lore',
  'Veterinary',
  'Musicianship',
  'Provocation',
  'Discordance',
  'Peacemaking',
  'Chivalry',
  'Focus',
  'Necromancy',
  'Stealing',
  'Stealth',
  'Spirit Speak',
  'Bushido',
  'Ninjitsu',
];

/** The sort Imbuing weighs a loot sort as: a hat as armour. */
export const imbueSortOf = (sort: LootSort): ImbueSort => (sort === 'hat' ? 'armour' : sort);

/**
 * What one property weighs at a value: its Imbuing weight over its most, as
 * Imbuing has it on that sort. A property Imbuing never gives a sort (a
 * weapon's regeneration, which only loot has) is weighed over loot's most
 * for it, not over another sort's smaller one (a weapon's Hit Point
 * Regeneration of 9 is not worth 450).
 */
export function weightOf(sort: LootSort, key: string, value: number, leechMost?: number): number {
  if (value <= 0) return 0;
  const imbue = imbueSortOf(sort);
  const loot = lootEntry(sort, key.startsWith('skill:') ? SKILL : key);
  let weight: number;
  let max: number;
  if (key.startsWith('resist:') || key.startsWith('kind:')) {
    weight = 100;
    max = key.startsWith('kind:') ? 100 : 15;
  } else if (key.startsWith('skill:')) {
    weight = 140;
    max = 15;
  } else if (key.startsWith('slayer:')) {
    weight = IMBUABLE_BY_KEY.get(key)?.weight ?? 130;
    max = 1;
  } else {
    const info = IMBUABLE_BY_KEY.get(key);
    if (info) {
      weight = info.weight;
      const offered = info.offered[imbue] !== undefined;
      max = offered ? maxOf(info, imbue, leechMost) : Math.max(info.max, loot?.max ?? info.max);
    } else {
      const known = WEIGHTS[key];
      if (!known) return 0;
      [weight, max] = known;
      if (loot && loot.max > max) max = loot.max;
    }
  }
  if (weight <= 0 || max <= 0) return 0;
  return Math.trunc((weight / max) * value);
}

/** A thing's properties as loot weighs them, `[key, value]`: the plain ones, `resist:`, `kind:`, `skill:` and `slayer:`. */
export type Held = readonly (readonly [string, number])[];
export const heldWeight = (sort: LootSort, held: Held, leechMost?: number): number =>
  held.reduce((sum, [key, value]) => sum + weightOf(sort, key, value, leechMost), 0);

// ---- budgets -------------------------------------------------------------------------

/** The budgets of the generator: a creature's by its fame, between these; what luck and the facet add; and the most any comes to. */
export const BUDGET = {
  /** A balron's fame, 24,000, buys the most a creature has, 700. */
  fameDivisor: Math.trunc(20500 / 700),
  leastBase: 150,
  mostBase: 700,
  leastAdjusted: 150,
  mostAdjusted: 1450,
  /** Felucca's: more to the budget, and luck to its looter (Publish 86: "a 1000 point luck bonus"). */
  felucca: 100,
  feluccaLuck: 1000,
  /** At this budget or more, properties may pass their most. */
  powerful: 550,
  /** The most properties a thing may have. */
  mostProperties: 11,
} as const;

/** What a boss adds to its budget, by its kind (a renowned creature, of whatever kind, adds the first). */
export const BOSS_BONUS: readonly (readonly [number, readonly string[]])[] = [
  [100, ['navrey', 'trex', 'merchant captain', 'pirate captain']],
  [
    150,
    [
      'semidar',
      'mephitis',
      'rikktor',
      'lord oaks',
      'barracoon',
      'neira',
      'serado',
      'ilhenir',
      'twaulo',
      'meraktus',
      'abyssal infernal',
      'primeval lich',
      'dragon turtle',
      'khal ankur',
      'corgul the soul binder',
      'adrian the glorious lord',
      'andros',
      'impaler',
      'darknight creeper',
      'flesh renderer',
      'shadow knight',
      'abysmal horror',
    ],
  ],
  [
    250,
    [
      'monstrous interred grizzle',
      'lady melisande',
      'travesty',
      'chief paroxysmus',
      'shimmering effusion',
      'dread horn',
      'medusa',
      'stygian dragon',
      'slasher of veils',
      'harrower',
      'demon knight',
      'osiredon',
      'crimson dragon',
      'niporailem',
      'shadowlord',
      'anon',
      'juonar',
      'virtuebane',
      'ozymandias',
    ],
  ],
  [350, ['clockwork exodus', 'charydbis', 'cora the sorceress', 'zipactriotl', 'myrmidex queen']],
];

/** A creature's budget, by its fame and kind: a renowned creature's is the most, and a renowned one's bonus beside; a boss's has its bonus. Nothing for a creature of no fame. */
export function creatureBudget(fame: number, kind: string): number {
  if (fame <= 0) return 0;
  // A creature's kind is keyed without its spaces ("clockworkexodus"): its name here is matched so.
  const key = kind.replaceAll(' ', '');
  const renowned = key.endsWith('renowned');
  let budget = renowned
    ? BUDGET.mostBase
    : Math.min(BUDGET.mostBase, Math.trunc(fame / BUDGET.fameDivisor));
  for (const [bonus, kinds] of BOSS_BONUS)
    if (
      (renowned && bonus === BOSS_BONUS[0]![0]) ||
      kinds.some((one) => one.replaceAll(' ', '') === key)
    ) {
      budget += bonus;
      break;
    }
  return Math.max(BUDGET.leastBase, budget);
}

/** How far below its base a budget may fall: a fifth, a quarter, a third or a half of it. */
export const budgetDivisor = (base: number): number =>
  base < 400 ? 5 : base < 550 ? 4 : base < 650 ? 3 : 2;

/** How many properties, by chance, for a most: the fewer far likelier. */
const PROPERTY_ODDS: Readonly<Record<number, readonly number[]>> = {
  1: [3, 1],
  2: [6, 3, 1],
  3: [10, 6, 3, 1],
  4: [16, 12, 6, 5, 1],
  5: [30, 25, 20, 15, 9, 1],
  6: [35, 30, 25, 20, 15, 9, 1],
  7: [40, 35, 30, 25, 20, 15, 9, 1],
  8: [50, 40, 35, 30, 25, 20, 15, 9, 1],
  9: [70, 55, 45, 35, 30, 25, 20, 15, 9, 1],
  10: [90, 70, 55, 45, 40, 35, 25, 15, 10, 5, 1],
};
/** A number of properties up to a most (never more than ten), the fewer the likelier, from a roll below the odds' total. */
export function propertiesBy(most: number, roll: (n: number) => number): number {
  const odds = PROPERTY_ODDS[Math.max(1, Math.min(BUDGET.mostProperties - 1, most))] ?? [1];
  let at = roll(odds.reduce((sum, n) => sum + n, 0));
  for (let i = odds.length - 1; i >= 0; i--) {
    if (at < (odds[i] ?? 0)) return i;
    at -= odds[i] ?? 0;
  }
  return 0;
}

/** A chest's or a paragon's chest's budget, between two numbers drawn by chance from a roll of 0 to 99. */
export function chestBudgetRange(roll: number): readonly [number, number] {
  if (roll <= 1) return [500, 1300];
  if (roll < 5) return [400, 1100];
  if (roll < 25) return [350, 900];
  if (roll < 50) return [250, 800];
  return [100, 600];
}

/** The chance from luck, in hundredths of a per cent. */
export const luckChance = (luck: number): number =>
  luck > 0 ? Math.trunc(Math.pow(luck, 1 / 1.8) * 100) : 0;

/**
 * A value between a least and a most, by a share of the way drawn between
 * `low` and `high` per cent (from nothing, for loot; from `low`, for a
 * reforging), luck sometimes adding ten; the game's own rounding.
 */
export function scaled(
  least: number,
  most: number,
  low: number,
  high: number,
  lucky: boolean,
  reforged: boolean,
  roll: (least: number, most: number) => number,
): number {
  let percent = reforged ? roll(low, high) : roll(0, high);
  if (lucky) percent += 10;
  percent = Math.max(low, Math.min(high, percent));
  const range = Math.abs(least - most) + 1;
  const by = range !== 0 ? Math.trunc(10000 / range) : 0;
  return least + Math.trunc(((most - least) * percent * (10000 + by)) / 1000001);
}

// ---- how strong a thing is -----------------------------------------------------------

/** How strong a thing is: loot's eight, then a reforged thing's five. */
export const ITEM_POWERS = [
  'none',
  'minor magic item',
  'lesser magic item',
  'greater magic item',
  'major magic item',
  'lesser artifact',
  'greater artifact',
  'major artifact',
  'legendary artifact',
  'reforged minor magic item',
  'reforged lesser magic item',
  'reforged greater magic item',
  'reforged major magic item',
  'reforged legendary artifact',
] as const;
export type ItemPower = (typeof ITEM_POWERS)[number];
/** Its tooltip line, by its number: Minor Magic Item 1151488 to Legendary Artifact 1151495, the reforged from 1152281. */
export const powerCliloc = (power: number): number | undefined =>
  power <= 0 ? undefined : power <= 8 ? 1151488 + power - 1 : 1152281 + power - 9;

/**
 * How strong a thing is by what it weighs against the most Imbuing lets it
 * hold, a hundred more ("approximately equivalent to an item Imbued to the
 * max" is a Lesser Artifact, Publish 73), and up to 1,200 for the artifacts.
 */
export function itemPower(
  weight: number,
  mostWeight: number,
  properties: number,
  reforged: boolean,
): number {
  if (properties === 0) return 0;
  const before = mostWeight + 100;
  const artifact = 1200 - before;
  if (weight < before * 0.4) return reforged ? 9 : 1;
  if (weight < before * 0.6) return reforged ? 10 : 2;
  if (weight < before * 0.8) return reforged ? 11 : 3;
  if (weight <= before) return reforged ? 11 : 4;
  if (weight < before + artifact * 0.2) return reforged ? 12 : 5;
  if (weight < before + artifact * 0.4) return reforged ? 12 : 6;
  // A reforged thing has no "Major Artifact" of its own: below its Legendary it is a Reforged Major Magic Item.
  if (weight < before + artifact * 0.7 || properties <= 5) return reforged ? 12 : 7;
  return reforged ? 13 : 8;
}

// ---- drawbacks -----------------------------------------------------------------------

/** The drawbacks a thing may have, by their keys among its properties (Cursed apart: its data). */
export type Drawback = 'brittle' | 'prized' | 'antique' | 'massive' | 'unwieldy' | 'cursed';

/**
 * The one drawback loot may have, by its power (Publish 86: "Items will have
 * at maximum 1 negative property"), and the budget it gives back for more
 * properties: nothing for none. Each roll is from 0 to 1.
 */
export function drawbackFor(
  power: number,
  jewel: boolean,
  roll: () => number,
  pick: (n: number) => number,
): { drawback: Drawback; budget: number } | undefined {
  const chance = roll();
  const ofFour = (n: number): Drawback | undefined =>
    (
      [
        'prized',
        'antique',
        'unwieldy',
        'unwieldy',
        'cursed',
        'cursed',
        'massive',
        'massive',
      ] as const
    )[n];
  if (jewel && power >= 7) return { drawback: chance > 0.25 ? 'antique' : 'cursed', budget: 100 };
  switch (power) {
    case 2: {
      if (chance <= 0.95) return undefined;
      const drawback = ofFour(pick(jewel ? 6 : 8))!;
      return { drawback, budget: 100 };
    }
    case 3: {
      if (chance <= 0.75) return undefined;
      const second = roll();
      if (second < 0.75) {
        const drawback = (
          ['prized', 'antique', 'unwieldy', 'unwieldy', 'massive', 'massive'] as const
        )[pick(jewel ? 4 : 6)]!;
        return { drawback, budget: 100 };
      }
      if (second < 0.85)
        return { drawback: pick(2) === 0 || jewel ? 'antique' : 'brittle', budget: 150 };
      return { drawback: 'cursed', budget: 100 };
    }
    case 4: {
      if (chance <= 0.5) return undefined;
      const second = roll();
      if (second < 0.4) return { drawback: 'prized', budget: 100 };
      if (second < 0.6) return { drawback: ofFour(pick(jewel ? 6 : 8))!, budget: 100 };
      if (second < 0.9 || jewel) return { drawback: 'antique', budget: 150 };
      return { drawback: 'brittle', budget: 150 };
    }
    case 5:
    case 6: {
      if (chance < 0.001) return undefined;
      const second = roll();
      if (second < 0.33 && !jewel) return { drawback: 'brittle', budget: 150 };
      if (second < 0.66) return { drawback: 'cursed', budget: 150 };
      if (second < 0.85) return { drawback: 'antique', budget: 150 };
      return { drawback: 'prized', budget: 100 };
    }
    case 7:
    case 8: {
      if (roll() < 0.0001) return undefined;
      if (chance < 0.85) return { drawback: 'antique', budget: 100 };
      if (chance < 0.95) return { drawback: 'cursed', budget: 100 };
      return { drawback: jewel ? 'antique' : 'brittle', budget: 100 };
    }
    default:
      return undefined;
  }
}

/** What a Massive thing needs of strength, an Unwieldy one weighs, and an Antique or Brittle one's (and a jewel's) durability. */
export const MASSIVE_STRENGTH = 125;
export const UNWIELDY_WEIGHT = 50;
export const DRAWBACK_DURABILITY = 255;
/** An Antique thing may be powdered three times, each lowering its most durability: 250, 200, 150 (Publish 86). */
export const ANTIQUE_POWDERED = [250, 200, 150] as const;

// ---- the names -----------------------------------------------------------------------

/** The twelve names, each a prefix and a suffix (their words), by number from 1. */
export const NAMES = [
  { name: 'Might', prefix: 1151682, suffix: 1151683, menu: 1151717 },
  { name: 'Mystic', prefix: 1151684, suffix: 1151685, menu: 1151706 },
  { name: 'Animated', prefix: 1151686, suffix: 1151687, menu: 1151707 },
  { name: 'Arcane', prefix: 1151688, suffix: 1151689, menu: 1151708 },
  { name: 'Exquisite', prefix: 1151690, suffix: 1151691, menu: 1151709 },
  { name: 'Vampiric', prefix: 1151692, suffix: 1151693, menu: 1151710 },
  { name: 'Invigorating', prefix: 1151694, suffix: 1151695, menu: 1151711 },
  { name: 'Fortified', prefix: 1151696, suffix: 1151697, menu: 1151712 },
  { name: 'Auspicious', prefix: 1151698, suffix: 1151699, menu: 1151713 },
  { name: 'Charmed', prefix: 1151700, suffix: 1151701, menu: 1151714 },
  { name: 'Vicious', prefix: 1151702, suffix: 1151703, menu: 1151715 },
  { name: 'Towering', prefix: 1151704, suffix: 1151705, menu: 1151716 },
] as const;
/** Their words in a name: "~1_PREFIX~ ~2_ITEM~", "~1_PREFIX~ ~2_ITEM~ of ~3_SUFFIX~", "~1_ITEM~ of ~2_SUFFIX~". */
export const NAME_LINES = { prefix: 1151757, both: 1151756, suffix: 1151758 } as const;
export const VAMPIRIC = 6;
export const nameOf = (index: number): (typeof NAMES)[number] | undefined => NAMES[index - 1];

/** How likely each name is on loot (and a reforging's chance name): a weapon's has the Vampiric; a powerful budget seldom gives Auspicious, Charmed, Vicious or Towering. */
export function nameWeights(
  weapon: boolean,
  powerful: boolean,
): readonly (readonly [number, number])[] {
  return [
    [1, 10],
    [2, 10],
    [3, 10],
    [4, 10],
    [5, 10],
    ...(weapon ? [[6, 10] as const] : []),
    [7, 10],
    [8, 10],
    [9, powerful ? 0 : 2],
    [10, powerful ? 0 : 2],
    [11, powerful ? 2 : 5],
    [12, powerful ? 2 : 5],
  ];
}

/** Which of a reforging's tables a thing draws from: weapons, armour (and hats), shields, jewels. */
export type Collection = 'weapon' | 'armour' | 'shield' | 'jewel';
export const collectionOf = (sort: LootSort): Collection =>
  sort === 'melee' || sort === 'ranged'
    ? 'weapon'
    : sort === 'shield'
      ? 'shield'
      : sort === 'jewel'
        ? 'jewel'
        : 'armour';

/** A reforging's table: by the tool's material (six rows) and the options chosen (seven columns), the most of a property. */
export type Table = readonly (readonly number[])[];
const t = (...rows: (readonly number[])[]): Table => rows;
const same = (n: number): readonly number[] => [n, n, n, n, n, n, n];
const none: readonly number[] = [];
export const TABLES = {
  dexInt: t(
    [3, 4, 4, 4, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
    [4, 4, 5, 5, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
  ),
  lowerReq: t(
    [60, 70, 80, 100, 100, 100, 100],
    [80, 100, 100, 100, 100, 100, 100],
    same(100),
    [70, 100, 100, 100, 100, 100, 100],
    [80, 100, 100, 100, 100, 100, 100],
    same(100),
  ),
  selfRepair: t(
    [2, 4, 0, 0, 0, 0, 0],
    [5, 5, 0, 0, 0, 0, 0],
    [6, 7, 0, 0, 0, 0, 0],
    [5, 5, 0, 0, 0, 0, 0],
    [5, 5, 0, 0, 0, 0, 0],
    [7, 7, 0, 0, 0, 0, 0],
  ),
  durability: t(
    [90, 100, 0, 0, 0, 0, 0],
    [110, 140, 0, 0, 0, 0, 0],
    [150, 150, 0, 0, 0, 0, 0],
    [100, 140, 0, 0, 0, 0, 0],
    [110, 140, 0, 0, 0, 0, 0],
    [150, 150, 0, 0, 0, 0, 0],
  ),
  resist: t(
    [10, 15, 15, 15, 20, 20, 20],
    [15, 15, 15, 20, 20, 20, 20],
    same(20),
    same(20),
    [15, 15, 20, 20, 20, 20, 20],
    same(20),
  ),
  eater: t(
    [9, 12, 12, 15, 15, 15, 15],
    [12, 15, 15, 15, 15, 15, 15],
    same(15),
    [12, 15, 15, 15, 15, 15, 15],
    [12, 15, 15, 15, 15, 15, 15],
    same(15),
  ),
  elemental: t(
    [40, 60, 60, 70, 80, 90, 100],
    [50, 60, 70, 80, 90, 100, 100],
    [60, 70, 80, 90, 100, 100, 100],
    none,
    same(100),
    same(100),
  ),
  hitWeapon1: t(
    [30, 50, 50, 60, 70, 70, 70],
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
    none,
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
  ),
  hitWeapon2: t(
    [30, 40, 50, 50, 60, 70, 70],
    [50, 50, 50, 60, 70, 70, 70],
    [50, 60, 70, 70, 70, 70, 70],
    none,
    [50, 50, 50, 60, 70, 70, 70],
    same(70),
  ),
  velocity: t(
    [25, 35, 40, 40, 40, 45, 50],
    [40, 40, 40, 45, 50, 50, 50],
    [40, 45, 50, 50, 50, 50, 50],
    none,
    [40, 40, 40, 45, 50, 50, 50],
    [45, 50, 50, 50, 50, 50, 50],
  ),
  leech: t(
    [15, 25, 25, 30, 35, 35, 35],
    [25, 25, 30, 35, 35, 35, 35],
    [30, 35, 35, 35, 35, 35, 35],
    none,
    [25, 25, 30, 35, 35, 35, 35],
    same(35),
  ),
  stamLeech: t(
    [30, 50, 50, 60, 70, 70, 70],
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
    none,
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
  ),
  luck: t(
    [80, 100, 100, 120, 140, 150, 150],
    [100, 120, 140, 150, 150, 150, 150],
    [130, 150, 150, 150, 150, 150, 150],
    [100, 120, 140, 150, 150, 150, 150],
    [100, 120, 140, 150, 150, 150, 150],
    same(150),
  ),
  // Mage Weapon's value, as Imbuing's: thirty less its skill penalty, so 15 is "mage weapon -15 skill" and 5 "-25".
  mageWeapon: t(
    [15, 10, 10, 10, 10, 5, 5],
    [10, 10, 10, 5, 5, 5, 5],
    [10, 5, 5, 5, 5, 5, 5],
    none,
    [10, 10, 10, 5, 5, 5, 5],
    same(5),
  ),
  weaponRegen: t(
    [2, 3, 6, 6, 6, 6, 6],
    [3, 6, 6, 6, 6, 6, 6],
    [6, 6, 6, 6, 6, 9, 9],
    none,
    [3, 6, 6, 6, 6, 6, 9],
    [6, 9, 9, 9, 9, 9, 9],
  ),
  weaponHits: t(
    [2, 3, 3, 3, 4, 4, 4],
    [3, 3, 4, 4, 4, 4, 4],
    same(4),
    none,
    [3, 3, 4, 4, 4, 4, 4],
    same(4),
  ),
  weaponStamManaLmc: t(
    [2, 4, 4, 4, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
    none,
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
  ),
  weaponStr: t(
    [2, 4, 4, 4, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
    none,
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
  ),
  weaponHci: t(
    [5, 10, 15, 15, 15, 20, 20],
    [15, 15, 15, 20, 20, 20, 20],
    [15, 20, 20, 20, 20, 20, 20],
    none,
    [15, 15, 20, 20, 20, 20, 20],
    same(20),
  ),
  weaponDci: t(
    [10, 15, 15, 15, 20, 20, 20],
    [15, 15, 20, 20, 20, 20, 20],
    same(20),
    none,
    [15, 15, 20, 20, 20, 20, 20],
    same(20),
  ),
  weaponDamage: t(
    [30, 50, 50, 60, 70, 70, 70],
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
    none,
    [50, 60, 70, 70, 70, 70, 70],
    same(70),
  ),
  weaponPotions: t(
    [5, 10, 10, 10, 10, 15, 15],
    [10, 10, 10, 15, 15, 15, 15],
    [10, 15, 15, 15, 15, 15, 15],
    none,
    [10, 10, 10, 15, 15, 15, 15],
    same(15),
  ),
  weaponSpeed: t(
    [20, 30, 30, 35, 40, 40, 40],
    [30, 35, 40, 40, 40, 40, 40],
    [35, 40, 40, 40, 40, 40, 40],
    none,
    [30, 35, 40, 40, 40, 40, 40],
    same(40),
  ),
  rangedLuck: t(
    [90, 120, 120, 140, 170, 170, 170],
    [120, 140, 160, 170, 170, 170, 170],
    [160, 170, 170, 170, 170, 170, 170],
    none,
    [120, 140, 160, 170, 170, 170, 170],
    same(170),
  ),
  rangedHci: t(
    [15, 25, 25, 30, 35, 35, 35],
    [25, 30, 35, 35, 35, 35, 35],
    same(35),
    none,
    [25, 25, 30, 35, 35, 35, 35],
    same(35),
  ),
  rangedDci: t(none, none, none, none, [25, 25, 30, 35, 35, 35, 35], same(35)),
  lowerReg: t(
    [10, 20, 20, 20, 25, 25, 25],
    [20, 20, 25, 25, 25, 25, 25],
    same(25),
    [20, 20, 25, 25, 25, 25, 25],
    [20, 20, 25, 25, 25, 25, 25],
    same(25),
  ),
  armourHits: t(
    [3, 5, 5, 6, 7, 7, 7],
    [5, 6, 7, 7, 7, 7, 7],
    same(7),
    [5, 5, 6, 7, 7, 7, 7],
    [5, 6, 7, 7, 7, 7, 7],
    same(7),
  ),
  armourStr: t(
    [3, 4, 4, 4, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
    [4, 4, 5, 5, 5, 5, 5],
    [4, 4, 5, 5, 5, 5, 5],
    same(5),
  ),
  armourRegen: t(
    [2, 3, 3, 3, 4, 4, 4],
    [3, 3, 4, 4, 4, 4, 4],
    same(4),
    [3, 3, 4, 4, 4, 4, 4],
    [3, 3, 4, 4, 4, 4, 4],
    same(4),
  ),
  armourStamManaLmc: t(
    [4, 8, 8, 8, 10, 10, 10],
    [8, 8, 10, 10, 10, 10, 10],
    same(10),
    [8, 8, 10, 10, 10, 10, 10],
    [8, 8, 10, 10, 10, 10, 10],
    same(10),
  ),
  armourPotions: t([2, 2, 3, 3, 3, 3, 3], same(3), same(3), same(3), same(3), same(3)),
  armourHciDci: t([4, 4, 5, 5, 5, 5, 5], same(5), same(5), same(5), same(5), same(5)),
  castingFocus: t(
    [1, 2, 2, 2, 3, 3, 3],
    [2, 2, 3, 3, 3, 3, 3],
    same(3),
    [2, 2, 3, 3, 3, 3, 3],
    [2, 2, 3, 3, 3, 3, 3],
    same(3),
  ),
  shieldSpeed: t(
    [5, 5, 5, 5, 10, 10, 10],
    [5, 5, 10, 10, 10, 10, 10],
    same(10),
    none,
    [5, 5, 10, 10, 10, 10, 10],
    same(10),
  ),
  soulCharge: t(
    [15, 20, 20, 20, 25, 25, 25],
    [20, 20, 25, 30, 30, 30, 30],
    [25, 30, 30, 30, 30, 30, 30],
    none,
    [20, 20, 25, 30, 30, 30, 30],
    [25, 30, 30, 30, 30, 30, 30],
  ),
} as const satisfies Record<string, Table>;
export type TableName = keyof typeof TABLES;

/**
 * One property of a name's package: its key (or `eater`, `hitSpell`,
 * `hitArea`, `slayer`, `elemental`, each one of its kind at random), and
 * either its table (a bow's own, where it has one) or a fixed value.
 */
export interface Named {
  readonly key: string;
  readonly table?: TableName;
  readonly ranged?: TableName;
  readonly fixed?: number;
}
const n = (key: string, table: TableName | number, ranged?: TableName): Named =>
  typeof table === 'number'
    ? { key, fixed: table }
    : ranged
      ? { key, table, ranged }
      : { key, table };
const resists = (table: TableName): Named[] =>
  RESIST_KINDS.map((kind) => n(`resist:${kind}`, table));

/** Each name's package, by collection. */
export const PACKAGES: Readonly<Record<number, Readonly<Record<Collection, readonly Named[]>>>> = {
  1: {
    weapon: [
      n('hitLeechHits', 'leech'),
      n('hitsBonus', 'weaponHits'),
      n('strBonus', 'weaponStr'),
      n('regenHits', 'weaponRegen'),
    ],
    armour: [
      n('eater', 'eater'),
      n('hitsBonus', 'armourHits'),
      n('strBonus', 'armourStr'),
      n('regenHits', 'armourRegen'),
    ],
    shield: [
      n('eater', 'eater'),
      n('hitsBonus', 'armourHits'),
      n('strBonus', 'armourStr'),
      n('regenHits', 'armourRegen'),
    ],
    jewel: [n('hitsBonus', 'armourHits'), n('strBonus', 'armourStr')],
  },
  2: {
    weapon: [
      n('hitLeechMana', 'leech'),
      n('manaBonus', 'weaponStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'weaponStamManaLmc'),
    ],
    armour: [
      n('lowerReagentCost', 'lowerReg'),
      n('manaBonus', 'armourStamManaLmc'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('regenMana', 'armourRegen'),
    ],
    shield: [
      n('manaBonus', 'armourStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('regenMana', 'armourRegen'),
    ],
    jewel: [
      n('manaBonus', 'armourStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('lowerReagentCost', 'lowerReg'),
    ],
  },
  3: {
    weapon: [
      n('hitLeechStam', 'stamLeech'),
      n('stamBonus', 'weaponStamManaLmc'),
      n('dexBonus', 'dexInt'),
      n('regenStam', 'weaponRegen'),
      n('swingSpeed', 'weaponSpeed'),
    ],
    armour: [
      n('stamBonus', 'armourStamManaLmc'),
      n('dexBonus', 'dexInt'),
      n('regenStam', 'armourRegen'),
    ],
    shield: [
      n('stamBonus', 'armourStamManaLmc'),
      n('dexBonus', 'dexInt'),
      n('regenStam', 'armourRegen'),
      n('swingSpeed', 'shieldSpeed'),
    ],
    jewel: [
      n('stamBonus', 'armourStamManaLmc'),
      n('dexBonus', 'dexInt'),
      n('swingSpeed', 'shieldSpeed'),
    ],
  },
  4: {
    weapon: [
      n('hitLeechMana', 'leech'),
      n('hitManaDrain', 'hitWeapon2'),
      n('manaBonus', 'weaponStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'weaponStamManaLmc'),
      n('castSpeed', 1),
      n('spellChanneling', 1),
      n('mageWeapon', 'mageWeapon'),
      n('regenMana', 'weaponRegen'),
    ],
    armour: [
      n('manaBonus', 'armourStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('regenMana', 'armourRegen'),
      n('lowerReagentCost', 'lowerReg'),
    ],
    shield: [
      n('manaBonus', 'armourStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('regenMana', 'armourRegen'),
    ],
    jewel: [
      n('manaBonus', 'armourStamManaLmc'),
      n('intBonus', 'dexInt'),
      n('lowerManaCost', 'armourStamManaLmc'),
      n('regenMana', 'armourRegen'),
      n('lowerReagentCost', 'lowerReg'),
      n('castSpeed', 1),
      n('castRecovery', 4),
      n('spellDamage', 18),
    ],
  },
  5: {
    weapon: [
      n('selfRepair', 'selfRepair'),
      n('durabilityBonus', 'durability'),
      n('lowerRequirements', 'lowerReq'),
      n(SLAYER, 1),
      n('mageWeapon', 'mageWeapon'),
      n('spellChanneling', 1),
      n('balanced', 1),
      n('velocity', 'velocity'),
      n('elemental', 'elemental'),
    ],
    armour: [
      n('selfRepair', 'selfRepair'),
      n('durabilityBonus', 'durability'),
      n('lowerRequirements', 'lowerReq'),
    ],
    shield: [
      n('selfRepair', 'selfRepair'),
      n('durabilityBonus', 'durability'),
      n('lowerRequirements', 'lowerReq'),
    ],
    jewel: [],
  },
  6: {
    weapon: [
      n('hitLeechHits', 'leech'),
      n('hitLeechStam', 'stamLeech'),
      n('hitLeechMana', 'leech'),
      n('hitManaDrain', 'hitWeapon2'),
      n('hitFatigue', 'hitWeapon2'),
      n('bloodDrinker', 1),
    ],
    armour: [],
    shield: [],
    jewel: [],
  },
  7: {
    weapon: [
      n('regenHits', 'weaponRegen'),
      n('regenStam', 'weaponRegen'),
      n('regenMana', 'weaponRegen'),
    ],
    armour: [
      n('regenHits', 'armourRegen'),
      n('regenStam', 'armourRegen'),
      n('regenMana', 'armourRegen'),
      n('eater', 'eater'),
    ],
    shield: [
      n('regenHits', 'armourRegen'),
      n('regenStam', 'armourRegen'),
      n('regenMana', 'armourRegen'),
      n('soulCharge', 'soulCharge'),
      n('eater', 'eater'),
    ],
    jewel: [
      n('regenHits', 'armourRegen'),
      n('regenStam', 'armourRegen'),
      n('regenMana', 'armourRegen'),
    ],
  },
  8: {
    weapon: resists('resist'),
    armour: [...resists('resist'), n('eater', 'eater')],
    shield: [...resists('resist'), n('eater', 'eater')],
    jewel: resists('resist'),
  },
  9: {
    weapon: [n('luck', 'luck', 'rangedLuck')],
    armour: [n('luck', 'luck')],
    shield: [n('luck', 'luck')],
    jewel: [n('luck', 'luck')],
  },
  10: {
    weapon: [n('enhancePotions', 'weaponPotions'), n('balanced', 1)],
    armour: [n('enhancePotions', 'armourPotions')],
    shield: [],
    jewel: [n('enhancePotions', 'armourPotions')],
  },
  11: {
    weapon: [
      n('hitSpell', 'hitWeapon1'),
      n('hitArea', 'hitWeapon1'),
      n('hitChance', 'weaponHci', 'rangedHci'),
      n('damageIncrease', 'weaponDamage'),
      n('battleLust', 1),
      n('splintering', 30),
      n(SLAYER, 1),
    ],
    armour: [n('hitChance', 'armourHciDci')],
    shield: [n('hitChance', 'weaponHci')],
    jewel: [n('hitChance', 'weaponHci'), n('spellDamage', 18)],
  },
  12: {
    weapon: [
      n('hitLowerAttack', 'hitWeapon1'),
      n('reactiveParalyze', 1),
      n('defendChance', 'weaponDci', 'rangedDci'),
    ],
    armour: [n('defendChance', 'armourHciDci'), n('castingFocus', 'castingFocus')],
    shield: [
      n('defendChance', 'weaponDci'),
      n('reactiveParalyze', 1),
      n('soulCharge', 'soulCharge'),
    ],
    jewel: [n('defendChance', 'armourHciDci')],
  },
};

/**
 * How many of a name's properties a thing is given: with both names, half
 * each (or one fewer for one), at random; with one, by how many it has in all.
 */
export function namedCounts(
  most: number,
  prefix: boolean,
  suffix: boolean,
  prefixHas: number,
  suffixHas: number,
  roll: () => number,
): { prefix: number; suffix: number } {
  let p = 0;
  let s = 0;
  if (prefix && suffix) {
    if (roll() < 0.5) {
      if (roll() < 0.5) {
        p = Math.trunc(most / 2);
        s = most - p;
      } else {
        s = Math.trunc(most / 2);
        p = most - s;
      }
    } else if (roll() < 0.5) {
      p = Math.trunc(most / 2) - 1;
      s = most - p;
    } else {
      s = Math.trunc(most / 2) - 1;
      p = most - s;
    }
  } else {
    const count =
      most >= 7
        ? Math.trunc(most / 2)
        : most >= 4
          ? roll() < 0.5
            ? 2
            : 3
          : most === 3
            ? roll() < 0.5
              ? 1
              : 2
            : 1;
    if (prefix) p = count;
    else s = count;
  }
  return {
    prefix: Math.max(0, Math.min(p, prefixHas)),
    suffix: Math.max(0, Math.min(s, suffixHas)),
  };
}

// ---- runic reforging -----------------------------------------------------------------

/** The reforging options, in the menu's order, with their words, the Imbuing each asks and the option each needs first. */
export const OPTIONS = [
  { key: 'powerful', cliloc: 1151954, skill: 65 },
  { key: 'structural', cliloc: 1151955, skill: 85 },
  { key: 'fortified', cliloc: 1151956, skill: 85, needs: ['structural'] },
  { key: 'fundamental', cliloc: 1151957, skill: 97 },
  { key: 'integral', cliloc: 1151958, skill: 97, needs: ['fundamental'] },
  { key: 'grand', cliloc: 1151961, skill: 100.1 },
  { key: 'inspired', cliloc: 1151962, skill: 100.1, needs: ['grand'] },
  { key: 'exalted', cliloc: 1151963, skill: 110.1, needs: ['grand'] },
  { key: 'sublime', cliloc: 1151964, skill: 110.1, needs: ['grand', 'exalted'] },
] as const;
export type Option = (typeof OPTIONS)[number]['key'];

/** What choosing an option takes away of those that needed it. */
export function withoutOption(chosen: readonly Option[], option: Option): Option[] {
  const left = chosen.filter((one) => one !== option);
  return left.filter(
    (one) =>
      (
        OPTIONS.find((o) => o.key === one) as { needs?: readonly Option[] } | undefined
      )?.needs?.every((need) => left.includes(need)) ?? true,
  );
}
/** Whether an option's needs are chosen. */
export const optionReady = (chosen: readonly Option[], option: Option): boolean =>
  ((OPTIONS.find((o) => o.key === option) as { needs?: readonly Option[] }).needs ?? []).every(
    (need) => chosen.includes(need),
  );

/** The charges a reforging takes: one, and one for each option, ten at most. */
export const chargesFor = (chosen: readonly Option[]): number => Math.min(10, 1 + chosen.length);

/** A runic tool's material, as the reforging tables read it: their row. */
export function materialRow(material: string): number {
  switch (material) {
    case 'dull copper':
      return 0;
    case 'shadow iron':
      return 1;
    case 'copper':
    case 'bronze':
    case 'gold':
    case 'agapite':
    case 'verite':
    case 'valorite':
      return 2;
    case 'spined':
      return 3;
    case 'oak':
      return 4;
    default:
      return 5;
  }
}
/** The options chosen, as the tables read them: their column. */
export function optionsColumn(chosen: readonly Option[]): number {
  const p = chosen.includes('powerful');
  const s = chosen.includes('structural');
  const f = chosen.includes('fundamental');
  if (p && s && f) return 6;
  if (s && f) return 5;
  if (p && s) return 4;
  if (f) return 3;
  if (s) return 2;
  if (p) return 1;
  return 0;
}

/** A runic tool's budget by its material, and what the options add. */
export function reforgeBudget(material: string, chosen: readonly Option[]): number {
  const base: Readonly<Record<string, number>> = {
    'dull copper': 140,
    'shadow iron': 140,
    spined: 140,
    oak: 140,
    copper: 350,
    ash: 350,
    bronze: 500,
    yew: 500,
    horned: 500,
    gold: 600,
    agapite: 600,
    heartwood: 600,
    bloodwood: 600,
    verite: 700,
    frostwood: 700,
    barbed: 700,
    valorite: 750,
  };
  return (
    (base[material] ?? 140) +
    (chosen.includes('powerful') ? 60 : 0) +
    (chosen.includes('structural') ? 60 : 0) +
    (chosen.includes('fundamental') ? 100 : 0)
  );
}
/** How many properties a runic tool gives, least and most, by its material. */
export function reforgeCount(material: string): readonly [number, number] {
  switch (material) {
    case 'dull copper':
    case 'shadow iron':
    case 'spined':
    case 'oak':
      return [1, 2];
    case 'copper':
      return [2, 3];
    case 'ash':
      return [2, 2];
    case 'bronze':
    case 'gold':
    case 'horned':
    case 'yew':
      return [3, 3];
    case 'agapite':
    case 'verite':
      return [3, 4];
    default:
      return [5, 5];
  }
}

/** The durability a reforging's options leave: Fortified 150, Fundamental 200, Integral 255; nothing for none. */
export function reforgedDurability(chosen: readonly Option[]): number {
  if (chosen.includes('fundamental')) return chosen.includes('integral') ? 255 : 200;
  if (chosen.includes('structural') && chosen.includes('fortified')) return 150;
  return 0;
}

type Combo = 'P' | 'S' | 'F' | 'PS' | 'PF' | 'SF' | 'PSF';
type Rule = readonly [names: readonly number[], when?: readonly Combo[]];
const ANY4: readonly Combo[] = ['PS', 'PF', 'SF', 'PSF'];
/**
 * Which names a tool of a material may give a sort, with the options chosen:
 * each rule bars its names always, or with any of its combinations of
 * Powerful, Structural and Fundamental chosen ("Some names are only
 * available on lower-level runics").
 */
const BARRED: Readonly<
  Record<'melee' | 'ranged' | 'shield' | 'armour', Readonly<Record<string, readonly Rule[]>>>
> = {
  melee: {
    'dull copper': [[[8], ['PSF']]],
    'shadow iron': [
      [[8], ['PF', 'SF']],
      [[8, 9, 10], ['PSF']],
    ],
    copper: [
      [[8], ['PS', 'PF']],
      [
        [8, 9, 10],
        ['SF', 'PSF'],
      ],
    ],
    bronze: [[[8]], [[9], ['P']], [[8, 9, 10], ANY4]],
    gold: [
      [[8]],
      [
        [8, 9, 10],
        ['P', ...ANY4],
      ],
    ],
    agapite: [[[8, 9, 10]], [[12], ['PSF']]],
    verite: [[[8, 9, 10]], [[12], ['PSF']]],
    valorite: [[[8, 9, 10]], [[12], ANY4]],
    oak: [
      [[8], ['SF']],
      [[8, 9, 10], ['PSF']],
    ],
    ash: [[[8]], [[8, 9, 10], ANY4]],
    yew: [[[8, 9, 10]], [[12], ['PSF']]],
    heartwood: [[[8, 9, 10]], [[12], ANY4]],
  },
  ranged: {
    oak: [
      [[10], ['PS']],
      [[8, 10], ['PF']],
      [
        [8, 9, 10],
        ['PSF', 'SF'],
      ],
    ],
    ash: [
      [[8, 10]],
      [[8, 9, 10], ['PS']],
      [
        [8, 9, 10, 11],
        ['PF', 'SF', 'PSF'],
      ],
    ],
    yew: [[[8, 9, 10, 11]]],
    heartwood: [[[8, 9, 10, 11]], [[12], ['SF', 'PSF']]],
  },
  shield: {
    'dull copper': [[[8], ['PSF']]],
    'shadow iron': [
      [[8], ['PF', 'SF']],
      [[8, 9], ['PSF']],
    ],
    copper: [
      [[8], ['PS', 'PF']],
      [[8, 9], ['SF']],
      [[5, 8, 9], ['PSF']],
    ],
    bronze: [
      [[8]],
      [[9], ['PS']],
      [[9, 5], ['PF']],
      [
        [9, 5, 11],
        ['SF', 'PSF'],
      ],
    ],
    gold: [
      [[8]],
      [[9], ['P']],
      [[5, 9], ['PS']],
      [
        [9, 5, 11],
        ['PF', 'SF', 'PSF'],
      ],
    ],
    agapite: [[[8, 9]], [[5, 11], ANY4]],
    verite: [[[8, 9, 11]], [[5], ANY4]],
    valorite: [[[8, 9, 11]], [[5], ANY4]],
    oak: [
      [[8], ['PF', 'SF']],
      [[8, 9], ['PSF']],
    ],
    ash: [
      [[8]],
      [[9], ['PS']],
      [[9, 5], ['PF']],
      [
        [9, 5, 11],
        ['SF', 'PSF'],
      ],
    ],
    yew: [[[8, 9]], [[5, 11], ANY4]],
    heartwood: [[[8, 9, 11]], [[5], ANY4]],
  },
  armour: {
    'dull copper': [
      [[10, 11], ['PF']],
      [
        [5, 10, 11],
        ['SF', 'PSF'],
      ],
    ],
    'shadow iron': [
      [[10, 11], ['PS']],
      [
        [5, 10, 11],
        ['PF', 'SF'],
      ],
      [[5, 9, 10, 11], ['PSF']],
    ],
    copper: [
      [[10, 11]],
      [[5], ['PS', 'PF']],
      [
        [5, 9],
        ['SF', 'PSF'],
      ],
    ],
    bronze: [
      [[10, 11]],
      [
        [5, 9],
        ['PS', 'PF'],
      ],
      [
        [5, 9, 12],
        ['SF', 'PSF'],
      ],
    ],
    gold: [[[10, 11]], [[9], ['P']], [[5, 9, 12], ANY4]],
    agapite: [[[9, 10, 11]], [[12], ['P']], [[12, 5], ANY4]],
    verite: [[[9, 10, 11, 12]], [[5], ANY4]],
    valorite: [[[9, 10, 11, 12]], [[5], ANY4]],
    spined: [
      [[10, 11], ['PS']],
      [
        [10, 11, 5],
        ['PF', 'SF'],
      ],
      [[9, 10, 11, 5], ['PSF']],
    ],
    horned: [[[10, 11]], [[9], ['P']], [[5, 9, 12], ANY4]],
    barbed: [[[9, 10, 11, 12]], [[5], ANY4]],
    oak: [
      [
        [10, 11],
        ['PS', 'PF', 'SF'],
      ],
      [[9], ['PSF']],
    ],
    ash: [
      [[10, 11]],
      [
        [5, 9],
        ['PS', 'PF'],
      ],
      [
        [5, 9, 12],
        ['SF', 'PSF'],
      ],
    ],
    yew: [[[9, 10, 11]], [[12], ['P']], [[5, 12], ANY4]],
    heartwood: [[[9, 10, 11, 12]], [[5], ANY4]],
  },
};

/** Whether a tool of a material may give a thing of a sort a name, with the options chosen. */
export function nameOffered(
  name: number,
  sort: LootSort,
  material: string,
  chosen: readonly Option[],
): boolean {
  if (name === VAMPIRIC && sort !== 'melee' && sort !== 'ranged') return false;
  if (sort === 'shield' && name === 10) return false;
  const table = sort === 'hat' || sort === 'jewel' ? undefined : BARRED[sort];
  const has = (combo: Combo): boolean =>
    [...combo].every((letter) =>
      chosen.includes(letter === 'P' ? 'powerful' : letter === 'S' ? 'structural' : 'fundamental'),
    );
  for (const [names, when] of table?.[material] ?? [])
    if (names.includes(name) && (!when || when.some(has))) return false;
  return true;
}

/** A name's property's value on a reforging: its most by the tool and options, or anywhere between three quarters of the least of its row and that, by chance. */
export function reforgedValue(
  named: Named,
  sort: LootSort,
  row: number,
  column: number,
  least: number,
  step: number,
  roll: (least: number, most: number) => number,
  coin: () => boolean,
): number {
  if (named.fixed !== undefined) return named.fixed;
  const name = sort === 'ranged' && named.ranged ? named.ranged : named.table!;
  const range = TABLES[name][row] ?? [];
  const most = range[column] ?? 0;
  if (most <= 0) return 0;
  const low = Math.max(least, Math.trunc((range[0] ?? 0) * 0.75));
  // Where the row falls from its first column (Mage Weapon's), the least may be above the most: it rolls between the two either way.
  let value = coin() ? (coin() ? low : most) : roll(Math.min(low, most), Math.max(low, most));
  if (step > 1 && value > step) value = Math.trunc(value / step) * step;
  return value;
}

// ---- armour refinement ---------------------------------------------------------------

/** The three trades refinements are of, with their raw material and the words for their pieces. */
export const REFINE_TRADES = ['blacksmith', 'tailor', 'carpenter'] as const;
export type RefineTrade = (typeof REFINE_TRADES)[number];
/** Reinforcing raises the most of a resistance and lowers that of Defense Chance Increase; deflecting the other way. */
export type RefineKind = 'reinforcing' | 'deflecting';
/** The five levels, from Defense to Invulnerability: their words and how many changes each makes. */
export const REFINE_LEVELS = [
  { name: 'defense', cliloc: 1153941, changes: 1 },
  { name: 'protection', cliloc: 1153944, changes: 1 },
  { name: 'hardening', cliloc: 1153945, changes: 2 },
  { name: 'fortification', cliloc: 1153946, changes: 3 },
  { name: 'invulnerability', cliloc: 1153947, changes: 4 },
] as const;
/** The chance, in a hundred, of one more change than the level makes: none for Defense, five above it. */
export const bonusChangeChance = (level: number): number => (level === 0 ? 0 : 5);
/** How many of a level the amalgamator takes for one of the next: two Defense for a Protection, then three, four and five. */
export const AMALGAMATE = [2, 3, 4, 5] as const;
/** The raw material a refinement takes, twenty of, by trade. */
export const RAW_MATERIAL: Readonly<Record<RefineTrade, string>> = {
  blacksmith: 'malleable alloy',
  tailor: 'leather braid',
  carpenter: 'solvent flask',
};
export const RAW_NEEDED = 20;
/** The armour each trade's refinements are for: its kinds, by their words (1153954 on), and the material the server knows them by. */
export const ARMOUR_TYPES = [
  { name: 'studded leather', cliloc: 1153954, trade: 'tailor' },
  { name: 'studded samurai', cliloc: 1153955, trade: 'tailor' },
  { name: 'hide', cliloc: 1153956, trade: 'tailor' },
  { name: 'bone', cliloc: 1153957, trade: 'tailor' },
  { name: 'ringmail', cliloc: 1153958, trade: 'blacksmith' },
  { name: 'chainmail', cliloc: 1153959, trade: 'blacksmith' },
  { name: 'platemail', cliloc: 1153960, trade: 'blacksmith' },
  { name: 'samurai platemail', cliloc: 1153961, trade: 'blacksmith' },
  { name: 'gargish platemail', cliloc: 1153962, trade: 'blacksmith' },
  { name: 'dragon', cliloc: 1153963, trade: 'blacksmith' },
  { name: 'woodland', cliloc: 1153964, trade: 'carpenter' },
  { name: 'gargish stone', cliloc: 1153965, trade: 'carpenter' },
] as const satisfies readonly { name: string; cliloc: number; trade: RefineTrade }[];
export type ArmourType = (typeof ARMOUR_TYPES)[number]['name'];
/** The level a found component is of, from a roll of 0 to 1: Defense half the time, Invulnerability one in twenty. */
export const foundLevel = (roll: number): number =>
  roll >= 0.95 ? 4 : roll >= 0.8 ? 3 : roll >= 0.7 ? 2 : roll >= 0.5 ? 1 : 0;
/** The bounds a refined cap is held within: a resistance's 65 to 75 (an elf's energy five more), Defense Chance Increase's at most 70. */
export const REFINED_CAPS = { resistLeast: 65, resistMost: 75, defendMost: 70 } as const;
/** The towns where each trade's refinements are applied (an armor refiner's shop): Britain or Cove, Trinsic or Ocllo, Yew or Jhelom. */
export const REFINE_TOWNS: Readonly<Record<RefineTrade, readonly string[]>> = {
  blacksmith: ['Britain', 'Cove'],
  tailor: ['Trinsic', 'Ocllo'],
  carpenter: ['Yew', 'Jhelom'],
};
/** The shopkeepers of each trade whose shop is an armor refiner's place. */
export const REFINE_SHOPKEEPERS: Readonly<Record<RefineTrade, readonly string[]>> = {
  blacksmith: ['blacksmith', 'armourer', 'weaponsmith', 'armor refiner'],
  tailor: ['tailor', 'armor refiner'],
  carpenter: ['carpenter', 'armor refiner'],
};
