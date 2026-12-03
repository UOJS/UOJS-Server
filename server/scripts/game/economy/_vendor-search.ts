/**
 * What the vendor search window offers to search by, from High Seas (Publish
 * 85.4, March 2014, and its window as Publish 86 made it, September 2014):
 * each criterion in its category, with the client's words for it in the
 * window, and the words that show it among those chosen with the value
 * asked for ("Faster Casting ~1_val~"), for those that take one.
 *
 * Each is matched against what the thing says of itself in its tooltip, by
 * the client's words for the line, where that is all there is to it: a
 * property, a resistance, a kind of harm, a slayer. A criterion with a value
 * wants the line's number to be at least that (a value of nothing counts as
 * one). The rest are the thing's layer, the skill a weapon is used with, a
 * skill it raises, and the miscellaneous: not in Felucca, of a people, cursed
 * or not, and the drawbacks or not.
 *
 * From Endless Journey (Publish 107) "Auction Item" searches the auction
 * safes' goods in place of the vendors' (vendor-search.ts). Left out:
 * "Not Antique". A faction item (the factions end with Publish 86) and a
 * promotional token (nothing here is one) would match nothing, and are left
 * out too.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export type CategoryKey =
  | 'price'
  | 'equipment'
  | 'combat'
  | 'casting'
  | 'misc'
  | 'damage'
  | 'hitSpell'
  | 'hitArea'
  | 'resists'
  | 'stats'
  | 'slayer1'
  | 'slayer2'
  | 'slayer3'
  | 'requiredSkill'
  | 'skill1'
  | 'skill2'
  | 'skill3'
  | 'skill4'
  | 'skill5'
  | 'skill6'
  | 'sort'
  | 'auction';

/** How a criterion is told in a thing. */
export type Match =
  /** A tooltip line of any of these words (and its number, for one that takes a value). */
  | { lines: readonly number[] }
  /** Not one of these lines. */
  | { notLines: readonly number[] }
  /** Worn on this layer. */
  | { layer: number }
  /** A weapon used with this skill, by the client's word for the skill. */
  | { weaponSkill: number }
  /** Raises this skill (by the client's word for it) by at least the value. */
  | { skill: number }
  | {
      misc:
        | 'excludeFel'
        | 'gargoyle'
        | 'notGargoyle'
        | 'elf'
        | 'notElf'
        | 'cursed'
        | 'notCursed'
        | 'undead';
    };

export interface Criterion {
  /** What it is called, for the API: unique. */
  readonly key: string;
  readonly category: CategoryKey;
  /** The client's words for it in the window. */
  readonly label: number;
  /** For one that takes a value: the words that show it chosen, with the value in their blank. */
  readonly valued?: number;
  readonly match: Match;
}

export interface Category {
  readonly key: CategoryKey;
  /** The client's words for the category's button. */
  readonly label: number;
}

/** The categories in the window's order (price first, then miscellaneous, then the rest). */
export const CATEGORIES: readonly Category[] = [
  { key: 'price', label: 1154512 }, // Price Range: ~1_min~ - ~2_max~
  { key: 'misc', label: 1154647 }, // Miscellaneous
  { key: 'equipment', label: 1154531 }, // Equipment
  { key: 'combat', label: 1154541 }, // Combat
  { key: 'casting', label: 1154538 }, // Casting
  { key: 'damage', label: 1154535 }, // Damage Type
  { key: 'hitSpell', label: 1154536 }, // Hit Spell
  { key: 'hitArea', label: 1154537 }, // Hit Area
  { key: 'resists', label: 1154539 }, // Resists
  { key: 'stats', label: 1154540 }, // Stats
  { key: 'slayer1', label: 1154683 }, // Arachnid/Reptile Slayers
  { key: 'slayer2', label: 1154684 }, // Repond/Undead Slayers
  { key: 'slayer3', label: 1154685 }, // Demon/Fey/Elemental Slayers
  { key: 'requiredSkill', label: 1154543 }, // Required Skill
  { key: 'skill1', label: 1114255 }, // Skill Group 1
  { key: 'skill2', label: 1114256 },
  { key: 'skill3', label: 1114257 },
  { key: 'skill4', label: 1114258 },
  { key: 'skill5', label: 1114259 },
  { key: 'skill6', label: 1114260 },
  { key: 'sort', label: 1154695 }, // Sort Results
  // From Endless Journey (Publish 107): whether to search the auction safes' auctions in place of the vendors.
  { key: 'auction', label: 1159353 }, // Auction Item
];

const line = (
  key: string,
  category: CategoryKey,
  label: number,
  lines: number | readonly number[],
  valued = false,
): Criterion => {
  const all = typeof lines === 'number' ? [lines] : lines;
  return { key, category, label, match: { lines: all }, ...(valued ? { valued: all[0]! } : {}) };
};
/** A property shown with its number, searched for at least so much. */
const at = (key: string, category: CategoryKey, label: number, cliloc: number): Criterion =>
  line(key, category, label, cliloc, true);

/** The client's words for each skill are 1044060 on, in its own order. */
const SKILL = {
  swords: 1044100,
  macing: 1044101,
  fencing: 1044102,
  archery: 1044091,
  throwing: 1044117,
  wrestling: 1044103,
  tactics: 1044087,
  magery: 1044085,
  musicianship: 1044089,
  taming: 1044095,
  provocation: 1044082,
  spiritSpeak: 1044092,
  stealth: 1044107,
  parry: 1044065,
  meditation: 1044106,
  animalLore: 1044062,
  discordance: 1044075,
  focus: 1044110,
  stealing: 1044093,
  anatomy: 1044061,
  evalInt: 1044076,
  veterinary: 1044099,
  necromancy: 1044109,
  bushido: 1044112,
  mysticism: 1044115,
  healing: 1044077,
  resist: 1044086,
  peacemaking: 1044069,
  chivalry: 1044111,
  ninjitsu: 1044113,
  lumberjacking: 1044104,
  snooping: 1044088,
  mining: 1044105,
} as const;

const skills = (category: CategoryKey, list: readonly (keyof typeof SKILL)[]): Criterion[] =>
  list.map((name) => ({
    key: `${category}:${name}`,
    category,
    label: SKILL[name],
    valued: 1060451, // ~1_skillname~ +~2_val~
    match: { skill: SKILL[name] },
  }));

/** Every criterion, category by category, in the window's order within each. */
export const CRITERIA: readonly Criterion[] = [
  // ---- Equipment: what it is worn on.
  ...(
    [
      ['shoes', 3, 1154602],
      ['pants', 4, 1154603],
      ['shirt', 5, 1154604],
      ['helm', 6, 1154605],
      ['gloves', 7, 1154606],
      ['ring', 8, 1154607],
      ['talisman', 9, 1154608],
      ['neck', 10, 1154609],
      ['waist', 12, 1154611],
      ['innerTorso', 13, 1154612],
      ['bracelet', 14, 1154613],
      ['middleTorso', 17, 1154616],
      ['earrings', 18, 1154617],
      ['arms', 19, 1154618],
      ['cloak', 20, 1154619],
      ['outerTorso', 22, 1154621],
      ['outerLegs', 23, 1154622],
    ] as const
  ).map(([key, layer, label]): Criterion => ({
    key: `layer:${key}`,
    category: 'equipment',
    label,
    match: { layer },
  })),
  // ---- Combat.
  at('damageIncrease', 'combat', 1079760, 1060401),
  at('defendChance', 'combat', 1075620, 1060408),
  at('hitChance', 'combat', 1075616, 1060415),
  at('swingSpeed', 'combat', 1075629, 1060486),
  at('soulCharge', 'combat', 1116536, 1113630),
  line('useBestSkill', 'combat', 1079592, 1060400),
  line('reactiveParalyze', 'combat', 1154660, 1112364),
  line('assassinHoned', 'combat', 1152206, 1152206),
  line('searing', 'combat', 1151183, 1151183),
  line('bloodDrinker', 'combat', 1113591, 1113591),
  line('battleLust', 'combat', 1113710, 1113710),
  line('balanced', 'combat', 1072792, 1072792),
  at('eaterFire', 'combat', 1154662, 1113593),
  at('eaterCold', 'combat', 1154663, 1113594),
  at('eaterPoison', 'combat', 1154664, 1113595),
  at('eaterEnergy', 'combat', 1154665, 1113596),
  at('eaterKinetic', 'combat', 1154666, 1113597),
  at('eaterDamage', 'combat', 1154667, 1113598),
  // ---- Casting.
  at('resonanceFire', 'casting', 1154655, 1113691),
  at('resonanceCold', 'casting', 1154656, 1113692),
  at('resonancePoison', 'casting', 1154657, 1113693),
  at('resonanceEnergy', 'casting', 1154658, 1113694),
  at('resonanceKinetic', 'casting', 1154659, 1113695),
  at('spellDamage', 'casting', 1075628, 1060483),
  at('castingFocus', 'casting', 1116535, 1113696),
  at('castRecovery', 'casting', 1075618, 1060412),
  at('castSpeed', 'casting', 1075617, 1060413),
  at('lowerManaCost', 'casting', 1075621, 1060433),
  at('lowerReagentCost', 'casting', 1075625, 1060434),
  at('mageWeapon', 'casting', 1079759, 1060438),
  line('mageArmour', 'casting', 1079758, 1060437),
  line('spellChanneling', 'casting', 1079766, 1060482),
  // ---- Miscellaneous.
  { key: 'excludeFelucca', category: 'misc', label: 1154646, match: { misc: 'excludeFel' } },
  { key: 'gargoylesOnly', category: 'misc', label: 1154648, match: { misc: 'gargoyle' } },
  { key: 'notGargoylesOnly', category: 'misc', label: 1154704, match: { misc: 'notGargoyle' } },
  { key: 'elvesOnly', category: 'misc', label: 1154650, match: { misc: 'elf' } },
  { key: 'notElvesOnly', category: 'misc', label: 1154703, match: { misc: 'notElf' } },
  line('nightSight', 'misc', 1075643, 1060441),
  { key: 'cursed', category: 'misc', label: 1116639, match: { misc: 'cursed' } },
  { key: 'notCursed', category: 'misc', label: 1154701, match: { misc: 'notCursed' } },
  line('cannotBeRepaired', 'misc', 1151826, 1151782),
  {
    key: 'notCannotBeRepaired',
    category: 'misc',
    label: 1154705,
    match: { notLines: [1151782] },
  },
  line('brittle', 'misc', 1116209, 1116209),
  { key: 'notBrittle', category: 'misc', label: 1154702, match: { notLines: [1116209] } },
  line('antique', 'misc', 1152714, 1076187),
  at('enhancePotions', 'misc', 1075624, 1060411),
  at('lowerRequirements', 'misc', 1079757, 1060435),
  at('luck', 'misc', 1061153, 1060436),
  at('reflectPhysical', 'misc', 1075626, 1060442),
  at('selfRepair', 'misc', 1079709, 1060450),
  at('artifactRarity', 'misc', 1154693, 1061078),
  // ---- Damage type: what a weapon's blows are made of.
  at('damagePhysical', 'damage', 1151800, 1060403),
  at('damageCold', 'damage', 1151802, 1060404),
  at('damageFire', 'damage', 1151801, 1060405),
  at('damagePoison', 'damage', 1151803, 1060406),
  at('damageEnergy', 'damage', 1151804, 1060407),
  // ---- Hit spell.
  at('hitDispel', 'hitSpell', 1079702, 1060417),
  at('hitFireball', 'hitSpell', 1079703, 1060420),
  at('hitHarm', 'hitSpell', 1079704, 1060421),
  at('hitCurse', 'hitSpell', 1154673, 1113712),
  at('hitLeechHits', 'hitSpell', 1079698, 1060422),
  at('hitLightning', 'hitSpell', 1079705, 1060423),
  at('velocity', 'hitSpell', 1080416, 1072793),
  at('hitLowerAttack', 'hitSpell', 1079699, 1060424),
  at('hitLowerDefend', 'hitSpell', 1079700, 1060425),
  at('hitMagicArrow', 'hitSpell', 1079706, 1060426),
  at('hitLeechMana', 'hitSpell', 1079701, 1060427),
  at('hitLeechStam', 'hitSpell', 1079707, 1060430),
  at('hitFatigue', 'hitSpell', 1154668, 1113700),
  at('hitManaDrain', 'hitSpell', 1154669, 1113699),
  at('splintering', 'hitSpell', 1154670, 1112857),
  line('bane', 'hitSpell', 1154671, 1154671),
  // ---- Hit area.
  at('hitColdArea', 'hitArea', 1079693, 1060416),
  at('hitEnergyArea', 'hitArea', 1079694, 1060418),
  at('hitFireArea', 'hitArea', 1079695, 1060419),
  at('hitPhysicalArea', 'hitArea', 1079696, 1060428),
  at('hitPoisonArea', 'hitArea', 1079697, 1060429),
  // ---- Resists: a refined piece's line says the resistance first.
  line('resistCold', 'resists', 1079761, [1060445, 1153739], true),
  line('resistEnergy', 'resists', 1079762, [1060446, 1153738], true),
  line('resistFire', 'resists', 1079763, [1060447, 1153737], true),
  line('resistPhysical', 'resists', 1079764, [1060448, 1153735], true),
  line('resistPoison', 'resists', 1079765, [1060449, 1153736], true),
  // ---- Stats.
  at('strBonus', 'stats', 1079767, 1060485),
  at('dexBonus', 'stats', 1079732, 1060409),
  at('intBonus', 'stats', 1079756, 1060432),
  at('hitsBonus', 'stats', 1079404, 1060431),
  at('stamBonus', 'stats', 1079405, 1060484),
  at('manaBonus', 'stats', 1079406, 1060439),
  at('regenHits', 'stats', 1075627, 1060444),
  at('regenStam', 'stats', 1079411, 1060443),
  at('regenMana', 'stats', 1079410, 1060440),
  // ---- Slayers: a weapon's slayer line, or a talisman's.
  line('slayerReptilianDeath', 'slayer1', 1079751, 1060473),
  line('slayerDragonSlaying', 'slayer1', 1061284, 1060462),
  line('slayerLizardmanSlaughter', 'slayer1', 1079738, 1060467),
  line('slayerOphidian', 'slayer1', 1079740, 1060469),
  line('slayerSnakesBane', 'slayer1', 1079744, 1060475),
  line('slayerArachnidDoom', 'slayer1', 1079747, 1060458),
  line('slayerScorpionsBane', 'slayer1', 1079743, 1060474),
  line('slayerSpidersDeath', 'slayer1', 1079746, 1060477),
  line('slayerTerathan', 'slayer1', 1079753, 1060478),
  line('slayerRepond', 'slayer2', 1079750, 1060472),
  line('slayerBat', 'slayer2', 1072506, 1072506),
  line('slayerBear', 'slayer2', 1072504, 1072504),
  line('slayerBeetle', 'slayer2', 1072508, 1072508),
  line('slayerBird', 'slayer2', 1072509, 1072509),
  line('slayerBovine', 'slayer2', 1072512, 1072512),
  line('slayerFlame', 'slayer2', 1072511, 1072511),
  line('slayerGoblin', 'slayer2', 1095010, 1095010),
  line('slayerIce', 'slayer2', 1072510, 1072510),
  line('slayerMage', 'slayer2', 1072507, 1072507),
  line('slayerOgreTrashing', 'slayer2', 1079739, 1060468),
  line('slayerOrcSlaying', 'slayer2', 1079741, 1060470),
  line('slayerTrollSlaughter', 'slayer2', 1079754, 1060480),
  line('slayerVermin', 'slayer2', 1072505, 1072505),
  { key: 'slayerUndead', category: 'slayer2', label: 1079752, match: { misc: 'undead' } },
  line('slayerWolf', 'slayer2', 1075462, [1075462, 1072513]),
  line('slayerExorcism', 'slayer3', 1079748, 1060461),
  line('slayerGargoylesFoe', 'slayer3', 1079737, 1060466),
  line('slayerFey', 'slayer3', 1154652, 1070855),
  line('slayerElementalBan', 'slayer3', 1079749, 1060464),
  line('slayerVacuum', 'slayer3', 1079733, 1060457),
  line('slayerBloodDrinking', 'slayer3', 1079734, 1060459),
  line('slayerEarthShatter', 'slayer3', 1079735, 1060463),
  line('slayerFlameDousing', 'slayer3', 1079736, 1060465),
  line('slayerElementalHealth', 'slayer3', 1079742, 1060471),
  line('slayerSummerWind', 'slayer3', 1079745, 1060476),
  line('slayerWaterDissipation', 'slayer3', 1079755, 1060481),
  // ---- The skill a weapon is used with.
  ...(['swords', 'macing', 'fencing', 'archery', 'throwing'] as const).map((name): Criterion => ({
    key: `requiredSkill:${name}`,
    category: 'requiredSkill',
    label: SKILL[name],
    match: { weaponSkill: SKILL[name] },
  })),
  // ---- The skills it raises, in six groups.
  ...skills('skill1', ['swords', 'fencing', 'macing', 'magery', 'musicianship']),
  ...skills('skill2', ['wrestling', 'tactics', 'taming', 'provocation', 'spiritSpeak']),
  ...skills('skill3', ['stealth', 'parry', 'meditation', 'animalLore', 'discordance', 'focus']),
  ...skills('skill4', [
    'stealing',
    'anatomy',
    'evalInt',
    'veterinary',
    'necromancy',
    'bushido',
    'mysticism',
  ]),
  ...skills('skill5', [
    'healing',
    'resist',
    'peacemaking',
    'archery',
    'chivalry',
    'ninjitsu',
    'throwing',
  ]),
  ...skills('skill6', ['lumberjacking', 'snooping', 'mining']),
];

export const CRITERION = new Map(CRITERIA.map((one) => [one.key, one]));

/** The client's first word for a skill: the rest follow in its own order. */
export const SKILL_WORDS = 1044060;
