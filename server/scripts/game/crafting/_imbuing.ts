import type { EraKey, ResistKind } from '@uojs/server/scripting';

/**
 * Imbuing's numbers, from Stygian Abyss on, as plain data and functions
 * (imbuing.ts says what is done with them in the game): what each sort of
 * thing may be imbued with, each property's weight, least and most, and the
 * ingredients it takes; how much a thing may hold; the chance of it; and
 * what a thing unravels into.
 *
 * The properties are those the expansion gave Imbuing, by the game's own
 * imbuing menu, and from Time of Legends the Fey slayer (Publish 92: "Fey
 * Slayer is now imbuable"). None of Time of Legends' others (the Dinosaur,
 * Myrmidex and Eodon slayers, which never were; the talisman slayers, a
 * weapon's resistances, Lumberjacking, Snooping and Mining on a jewel, which
 * no note of the era dates), and no hats, which came to Imbuing later
 * ("An artificer can only imbue jewelry, melee weapons, missile weapons,
 * armor, and shields", the expansion's own account, March 2009). Mage Armor
 * is left out: the menu never offers it, and nothing gives its weight. A
 * shield's Lower Requirements is left out as well: here only a weapon's
 * strength is asked for, so it would do nothing.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The sorts of thing that may be imbued. */
export type ImbueSort = 'melee' | 'ranged' | 'armour' | 'shield' | 'jewel';

/** The imbuing menu's categories, by the client's words for each. */
export const CATEGORIES = {
  casting: 1114248,
  combat: 1114249,
  hitArea: 1114250,
  hitEffects: 1114251,
  misc: 1114252,
  ranged: 1114253,
  resists: 1114254,
  slayers: 1114263,
  superSlayers: 1114264,
  skills1: 1114255,
  skills2: 1114256,
  skills3: 1114257,
  skills4: 1114258,
  skills5: 1114259,
  stats: 1114262,
} as const;
export type Category = keyof typeof CATEGORIES;

/** The basic ingredients, by what a thing unravels into. */
export const RESIDUE = 'magical residue';
export const ESSENCE = 'enchanted essence';
export const RELIC = 'relic fragment';

/** One property Imbuing may give. */
export interface Imbuable {
  /** The game's number for it (its menu button is 10100 more). */
  readonly id: number;
  /**
   * What it sets: a property's key (game/items/_properties.ts), or `resist:<kind>`,
   * `slayer:<name>` (game/items/_slayers.ts) or `skill:<name>`.
   */
  readonly key: string;
  /** The client's words for its name and for what it does. */
  readonly cliloc: number;
  readonly description: number;
  /** Its weight, in hundredths: 110 counts 1.1 times its intensity. */
  readonly weight: number;
  /** There or not, with no amount (Spell Channeling, a slayer). */
  readonly flag: boolean;
  /** Its least and most when imbued, and the step between (luck by tens). */
  readonly start: number;
  readonly max: number;
  readonly step: number;
  /** Its ingredients: the basic one, the gem, and the special one for the highest intensities. */
  readonly primary: string;
  readonly gem: string;
  readonly special: string;
  /** Where the menu offers it, by sort. */
  readonly offered: Readonly<Partial<Record<ImbueSort, Category>>>;
  /** Offered only on a two-handed weapon (a bow's Velocity and Balanced). */
  readonly twoHanded?: true;
  /** What one imbuing replaces: the hit area spells, the hit spells, slayers, a skill group. */
  readonly group?: string;
  /** Its most on a sort, where that differs (Damage Increase on a jewel). */
  readonly maxOn?: Readonly<Partial<Record<ImbueSort, number>>>;
  /** The era it is offered from, where it came after Stygian Abyss: the Fey slayer's, Time of Legends'. */
  readonly since?: EraKey;
}

type On = Partial<Record<ImbueSort, Category>>;
const on = (category: Category, ...sorts: ImbueSort[]): On =>
  Object.fromEntries(sorts.map((sort) => [sort, category]));

const row = (
  id: number,
  key: string,
  cliloc: number,
  weight: number,
  [primary, gem, special]: readonly [string, string, string],
  [step, start, max]: readonly [number, number, number],
  description: number,
  offered: On,
  more: Partial<Pick<Imbuable, 'twoHanded' | 'group' | 'maxOn' | 'since'>> = {},
): Imbuable => ({
  id,
  key,
  cliloc,
  description,
  weight,
  flag: step === 0,
  start,
  max,
  // A property whose least is a whole step goes by steps (luck by tens); any other by ones.
  step: step > 1 && start % step === 0 ? step : 1,
  primary,
  gem,
  special,
  offered,
  ...more,
});

const R = RESIDUE,
  E = ESSENCE,
  F = RELIC;
const HIT = [1, 2, 50] as const;

/** The hit area spells, and the hit spells: one of each on a weapon, a new one replacing the old. */
const AREAS: readonly (readonly [number, string, number, string, number])[] = [
  [30, 'hitPhysicalArea', 1079696, 'diamond', 1111956],
  [31, 'hitFireArea', 1079695, 'ruby', 1111955],
  [32, 'hitColdArea', 1079693, 'sapphire', 1111953],
  [33, 'hitPoisonArea', 1079697, 'emerald', 1111957],
  [34, 'hitEnergyArea', 1079694, 'amethyst', 1111954],
];

/** The lesser slayers and the super slayers, by their names in game/items/_slayers.ts. */
const SLAYER_ROWS: readonly (readonly [number, string, number, number])[] = [
  [101, 'orc slaying', 1079741, 1111977],
  [102, 'troll slaughter', 1079754, 1111990],
  [103, 'ogre trashing', 1079739, 1111975],
  [104, 'dragon slaying', 1061284, 1111970],
  [105, 'terathan', 1079753, 1111989],
  [106, 'snakes bane', 1079744, 1111980],
  [107, 'lizardman slaughter', 1079738, 1111974],
  [108, 'gargoyles foe', 1079737, 1111973],
  [111, 'ophidian', 1079740, 1111976],
  [112, 'spiders death', 1079746, 1111982],
  [113, 'scorpions bane', 1079743, 1111979],
  [114, 'flame dousing', 1079736, 1111972],
  [115, 'water dissipation', 1079755, 1111991],
  [116, 'vacuum', 1079733, 1111968],
  [117, 'elemental health', 1079742, 1111978],
  [118, 'earth shatter', 1079735, 1111971],
  [119, 'blood drinking', 1079734, 1111969],
  [120, 'summer wind', 1079745, 1111981],
];
const SUPER_SLAYERS: readonly (readonly [number, string, number, string, number])[] = [
  [121, 'silver', 1079752, 'undying flesh', 1111988],
  [122, 'repond', 1079750, 'goblin blood', 1111986],
  [123, 'reptilian death', 1079751, 'lava serpent crust', 1111987],
  [124, 'exorcism', 1079748, 'daemon claw', 1111984],
  [125, 'arachnid doom', 1079747, 'spider carapace', 1111983],
  [126, 'elemental ban', 1079749, 'vial of vitriol', 1111985],
];

/** The five skill groups of a jewel: one skill of each group at most, a new one replacing the old. */
export const SKILL_GROUPS: readonly (readonly string[])[] = [
  ['Fencing', 'Mace Fighting', 'Swordsmanship', 'Musicianship', 'Magery'],
  ['Wrestling', 'Animal Taming', 'Spirit Speak', 'Tactics', 'Provocation'],
  ['Focus', 'Parrying', 'Stealth', 'Meditation', 'Animal Lore', 'Discordance'],
  [
    'Mysticism',
    'Bushido',
    'Necromancy',
    'Veterinary',
    'Stealing',
    'Evaluating Intelligence',
    'Anatomy',
  ],
  ['Peacemaking', 'Ninjitsu', 'Chivalry', 'Archery', 'Resisting Spells', 'Healing', 'Throwing'],
];
/** Each skill's number in the game's table, its name's words, and what it does. */
const SKILL_ROWS: readonly (readonly [number, string, number, number])[] = [
  [151, 'Fencing', 1044102, 1112012],
  [152, 'Mace Fighting', 1044101, 1112013],
  [153, 'Swordsmanship', 1044100, 1112016],
  [154, 'Musicianship', 1044089, 1112015],
  [155, 'Magery', 1044085, 1112014],
  [156, 'Wrestling', 1044103, 1112021],
  [157, 'Animal Taming', 1044095, 1112017],
  [158, 'Spirit Speak', 1044092, 1112019],
  [159, 'Tactics', 1044087, 1112020],
  [160, 'Provocation', 1044082, 1112018],
  [161, 'Focus', 1044110, 1112024],
  [162, 'Parrying', 1044065, 1112026],
  [163, 'Stealth', 1044107, 1112027],
  [164, 'Meditation', 1044106, 1112025],
  [165, 'Animal Lore', 1044062, 1112022],
  [166, 'Discordance', 1044075, 1112023],
  [167, 'Mysticism', 1044115, 1115213],
  [168, 'Bushido', 1044112, 1112029],
  [169, 'Necromancy', 1044109, 1112031],
  [170, 'Veterinary', 1044099, 1112033],
  [171, 'Stealing', 1044093, 1112032],
  [172, 'Evaluating Intelligence', 1044076, 1112030],
  [173, 'Anatomy', 1044061, 1112028],
  [174, 'Peacemaking', 1044069, 1112038],
  [175, 'Ninjitsu', 1044113, 1112037],
  [176, 'Chivalry', 1044111, 1112035],
  [177, 'Archery', 1044091, 1112034],
  [178, 'Resisting Spells', 1044086, 1112039],
  [179, 'Healing', 1044077, 1112036],
  [180, 'Throwing', 1044117, 1115212],
];
export const groupOfSkill = (skill: string): number =>
  SKILL_GROUPS.findIndex((group) => group.includes(skill));

const RESIST_ROWS: readonly (readonly [number, ResistKind, number, string, number])[] = [
  [51, 'physical', 1061158, 'diamond', 1112010],
  [52, 'fire', 1061159, 'ruby', 1112009],
  [53, 'cold', 1061160, 'sapphire', 1112007],
  [54, 'poison', 1061161, 'emerald', 1112011],
  [55, 'energy', 1061162, 'amethyst', 1112008],
];

/** Every property Imbuing may give, from Stygian Abyss on, by the game's numbers. */
export const IMBUABLE: readonly Imbuable[] = [
  row(
    1,
    'defendChance',
    1075620,
    110,
    [F, 'tourmaline', 'essence singularity'],
    [1, 1, 15],
    1111947,
    {
      ...on('combat', 'melee', 'shield', 'jewel'),
      ...on('ranged', 'ranged'),
    },
  ),
  row(2, 'hitChance', 1075616, 130, [E, 'tourmaline', 'essence precision'], [1, 1, 15], 1111958, {
    ...on('combat', 'melee', 'jewel'),
    ...on('ranged', 'ranged'),
  }),
  row(
    3,
    'regenHits',
    1075627,
    100,
    [E, 'tourmaline', 'seed of renewal'],
    [1, 1, 2],
    1111994,
    on('stats', 'armour'),
  ),
  row(
    4,
    'regenStam',
    1079411,
    100,
    [E, 'diamond', 'seed of renewal'],
    [1, 1, 3],
    1112043,
    on('stats', 'armour'),
  ),
  row(
    5,
    'regenMana',
    1079410,
    100,
    [E, 'sapphire', 'seed of renewal'],
    [1, 1, 2],
    1112003,
    on('stats', 'armour'),
  ),
  row(
    6,
    'strBonus',
    1079767,
    110,
    [E, 'diamond', 'fire ruby'],
    [1, 1, 8],
    1112044,
    on('stats', 'jewel'),
  ),
  row(
    7,
    'dexBonus',
    1079732,
    110,
    [E, 'ruby', 'blue diamond'],
    [1, 1, 8],
    1111948,
    on('stats', 'jewel'),
  ),
  row(
    8,
    'intBonus',
    1079756,
    110,
    [E, 'tourmaline', 'turquoise'],
    [1, 1, 8],
    1111995,
    on('stats', 'jewel'),
  ),
  row(
    9,
    'hitsBonus',
    1075630,
    110,
    [E, 'ruby', 'luminescent fungi'],
    [1, 1, 5],
    1111993,
    on('stats', 'armour'),
  ),
  row(
    10,
    'stamBonus',
    1075632,
    110,
    [E, 'diamond', 'luminescent fungi'],
    [1, 1, 8],
    1112042,
    on('stats', 'armour'),
  ),
  row(
    11,
    'manaBonus',
    1075631,
    110,
    [E, 'sapphire', 'luminescent fungi'],
    [1, 1, 8],
    1112002,
    on('stats', 'armour'),
  ),
  row(
    12,
    'damageIncrease',
    1079399,
    100,
    [E, 'citrine', 'crystal shards'],
    [5, 1, 50],
    1112005,
    on('combat', 'melee', 'ranged', 'jewel'),
    { maxOn: { jewel: 25 } },
  ),
  row(
    13,
    'swingSpeed',
    1075629,
    110,
    [F, 'tourmaline', 'essence control'],
    [5, 5, 30],
    1112045,
    on('combat', 'melee', 'ranged'),
  ),
  row(
    14,
    'spellDamage',
    1075628,
    100,
    [E, 'emerald', 'crystal shards'],
    [1, 1, 12],
    1112041,
    on('casting', 'jewel'),
  ),
  row(
    15,
    'castRecovery',
    1075618,
    120,
    [F, 'amethyst', 'essence diligence'],
    [1, 1, 3],
    1111952,
    on('casting', 'jewel'),
  ),
  row(
    16,
    'castSpeed',
    1075617,
    140,
    [F, 'ruby', 'essence achievement'],
    [0, 1, 1],
    1111951,
    on('casting', 'melee', 'ranged', 'shield', 'jewel'),
  ),
  row(
    17,
    'lowerManaCost',
    1075621,
    110,
    [F, 'tourmaline', 'essence order'],
    [1, 1, 8],
    1111996,
    on('casting', 'armour', 'jewel'),
  ),
  row(
    18,
    'lowerReagentCost',
    1075625,
    100,
    [R, 'amber', 'faery dust'],
    [1, 1, 20],
    1111997,
    on('casting', 'armour', 'jewel'),
  ),
  row(
    19,
    'reflectPhysical',
    1075626,
    100,
    [R, 'citrine', 'reflective wolf eye'],
    [1, 1, 15],
    1112006,
    on('misc', 'armour', 'shield'),
  ),
  row(
    20,
    'enhancePotions',
    1075624,
    100,
    [E, 'citrine', 'crushed glass'],
    [5, 5, 25],
    1111950,
    on('misc', 'jewel'),
  ),
  row(
    21,
    'luck',
    1061153,
    100,
    [R, 'citrine', 'chaga mushroom'],
    [10, 10, 100],
    1111999,
    on('misc', 'melee', 'ranged', 'armour', 'jewel'),
  ),
  row(
    22,
    'spellChanneling',
    1079766,
    100,
    [R, 'diamond', 'silver snake skin'],
    [0, 1, 1],
    1112040,
    on('casting', 'melee', 'ranged', 'shield'),
  ),
  row(
    23,
    'nightSight',
    1015168,
    50,
    [R, 'tourmaline', 'bottle ichor'],
    [0, 1, 1],
    1112004,
    on('misc', 'armour', 'jewel'),
  ),
  row(
    25,
    'hitLeechHits',
    1079698,
    110,
    [R, 'ruby', 'void orb'],
    HIT,
    1111964,
    on('hitEffects', 'melee', 'ranged'),
  ),
  row(
    26,
    'hitLeechStam',
    1079707,
    100,
    [R, 'diamond', 'void orb'],
    HIT,
    1111992,
    on('hitEffects', 'melee', 'ranged'),
  ),
  row(
    27,
    'hitLeechMana',
    1079701,
    110,
    [R, 'sapphire', 'void orb'],
    HIT,
    1111967,
    on('hitEffects', 'melee', 'ranged'),
  ),
  row(
    28,
    'hitLowerAttack',
    1079699,
    110,
    [E, 'emerald', 'parasitic plant'],
    HIT,
    1111965,
    on('hitEffects', 'melee', 'ranged'),
  ),
  row(
    29,
    'hitLowerDefend',
    1079700,
    130,
    [E, 'tourmaline', 'parasitic plant'],
    HIT,
    1111966,
    on('hitEffects', 'melee', 'ranged'),
  ),
  ...AREAS.map(([id, key, cliloc, gem, description]) =>
    row(
      id,
      key,
      cliloc,
      100,
      [R, gem, 'raptor teeth'],
      HIT,
      description,
      on('hitArea', 'melee', 'ranged'),
      { group: 'hit area' },
    ),
  ),
  row(
    35,
    'hitMagicArrow',
    1079706,
    120,
    [F, 'amber', 'essence feeling'],
    HIT,
    1111963,
    on('hitEffects', 'melee', 'ranged'),
    { group: 'hit spell' },
  ),
  row(
    36,
    'hitHarm',
    1079704,
    110,
    [E, 'emerald', 'parasitic plant'],
    HIT,
    1111961,
    on('hitEffects', 'melee', 'ranged'),
    { group: 'hit spell' },
  ),
  row(
    37,
    'hitFireball',
    1079703,
    140,
    [E, 'ruby', 'fire ruby'],
    HIT,
    1111960,
    on('hitEffects', 'melee', 'ranged'),
    { group: 'hit spell' },
  ),
  row(
    38,
    'hitLightning',
    1079705,
    140,
    [F, 'amethyst', 'essence passion'],
    HIT,
    1111962,
    on('hitEffects', 'melee', 'ranged'),
    { group: 'hit spell' },
  ),
  row(
    39,
    'hitDispel',
    1079702,
    100,
    [R, 'amber', 'slith tongue'],
    HIT,
    1111959,
    on('hitEffects', 'melee', 'ranged'),
    { group: 'hit spell' },
  ),
  row(
    40,
    'useBestSkill',
    1079592,
    150,
    [E, 'amber', 'delicate scales'],
    [0, 1, 1],
    1111946,
    on('combat', 'melee'),
  ),
  row(
    41,
    'mageWeapon',
    1079759,
    100,
    [E, 'emerald', 'arcanic rune stone'],
    [1, 1, 10],
    1112001,
    on('casting', 'melee', 'ranged'),
  ),
  row(
    43,
    'durabilityBonus',
    1017323,
    100,
    [E, 'diamond', 'powdered iron'],
    [10, 10, 100],
    1111949,
    on('misc', 'shield'),
  ),
  ...RESIST_ROWS.map(([id, kind, cliloc, gem, description]) =>
    row(
      id,
      `resist:${kind}`,
      cliloc,
      100,
      [R, gem, 'boura pelt'],
      [1, 1, 15],
      description,
      on('resists', 'armour', 'jewel'),
    ),
  ),
  row(
    60,
    'velocity',
    1080416,
    130,
    [F, 'tourmaline', 'essence direction'],
    HIT,
    1112048,
    on('ranged', 'ranged'),
    { twoHanded: true },
  ),
  row(
    61,
    'balanced',
    1072792,
    150,
    [F, 'amber', 'essence balance'],
    [0, 1, 1],
    1112047,
    on('ranged', 'ranged'),
    { twoHanded: true },
  ),
  ...SLAYER_ROWS.map(([id, name, cliloc, description]) =>
    row(
      id,
      `slayer:${name}`,
      cliloc,
      100,
      [R, 'emerald', 'white pearl'],
      [0, 1, 1],
      description,
      on('slayers', 'melee', 'ranged'),
      { group: 'slayer' },
    ),
  ),
  ...SUPER_SLAYERS.map(([id, name, cliloc, special, description]) =>
    row(
      id,
      `slayer:${name}`,
      cliloc,
      130,
      [F, 'ruby', special],
      [0, 1, 1],
      description,
      on('superSlayers', 'melee', 'ranged'),
      { group: 'slayer' },
    ),
  ),
  // The Fey slayer, from Time of Legends: "Fey Slayer is now imbuable" (Publish 92, 2 March 2016), with fey wings.
  row(
    127,
    'slayer:fey',
    1154652,
    130,
    [F, 'ruby', 'fey wings'],
    [0, 1, 1],
    1154652,
    on('superSlayers', 'melee', 'ranged'),
    { group: 'slayer', since: 'tol' },
  ),
  ...SKILL_ROWS.map(([id, skill, cliloc, description]) => {
    const group = groupOfSkill(skill);
    return row(
      id,
      `skill:${skill}`,
      cliloc,
      140,
      [E, 'star sapphire', 'crystalline blackrock'],
      [5, 1, 15],
      description,
      on(`skills${group + 1}` as Category, 'jewel'),
      { group: `skill group ${group + 1}` },
    );
  }),
];
export const IMBUABLE_BY_ID: ReadonlyMap<number, Imbuable> = new Map(
  IMBUABLE.map((one) => [one.id, one]),
);
export const IMBUABLE_BY_KEY: ReadonlyMap<string, Imbuable> = new Map(
  IMBUABLE.map((one) => [one.key, one]),
);

/**
 * The weight and the most of every property a thing may have, imbued or not,
 * for how much a thing holds and what it unravels into: those Imbuing gives,
 * and the rest of Stygian Abyss's and Age of Shadows' as the game weighed
 * them (an artifact's Battle Lust, a runic tool's Self Repair).
 */
export const WEIGHTS: Readonly<Record<string, readonly [weight: number, max: number]>> = {
  ...Object.fromEntries(
    IMBUABLE.filter((one) => !one.key.includes(':')).map((one) => [one.key, [one.weight, one.max]]),
  ),
  lowerRequirements: [100, 100],
  selfRepair: [100, 5],
  mageArmour: [0, 1],
  splintering: [140, 30],
  reactiveParalyze: [140, 1],
  bloodDrinker: [140, 1],
  hitManaDrain: [140, 50],
  hitFatigue: [140, 50],
  battleLust: [140, 1],
  hitCurse: [140, 50],
  soulCharge: [140, 30],
  eaterKinetic: [140, 15],
  eaterFire: [140, 15],
  eaterCold: [140, 15],
  eaterPoison: [140, 15],
  eaterEnergy: [140, 15],
  // As the loot generator weighs it; Imbuing weighs it by DAMAGE_EATER_WEIGHT.
  eaterDamage: [140, 15],
  resonanceKinetic: [140, 20],
  resonanceFire: [140, 20],
  resonanceCold: [140, 20],
  resonancePoison: [140, 20],
  resonanceEnergy: [140, 20],
  castingFocus: [140, 3],
};
/**
 * Damage Eater (all kinds) as Imbuing and unravelling weigh it: High Seas'
 * Publish 75 (26 March 2012) made it count, weighing 90 with a most of 6 (a
 * 9 over the most weighing 135). Before it the property is not counted at
 * all (`uncounted`); the loot generator weighs it by `WEIGHTS`.
 */
export const DAMAGE_EATER_WEIGHT = [90, 6] as const;
/** A resistance's and a skill's weight and most, as the game weighs them on any thing. */
export const RESIST_WEIGHT = [100, 15] as const;
export const SKILL_WEIGHT = [140, 15] as const;

/** What one thing has that Imbuing weighs, read from it as plain numbers. */
export interface Holding {
  readonly sort: ImbueSort | undefined;
  /** Its properties by key (a flag is 1); Mage Weapon as it is kept, the penalty to Magery. */
  readonly properties: Readonly<Record<string, number>>;
  /** Its resistances that are magic (not what its making gave it), by kind. */
  readonly resists: Readonly<Partial<Record<ResistKind, number>>>;
  readonly skills: Readonly<Record<string, number>>;
  readonly slayer: string | undefined;
  /** Properties the era's Imbuing does not count yet, toward weight or the five (Damage Eater before High Seas' Publish 75). */
  readonly uncounted?: readonly string[];
  /** For a weapon: the most of Hit Life Leech and Hit Mana Leech its speed allows (leechCap). */
  readonly leechMost?: number;
}

/** The most of a property imbued on a sort of thing (a weapon's leech by its speed). */
export function maxOf(info: Imbuable, sort: ImbueSort, leechMost?: number): number {
  if ((info.key === 'hitLeechHits' || info.key === 'hitLeechMana') && leechMost !== undefined)
    return Math.max(1, leechMost);
  return info.maxOn?.[sort] ?? info.max;
}

/** The value a property has on a thing, as Imbuing counts it (Mage Weapon 1 to 10, Faster Casting with a spell channeler's -1 made up). */
export function valueOf(holding: Holding, key: string): number {
  const [sort, name] = key.includes(':') ? (key.split(':') as [string, string]) : ['', key];
  if (sort === 'resist') return holding.resists[name as ResistKind] ?? 0;
  if (sort === 'skill') return holding.skills[name] ?? 0;
  if (sort === 'slayer') return holding.slayer === name ? 1 : 0;
  const own = holding.properties[name] ?? 0;
  if (name === 'mageWeapon')
    return holding.properties[name] !== undefined ? Math.max(0, 30 - own) : 0;
  if (
    name === 'castSpeed' &&
    (holding.sort === 'melee' || holding.sort === 'ranged' || holding.sort === 'shield') &&
    (holding.properties['spellChanneling'] ?? 0) > 0
  )
    return own + 1;
  return own;
}

/** Whether something on a thing is replaced by imbuing a property: the same, or of its group. */
export function replacedBy(info: Imbuable | undefined, key: string): boolean {
  if (!info) return false;
  if (info.key === key) return true;
  if (!info.group) return false;
  if (info.group === 'slayer') return key.startsWith('slayer:');
  if (info.group.startsWith('skill group')) {
    const [sort, skill] = key.split(':');
    return sort === 'skill' && groupOfSkill(skill ?? '') === groupOfSkill(info.key.slice(6));
  }
  return IMBUABLE_BY_KEY.get(key)?.group === info.group;
}

/** Everything a thing has that counts toward its weight and its five properties, as `[key, value]`. */
function entries(holding: Holding): [string, number][] {
  const found: [string, number][] = [];
  for (const key of Object.keys(holding.properties)) {
    // Only what is a property: anything else kept beside them is no magic.
    if (WEIGHTS[key] === undefined || holding.uncounted?.includes(key)) continue;
    const value = valueOf(holding, key);
    if (value > 0) found.push([key, value]);
  }
  for (const [kind, value] of Object.entries(holding.resists))
    if ((value ?? 0) > 0) found.push([`resist:${kind}`, value ?? 0]);
  for (const [skill, value] of Object.entries(holding.skills))
    if (value > 0) found.push([`skill:${skill}`, value]);
  if (holding.slayer) found.push([`slayer:${holding.slayer}`, 1]);
  return found;
}

/** A property's weight and most on a thing, for any key it may have. */
function weighOf(holding: Holding, key: string): readonly [number, number] | undefined {
  if (key.startsWith('resist:')) return RESIST_WEIGHT;
  if (key.startsWith('skill:')) return SKILL_WEIGHT;
  const info = IMBUABLE_BY_KEY.get(key);
  if (info) return [info.weight, maxOf(info, holding.sort ?? 'melee', holding.leechMost)];
  // A slayer Imbuing does not give (the fey's) weighs as a super slayer does.
  if (key.startsWith('slayer:')) return [130, 1];
  if (key === 'eaterDamage') return DAMAGE_EATER_WEIGHT;
  return WEIGHTS[key];
}

/**
 * How much a thing holds: each property its weight over its most times its
 * value, whole points each, summed. `except` leaves out what imbuing a
 * property would replace; `trueWeight` weighs each as a hundred, as the
 * chance of it is reckoned.
 */
export function totalWeight(holding: Holding, except?: Imbuable, trueWeight = false): number {
  let total = 0;
  for (const [key, value] of entries(holding)) {
    if (replacedBy(except, key)) continue;
    const weigh = weighOf(holding, key);
    if (!weigh || weigh[0] === 0 || weigh[1] <= 0) continue;
    const weight = trueWeight ? 100 : weigh[0];
    const part = (weight / weigh[1]) * value;
    // A resistance is not rounded down on its own; anything else is.
    total += key.startsWith('resist:') ? part : Math.trunc(part);
  }
  return Math.trunc(total);
}

/** How many properties a thing has, leaving out what imbuing a property would replace. */
export function propertyCount(holding: Holding, except?: Imbuable): number {
  return entries(holding).filter(([key]) => !replacedBy(except, key) && key !== 'mageArmour')
    .length;
}

/** The most properties a thing may have, and the most it may hold. */
export const MAX_PROPERTIES = 5;
export function maxWeight(
  sort: ImbueSort,
  exceptional: boolean,
  weapon?: { thrown: boolean; ranged: boolean; twoHanded: boolean },
): number {
  if (sort === 'jewel') return 500;
  let most = 450 + (exceptional ? 50 : 0);
  if (weapon && !weapon.thrown) {
    if (weapon.ranged) most += 50;
    else if (weapon.twoHanded) most += 100;
  }
  return most;
}

/** The most times a thing may be imbued and still teach its imbuer anything. */
export const GAIN_TIMES = 20;

/** What one imbuing of a property at a value weighs: on the thing, and as the chance is reckoned. */
export function propertyWeight(info: Imbuable, max: number, value: number): number {
  return Math.trunc((info.weight / max) * value);
}
export function propertyTrueWeight(info: Imbuable, max: number, value: number): number {
  if (info.weight === 0) return Math.trunc((100 / max) * value);
  return Math.trunc((propertyWeight(info, max, value) / info.weight) * 100);
}

/**
 * The chance of an imbuing, from 0 to 1 (more than 1 is sure): by the
 * imbuer's skill, the true weight the thing will hold with it, a jewel being
 * harder (0.9162 of it), and the soul forge's bonus. A gargoyle's numbers
 * are its own, as the expansion gave them (its Master Artisan).
 */
export const CHANCE_NUMBERS = {
  human: { a: 1554.96118, b: 53.81743328, c: 230.0038452, w: -1664.857794 },
  gargoyle: { a: 1362.281555, b: 66.32801518, c: 235.2223147, w: -1481.037561 },
  jewel: 0.9162,
} as const;
export function successChance(
  skill: number,
  gargoyle: boolean,
  jewel: boolean,
  totalTrueWeight: number,
  propTrueWeight: number,
  bonus: number,
): number {
  const { a, b, c, w } = gargoyle ? CHANCE_NUMBERS.gargoyle : CHANCE_NUMBERS.human;
  const weight = totalTrueWeight + propTrueWeight;
  const raw = Math.floor(20 * skill + 10 * a * Math.exp(b / (weight + c)) + 10 * w - 2400) / 1000;
  const chance = raw * (jewel ? CHANCE_NUMBERS.jewel : 1) + bonus;
  return Math.max(0, Math.round(chance * 1000) / 1000);
}

/**
 * Whether imbuing teaches anything: only while the thing has been imbued
 * fewer than twenty times, and as the skill is tried between a least and a
 * most set by the chance (the surer, the lower both).
 */
export function gainRange(chance: number, skill: number): readonly [number, number] {
  const sure = Math.min(100, chance * 100);
  const least = 120 - sure * 1.2;
  const most = sure > 0 ? Math.max(120 / (sure / 100), skill) : Infinity;
  return [least, most];
}

/** The ingredients one imbuing takes: gems (1 to 10), the basic ingredient (1 to 5), and the special one past nine tenths of its most (to 10). */
export function amounts(
  info: Imbuable,
  max: number,
  value: number,
): { gem: number; primary: number; special: number } {
  const flag = max === 1 && info.flag;
  const gem = flag ? 10 : clamp(Math.floor(value / (max / 10)), 1, 10);
  const primary = flag ? 5 : clamp(Math.floor(value / (max / 5)), 1, 5);
  const intensity = Math.trunc((value / max) * 100);
  const special = intensity >= 100 ? 10 : intensity > 90 ? intensity - 90 : 0;
  return { gem, primary, special };
}
const clamp = (n: number, least: number, most: number): number =>
  Math.max(least, Math.min(most, n));

/** A property's intensity at a value, in per cent of its most. */
export const intensityOf = (value: number, max: number): number =>
  max <= 1 ? 100 : Math.floor((value / max) * 100);

/**
 * What a thing unravels into, by the weight it holds: below 200 (to 200
 * itself) magical residue, the weight in hundreds and perhaps one more; to
 * 480 enchanted essence, the weight in hundreds, for 45 Imbuing; from 480 a
 * relic fragment, for 95 (or, if the fragment does not come, essence, a
 * little less). Nothing for a thing with no magic.
 */
export interface Unravelling {
  readonly tier: typeof RESIDUE | typeof ESSENCE | typeof RELIC;
  /** The Imbuing it takes to unravel it at all. */
  readonly skill: number;
}
export function unravelOf(weight: number): Unravelling | undefined {
  if (weight <= 0) return undefined;
  if (weight >= 480) return { tier: RELIC, skill: 95 };
  if (weight > 200) return { tier: ESSENCE, skill: 45 };
  return { tier: RESIDUE, skill: 0 };
}

/**
 * The roll of one unravelling, by the unraveller's skill: what comes of it,
 * and how many; nothing if it failed (residue only, below 45). `chance` is
 * how the skill is tried between a least and a most (imbuing.ts trains it so).
 */
export function unravelRoll(
  weight: number,
  roll: (least: number, most: number) => boolean,
  random: (n: number) => number,
): { ingredient: string; amount: number } | undefined {
  const tier = unravelOf(weight);
  if (!tier) return undefined;
  const base = Math.max(1, Math.trunc(weight / 100));
  if (tier.tier === RELIC) {
    if (roll(90.1, 120)) return { ingredient: RELIC, amount: 1 };
    if (roll(45, 95)) return { ingredient: ESSENCE, amount: Math.max(1, base - random(3)) };
    return undefined;
  }
  if (tier.tier === ESSENCE) {
    if (roll(45, 95)) return { ingredient: ESSENCE, amount: base };
    if (roll(0, 45)) return { ingredient: RESIDUE, amount: Math.max(1, base + random(2)) };
    return undefined;
  }
  if (roll(0, 45)) return { ingredient: RESIDUE, amount: Math.max(1, base + random(2)) };
  return undefined;
}

/** The properties the menu offers a sort of thing in a category, in its order. */
export function offeredIn(
  sort: ImbueSort,
  category: Category,
  twoHanded: boolean,
  castingAllowed: boolean,
  /** Whether the world's era has come to an era: what is offered only from a later one (the Fey slayer's) waits for it. */
  atLeast: (era: EraKey) => boolean = () => true,
): Imbuable[] {
  return IMBUABLE.filter(
    (info) =>
      info.offered[sort] === category &&
      (info.since === undefined || atLeast(info.since)) &&
      (!info.twoHanded || twoHanded) &&
      (info.key !== 'castSpeed' || castingAllowed),
  );
}

/** The categories the menu shows a sort of thing, in its order. */
export function categoriesOf(sort: ImbueSort): Category[] {
  return (Object.keys(CATEGORIES) as Category[]).filter((category) =>
    IMBUABLE.some((info) => info.offered[sort] === category),
  );
}
