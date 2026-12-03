import type { EraKey } from '@uojs/server/scripting';

/**
 * The tables of Time of Legends' animal training (Publish 97, 27 April 2017;
 * pet-training.ts does it): what each kind may be taught, between how many
 * of its master's hands (control slots) it takes, what each property costs
 * in training points and how high it goes, and the client's words for each.
 *
 * Each kind's definition is the game's: its classes (magical, necromantic,
 * of Tokuno, sticky-skinned, clawed, tailed, insectoid), the schools of
 * magic and fighting masteries it may learn (one at a time), the special
 * abilities, special moves and area effects it may be given, and its least
 * and most slots. Where accounts of it disagree, the one that holds together
 * is taken:
 *
 * - The kinds whose weaker ones take a slot fewer when tamed (the
 *   nightmare, najasaurus, rune beetle, greater dragon, frost dragon, white
 *   wyrm, reptalon, dragon turtle hatchling, phoenix, frost mite, skree, high
 *   plains boura, lesser hiryu, dire wolf, dragon wolf and blood fox) have their least
 *   slots one above where a weak one comes: a greater dragon takes five, or
 *   four for a weak one, not three. One server lowers a least already
 *   lowered.
 * - The beetle, iron beetle, deathwatch beetle and frost mite are insects
 *   and not magical: their special abilities are the insects' (Mana Drain,
 *   Repel, Searing Wounds, Rune Corruption), not the fire beetle's breath
 *   and fire, which one server gives every insect.
 * - Vice vs Virtue's war steeds may be trained (the war ostard as a clawed
 *   beast): one server makes the definition and throws it away.
 *
 * Kinds of Endless Journey's years (the triton, the eowmu, the coconut
 * crabs and the skeletal cat) are here for that era and not before; so are
 * the palomino and the lasher, first trained with Publish 100, which raised
 * the windrunner's most slots from three to four. And what those years
 * changed of kinds already trainable is theirs too (`later`): the ki-rin and
 * the unicorn may learn Battle Defense, the nightmare too; the vollem, till
 * then trainable in nothing, takes two to five slots and learns magic, moves
 * and an area effect; the windrunner learns the hell cat's magic, special
 * abilities and moves; the triceratops learns more masteries, special
 * abilities, moves and an area effect; the capybara and the wildfire ostard
 * are trainable.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export type PetClass =
  | 'untrainable'
  | 'magical'
  | 'necromantic'
  | 'tokuno'
  | 'sticky skin'
  | 'clawed'
  | 'tailed'
  | 'insectoid'
  | 'restricted';

/** The schools of magic and the fighting masteries ("magical abilities"), in the game's order. */
export const MAGICAL_ABILITIES = [
  'piercing',
  'bashing',
  'slashing',
  'battle defense',
  'wrestling mastery',
  'poisoning',
  'bushido',
  'ninjitsu',
  'discordance',
  'magery mastery',
  'mysticism',
  'spellweaving',
  'chivalry',
  'necromage',
  'necromancy',
  'magery',
] as const;
export type MagicalAbility = (typeof MAGICAL_ABILITIES)[number];
/** The five that are fighting masteries, not schools of magic: a pet with one has no special moves of its own beyond theirs. */
export const FIGHTING_MASTERIES: readonly MagicalAbility[] = [
  'piercing',
  'bashing',
  'slashing',
  'battle defense',
  'wrestling mastery',
];
/** The skill each fighting mastery uses the masteries of (game/skills/mastery-abilities.ts). */
export const MASTERY_SKILL: Readonly<Partial<Record<MagicalAbility, string>>> = {
  piercing: 'Fencing',
  bashing: 'Mace Fighting',
  slashing: 'Swordsmanship',
  'battle defense': 'Parrying',
  'wrestling mastery': 'Wrestling',
};

export interface TrainingDefinition {
  readonly classes: readonly PetClass[];
  readonly magical: readonly MagicalAbility[];
  /** The library's special abilities (_creature-abilities.ts), the special moves (game/combat/weapon-abilities.ts) and the area effects it may be given. */
  readonly special: readonly string[];
  readonly moves: readonly string[];
  readonly area: readonly string[];
  /** The least and most of its master's hands it may take. */
  readonly slots: readonly [min: number, max: number];
  /** The era it is trainable from, where later than Time of Legends. */
  readonly since?: EraKey;
  /** Its least and most slots before an era that changed them: the windrunner's three before Endless Journey (Publish 100). */
  readonly slotsBefore?: {
    readonly until: EraKey;
    readonly slots: readonly [min: number, max: number];
  };
  /** What it may be taught from a later era on, in place of what is said above: the vollem, first trainable beyond its slots in Endless Journey's years. */
  readonly later?: { readonly since: EraKey } & Partial<
    Pick<TrainingDefinition, 'classes' | 'magical' | 'special' | 'moves' | 'area' | 'slots'>
  >;
}

/** A kind's definition as an era has it: with what a later era changed (`later`), and its slots of an earlier one (`slotsBefore`). */
export function definitionIn(
  def: TrainingDefinition,
  atLeast: (era: EraKey) => boolean,
): TrainingDefinition {
  let now = def;
  if (def.later && atLeast(def.later.since)) {
    const { since: _, ...changed } = def.later;
    now = { ...now, ...changed };
  }
  if (def.slotsBefore && !atLeast(def.slotsBefore.until))
    now = { ...now, slots: def.slotsBefore.slots };
  return now;
}

const def = (
  classes: readonly PetClass[],
  magical: readonly MagicalAbility[],
  special: readonly string[],
  moves: readonly string[],
  area: readonly string[],
  min: number,
  max: number,
  more: Pick<TrainingDefinition, 'since' | 'slotsBefore' | 'later'> = {},
): TrainingDefinition => ({ classes, magical, special, moves, area, slots: [min, max], ...more });

/** The special abilities each kind may be taught, in packages as the game has them. */
const SPECIAL = {
  AnimalStandard: ['ManaDrain', 'Repel', 'SearingWounds'],
  BaneDragon: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'VenomousBite',
    'ViciousBite',
  ],
  BitingAnimal: ['ManaDrain', 'Repel', 'SearingWounds', 'VenomousBite', 'ViciousBite'],
  BitingClawedAndTailed: [
    'VenomousBite',
    'ViciousBite',
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
  ],
  BitingStickySkin: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'StickySkin',
    'VenomousBite',
    'ViciousBite',
  ],
  BitingTailed: ['VenomousBite', 'ViciousBite', 'TailSwipe'],
  Clawed: ['ManaDrain', 'Repel', 'SearingWounds', 'GraspingClaw'],
  ClawedAndNecromantic: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'LifeLeech',
  ],
  ClawedAndTailed: ['ManaDrain', 'Repel', 'SearingWounds', 'GraspingClaw', 'TailSwipe'],
  ClawedTailedAndMagical1: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
  ],
  ClawedTailedAndMagical2: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'StealLife',
  ],
  CoconutCrab: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'ManaDrain',
    'RagingBreath',
    'Repel',
    'SearingWounds',
    'VenomousBite',
    'ViciousBite',
  ],
  DreadSpider: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'LifeLeech',
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'VenomousBite',
    'ViciousBite',
  ],
  GrizzledMare: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LifeLeech',
    'LightningForce',
    'ManaDrain',
    'RagingBreath',
    'Repel',
    'SearingWounds',
    'StealLife',
    'VenomousBite',
    'ViciousBite',
  ],
  Imp: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'LifeLeech',
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
    'ViciousBite',
  ],
  Insectoid: ['ManaDrain', 'Repel', 'SearingWounds', 'RuneCorruption'],
  MagicalInsectoid: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'RuneCorruption',
    'AngryFire',
    'DragonBreath',
    'Inferno',
    'RagingBreath',
  ],
  Phoenix: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'GraspingClaw',
    'Inferno',
    'LightningForce',
    'ManaDrain',
    'RagingBreath',
    'Repel',
    'SearingWounds',
    'VenomousBite',
    'ViciousBite',
  ],
  SabreTri: ['SearingWounds', 'TailSwipe'],
  SkeletalCat: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
    'ViciousBite',
    'VenomousBite',
    'LifeLeech',
  ],
  StickySkin: ['ManaDrain', 'Repel', 'SearingWounds', 'StickySkin'],
  Tailed: ['ManaDrain', 'Repel', 'SearingWounds', 'TailSwipe'],
  TailedAndStickySkin: [
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'TailSwipe',
    'StickySkin',
    'VenomousBite',
    'ViciousBite',
  ],
  Triton: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'ManaDrain',
    'RagingBreath',
    'Repel',
    'SearingWounds',
    'StealLife',
    'StickySkin',
    'TailSwipe',
    'VenomousBite',
    'ViciousBite',
  ],
  TsukiWolf: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'RagingBreath',
    'LifeLeech',
    'ManaDrain',
    'Repel',
    'SearingWounds',
    'GraspingClaw',
    'TailSwipe',
  ],
  Unicorn: [
    'AngryFire',
    'ConductiveBlast',
    'DragonBreath',
    'Inferno',
    'LightningForce',
    'ManaDrain',
    'RagingBreath',
    'Repel',
    'SearingWounds',
    'StealLife',
  ],
} as const;
/** The area effects. */
const AREA = {
  Area1: ['EssenceOfEarth', 'ExplosiveGoo', 'AuraOfEnergy'],
  Area2: [
    'EssenceOfEarth',
    'ExplosiveGoo',
    'AuraOfEnergy',
    'AuraOfNausea',
    'EssenceOfDisease',
    'PoisonBreath',
  ],
  Area3: ['AuraOfNausea', 'EssenceOfDisease', 'PoisonBreath'],
  Area4: ['AuraOfEnergy', 'ExplosiveGoo', 'AuraOfNausea', 'PoisonBreath', 'EssenceOfDisease'],
  Area5: ['ExplosiveGoo', 'AuraOfNausea', 'PoisonBreath', 'EssenceOfDisease'],
  Disease: ['AuraOfNausea', 'EssenceOfDisease'],
  Earthen: ['EssenceOfEarth', 'ExplosiveGoo'],
  ExplosiveGoo: ['ExplosiveGoo'],
} as const;
/** The special moves, by the game's numbering of its lists. */
const MOVES = {
  1: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  2: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  3: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  4: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  5: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  6: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Disarm',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  7: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  9: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'Block',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  10: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'PsychicAttack',
    'TalonStrike',
  ],
  11: [
    'ArmorIgnore',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
  12: [
    'ArmorIgnore',
    'ArmorPierce',
    'Bladeweave',
    'BleedAttack',
    'ColdWind',
    'ConcussionBlow',
    'CrushingBlow',
    'Dismount',
    'Feint',
    'ForceOfNature',
    'FrenziedWhirlwind',
    'MortalStrike',
    'NerveStrike',
    'ParalyzingBlow',
    'PsychicAttack',
    'TalonStrike',
  ],
} as const satisfies Readonly<Record<number, readonly string[]>>;
/** The schools of magic and the fighting masteries each kind may be taught. */
const MAGIC = {
  CoconutCrab: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  ColdDrake: ['poisoning', 'discordance', 'mysticism', 'spellweaving', 'chivalry'],
  Cusidhe: [
    'wrestling mastery',
    'poisoning',
    'discordance',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  Dragon1: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  Dragon2: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  DragonWolf: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
  ],
  DreadSpider: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'bushido',
    'ninjitsu',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
    'necromage',
    'necromancy',
  ],
  DreadWarhorse: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
    'necromage',
    'necromancy',
  ],
  GreaterDragon: [
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  GrizzledMare: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'necromage',
    'necromancy',
  ],
  Hellcat: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'poisoning',
    'necromage',
    'necromancy',
  ],
  Hiryu: [
    'wrestling mastery',
    'poisoning',
    'bushido',
    'ninjitsu',
    'discordance',
    'spellweaving',
    'chivalry',
  ],
  LavaLizard: ['bashing', 'bushido', 'ninjitsu', 'chivalry'],
  RuneBeetle: ['discordance', 'magery mastery', 'mysticism', 'spellweaving', 'chivalry'],
  SabreToothedTiger: ['piercing', 'bashing', 'poisoning'],
  StandardClawedOrTailed: ['piercing', 'bashing', 'slashing', 'wrestling mastery', 'poisoning'],
  StygianDrake: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  Tokuno1: [
    'poisoning',
    'bushido',
    'ninjitsu',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  Triceratops: ['bashing', 'slashing', 'wrestling mastery', 'poisoning'],
  Triton: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'bushido',
    'ninjitsu',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
  ],
  TsukiWolf: [
    'wrestling mastery',
    'poisoning',
    'bushido',
    'ninjitsu',
    'discordance',
    'mysticism',
    'spellweaving',
    'chivalry',
    'necromage',
    'necromancy',
  ],
  Variety1: ['piercing', 'bashing', 'slashing', 'wrestling mastery'],
  Variety2: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
    'necromage',
    'necromancy',
  ],
  Variety3: [
    'piercing',
    'bashing',
    'slashing',
    'battle defense',
    'wrestling mastery',
    'poisoning',
    'discordance',
    'magery mastery',
    'mysticism',
    'spellweaving',
    'chivalry',
    'necromage',
    'necromancy',
  ],
  Vartiety: ['piercing', 'slashing', 'wrestling mastery'],
  Wolf: [
    'piercing',
    'bashing',
    'slashing',
    'wrestling mastery',
    'poisoning',
    'bushido',
    'ninjitsu',
    'necromage',
    'necromancy',
  ],
} as const satisfies Readonly<Record<string, readonly MagicalAbility[]>>;

/** Each kind that may be trained, by its key ("cusidhe"); a kind not here cannot be. */
export const TRAINING: Readonly<Record<string, TrainingDefinition>> = {
  alligator: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    4,
  ),
  bakekitsune: def(
    ['tokuno', 'clawed', 'tailed'],
    MAGIC.Tokuno1,
    SPECIAL.ClawedTailedAndMagical2,
    MOVES[2],
    AREA.Area1,
    3,
    5,
  ),
  banedragon: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Dragon1,
    SPECIAL.BaneDragon,
    MOVES[2],
    AREA.Area2,
    3,
    5,
  ),
  battlechickenlizard: def(['untrainable'], [], [], [], [], 1, 1),
  bird: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  blackbear: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  bloodfox: def([], ['poisoning'], [], MOVES[3], [], 2, 3),
  boar: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  brownbear: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  bull: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 4),
  bullfrog: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  cat: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[4], [], 1, 3),
  chicken: def(['clawed'], [], SPECIAL.Clawed, [], [], 1, 2),
  chickenlizard: def(['untrainable'], [], [], [], [], 1, 1),
  leatherwolf: def([], [], [], [], [], 1, 1),
  colddrake: def(
    [],
    MAGIC.ColdDrake,
    [],
    MOVES[2],
    ['AuraOfEnergy', 'ExplosiveGoo', 'EssenceOfEarth'],
    3,
    5,
  ),
  corrosiveslime: def(['sticky skin'], [], [], [], [], 1, 3),
  cougar: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    3,
  ),
  cow: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  crimsondrake: def([], MAGIC.Dragon2, [], MOVES[2], AREA.Area1, 2, 5),
  cusidhe: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Cusidhe,
    SPECIAL.ClawedTailedAndMagical2,
    MOVES[5],
    AREA.Area1,
    3,
    5,
  ),
  deathwatchbeetle: def(['insectoid'], ['poisoning'], SPECIAL.Insectoid, MOVES[5], [], 1, 4),
  desertostard: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  dimetrosaur: def([], ['poisoning'], [], [], [], 3, 5),
  direwolf: def(
    ['necromantic', 'tokuno', 'clawed'],
    MAGIC.Wolf,
    SPECIAL.ClawedAndNecromantic,
    MOVES[1],
    [],
    1,
    4,
  ),
  dog: def(['tailed'], MAGIC.StandardClawedOrTailed, SPECIAL.Tailed, MOVES[1], [], 1, 3),
  dragon: def(['magical', 'clawed', 'tailed'], MAGIC.Dragon2, [], MOVES[2], AREA.Area1, 4, 5),
  dragonturtlehatchling: def(['magical', 'tailed'], [], [], [], [], 5, 5),
  dragonwolf: def([], MAGIC.DragonWolf, [], MOVES[1], [], 4, 5),
  drake: def(['magical', 'tailed'], [], [], [], [], 2, 5),
  dreadspider: def(
    ['magical', 'necromantic', 'tokuno'],
    MAGIC.DreadSpider,
    SPECIAL.DreadSpider,
    MOVES[2],
    AREA.Area2,
    3,
    5,
  ),
  dreadwarhorse: def(
    ['magical', 'necromantic'],
    MAGIC.DreadWarhorse,
    ['DragonBreath'],
    MOVES[2],
    AREA.Area2,
    3,
    5,
  ),
  eagle: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  ferret: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  firebeetle: def(
    ['magical', 'insectoid'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.MagicalInsectoid,
    MOVES[1],
    AREA.Area5,
    1,
    5,
  ),
  firesteed: def(['magical'], MAGIC.Dragon2, [], MOVES[2], AREA.Area1, 2, 5),
  forestostard: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  frenziedostard: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  frostdragon: def([], [], [], [], [], 5, 5),
  frostdrake: def([], [], [], [], [], 3, 5),
  frostmite: def(['insectoid'], ['poisoning'], SPECIAL.Insectoid, MOVES[1], [], 3, 5),
  frostspider: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[2], [], 1, 4),
  gallusaurus: def([], ['poisoning'], [], MOVES[1], [], 3, 5),
  gaman: def(['tailed'], ['poisoning'], SPECIAL.Tailed, MOVES[1], [], 1, 4),
  beetle: def(['insectoid'], MAGIC.StandardClawedOrTailed, SPECIAL.Insectoid, MOVES[1], [], 1, 5),
  gianticeworm: def(['tailed'], MAGIC.Variety1, SPECIAL.BitingTailed, MOVES[2], AREA.Area3, 1, 2),
  giantrat: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  giantspider: def([], MAGIC.Variety1, SPECIAL.BitingAnimal, MOVES[1], AREA.Area3, 1, 3),
  gianttoad: def(
    ['sticky skin'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.StickySkin,
    MOVES[1],
    [],
    1,
    3,
  ),
  goat: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  gorilla: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  greathart: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  greaterdragon: def(['magical', 'clawed', 'tailed'], MAGIC.GreaterDragon, [], [], [], 5, 5),
  greatermongbat: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  greywolf: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    3,
  ),
  grizzlybear: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  hellhound: def(
    ['necromantic', 'tokuno', 'clawed', 'tailed'],
    MAGIC.Wolf,
    [],
    MOVES[1],
    AREA.ExplosiveGoo,
    2,
    4,
  ),
  hellcat: def(
    ['necromantic', 'clawed', 'tailed'],
    MAGIC.Hellcat,
    [],
    MOVES[1],
    AREA.ExplosiveGoo,
    2,
    3,
  ),
  highplainsboura: def(['tailed'], MAGIC.StandardClawedOrTailed, [], MOVES[1], [], 3, 5),
  hind: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  hiryu: def(
    ['magical', 'tokuno', 'clawed', 'tailed'],
    MAGIC.Hiryu,
    [],
    MOVES[7],
    AREA.Area1,
    3,
    5,
  ),
  horse: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  imp: def(
    ['magical', 'necromantic', 'clawed', 'tailed'],
    MAGIC.Variety2,
    SPECIAL.Imp,
    MOVES[2],
    AREA.Area2,
    2,
    4,
  ),
  ironbeetle: def(
    ['insectoid'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.Insectoid,
    MOVES[1],
    [],
    2,
    5,
  ),
  jackrabbit: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 2),
  kirin: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Dragon2,
    SPECIAL.ClawedTailedAndMagical2,
    MOVES[2],
    AREA.Area1,
    2,
    5,
    { later: { since: 'ej', magical: MAGIC.Dragon1 } },
  ),
  // Publish 100: "The Palomino Horse & Lasher can now be trained."
  lasher: def(['magical'], [], [], [], [], 2, 4, { since: 'ej' }),
  lavalizard: def(
    ['magical', 'tokuno', 'clawed', 'tailed'],
    MAGIC.LavaLizard,
    [],
    MOVES[6],
    AREA.Area1,
    1,
    4,
  ),
  lesserhiryu: def(
    ['magical', 'tokuno', 'clawed', 'tailed'],
    MAGIC.Tokuno1,
    [],
    MOVES[7],
    AREA.Area1,
    2,
    5,
  ),
  lion: def(
    ['clawed', 'tailed'],
    ['poisoning'],
    SPECIAL.BitingClawedAndTailed,
    MOVES[1],
    AREA.Area3,
    2,
    5,
  ),
  llama: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[9], [], 1, 3),
  lowlandboura: def(['tailed'], MAGIC.StandardClawedOrTailed, SPECIAL.Tailed, MOVES[1], [], 2, 3),
  mongbat: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  mountaingoat: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  najasaurus: def(
    ['sticky skin', 'tailed'],
    MAGIC.Variety1,
    SPECIAL.TailedAndStickySkin,
    MOVES[1],
    AREA.Area3,
    3,
    5,
  ),
  nightmare: def(['magical', 'necromantic'], MAGIC.Variety2, [], MOVES[2], AREA.Area1, 3, 5, {
    later: { since: 'ej', magical: MAGIC.Variety3 },
  }),
  osseinram: def([], MAGIC.Variety3, ['LifeLeech'], MOVES[12], AREA.Area2, 2, 5),
  packhorse: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  packllama: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  palomino: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3, {
    since: 'ej',
  }),
  panther: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    3,
  ),
  paralithode: def([], [], [], [], [], 1, 1),
  paroxysmusswampdragon: def(['untrainable'], [], [], [], [], 1, 1),
  phoenix: def(['magical', 'clawed'], MAGIC.Dragon1, SPECIAL.Phoenix, MOVES[1], AREA.Area2, 4, 5),
  pig: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  platinumdrake: def([], MAGIC.Dragon2, [], MOVES[2], AREA.Area1, 2, 5),
  polarbear: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  predatorhellcat: def(
    ['necromantic', 'clawed', 'tailed'],
    MAGIC.Hellcat,
    [],
    MOVES[1],
    AREA.ExplosiveGoo,
    2,
    3,
  ),
  rabbit: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 2),
  raptor: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    2,
    5,
  ),
  rat: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    2,
  ),
  reptalon: def(['magical', 'tailed'], MAGIC.Cusidhe, [], MOVES[10], AREA.Area2, 3, 5),
  ridablellama: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  ridgeback: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  ruddyboura: def(['tailed'], MAGIC.StandardClawedOrTailed, SPECIAL.Tailed, MOVES[1], [], 2, 3),
  runebeetle: def(['insectoid'], MAGIC.RuneBeetle, [], [], [], 4, 5),
  sabertoothedtiger: def(
    ['clawed', 'tailed'],
    MAGIC.SabreToothedTiger,
    SPECIAL.SabreTri,
    MOVES[1],
    [],
    2,
    5,
  ),
  saurosaurus: def(['tailed'], ['poisoning'], [], [], [], 3, 5),
  savageridgeback: def(['clawed'], [], [], [], [], 1, 3),
  scorpion: def(['tailed'], MAGIC.Variety1, SPECIAL.BitingTailed, MOVES[1], AREA.Area3, 1, 3),
  serpentinedragon: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Dragon2,
    [],
    MOVES[2],
    AREA.Area2,
    3,
    5,
  ),
  sewerrat: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[3],
    [],
    1,
    2,
  ),
  shadowwyrm: def(['necromantic', 'tailed'], [], [], [], [], 5, 5),
  sheep: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 2),
  silversteed: def([], [], [], [], [], 1, 2),
  skitteringhopper: def(
    ['clawed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.Clawed,
    MOVES[1],
    [],
    1,
    2,
  ),
  skree: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Dragon2,
    SPECIAL.ClawedTailedAndMagical1,
    MOVES[2],
    AREA.Area1,
    4,
    5,
  ),
  slime: def(['sticky skin'], MAGIC.Variety1, SPECIAL.BitingStickySkin, MOVES[1], AREA.Area3, 1, 2),
  slith: def(['clawed', 'tailed'], MAGIC.StandardClawedOrTailed, [], MOVES[1], [], 1, 4),
  snake: def(['tailed'], MAGIC.Variety1, SPECIAL.BitingTailed, MOVES[1], AREA.Area3, 1, 2),
  snowleopard: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    3,
  ),
  squirrel: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  stoneslith: def(['clawed', 'tailed'], ['poisoning'], [], [], [], 1, 5),
  stygiandrake: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.StygianDrake,
    SPECIAL.ClawedTailedAndMagical1,
    MOVES[2],
    AREA.Area1,
    4,
    5,
  ),
  swampdragon: def(['untrainable'], [], [], [], [], 1, 1),
  timberwolf: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 3),
  triceratops: def(['tailed'], MAGIC.Triceratops, SPECIAL.SabreTri, [], [], 3, 5, {
    later: {
      since: 'ej',
      magical: MAGIC.DragonWolf,
      special: ['ManaDrain', 'Repel', 'SearingWounds', 'TailSwipe', 'VenomousBite', 'ViciousBite'],
      moves: MOVES[1],
      area: AREA.Area3,
    },
  }),
  tropicalbird: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  tsukiwolf: def(
    ['magical', 'necromantic', 'tokuno', 'clawed', 'tailed'],
    MAGIC.TsukiWolf,
    SPECIAL.TsukiWolf,
    MOVES[2],
    AREA.Area1,
    3,
    5,
  ),
  turkey: def(['clawed'], MAGIC.StandardClawedOrTailed, SPECIAL.Clawed, MOVES[1], [], 1, 2),
  unicorn: def(['magical'], MAGIC.Dragon2, SPECIAL.Unicorn, MOVES[11], AREA.Area1, 2, 5, {
    later: { since: 'ej', magical: MAGIC.Dragon1, moves: MOVES[10] },
  }),
  vollem: def(['magical', 'tailed'], [], [], [], [], 3, 5, {
    later: {
      since: 'ej',
      magical: [
        'piercing',
        'bashing',
        'slashing',
        'battle defense',
        'wrestling mastery',
        'poisoning',
        'bushido',
        'ninjitsu',
        'discordance',
        'magery mastery',
        'mysticism',
        'spellweaving',
        'chivalry',
      ],
      moves: MOVES[1],
      area: AREA.Area2,
      slots: [2, 5],
    },
  }),
  walrus: def([], MAGIC.StandardClawedOrTailed, SPECIAL.AnimalStandard, MOVES[1], [], 1, 3),
  whitewolf: def(
    ['clawed', 'tailed'],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.ClawedAndTailed,
    MOVES[1],
    [],
    1,
    3,
  ),
  whitewyrm: def(
    ['magical', 'clawed', 'tailed'],
    MAGIC.Dragon1,
    SPECIAL.ClawedTailedAndMagical2,
    MOVES[2],
    AREA.Earthen,
    4,
    5,
  ),
  wildtiger: def(['clawed', 'tailed'], ['poisoning'], [], MOVES[3], [], 2, 5),
  wildwhitetiger: def(['clawed', 'tailed'], ['poisoning'], [], MOVES[3], [], 2, 5),
  wildblacktiger: def(['clawed', 'tailed'], ['poisoning'], [], MOVES[3], [], 2, 5),
  // Publish 100: "The Windrunner's max pet slot has been increased to 4", three before.
  windrunner: def(['necromantic', 'tailed'], [], [], [], [], 2, 4, {
    slotsBefore: { until: 'ej', slots: [2, 3] },
    later: {
      since: 'ej',
      magical: MAGIC.Hellcat,
      special: ['LifeLeech', 'ManaDrain', 'Repel', 'SearingWounds', 'TailSwipe'],
      moves: MOVES[1],
    },
  }),
  wolfspider: def([], MAGIC.Vartiety, SPECIAL.BitingAnimal, MOVES[1], AREA.Disease, 1, 3),
  triton: def([], MAGIC.Triton, SPECIAL.Triton, MOVES[9], AREA.Area2, 2, 5, { since: 'ej' }),
  eowmu: def(['clawed'], [], [], [], [], 1, 3, { since: 'ej' }),
  tigercub: def(['clawed', 'tailed'], [], [], [], [], 1, 3),
  grizzledmare: def(
    ['necromantic', 'clawed', 'tailed'],
    MAGIC.GrizzledMare,
    SPECIAL.GrizzledMare,
    MOVES[2],
    AREA.Area4,
    1,
    3,
  ),
  hungrycoconutcrab: def(
    [],
    MAGIC.StandardClawedOrTailed,
    SPECIAL.AnimalStandard,
    MOVES[1],
    [],
    1,
    2,
    { since: 'ej' },
  ),
  skeletalcat: def(
    ['necromantic', 'clawed', 'tailed'],
    MAGIC.Hellcat,
    SPECIAL.SkeletalCat,
    MOVES[4],
    AREA.Area3,
    2,
    4,
    { since: 'ej' },
  ),
  capybara: def(
    ['clawed'],
    ['piercing', 'bashing', 'slashing', 'wrestling mastery', 'poisoning'],
    SPECIAL.Clawed,
    MOVES[1],
    [],
    1,
    3,
    { since: 'ej' },
  ),
  wildfireostard: def(
    ['magical', 'clawed'],
    [
      'piercing',
      'bashing',
      'slashing',
      'wrestling mastery',
      'poisoning',
      'discordance',
      'magery mastery',
      'mysticism',
      'spellweaving',
      'chivalry',
    ],
    SPECIAL.Phoenix,
    MOVES[2],
    AREA.Area2,
    3,
    5,
    { since: 'ej' },
  ),
  coconutcrab: def([], MAGIC.CoconutCrab, SPECIAL.CoconutCrab, MOVES[2], AREA.Area2, 1, 3, {
    since: 'ej',
  }),
  // Vice vs Virtue's war steeds: the war ostard clawed, the war horse not.
  vvvwarostard: def(['clawed'], [], SPECIAL.Clawed, [], [], 1, 3),
  vvvwarhorse: def([], [], [], [], [], 1, 3),
};

/**
 * Publish 97's new tameables: "Shadow Wyrm, Phoenix, Dimetrosaur,
 * Gallusaurus, Saurosaurus, Serpentine Dragon, Najasaurus, Dread Spider,
 * Tsuki Wolf, Dragon Wolf, Frost Drake, Frost Dragon, Palamino Horse,
 * Sabre-Toothed Tiger, Triceratops, Lion, Blood Fox, Frost Mite, Ossein Ram,
 * Platinum Drake, Crimson Drake, Stygian Drake". Before Time of Legends none
 * of them may be tamed; nor the raptor, which Time of Legends made a tamer's
 * (its animal training has a table for it).
 */
export const TAMEABLE_FROM_TOL: ReadonlySet<string> = new Set([
  'shadowwyrm',
  'phoenix',
  'dimetrosaur',
  'gallusaurus',
  'saurosaurus',
  'serpentinedragon',
  'najasaurus',
  'dreadspider',
  'tsukiwolf',
  'dragonwolf',
  'frostdrake',
  'frostdragon',
  'palomino',
  'sabertoothedtiger',
  'triceratops',
  'lion',
  'bloodfox',
  'frostmite',
  'osseinram',
  'platinumdrake',
  'crimsondrake',
  'stygiandrake',
  'raptor',
]);

/**
 * The kinds a weak one of which takes a slot fewer when it is tamed: its numbers as it was made (each that is drawn
 * within a range, as its hit points and resistances are), on average a third of the way or less from its kind's least
 * to its most (a white wyrm's a quarter).
 */
export const SLOT_LOWERABLE: ReadonlySet<string> = new Set([
  'nightmare',
  'najasaurus',
  'runebeetle',
  'greaterdragon',
  'frostdragon',
  'whitewyrm',
  'reptalon',
  'dragonturtlehatchling',
  'phoenix',
  'frostmite',
  'skree',
  'highplainsboura',
  'lesserhiryu',
  'direwolf',
  'dragonwolf',
  'bloodfox',
]);
export const AVERAGE_THRESHOLD = 0.33;
/** Kinds whose weak ones must be weaker still to take a slot fewer. */
export const AVERAGE_THRESHOLDS: Readonly<Record<string, number>> = { whitewyrm: 0.25 };

/**
 * What some of Publish 97's creatures have of their own beyond their kinds'
 * scripts, as the game made them: the lion's Piercing (and with it Armor
 * Ignore, Bleed Attack and Paralyzing Blow), the sabre-toothed tiger's
 * Slashing, the triceratops's Piercing, the ossein ram's Battle Defense with
 * Mortal Strike and Life Leech, and the stygian drake's Magery Mastery.
 */
export const NATURAL: Readonly<
  Record<
    string,
    { magical?: MagicalAbility; special?: readonly string[]; moves?: readonly string[] }
  >
> = {
  lion: { magical: 'piercing', moves: ['ArmorIgnore', 'BleedAttack', 'ParalyzingBlow'] },
  sabertoothedtiger: { magical: 'slashing' },
  triceratops: { magical: 'piercing' },
  osseinram: { magical: 'battle defense', moves: ['MortalStrike'], special: ['LifeLeech'] },
  stygiandrake: { magical: 'magery mastery' },
};

// ---- training points --------------------------------------------------------------------------

export type PetStat =
  | 'str'
  | 'dex'
  | 'int'
  | 'hits'
  | 'stam'
  | 'mana'
  | 'regen hits'
  | 'regen stam'
  | 'regen mana'
  | 'base damage';
export const PET_STATS: readonly PetStat[] = [
  'str',
  'dex',
  'int',
  'hits',
  'stam',
  'mana',
  'regen hits',
  'regen stam',
  'regen mana',
  'base damage',
];
export const RESISTS = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;

/** The skills whose caps may be raised (by a power scroll), as the game lists them: the magic skills, then the combat skills. */
export const MAGIC_SKILLS = [
  'Magery',
  'Evaluating Intelligence',
  'Necromancy',
  'Spirit Speak',
  'Chivalry',
  'Focus',
  'Bushido',
  'Ninjitsu',
  'Spellweaving',
  'Mysticism',
  'Meditation',
  'Resisting Spells',
  'Discordance',
] as const;
export const COMBAT_SKILLS = ['Wrestling', 'Tactics', 'Anatomy', 'Parrying', 'Healing'] as const;

/** Something a property asks besides its own cost: a skill the pet must have (or the points are added), a move it is given. */
export interface Requirement {
  readonly skill?: string;
  readonly move?: string;
  readonly cost: number;
  readonly cliloc: number;
}

/**
 * A property that may be trained: what it is ("stat:str", "resist:fire",
 * "skill:Magery", "magic:piercing", "special:AngryFire", "area:AuraOfEnergy",
 * "move:ArmorIgnore"), how many points each of its value costs, its least
 * and most, the client's words for it and what it does, and what else it asks.
 */
export interface TrainingPoint {
  readonly id: string;
  readonly category:
    | 'stats'
    | 'resists'
    | 'magic skills'
    | 'combat skills'
    | 'magical'
    | 'special'
    | 'moves'
    | 'area';
  readonly weight: number;
  readonly start: number;
  readonly max: number;
  readonly cliloc: number;
  readonly description: number;
  readonly requirements?: readonly Requirement[];
}

const SKILL_CLILOCS: Readonly<Record<string, number>> = {
  Magery: 1002106,
  'Evaluating Intelligence': 1044076,
  Necromancy: 1044109,
  'Spirit Speak': 1044092,
  Chivalry: 1044111,
  Focus: 1044110,
  Bushido: 1044112,
  Ninjitsu: 1044113,
  Spellweaving: 1044114,
  Mysticism: 1044115,
  Meditation: 1044106,
  'Resisting Spells': 1044086,
  Wrestling: 1044103,
  Tactics: 1044087,
  Anatomy: 1044061,
  Parrying: 1002118,
  Healing: 1002082,
  Discordance: 1044075,
  Poisoning: 1044090,
  Hiding: 1002088,
};
const SKILL_WEIGHTS: Readonly<Record<string, number>> = {
  Magery: 0.5,
  'Evaluating Intelligence': 1,
  Necromancy: 0.5,
  'Spirit Speak': 1,
  Chivalry: 0.5,
  Focus: 0.1,
  Bushido: 0.5,
  Ninjitsu: 0.5,
  Spellweaving: 0.5,
  Mysticism: 0.5,
  Meditation: 0.1,
  'Resisting Spells': 0.1,
  Wrestling: 1,
  Tactics: 1,
  Anatomy: 0.1,
  Parrying: 0.1,
  Healing: 0.1,
  Discordance: 0.1,
};
/** The client's words for a skill, by its name. */
export const skillWords = (skill: string): number => SKILL_CLILOCS[skill] ?? 1044085;

/** The special moves a pet may be given, with the client's words for each and what it does. */
export const MOVE_WORDS: Readonly<Record<string, readonly [name: number, description: number]>> = {
  NerveStrike: [1028855, 1157436],
  WhirlwindAttack: [1028850, 1157437],
  TalonStrike: [1028856, 1157441],
  PsychicAttack: [1028864, 1157442],
  ArmorIgnore: [1028838, 1157443],
  ArmorPierce: [1028860, 1157444],
  Bladeweave: [1028861, 1157445],
  BleedAttack: [1028839, 1157446],
  Block: [1028853, 1157447],
  ConcussionBlow: [1028840, 1157448],
  CrushingBlow: [1028841, 1157449],
  Disarm: [1028842, 1157450],
  Dismount: [1028843, 1157451],
  DoubleStrike: [1028844, 1157452],
  Feint: [1028857, 1157454],
  ForceOfNature: [1028866, 1157455],
  FrenziedWhirlwind: [1028852, 1157456],
  MortalStrike: [1028846, 1157457],
  ParalyzingBlow: [1028848, 1157458],
  ColdWind: [1157402, 1157403],
};
/** A move that asks a skill: Bushido's or Ninjitsu's 500 points, where the pet has none of it ("Special Move Bladeweave now requires the additional Bushido skill when trained", Publish 98.1). */
const MOVE_NEEDS: Readonly<Record<string, string>> = {
  NerveStrike: 'Bushido',
  TalonStrike: 'Ninjitsu',
  Feint: 'Bushido',
  FrenziedWhirlwind: 'Ninjitsu',
  Bladeweave: 'Bushido',
  Block: 'Bushido',
};

/** The client's words for each magical ability: its name and what it does. */
export const MAGICAL_WORDS: Readonly<Record<MagicalAbility, readonly [number, number]>> = {
  piercing: [1157559, 1157392],
  bashing: [1157560, 1157471],
  slashing: [1157561, 1157396],
  'battle defense': [1157562, 1157395],
  'wrestling mastery': [1155784, 1157397],
  poisoning: [1002122, 1157389],
  bushido: [1044112, 1157383],
  ninjitsu: [1044113, 1157388],
  discordance: [1044075, 1157385],
  'magery mastery': [1155771, 1157472],
  mysticism: [1044115, 1157386],
  spellweaving: [1044114, 1157390],
  chivalry: [1044111, 1157384],
  necromage: [1157473, 1157474],
  necromancy: [1044109, 1157387],
  magery: [1002106, 1157391],
};
const req = (what: { skill?: string; move?: string }, cost: number): Requirement => ({
  ...what,
  cost,
  cliloc: what.skill ? skillWords(what.skill) : (MOVE_WORDS[what.move ?? '']?.[0] ?? 1028838),
});
const MAGICAL_NEEDS: Readonly<Record<MagicalAbility, readonly Requirement[]>> = {
  piercing: [
    req({ move: 'ArmorIgnore' }, 100),
    req({ move: 'ParalyzingBlow' }, 100),
    req({ move: 'BleedAttack' }, 100),
  ],
  bashing: [
    req({ move: 'MortalStrike' }, 100),
    req({ move: 'ConcussionBlow' }, 100),
    req({ move: 'Disarm' }, 100),
  ],
  slashing: [
    req({ skill: 'Bushido' }, 500),
    req({ move: 'ArmorIgnore' }, 100),
    req({ move: 'Disarm' }, 100),
    req({ move: 'NerveStrike' }, 100),
  ],
  'battle defense': [req({ move: 'Disarm' }, 100), req({ move: 'ParalyzingBlow' }, 100)],
  'wrestling mastery': [req({ move: 'Disarm' }, 100), req({ move: 'ParalyzingBlow' }, 100)],
  poisoning: [req({ skill: 'Poisoning' }, 100)],
  bushido: [req({ skill: 'Bushido' }, 500)],
  ninjitsu: [req({ skill: 'Ninjitsu' }, 500), req({ skill: 'Hiding' }, 100)],
  discordance: [req({ skill: 'Discordance' }, 500)],
  'magery mastery': [
    req({ skill: 'Magery' }, 100),
    req({ skill: 'Evaluating Intelligence' }, 1000),
  ],
  mysticism: [req({ skill: 'Mysticism' }, 500)],
  spellweaving: [req({ skill: 'Spellweaving' }, 500)],
  chivalry: [req({ skill: 'Chivalry' }, 500)],
  necromage: [
    req({ skill: 'Magery' }, 100),
    req({ skill: 'Necromancy' }, 100),
    req({ skill: 'Spirit Speak' }, 100),
    req({ skill: 'Evaluating Intelligence' }, 100),
  ],
  necromancy: [req({ skill: 'Necromancy' }, 100), req({ skill: 'Spirit Speak' }, 100)],
  magery: [],
};

/** The library's special abilities and area effects in the training window's order. */
export const SPECIAL_ORDER = [
  'AngryFire',
  'ConductiveBlast',
  'DragonBreath',
  'GraspingClaw',
  'Inferno',
  'LightningForce',
  'ManaDrain',
  'RagingBreath',
  'Repel',
  'SearingWounds',
  'StealLife',
  'VenomousBite',
  'ViciousBite',
  'RuneCorruption',
  'LifeLeech',
  'StickySkin',
  'TailSwipe',
] as const;
export const AREA_ORDER = [
  'AuraOfEnergy',
  'AuraOfNausea',
  'EssenceOfDisease',
  'EssenceOfEarth',
  'ExplosiveGoo',
  'PoisonBreath',
] as const;
/** The special abilities a pet with a fighting mastery may still be given ("rule breakers"). */
export const RULE_BREAKERS: ReadonlySet<string> = new Set([
  'SearingWounds',
  'TailSwipe',
  'DragonBreath',
  'LifeLeech',
  'ViciousBite',
]);
/** The library's words for its abilities, by key: name and description. */
export const ABILITY_WORDS: Readonly<Record<string, readonly [number, number]>> = {
  AngryFire: [1157412, 1157413],
  ConductiveBlast: [1157406, 1157407],
  DragonBreath: [1157414, 1157415],
  GraspingClaw: [1157400, 1157401],
  Inferno: [1157416, 1157417],
  LightningForce: [1157408, 1157409],
  ManaDrain: [1157432, 1157433],
  RagingBreath: [1157404, 1157405],
  Repel: [1157434, 1157435],
  SearingWounds: [1157422, 1157423],
  StealLife: [1157410, 1157411],
  VenomousBite: [1157430, 1157431],
  ViciousBite: [1157420, 1157421],
  RuneCorruption: [1157398, 1157399],
  LifeLeech: [1157424, 1157425],
  StickySkin: [1157426, 1157427],
  TailSwipe: [1157428, 1157429],
  AuraOfEnergy: [1157459, 1157460],
  AuraOfNausea: [1157467, 1157468],
  EssenceOfDisease: [1157469, 1157470],
  EssenceOfEarth: [1157465, 1157466],
  ExplosiveGoo: [1157463, 1157464],
  PoisonBreath: [1157475, 1157476],
  Anemia: [1153797, 0],
  BloodDisease: [1153798, 0],
  Webbing: [1153789, 0],
};

const stat = (
  id: PetStat,
  weight: number,
  max: number,
  cliloc: number,
  description: number,
): TrainingPoint => ({
  id: `stat:${id}`,
  category: 'stats',
  weight,
  start: 1,
  max,
  cliloc,
  description,
});

/** Every property that may be trained, in the order the training window lists them. */
export const TRAINING_POINTS: readonly TrainingPoint[] = [
  stat('str', 3, 700, 1061146, 1157507),
  stat('dex', 0.1, 150, 1061147, 1157508),
  stat('int', 0.5, 700, 1061148, 1157509),
  stat('hits', 3, 1100, 1061149, 1157510),
  stat('stam', 0.5, 150, 1061150, 1157511),
  stat('mana', 0.5, 1500, 1061151, 1157512),
  stat('regen hits', 18, 20, 1075627, 1157513),
  stat('regen stam', 12, 30, 1079411, 1157514),
  stat('regen mana', 12, 30, 1079410, 1157515),
  stat('base damage', 5, 22, 1157506, 1157516),
  ...RESISTS.map((kind, i): TrainingPoint => ({
    id: `resist:${kind}`,
    category: 'resists',
    weight: 3,
    start: 1,
    max: 80,
    cliloc: 1061158 + i,
    description: 1157517 + i,
  })),
  ...[...MAGIC_SKILLS, ...COMBAT_SKILLS].map((skill): TrainingPoint => ({
    id: `skill:${skill}`,
    category: (COMBAT_SKILLS as readonly string[]).includes(skill)
      ? 'combat skills'
      : 'magic skills',
    weight: SKILL_WEIGHTS[skill] ?? 1,
    start: 50,
    max: 200,
    cliloc: skillWords(skill),
    description: 1157522,
  })),
  ...MAGICAL_ABILITIES.filter((one) => one !== 'magery').map((one): TrainingPoint => ({
    id: `magic:${one}`,
    category: 'magical',
    weight: 1,
    start: 1,
    max: 1,
    cliloc: MAGICAL_WORDS[one][0],
    description: MAGICAL_WORDS[one][1],
    requirements: MAGICAL_NEEDS[one],
  })),
  ...SPECIAL_ORDER.map((key): TrainingPoint => ({
    id: `special:${key}`,
    category: 'special',
    weight: 1,
    start: 100,
    max: 100,
    cliloc: ABILITY_WORDS[key]![0],
    description: ABILITY_WORDS[key]![1],
  })),
  ...AREA_ORDER.map((key): TrainingPoint => ({
    id: `area:${key}`,
    category: 'area',
    weight: 1,
    start: 100,
    max: 100,
    cliloc: ABILITY_WORDS[key]![0],
    description: ABILITY_WORDS[key]![1],
  })),
  ...Object.entries(MOVE_WORDS).map(([move, [cliloc, description]]): TrainingPoint => ({
    id: `move:${move}`,
    category: 'moves',
    weight: 1,
    start: 100,
    max: 100,
    cliloc,
    description,
    ...(MOVE_NEEDS[move] ? { requirements: [req({ skill: MOVE_NEEDS[move] }, 500)] } : {}),
  })),
];
const POINTS = new Map(TRAINING_POINTS.map((point) => [point.id, point]));
export const trainingPoint = (id: string): TrainingPoint | undefined => POINTS.get(id);

/** The training window's words for each category (as its tooltips and the planning window name them). */
export const CATEGORY_WORDS: Readonly<Record<TrainingPoint['category'], number>> = {
  stats: 1114262,
  resists: 1154539,
  'magic skills': 1157495,
  'combat skills': 1157496,
  magical: 1157481,
  special: 1157480,
  moves: 1157479,
  area: 1157482,
};

/** The most the weights of stats, of hit points, stamina and mana, and of resistances may come to together. */
export const STAT_WEIGHT_CAP = 2300;
export const VITAL_WEIGHT_CAP = 3300;
export const RESIST_WEIGHT_CAP = 1095;

/** A pet's base damage, by its step (1 to 22) as training raises it: four levels as it goes from one slot to two, and so on up to five. */
export const DAMAGE_TABLE: readonly (readonly [number, number])[] = [
  [0, 1],
  [2, 3],
  [3, 4],
  [4, 6],
  [5, 7],
  [6, 9],
  [7, 10],
  [9, 12],
  [9, 13],
  [11, 15],
  [12, 16],
  [13, 18],
  [14, 19],
  [15, 21],
  [16, 22],
  [18, 24],
  [18, 25],
  [19, 26],
  [20, 28],
  [21, 29],
  [23, 31],
  [24, 33],
];
/** The most base damage step a pet may be trained to, by the slots it will take: "Mob base damage per second capped based on slot level" (Publish 97). */
export const damageCapFor = (slots: number): number =>
  slots <= 2 ? 8 : slots === 3 ? 13 : slots === 4 ? 17 : 22;
/** The step a creature's base damage stands at: the last whose least is at or under its own (the first for one of one or less). */
export function damageStepOf(least: number): number {
  if (least <= 1) return 1;
  let step = 1;
  for (let i = 0; i < DAMAGE_TABLE.length; i++) if (DAMAGE_TABLE[i]![0] <= least) step = i + 1;
  return step;
}

/** The training points a pet begins training with: more for one that may go from one slot to two or three. */
export function startingPoints(slots: number, min: number, max: number): number {
  if (slots !== min) return 1501;
  if (min === 1 && max === 2) return 2556;
  if (min === 1 && max === 3) return 2381;
  return 1501;
}

/** How much more taming it takes to control a pet after a training: 21 the first time it takes another slot, 22 after; 3 the second training at a slot, 2 after. */
export function requirementIncrease(
  slotRaised: boolean,
  firstSlot: boolean,
  trainedThisLevel: number,
): number {
  if (slotRaised) return firstSlot ? 21 : 22;
  return trainedThisLevel === 1 ? 3 : 2;
}
/** The most taming any pet may take to control. */
export const MAX_TAME_REQUIREMENT = 108;

/** How far a pet's progress moves for a foe, by how hard it is to bard: a sixty-fourth of it, two and a half at most. */
export const advanceFor = (difficulty: number): number => Math.min(2.5, difficulty / 64);
/** How many times a pet may learn from one foe: always at one or two slots; at three, half of what would fill the bar; at four, a quarter; twice that in a Power Hour. */
export function gainsPerFoe(slots: number, advance: number, powerHour: boolean): number {
  if (slots <= 2) return Infinity;
  const gains = Math.trunc(100 / advance / (slots === 3 ? 2 : 4));
  return powerHour ? gains * 2 : gains;
}
/** Power Hour: an hour of it, once a day. */
export const POWER_HOUR_SECONDS = 3600;
export const POWER_HOUR_EVERY = 86_400;

/**
 * What each kind would sooner eat, as the lore window says it, where it is
 * not meat: fruits and vegetables (1049565), grains and hay (1049566), fish
 * (1049568), eggs (1044477), or none (3000340).
 */
export const PREFERRED_FOOD: Readonly<Record<string, number>> = Object.fromEntries([
  ...[
    'alligator',
    'bakekitsune',
    'bullfrog',
    'cat',
    'colddrake',
    'corrosiveslime',
    'cougar',
    'crimsondrake',
    'dragonturtlehatchling',
    'drake',
    'eagle',
    'ferret',
    'gianttoad',
    'korpre',
    'panther',
    'platinumdrake',
    'prisonrat',
    'rotworm',
    'snowleopard',
    'stygiandrake',
    'walrus',
    'yomotsuelder',
    'yomotsupriest',
    'yomotsuwarrior',
  ].map((kind) => [kind, 1049568]),
  ...['banedragon', 'golem'].map((kind) => [kind, 3000340]),
  ...[
    'bird',
    'blackbear',
    'boar',
    'brownbear',
    'coconutcrab',
    'cow',
    'cusidhe',
    'desertostard',
    'dimetrosaur',
    'dragonturtle',
    'eowmu',
    'factionwarhorse',
    'forestostard',
    'frenziedostard',
    'giantrat',
    'goat',
    'gorilla',
    'greathart',
    'grizzlybear',
    'highplainsboura',
    'hind',
    'holysteed',
    'horse',
    'hungrycoconutcrab',
    'jackrabbit',
    'kepetch',
    'kepetchambusher',
    'kirin',
    'lasher',
    'llama',
    'lowlandboura',
    'macaw',
    'mountaingoat',
    'packhorse',
    'packllama',
    'palomino',
    'paralithode',
    'pig',
    'plaguerat',
    'polarbear',
    'rabbit',
    'ridablellama',
    'ridgeback',
    'ruddyboura',
    'runebeetle',
    'savageridgeback',
    'sewerrat',
    'sheep',
    'shiprat',
    'silverbackgorilla',
    'slime',
    'squirrel',
    'triceratops',
    'unholysteed',
    'unicorn',
    'cowarhorse',
    'minaxwarhorse',
    'slwarhorse',
    'tbwarhorse',
    'vvvwarhorse',
  ].map((kind) => [kind, 1049565]),
  ...[
    'battlechickenlizard',
    'bull',
    'chicken',
    'clanribbonplaguerat',
    'gaman',
    'giantturkey',
    'rat',
    'turkey',
  ].map((kind) => [kind, 1049566]),
  ...['coralsnake', 'snake'].map((kind) => [kind, 1044477]),
]);
