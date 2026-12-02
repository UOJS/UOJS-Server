import type { Being, EraKey, Spot, Thing, Weapon } from '@uojs/server/scripting';

/**
 * Skill masteries: what they are. A mastery is a skill's path, chosen by a
 * player: while it is theirs, they may use its abilities, which are cast
 * from the Book of Masteries as spells are (spells 701 on, each of its
 * mastery's skill), and their skill is the stronger for it. Not a script
 * itself (it begins with an underscore); the masteries system keeps who has
 * which and casts them (masteries.ts), and the abilities are spells
 * (game/spells/masteries).
 *
 * Stygian Abyss's are the bard's three, from Publish 66 (27 May 2010):
 * Provocation, Peacemaking and Discordance, each with two abilities, and
 * each won by a quest at Britain's Conservatory of Music
 * (quests/bard-masteries.ts).
 *
 * Time of Legends' (Publish 90, 8 October 2015) are those of sixteen other
 * skills: Magery, Mysticism, Necromancy, Spellweaving, Bushido, Chivalry,
 * Ninjitsu, Archery, Fencing, Mace Fighting, Swordsmanship, Throwing,
 * Parrying, Poisoning, Wrestling and Animal Taming. Each has three
 * abilities, active or passive: most two of their own and a passive shared
 * with others of their kind (Enchanted Summoning for the four casters,
 * Intuition for the three warriors' arts, Warrior's Gifts for the five
 * weapons); Bushido's passives are two, Anticipate Hit and Intuition, and
 * Parrying's three abilities are all its own. Each is learnt in three
 * volumes, each from a primer (I, II and III: "no cumulative requirement",
 * so a volume III may be read first), and how far it is learnt is how
 * strong its abilities are; the active abilities are cast
 * (mastery-abilities.ts), and the passives hold while it is the mastery one
 * is on (masteries.ts).
 */

/** One mastery: a skill's path. */
export interface MasteryInfo {
  /** The skill, as the game names it. */
  readonly skill: string;
  /** The title its master may be known by: "the Exhilarator". */
  readonly title: string;
  /** The client's words for the mastery, by number, for the book's tooltip. */
  readonly cliloc: number;
  /** The client's words that tell of its title, in the titles menu (game/social/titles.ts). */
  readonly description: number;
  /** Its abilities, by spell number, in the book's order: those that are cast or readied. */
  readonly abilities: readonly number[];
  /** Its passive abilities, by spell number: in the book, never cast, holding while it is one's mastery. */
  readonly passives?: readonly number[];
  /** A bard's: played on an instrument, by Musicianship as well as the skill. */
  readonly bard?: true;
  readonly since: EraKey;
}

/** The Book of Masteries' graphic, its first ability and its room. */
export const BOOK_OF_MASTERIES = 0x225a;
export const FIRST_ABILITY = 701;
export const BOOK_ROOM = 45;
/** The least a mastery's skill must be to use its abilities, and to be offered its quest. */
export const MASTERY_SKILL = 90;

/** The bard masteries' abilities, by spell number. */
export const INSPIRE = 701,
  INVIGORATE = 702,
  RESILIENCE = 703,
  PERSEVERANCE = 704,
  TRIBULATION = 705,
  DESPAIR = 706;

/** Time of Legends' abilities, by spell number (the client's: counted from one, as with every school). */
export const DEATH_RAY = 707,
  ETHEREAL_BURST = 708,
  NETHER_BLAST = 709,
  MYSTIC_WEAPON = 710,
  COMMAND_UNDEAD = 711,
  CONDUIT = 712,
  MANA_SHIELD = 713,
  SUMMON_REAPER = 714,
  ENCHANTED_SUMMONING = 715,
  ANTICIPATE_HIT = 716,
  WARCRY = 717,
  INTUITION = 718,
  REJUVENATE = 719,
  HOLY_FIST = 720,
  SHADOW = 721,
  WHITE_TIGER_FORM = 722,
  FLAMING_SHOT = 723,
  PLAYING_THE_ODDS = 724,
  THRUST = 725,
  PIERCE = 726,
  STAGGER = 727,
  TOUGHNESS = 728,
  ONSLAUGHT = 729,
  FOCUSED_EYE = 730,
  ELEMENTAL_FURY = 731,
  CALLED_SHOT = 732,
  WARRIORS_GIFTS = 733,
  SHIELD_BASH = 734,
  BODY_GUARD = 735,
  HEIGHTENED_SENSES = 736,
  TOLERANCE = 737,
  INJECTED_STRIKE = 738,
  POTENCY = 739,
  RAMPAGE = 740,
  FISTS_OF_FURY = 741,
  KNOCKOUT = 742,
  WHISPERING = 743,
  COMBAT_TRAINING = 744,
  BOARDING = 745;

/** The passive abilities, by spell number, with their names. */
export const PASSIVES: ReadonlyMap<number, string> = new Map([
  [ENCHANTED_SUMMONING, 'Enchanted Summoning'],
  [ANTICIPATE_HIT, 'Anticipate Hit'],
  [INTUITION, 'Intuition'],
  [WARRIORS_GIFTS, "Warrior's Gifts"],
  [POTENCY, 'Potency'],
  [KNOCKOUT, 'Knockout'],
  [BOARDING, 'Boarding'],
]);

/** One of Time of Legends' masteries. */
const tol = (
  skill: string,
  title: string,
  cliloc: number,
  description: number,
  abilities: readonly number[],
  passives: readonly number[],
): MasteryInfo => ({ skill, title, cliloc, description, abilities, passives, since: 'tol' });

export const MASTERIES: readonly MasteryInfo[] = [
  {
    skill: 'Provocation',
    title: 'the Exhilarator',
    cliloc: 1151946,
    description: 1115706,
    abilities: [INSPIRE, INVIGORATE],
    bard: true,
    since: 'sa',
  },
  {
    skill: 'Peacemaking',
    title: 'the Galvanizer',
    cliloc: 1151947,
    description: 1115707,
    abilities: [RESILIENCE, PERSEVERANCE],
    bard: true,
    since: 'sa',
  },
  {
    skill: 'Discordance',
    title: 'the Desponder',
    cliloc: 1151945,
    description: 1115708,
    abilities: [TRIBULATION, DESPAIR],
    bard: true,
    since: 'sa',
  },
  // Time of Legends' (Publish 90): the casters', the warriors' arts', the weapons' and the rest, with the titles of its notes.
  tol(
    'Magery',
    'the Marvelous',
    1155771,
    1156303,
    [DEATH_RAY, ETHEREAL_BURST],
    [ENCHANTED_SUMMONING],
  ),
  tol(
    'Mysticism',
    'the Enigmatic',
    1155772,
    1156316,
    [NETHER_BLAST, MYSTIC_WEAPON],
    [ENCHANTED_SUMMONING],
  ),
  tol(
    'Necromancy',
    'the Undying',
    1155773,
    1156311,
    [COMMAND_UNDEAD, CONDUIT],
    [ENCHANTED_SUMMONING],
  ),
  tol(
    'Spellweaving',
    'the Mysterious',
    1155774,
    1156315,
    [MANA_SHIELD, SUMMON_REAPER],
    [ENCHANTED_SUMMONING],
  ),
  tol('Bushido', 'the Disciplined', 1155775, 1156313, [WARCRY], [ANTICIPATE_HIT, INTUITION]),
  tol('Chivalry', 'the Courageous', 1155776, 1156312, [REJUVENATE, HOLY_FIST], [INTUITION]),
  tol('Ninjitsu', 'the Unseen', 1155777, 1156314, [SHADOW, WHITE_TIGER_FORM], [INTUITION]),
  tol('Archery', 'the Exact', 1155786, 1156305, [FLAMING_SHOT, PLAYING_THE_ODDS], [WARRIORS_GIFTS]),
  tol('Fencing', 'the Needle', 1155778, 1156309, [THRUST, PIERCE], [WARRIORS_GIFTS]),
  tol('Mace Fighting', 'the Crushing', 1155779, 1156308, [STAGGER, TOUGHNESS], [WARRIORS_GIFTS]),
  tol('Swordsmanship', 'the Blade', 1155780, 1156307, [ONSLAUGHT, FOCUSED_EYE], [WARRIORS_GIFTS]),
  tol('Throwing', 'the Precise', 1155781, 1156317, [ELEMENTAL_FURY, CALLED_SHOT], [WARRIORS_GIFTS]),
  tol(
    'Parrying',
    'the Deflector',
    1155782,
    1156302,
    [SHIELD_BASH, BODY_GUARD, HEIGHTENED_SENSES],
    [],
  ),
  tol('Poisoning', 'the Lethal', 1155783, 1156304, [TOLERANCE, INJECTED_STRIKE], [POTENCY]),
  tol('Wrestling', 'the Champion', 1155784, 1156310, [RAMPAGE, FISTS_OF_FURY], [KNOCKOUT]),
  tol(
    'Animal Taming',
    'the Beastmaster',
    1155785,
    1156306,
    [WHISPERING, COMBAT_TRAINING],
    [BOARDING],
  ),
];

/** The masteries that are learnt from primers: every one but a bard's. */
export const PRIMER_MASTERIES: readonly MasteryInfo[] = MASTERIES.filter((one) => !one.bard);

/** A mastery primer (0x1E22), from Time of Legends on: one volume of one mastery, read once. */
export const MASTERY_PRIMER = 0x1e22;
/** How long a mastery may not be switched again, once switched to another, in seconds (Publish 90). */
export const SWITCH_WAIT = 600;
/** The volumes' names, as a primer's tooltip says them. */
export const VOLUME_NAMES = ['', 'I', 'II', 'III'] as const;

/** A mastery by its skill, any case. */
export const masteryOf = (skill: string): MasteryInfo | undefined =>
  MASTERIES.find((one) => one.skill.toLowerCase() === skill.trim().toLowerCase());
/** The mastery an ability is of, by its spell number. */
export const masteryOfAbility = (spell: number): MasteryInfo | undefined =>
  MASTERIES.find((one) => one.abilities.includes(spell));
/** The masteries a passive ability is of (Enchanted Summoning is the four casters'). */
export const masteriesOfPassive = (spell: number): MasteryInfo[] =>
  MASTERIES.filter((one) => one.passives?.includes(spell));

/** A song or ability someone has going, as the rest of the game is told of it. */
export interface ActiveAbility {
  readonly spell: number;
  readonly name: string;
  readonly caster: number;
  /** Whom it is on, for one aimed at someone (Tribulation, Despair). */
  readonly target?: number;
  /** Those it is on now, for one on the caster's party. */
  readonly affected: readonly number[];
  /** Mana each tick of two seconds takes, as things stand. */
  readonly upkeep: number;
  /** Ticks left, for one that has so many. */
  readonly rounds?: number;
}

/** What the masteries system offers the rest of the game, as "masteries". */
export interface Masteries {
  /** The mastery someone is on, by its skill; nothing if none. */
  current(who: Being | Readonly<Record<string, unknown>>): string | undefined;
  /** How far someone has learnt a mastery (3 for a bard's, won whole by its quest); 0 if not at all. */
  level(who: Being | Readonly<Record<string, unknown>>, skill: string): number;
  /**
   * Learns a mastery to a level and makes it theirs; before Time of Legends,
   * when masteries could not be switched, any other is forgotten. From Time
   * of Legends every mastery learnt is kept, and with `keep` (a primer read)
   * the one they are on stays theirs. Nothing for a skill with no mastery of
   * the world's era. Whether it changed.
   */
  learn(who: Being, skill: string, level?: number, by?: string, keep?: boolean): boolean;
  /** Takes someone's mastery from them, ending what they have going. Whether they had one. */
  forget(who: Being, by?: string): boolean;
  /**
   * From Time of Legends: puts someone on a mastery they have learnt, as the
   * Book of Masteries' Switch Mastery does (ninety points learnt of its
   * skill; ten minutes before they may switch again, unless `by` staff), or
   * off theirs (nothing, at no wait: Publish 96). Why not, said to them; or
   * nothing if done.
   */
  choose(who: Being, skill: string | undefined, by?: string): string | undefined;
  /** The seconds before someone may switch their mastery again; 0 if they may. */
  switchWait(who: Being): number;
  /** Reads a primer someone holds: its volume learnt, if it is not already. Whether it was. */
  readPrimer(who: Being, primer: Thing): boolean;
  /** Makes a primer in someone's pack (their bank if it is full): of a skill and volume, or at random as the drops are (I one time in two, II three in ten, III one in five). */
  givePrimer(to: Being, skill?: string, volume?: number): Thing | undefined;
  /**
   * A passive's strength for someone, by its number, while they are on a
   * mastery it is of; 0 if not: Enchanted Summoning's bonus, Anticipate
   * Hit's chance, Intuition's mana, Warrior's Gifts' level, Potency's chance,
   * Knockout's per cent (`pvp` against a player), Boarding's stalls.
   */
  passive(who: Being, spell: number, pvp?: boolean): number;
  /** Poison about to take hold of someone at a level: what it becomes under Tolerance (a level less, for stamina), or -1 if it does not take hold. */
  tolerate(who: Being, level: number): number;
  /** Why someone may not use an ability now, said or to be said; nothing if they may. Asked as it is begun. */
  castProblem(caster: Being, spell: number): string | undefined;
  /** The casting roll, once the time is up: the instrument played, the skill tried. Whether it came off. */
  roll(caster: Being, spell: number): boolean;
  /** Ends a song or ability of someone's if they have it going: casting it again halts it. Whether they had. */
  halt(caster: Being, spell: number): boolean;
  /** Why someone will not do as the target of an ability aimed at a foe; nothing if they will. */
  targetProblem(caster: Being, spell: number, target: Being): string | undefined;
  /** An ability has come off: it begins, on the caster's party or on its target. */
  begin(caster: Being, spell: number, target?: Being): void;
  /** The share of a wound's, a bleeding's or a curse's time a bard's Resilience takes off someone's (0 to 1). */
  resilience(who: Being): number;
  /** Whether a poison fails to take hold of someone under a bard's Resilience: a chance in four. */
  shrugsPoison(who: Being): boolean;
  /** What someone has going, and what is on them. */
  active(who: Being): ActiveAbility[];
  on(who: Being): { spell: number; name: string; caster: number }[];
  /**
   * The bard skills' share of a mastery, to someone using one of them: the
   * chance added to its success (five in a hundred, ten for the mastery's
   * own; twice that under the Virtuoso's bonus) and the seconds taken off the
   * wait after (one, two for its own).
   */
  bardBonus(who: Being, skill: string): { chance: number; seconds: number };
  /** A bard's skill used to good effect, for the mastery quests: what was discorded or calmed, or set upon what. */
  played(
    by: Being,
    skill: 'Discordance' | 'Peacemaking' | 'Provocation',
    target: Being,
    upon?: Being,
  ): void;
  /** Whether provoking a creature upon another is one of the quests' (rabbits upon a wandering healer), which may be done to those not to be harmed. */
  questProvoke(by: Being, creature: Being, upon: Being): boolean;
  /** A Virtuoso's piece used: its Bard Mastery Bonus for a minute. */
  virtuoso(by: Being, piece: Thing): void;
  /** For the panel: someone's mastery, title, what they have going and the Virtuoso's bonus. */
  describe(
    who: Being | undefined,
    saved: Readonly<Record<string, unknown>>,
  ): Record<string, unknown>;
}

export const masteries = (who: Being): Masteries | undefined =>
  who.engine.service<Masteries>('masteries');

/** What an ability's casting was aimed at: someone, or a spot. */
export interface MasteryAim {
  being?: Being;
  spot?: Spot;
}

/**
 * What the abilities of Time of Legends' masteries offer (mastery-abilities.ts),
 * as "mastery-abilities": to the masteries system, which casts them, and to
 * the fight, magic and the rest, which they reach into. Nothing before Time
 * of Legends, when the system is not running.
 */
export interface MasteryArts {
  /** Why someone may not begin an ability now, said or to be said; nothing if they may (the path and skill are asked first, by masteries.ts). */
  castProblem(caster: Being, spell: number): string | undefined;
  /** Why an ability will not do as aimed; nothing if it will. */
  aimProblem(caster: Being, spell: number, aim: MasteryAim): string | undefined;
  /** An ability has come off: it begins. */
  begin(caster: Being, spell: number, aim: MasteryAim): void;
  /** Ends a toggle of someone's, cast again. Whether they had it going. */
  halt(caster: Being, spell: number): boolean;
  /** A move of a mastery's (Pierce, Stagger, Onslaught, Fists of Fury), readied from the book or let go if it was. */
  ready(who: Being, spell: number): void;
  /** The mastery move someone has readied, by its number, if it still holds. */
  readied(who: Being): number | undefined;
  /** A weapon's special move or a Bushido or Ninjitsu move has been readied: a mastery move lets go, and Injected Strike ends. */
  moveChosen(who: Being): void;
  /** Ends everything of someone's (as their mastery changes). */
  endAll(who: Being): void;

  // ---- the fight ----
  /** What someone's abilities make of a blow about to land: a share of its weight, the most it may be before (`before`) or after armour, and whether it is all physical. */
  forBlow(
    attacker: Being,
    target: Being,
  ): { scalar: number; cap?: number; before?: number; physical?: boolean } | undefined;
  /** Whether a blow at someone is evaded whole (the white tiger's). */
  evades(defender: Being): boolean;
  /** A blow has landed and done its harm. */
  landed(attacker: Being, target: Being, weapon: Weapon, harm: number): void;
  /** A swing has missed. */
  missed(attacker: Being, target: Being): void;
  /** A blow of `attacker`'s was parried by `defender`. */
  parried(attacker: Being, defender: Being): void;
  /** How far someone's weapon reaches now (Playing the Odds halves a bow's). */
  reach(who: Being, weapon: Weapon, reach: number): number;
  /** Parrying's chance added, from 0 to 1 (Heightened Senses). */
  parryBonus(who: Being): number;
  /** What is added to someone's Defense Chance Increase cap (the white tiger's five). */
  defendCap(who: Being): number;
  /** The skill someone's blows are struck with, where a Mystic Weapon has Mysticism stand in. */
  attackSkill(who: Being, skill: string): string;

  // ---- elsewhere ----
  /** A spell of someone's failed (Rampage ends); a harmful spell of theirs came off (Rampage grows). */
  castFailed(caster: Being): void;
  harmfulCast(caster: Being): void;
  /** Poison about to take hold at a level: a level less under Tolerance, for stamina, or -1 if none. */
  tolerate(who: Being, level: number): number;
  /** How much harder someone is to find while hidden, from 0 to 1 (Shadow). */
  shadow(who: Being): number;
  /** A targeted spell of a necromancer's has been cast on someone in their Conduit: the others in it, each with the strength (0 to 1) it reaches them at. */
  conduit(caster: Being, target: Being): { being: Being; strength: number }[];
  /** Someone's abilities going, and those on them, for the panel. */
  describe(who: Being): Record<string, unknown>;
  /** Whether someone has an ability of theirs going, by its number (Injected Strike readied, Combat Training kept up), and its upkeep a tick. */
  going(who: Being, spell: number): { upkeep: number } | undefined;
}

export const masteryArts = (who: Being): MasteryArts | undefined =>
  who.engine.service<MasteryArts>('mastery-abilities');
