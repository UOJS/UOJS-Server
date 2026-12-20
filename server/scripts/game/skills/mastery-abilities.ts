import {
  system,
  type Being,
  type Creature,
  type ResistKind,
  type Spot,
  type Thing,
  type Weapon,
} from '@uojs/server/scripting';
import { Sheet, previews, sample, selectList } from '../_ui/index.ts';
import type { BuffArgs, BuffIcons, BuffKind } from '../combat/_buff-icons.ts';
import { propertyOf } from '../items/_properties.ts';
import {
  BODY_GUARD,
  CALLED_SHOT,
  COMBAT_TRAINING,
  COMMAND_UNDEAD,
  CONDUIT,
  DEATH_RAY,
  ELEMENTAL_FURY,
  ETHEREAL_BURST,
  FISTS_OF_FURY,
  FLAMING_SHOT,
  FOCUSED_EYE,
  HEIGHTENED_SENSES,
  HOLY_FIST,
  INJECTED_STRIKE,
  KNOCKOUT,
  MANA_SHIELD,
  MASTERY_SKILL,
  MYSTIC_WEAPON,
  NETHER_BLAST,
  ONSLAUGHT,
  PIERCE,
  PLAYING_THE_ODDS,
  POTENCY,
  RAMPAGE,
  REJUVENATE,
  SHADOW,
  SHIELD_BASH,
  STAGGER,
  SUMMON_REAPER,
  THRUST,
  TOLERANCE,
  TOUGHNESS,
  WARCRY,
  WHISPERING,
  WHITE_TIGER_FORM,
  masteryOfAbility,
  type MasteryAim,
  type MasteryArts,
  type Masteries,
} from './_masteries.ts';
import { slays } from '../items/_slayers.ts';
import { spellDamageAgainst } from '../magic/_spell-focus.ts';
import type { Barding } from './barding.ts';

/**
 * The abilities of Time of Legends' sixteen masteries (Publish 90, 8 October
 * 2015), as its publishes up to 98 left them: each a spell of the Book of
 * Masteries, cast along the casting path (game/magic/magic.ts) once the masteries system
 * (masteries.ts) has found its caster on the mastery's path with ninety
 * points of its skill. What each needs, does and costs is here. How far the
 * mastery is learnt (its volume, one to three) makes it the stronger; the
 * numbers below speak of "the level" for it.
 *
 * Some are kept up, each tick taking its upkeep in mana (Lower Mana Cost
 * has its say): they end when the mana is short, the caster dies, leaves the
 * game, falls below ninety in the skill or leaves the mastery, or their foe
 * dies or goes beyond twelve tiles. Most are toggles, cast again to end them.
 * Four are moves readied from the book for the next blow, as Bushido's are,
 * and paid for as they land (Pierce, Stagger, Onslaught, Fists of Fury): one
 * excludes a weapon's special move and a Bushido or Ninjitsu move. Those that
 * work on a blow that lands do nothing on a blow that is a special move's
 * (Publish 90's second release).
 *
 * The casters':
 *
 * - Death Ray (Magery, 50 mana, 35 every three seconds): on a foe within
 *   twelve tiles who does not resist it, energy resistance less by a twelfth
 *   of Evaluating Intelligence, and every three seconds energy harm of
 *   Magery and Evaluating Intelligence (learnt) times eight tenths of the
 *   level, over 2.5 on a creature and 5.15 on a player, raised by Spell
 *   Damage Increase (held between players as any spell's). The mage is held
 *   to the spot: a step, or any harm, ends it.
 * - Ethereal Burst (Magery, no mana): all of one's mana back at once; not
 *   again for two hours, an hour from a hundred and thirty minutes from a
 *   hundred and twenty of Magery and Evaluating Intelligence over 2.1 and
 *   two for each level. Endless Journey has the live game's later rework:
 *   six tenths of Magery and four of Evaluating Intelligence, times the
 *   level over three, of mana back (no more than one's most), and not again
 *   for six hours, four at the second level and two at the third.
 * - Nether Blast (Mysticism, 40 mana, two seconds from Publish 96): five
 *   pieces of a field laid a quarter second apart from the mystic toward the
 *   spot, lasting a second and a fortieth of twice Mysticism and the better
 *   of Focus and Imbuing over three; each second whoever is within a tile of
 *   a piece takes Mysticism and twice the other over three, halved for a
 *   creature and over 3.5 for a player, give or take three, as chaos harm
 *   raised by Spell Damage Increase, a quarter of it in mana ripped from them
 *   to the mystic. One at a time.
 * - Mystic Weapon (Mysticism, 40 mana): the weapon in hand is struck with
 *   Mysticism where that is the better, and Mysticism is less by fifteen,
 *   ten or five by the level, for twice (Mysticism and a half, the better of
 *   Focus and Imbuing, and fifty a level) seconds, or until it leaves the hand.
 * - Command Undead (Necromancy, 40 mana, three seconds): an undead creature
 *   (one silver slays; not a champion, a renowned one or a named one) that
 *   serves nobody is the necromancer's, in two of their places, by a chance
 *   of Necromancy and Spirit Speak over two, three a level and one, against
 *   its difficulty to a bard, over fifty; failing, it is enraged at them. It
 *   is let go when the necromancer leaves the mastery.
 * - Conduit (Necromancy, 40 mana): a field of seven by seven where the
 *   necromancer points, for six seconds (four before Publish 96) and a
 *   thirty-sixth of Necromancy and Spirit Speak; a targeted Necromancy spell
 *   (not Blood Oath) cast at one in it reaches everyone else in it whom the
 *   necromancer may harm, at Necromancy, Spirit Speak and twenty a level
 *   over 3.75 per cent of its strength.
 * - Mana Shield (Spellweaving, 40 mana, a toggle): for ten minutes, a chance
 *   (Spellweaving and twenty for each point of arcane focus, over two, and
 *   twenty a level and twenty, over thirteen, per cent) that half of any harm
 *   is taken from mana instead.
 * - Summon Reaper (Spellweaving, 50 mana, five places): a reaper that never
 *   moves, for Spellweaving and twenty a point of focus over 240 times
 *   seventy-five seconds, its numbers raised by Spellweaving, forty a level
 *   and twenty a point of focus over a thousand; every two seconds poison
 *   harm of ten to twenty on everyone it may harm within four tiles.
 *
 * The warriors' arts':
 *
 * - Warcry (Bushido, 40 mana): for ten seconds, harm from anyone within a
 *   fortieth of (Bushido, the best weapon skill and forty a level, over
 *   three) tiles less by that over 2.4 per cent; not again for twenty
 *   minutes (an hour before Publish 92).
 * - Rejuvenate (Chivalry, 10 mana and 100 tithing points): a third of what
 *   someone lacks of hit points, stamina and mana for each level; by a
 *   chance of the paladin's karma in five thousand, their poison and curses
 *   lifted too. Not again for three hours, two from 110 and one from 120 of
 *   Chivalry, the best weapon skill and forty a level over three.
 * - Holy Fist (Chivalry, 50 mana from Publish 96, 100 tithing points, two
 *   and a half seconds): energy harm of Chivalry, the best weapon skill and
 *   forty a level over three, a thousandth of karma and up to five, half as
 *   much again on the undead, held to thirty-five on a player (Publish 92)
 *   and then raised by Spell Damage Increase; unless resisted, the target walks
 *   for a sixtieth of that many seconds.
 * - Shadow (Ninjitsu, 10 mana, 4 every two seconds, a toggle): for
 *   (Ninjitsu, Stealth and forty a level, over three) over 3.4 seconds the
 *   ninja is that over 150 harder to find hidden, and to be found out by
 *   harm; using it does not give them away.
 * - White Tiger Form (Ninjitsu, 10 mana): an animal form (game/combat/moves.ts), by
 *   Ninjitsu's chance from ninety to 127.5: twenty Defense Chance Increase
 *   and five more of its cap, the level and two in a hundred to evade a
 *   blow whole, and by (Ninjitsu, Stealth and forty a level, over three) over
 *   fifteen per cent a blow that bleeds, once a minute at most. Cast again,
 *   or Animal Form, ends it; it is only for one on the mastery (Publish 91).
 *
 * The weapons':
 *
 * - Flaming Shot (Archery, 30 mana, a bow): an arrow at each one it may harm
 *   within five tiles of where the archer points, each by the bow's chance to
 *   hit: fire harm of forty and a die of five, raised by intelligence over
 *   ten and Spell Damage Increase, by Tactics as a mage's by Evaluating
 *   Intelligence, and shared among them where there are more than two.
 * - Playing the Odds (Archery, 25 mana, a bow): for a minute the archer and
 *   the players of their party within twelve tiles swing faster and hit more
 *   often, by Archery and Tactics over two (over four, to thirty; over 2.667,
 *   to forty-five); the archer's bow reaches half as far; everyone they may
 *   harm within five tiles has their defence lowered. Not again for ninety
 *   seconds.
 * - Thrust (Fencing, 30 mana a blow, a toggle): each blow at one foe harder
 *   by six a level per cent, twice that the second time and three times the
 *   third, round again; and that foe's blows at the fencer softer by six a
 *   level per cent for eight seconds, more for each blow, to eighteen a
 *   level. Not where the fencer's Feint already softens them.
 * - Pierce (Fencing, a move, 20 mana): ten seconds of the foe's stamina
 *   drained, a tenth each second of (Fencing, Tactics and forty a level, over
 *   three) over three, give or take two.
 * - Stagger (Mace Fighting, a move, 20 mana): the blow half as hard again (a
 *   quarter on a player, and held to thirty-five), and the foe swings slower
 *   by half of (Mace Fighting, Tactics and forty a level, over three) per cent
 *   for ten seconds. Not again for two seconds.
 * - Toughness (Mace Fighting, 20 mana, 20 every three seconds, a toggle):
 *   hit points more by a quarter of (Mace Fighting, Tactics and forty a
 *   level, over three).
 * - Onslaught (Swordsmanship, a move, 20 mana): the foe's resistance to the
 *   weapon's chief kind of harm less by a twelfth of Swordsmanship and
 *   Tactics (half that on a player), for two seconds a level and one.
 * - Focused Eye (Swordsmanship, 20 mana, 20 every three seconds, a toggle):
 *   Hit Chance Increase of a twelfth of Swordsmanship, Tactics and forty a
 *   level.
 * - Elemental Fury (Throwing, 20 mana, a toggle): for (Throwing, Tactics and
 *   forty a level, over three) seconds each blow fills its foe's pool by its
 *   harm, at most a tenth of that; at sixty-nine the pool bursts, as harm of
 *   the weapon's chief kind: a sixth of it on a player (held to thirty-five),
 *   a third and forty to sixty on a creature.
 * - Called Shot (Throwing, 40 mana from Publish 96, 20 before): for ten
 *   seconds, the next blow's Hit Chance Increase is Tactics over 2.66 and its
 *   harm more by Throwing over 1.6 per cent, held to a hundred before
 *   armour on a player. Not again for a minute.
 *
 * The rest:
 *
 * - Shield Bash (Parrying, 40 mana, a second, a shield): for (the best hand
 *   weapon skill, Parrying and forty a level, over 360) times five seconds
 *   (at least three), the next blow that lands, or the next parried (the
 *   bash answers it), is all physical, seven times as hard times that (three,
 *   and held to thirty-five, on a player), and holds the foe fast for six
 *   times it in seconds (three on a player) unless they resist paralysis.
 * - Body Guard (Parrying, 40 mana, a second, a shield, a toggle): someone
 *   within eight tiles who accepts (a pet at once) is guarded ninety
 *   seconds: harm to them while the guard is within two tiles is less by
 *   (Parrying, the best weapon skill and forty a level, over three) over 2.4
 *   per cent, and the guard takes five per cent more than that of it.
 * - Heightened Senses (Parrying, 10 mana, 10 every three seconds, a second,
 *   a shield or a weapon, a toggle): Parrying's chance a tenth of (Parrying,
 *   the best weapon skill and forty a level, over three) per cent more.
 * - Tolerance (Poisoning, 20 mana, a toggle): a poison stronger than the one
 *   in them takes hold a level weaker (not at all, below lesser), for
 *   eighteen stamina or more by Poisoning and the level.
 * - Injected Strike (Poisoning, 30 mana, a second, a weapon): the next blow
 *   poisons as Infectious Strike does, whatever the weapon (one without
 *   poison is first given a potion's), and lowers the foe's poison
 *   resistance by thirty (half on a player, half from a ranged weapon) for
 *   seven seconds. A weapon's special move, or a Bushido or Ninjitsu move,
 *   ends it.
 * - Rampage (Wrestling, 20 mana, bare hands, a toggle): for a minute, each
 *   blow that lands, and each harmful spell, adds the level and one of Hit
 *   Point Regeneration (to eighteen), and the level of Stamina Regeneration
 *   (to twenty-four), Swing Speed Increase (to sixty) and Casting Focus (to
 *   twelve); a miss, a parried blow or a spell that fails ends it.
 * - Fists of Fury (Wrestling, a move, 20 mana, bare hands): for (Wrestling
 *   and the better of Anatomy and Evaluating Intelligence) over twenty-four
 *   seconds, the next one to harm the wrestler within two tiles is struck
 *   three times at once; if all three land, the third adds the level and
 *   one to seven times the level less one of direct harm. Not again for
 *   twenty seconds.
 * - Whispering (Animal Taming, 40 mana): for ten minutes, a chance of
 *   (Animal Taming, Animal Lore and forty a level, over three) over 1.26 per
 *   cent that a pet within twelve tiles that learns learns two to five
 *   tenths at once. Not again for thirty minutes; it gives the tamer away.
 * - Combat Training (Animal Taming, 40 mana, a toggle): one pet within eight
 *   tiles is trained, chosen from a window: Empowerment (the first level),
 *   Berserk (the second), Consume Damage (the third) and As One (the first;
 *   Publish 97). Its upkeep every two seconds is twelve, ten, eight or six
 *   by Animal Taming and half Animal Lore (below 150, 165 and 180, or
 *   above), twice for As One (from Endless Journey six more than once:
 *   Publish 108). Harm to the pet begins five seconds of storing
 *   it (for Berserk not within a minute of the last rage); then for ten (eight
 *   for Berserk) what was stored, as a share of two thirds of its most hit
 *   points, is the share: Empowerment makes all its harm that much more;
 *   Berserk its blows that much harder and harm to it that much less; Consume
 *   Damage, which takes no harm while storing it, gives it that share of
 *   forty-five Hit Chance Increase and thirty Hit Point Regeneration (its caps
 *   of Publish 98.1). As One shares harm to it among its master's pets within
 *   three tiles. It ends with the tamer dead, held fast or beyond twelve
 *   tiles (Publish 98.1).
 *
 * Each ability's icon is shown with its numbers; each is told as
 * `mastery.ability` (begun or ended).
 *
 * Left out, for no source gives numbers: Command Undead's life leech;
 * Berserk's lesser healing and its bar to Stealth; Injected Strike's poison
 * weakened by distance (Publish 90's fourth release); Shadow's passing
 * through others on Felucca. Saving Throw, the weapons' passive of Publishes
 * 90 to 95, is Warrior's Gifts here, as Publish 96 made it (masteries.ts).
 */

/** How far an ability on someone reaches, and how far a party's. */
const RANGE = 12;
/** From Endless Journey, As One's upkeep is Combat Training's and so much more (Publish 108). */
const AS_ONE_MORE_EJ = 6;
/** The weapon skills, for "the best weapon skill". */
const WEAPON_SKILLS = [
  'Swordsmanship',
  'Fencing',
  'Mace Fighting',
  'Archery',
  'Throwing',
  'Wrestling',
] as const;
const HAND_SKILLS = ['Swordsmanship', 'Fencing', 'Mace Fighting', 'Wrestling'] as const;
/** The undead no necromancer may command (named, or a quest's). */
const NO_COMMAND = new Set([
  'unfrozenmummy',
  'reddeath',
  'sirpatrick',
  'ladyjennifyr',
  'mastermikael',
  'masterjonath',
  'ladymarai',
  'niporailem',
  'pestilentbandage',
]);
/** What a Nether Blast's pieces and a Conduit's skulls look like. */
const NETHER_PIECE = 0x37cc;
const SKULLS = [0x1853, 0x1858] as const;
/** The mastery moves, which are readied as Bushido's are. */
const MOVES: ReadonlyMap<
  number,
  { name: string; skill: string; told: number; wrong: number; cooldown: number }
> = new Map([
  // You ready yourself to pierce your opponent! / You must have a fencing weapon equipped to use this ability.
  [PIERCE, { name: 'Pierce', skill: 'Fencing', told: 1155991, wrong: 1156005, cooldown: 0 }],
  // *You ready yourself to stagger your opponent!* / You must have a mace weapon equipped to use this ability!
  [
    STAGGER,
    { name: 'Stagger', skill: 'Mace Fighting', told: 1155980, wrong: 1155983, cooldown: 2 },
  ],
  // *You ready an onslaught!* / You must have a swordsmanship weapon equipped to use this ability.
  [
    ONSLAUGHT,
    { name: 'Onslaught', skill: 'Swordsmanship', told: 1156007, wrong: 1156006, cooldown: 0 },
  ],
  // You ready yourself to unleash your fists of fury! / You may not wield a weapon and use this ability.
  [
    FISTS_OF_FURY,
    { name: 'Fists of Fury', skill: 'Wrestling', told: 1155895, wrong: 1155979, cooldown: 20 },
  ],
]);
const MOVE_MANA = 20;
/** The trainings of Combat Training, in its window's order, with the level each needs and its words. */
const TRAININGS = [
  { key: 'empowerment', name: 'Empowerment', level: 1, cliloc: 1156109 },
  { key: 'berserk', name: 'Berserk', level: 2, cliloc: 1153271 },
  { key: 'consume damage', name: 'Consume Damage', level: 3, cliloc: 1156108 },
  { key: 'as one', name: 'As One', level: 1, cliloc: 1157544 },
] as const;
type Training = (typeof TRAININGS)[number]['key'];

/**
 * Body Guard's offer to a player, as the game sends it: who offers to guard
 * whom, Yes or No to choose between, and OKAY. It cannot be closed, and is
 * taken away when the offer lapses.
 */
export function bodyGuardSheet(view: { guard: string; protectee: string }): Sheet<'okay'> {
  return new Sheet<'okay'>({ width: 396, height: 218, frame: 3600, closable: false })
    .alpha(15, 15, 365, 190)
    .cliloc(30, 20, 360, 25, 1156099, 0x7fff) // Another player is offering to bodyguard you:
    .text(90, 55, `${view.guard} will body guard ${view.protectee}`, 1153)
    .radio(30, 110, 'yes', { on: true })
    .cliloc(65, 115, 300, 25, 1049444, 0x7fff) // Yes, I would like their protection.
    .radio(30, 145, 'no')
    .cliloc(65, 148, 300, 25, 1049445, 0x7fff) // No thanks, I can take care of myself.
    .button(160, 175, 'okay', [247, 248]);
}

/** Combat Training's Select Training, as the game sends it: the trainings the tamer's level offers. */
export const trainingSheet = (offered: readonly (typeof TRAININGS)[number][]): Sheet<Training> =>
  selectList<Training>({
    look: 'training',
    title: 1156113, // Select Training
    // Each training keeps its own button number, 1 to 4 in this order, whichever are offered.
    entries: offered.map((one) => ({
      value: one.key,
      cliloc: one.cliloc,
      id: TRAININGS.findIndex((training) => training.key === one.key) + 1,
    })),
  });

previews(
  'body guard offer',
  { 'a guard offered': () => bodyGuardSheet({ guard: sample.name(1), protectee: sample.name(2) }) },
  {
    description:
      "Parrying's mastery Body Guard, from Time of Legends: a player asked to be guarded.",
    file: import.meta.url,
  },
);
previews(
  'select training',
  {
    'every training': () => trainingSheet(TRAININGS),
    'the first level, no other pet': () =>
      trainingSheet(TRAININGS.filter((one) => one.level === 1 && one.key !== 'as one')),
  },
  {
    description:
      "Animal Taming's mastery Combat Training, from Time of Legends: the training the pet is given.",
    file: import.meta.url,
  },
);

/** An ability going: whose, which, on whom, its numbers, and how it is kept up. */
interface Going {
  readonly id: number;
  readonly spell: number;
  readonly name: string;
  readonly caster: number;
  target?: number;
  /** When it ends of itself, in the engine's seconds; nothing for one kept up as long as the mana lasts. */
  until?: number;
  /** Mana each tick, before Lower Mana Cost, and seconds between ticks. */
  readonly upkeep: number;
  readonly every: number;
  /** Said to the caster when the mana runs short. */
  readonly short?: number;
  /** Whether each tick gives the caster away. */
  readonly reveals: boolean;
  n: Record<string, number>;
  /** What else it keeps: pieces laid, a training, a spot. */
  extra: Record<string, unknown>;
  stop?: () => void;
  tick?: (going: Going, caster: Being) => void;
  ended?: (going: Going, caster: Being | undefined) => void;
}

interface Combat {
  damage(target: Being, amount: number, from?: Being, kinds?: Record<string, number>): void;
  harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
  setHits(who: Being, hits: number): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
  strikeAlso(attacker: Being, target: Being): void;
  swingAt(attacker: Being, target: Being, share: number): void;
  asSpell?<T>(run: () => T): T;
  bySpell?(): boolean;
}
interface CombatRules {
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  lower?(which: 'attack' | 'defend', target: Being, ranged?: boolean): void;
}
interface MagicRules {
  manaCost(caster: Being, mana: number, scalar?: number): number;
}
interface Pets {
  petsOf(master: Being): Being[];
  handsFull(master: Being): number;
  readonly hands: number;
  adopt(
    pet: Creature,
    master: Being,
    loyalty?: number,
    id?: number,
    terms?: { slots?: number },
  ): void;
  release(pet: Being): void;
  summon(
    caster: Being,
    kind: string,
    seconds: number,
    options?: { at?: Spot },
  ): Creature | undefined;
}
interface Parties {
  membersOf(who: Being): Being[];
}
interface Moves {
  current(who: Being): number | undefined;
  clear(who: Being): void;
  formOf?(who: Being): string | undefined;
  takeForm?(who: Being, key: string): boolean;
  endForm?(who: Being): boolean;
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  feint(defender: Being, attacker: Being): number;
  beginBleed?(attacker: Being, target: Being, splinter: boolean): boolean;
  paralysisImmune?(who: Being): boolean;
  spareParalysis?(who: Being, seconds: number): void;
}
interface Afflictions {
  poison(who: Being, level: number, by?: Being, sort?: 'darkglow' | 'parasitic'): boolean;
  cure(who: Being, by?: Being): boolean;
  free(who: Being): void;
  liftCurses(who: Being): void;
}
interface Necromancy {
  liftCurses(who: Being): void;
  breakOath(who: Being): void;
}

export default system(
  'mastery-abilities',
  ({
    engine,
    shard,
    provide,
    use,
    after,
    adjust,
    onHurt,
    onDeath,
    onLogout,
    onArrive,
    onGearChange,
  }) => {
    const now = (): number => engine.now();
    /** Where someone keeps the names of the resistance changes these abilities laid on them, so that reading the scripts again can take them off. */
    const RESIST_MODS = 'mastery resist mods';
    /** Lays a resistance change on someone (Death Ray's, Onslaught's, Injected Strike's), or takes it off, noting it with them. */
    function layResist(
      on: Being,
      key: string,
      change: Partial<Record<ResistKind, number>> | undefined,
    ): void {
      on.setResistMod(key, change);
      const kept = new Set(
        Array.isArray(on.data[RESIST_MODS]) ? (on.data[RESIST_MODS] as string[]) : [],
      );
      if (change) kept.add(key);
      else kept.delete(key);
      if (kept.size > 0) on.data[RESIST_MODS] = [...kept];
      else delete on.data[RESIST_MODS];
    }
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    const art = (): Masteries | undefined => use<Masteries>('masteries');
    const combat = (): Combat | undefined => use<Combat>('combat');
    /** Harm dealt as a spell's (Death Ray's, Nether Blast's), for what asks: the hidden it may reveal (game/combat/combat.ts). */
    const spell = (run: () => void): void =>
      void (combat()?.asSpell ? combat()!.asSpell!(run) : run());
    const pets = (): Pets | undefined => use<Pets>('pets');
    const moves = (): Moves | undefined => use<Moves>('moves');
    const specials = (): Specials | undefined => use<Specials>('weapon-abilities');
    const afflictions = (): Afflictions | undefined => use<Afflictions>('afflictions');
    const random = (least: number, most: number): number =>
      least + Math.floor(Math.random() * (most - least + 1));

    /** How far someone has learnt the mastery an ability is of. */
    const levelOf = (who: Being, skill: string): number =>
      who.isPlayer ? (art()?.level(who, skill) ?? 0) : 3;
    const best = (who: Being, skills: readonly string[] = WEAPON_SKILLS): number =>
      Math.max(...skills.map((skill) => who.skill(skill)));
    /** A mastery's usual sum: its skill, another and forty a level, over three. */
    const sum = (who: Being, skill: string, other: number, mastery = skill): number =>
      (who.skill(skill) + other + levelOf(who, mastery) * 40) / 3;
    const scaled = (caster: Being, mana: number): number =>
      use<MagicRules>('magic-rules')?.manaCost(caster, mana) ?? mana;
    const show = (who: Being, kind: BuffKind, args?: BuffArgs, seconds?: number): void =>
      icons()?.show(who, kind, {
        ...(args ? { args } : {}),
        ...(seconds !== undefined ? { seconds } : {}),
      });
    const hide = (who: Being, ...kinds: BuffKind[]): void => icons()?.hide(who, ...kinds);
    /** The better of Focus and Imbuing, which raises a mystic's abilities. */
    const boost = (who: Being): number => Math.max(who.skill('Focus'), who.skill('Imbuing'));
    const kindOf = (who: Being): string => (who.kind ?? '').toLowerCase().replace(/[^a-z]/g, '');
    const undead = (who: Being): boolean =>
      !who.isPlayer && slays('silver', kindOf(who), (era) => engine.era.atLeast(era));
    const here = (who: Being): Spot => ({ map: who.map, x: who.x, y: who.y, z: who.z });
    const thrown = (weapon: Weapon): boolean =>
      use<{ thrown(weapon: Weapon): boolean }>('throwing')?.thrown(weapon) ?? false;
    /** Whether someone holds a weapon of a skill (any weapon at all for Poisoning; bare hands for Wrestling). */
    const wields = (who: Being, skill: string): boolean => {
      if (!who.isPlayer) return true;
      const weapon = who.weapon;
      if (skill === 'Wrestling') return weapon.thing === undefined;
      if (skill === 'Poisoning') return weapon.thing !== undefined;
      if (skill === 'Archery')
        return weapon.skill === 'Archery' && weapon.ranged !== undefined && !thrown(weapon);
      return weapon.thing !== undefined && weapon.skill === skill;
    };
    const shielded = (who: Being): boolean => !who.isPlayer || who.shield !== undefined;
    /** Whether the blow on its way is a special move's, or a Bushido or Ninjitsu move's. */
    const specialBlow = (who: Being): boolean =>
      specials()?.chosen(who) !== undefined || moves()?.current(who) !== undefined;
    const announce = (caster: Being, name: string, ended: boolean, on?: Being): void =>
      engine.announce('mastery.ability', {
        ...engine.describe(caster),
        ability: name,
        ended,
        on: on ? engine.describe(on) : null,
      });

    // ---- waits after ---------------------------------------------------------------

    /** Until when each caster may not use each ability again, by "serial spell" and the game's clock. */
    const waits = new Map<string, number>();
    const waitKey = (who: Being, spell: number): string => `${who.serial} ${spell}`;
    /**
     * A player's waits of more than a few seconds are kept with the character too, by the world's
     * clock, so that Ethereal Burst's hours or Warcry's twenty minutes hold over a restart, a
     * reading of the scripts and a visit away: by ability, until when.
     */
    const KEPT_WAITS = 'mastery waits';
    const keptWaits = (who: Being): Record<string, number> => {
      const kept = who.isPlayer ? who.saved[KEPT_WAITS] : undefined;
      return kept && typeof kept === 'object' ? (kept as Record<string, number>) : {};
    };
    const setWait = (who: Being, spell: number, seconds: number): void => {
      // Staff wait ten seconds, to test with.
      const wait = who.staffRank > 0 ? Math.min(10, seconds) : seconds;
      waits.set(waitKey(who, spell), now() + wait);
      if (!who.isPlayer || wait <= 10) return;
      const real = engine.wallClock();
      const kept: Record<string, number> = {};
      for (const [id, until] of Object.entries(keptWaits(who)))
        if (Number(until) > real) kept[id] = Number(until);
      kept[String(spell)] = real + wait;
      who.save(KEPT_WAITS, kept);
    };
    /** The seconds someone has still to wait for an ability: by this run's clock where it knows of the wait, else by what is kept with them. */
    const waitLeft = (who: Being, spell: number): number => {
      const mine = waits.get(waitKey(who, spell));
      if (mine !== undefined) return mine - now();
      const kept = Number(keptWaits(who)[String(spell)] ?? 0);
      return Number.isFinite(kept) ? kept - engine.wallClock() : 0;
    };
    /** Every ability someone waits for, with the seconds left. */
    const waitsOf = (who: Being): { spell: number; left: number }[] => {
      const spells = new Set<number>(Object.keys(keptWaits(who)).map(Number));
      for (const key of waits.keys())
        if (key.startsWith(`${who.serial} `)) spells.add(Number(key.split(' ')[1]));
      return [...spells]
        .map((spell) => ({ spell, left: waitLeft(who, spell) }))
        .filter(({ left }) => left > 0);
    };
    /** Whether someone must wait, said in the client's words: in minutes past one, else in seconds. */
    function waiting(who: Being, spell: number): boolean {
      const left = waitLeft(who, spell);
      if (left <= 0) return false;
      if (left > 60)
        who.tellCliloc(1155787, undefined, { args: String(Math.trunc(left / 60)) }); // You must wait ~1_minutes~ minutes before you can use this ability.
      else who.tellCliloc(1079335, undefined, { args: left.toFixed(2) }); // You must wait ~1_seconds~ seconds before you can use this ability again.
      return true;
    }

    // ---- what is going ------------------------------------------------------------

    const goings = new Map<number, Going>();
    let nextId = 1;
    const goingsOf = (who: Being): Going[] =>
      [...goings.values()].filter((going) => going.caster === who.serial);
    const goingOf = (who: Being, spell: number): Going | undefined =>
      goingsOf(who).find((going) => going.spell === spell);
    const goingsOn = (who: Being, spell?: number): Going[] =>
      [...goings.values()].filter(
        (going) => going.target === who.serial && (spell === undefined || going.spell === spell),
      );

    function start(
      caster: Being,
      spell: number,
      options: {
        target?: Being;
        seconds?: number;
        upkeep?: number;
        every?: number;
        short?: number;
        reveals?: boolean;
        n?: Record<string, number>;
        extra?: Record<string, unknown>;
        tick?: Going['tick'];
        ended?: Going['ended'];
      },
    ): Going {
      const name = masteryAbilityName(spell);
      const going: Going = {
        id: nextId++,
        spell,
        name,
        caster: caster.serial,
        ...(options.target ? { target: options.target.serial } : {}),
        ...(options.seconds !== undefined ? { until: now() + options.seconds } : {}),
        upkeep: options.upkeep ?? 0,
        every: options.every ?? 2,
        ...(options.short !== undefined ? { short: options.short } : {}),
        reveals: options.reveals ?? true,
        n: options.n ?? {},
        extra: options.extra ?? {},
        ...(options.tick ? { tick: options.tick } : {}),
        ...(options.ended ? { ended: options.ended } : {}),
      };
      goings.set(going.id, going);
      if (going.reveals) caster.reveal();
      schedule(going);
      announce(caster, name, false, options.target);
      return going;
    }

    function schedule(going: Going): void {
      const wait =
        going.until !== undefined ? Math.min(going.every, going.until - now()) : going.every;
      going.stop = after(Math.max(0.05, wait), () => tick(going));
    }

    /** Ends an ability; the caster is told why, if there is a why. */
    function end(going: Going, why?: number): void {
      if (!goings.delete(going.id)) return;
      going.stop?.();
      const caster = shard.being(going.caster);
      if (why !== undefined) caster?.tellCliloc(why);
      engine.attempt(`mastery ${going.name}, end`, () => going.ended?.(going, caster));
      engine.announce('mastery.ability', {
        ...(caster ? engine.describe(caster) : { serial: going.caster }),
        ability: going.name,
        ended: true,
        on: null,
      });
    }
    function endAll(who: Being): void {
      for (const going of goingsOf(who)) end(going);
      clearMove(who);
    }

    /** Each tick: what ends it, its upkeep, and what it does each time. */
    function tick(going: Going): void {
      if (!goings.has(going.id)) return;
      const caster = shard.being(going.caster);
      if (!caster || caster.gone || caster.dead) return end(going);
      if (going.until !== undefined && now() >= going.until - 0.001) return end(going);
      const target = going.target !== undefined ? shard.being(going.target) : undefined;
      if (going.target !== undefined) {
        if (!target || target.gone || target.dead) return end(going);
        if (target.map !== caster.map || caster.distanceTo(target) > RANGE)
          return end(going, 1156098); // Your target is no longer in range of your ability.
      }
      const mastery = masteryOfAbility(going.spell);
      if (caster.isPlayer && mastery) {
        if (caster.skill(mastery.skill) < MASTERY_SKILL) return end(going);
        if (art()?.current(caster) !== mastery.skill) return end(going);
      }
      const upkeep = going.upkeep > 0 ? scaled(caster, going.upkeep) : 0;
      if (caster.mana < upkeep) return end(going, going.short ?? 1156111); // You do not have enough mana to keep your ability active.
      if (going.reveals) caster.reveal();
      engine.attempt(`mastery ${going.name}, tick`, () => going.tick?.(going, caster));
      if (!goings.has(going.id)) return;
      if (upkeep > 0) caster.setMana(caster.mana - upkeep);
      schedule(going);
    }

    // ---- casting ------------------------------------------------------------------

    /** Why someone may not begin an ability now, beyond its mastery's path and skill. */
    function castProblem(caster: Being, spell: number): string | undefined {
      const tell = (cliloc: number, args?: string): string => {
        caster.tellCliloc(cliloc, undefined, args === undefined ? undefined : { args });
        return ' ';
      };
      if (waiting(caster, spell)) return ' ';
      switch (spell) {
        case NETHER_BLAST:
          if (goingOf(caster, spell))
            return 'You cannot use this ability until the last one has expired.';
          return undefined;
        case MYSTIC_WEAPON: {
          if (!caster.weapon.thing) return tell(1060179); // You must be wielding a weapon to use this ability!
          if (goingOf(caster, spell)) return 'That weapon is already under these effects.';
          return undefined;
        }
        case COMMAND_UNDEAD:
          return undefined;
        case MANA_SHIELD:
        case SUMMON_REAPER: {
          const weaving = use<{ learned(who: Being): boolean }>('spellweaving');
          if (caster.isPlayer && !weaving?.learned(caster)) return tell(1073220); // You must have completed the epic arcanist quest to use this ability.
          if (spell === SUMMON_REAPER) {
            const hands = pets();
            if (caster.isPlayer && hands && hands.handsFull(caster) + 5 > hands.hands)
              return tell(1049645); // You have too many followers to summon that creature.
          }
          return undefined;
        }
        case REJUVENATE:
        case HOLY_FIST: {
          const tithing =
            use<{ tithingOf(who: Being): number }>('chivalry')?.tithingOf(caster) ?? 0;
          if (caster.isPlayer && tithing < 100) return tell(1060173, '100'); // You must have at least ~1_TITHE_REQUIREMENT~ Tithing Points to use this ability,
          return undefined;
        }
        case WHITE_TIGER_FORM: {
          const necro = use<{ formOf(who: Being): string | undefined }>('necromancy')?.formOf(
            caster,
          );
          if (necro) return tell(1063219); // You cannot mimic an animal while in that form.
          return undefined;
        }
        case FLAMING_SHOT:
        case PLAYING_THE_ODDS:
          if (!wields(caster, 'Archery')) return tell(1156000); // You must have an Archery weapon to use this ability!
          if (spell === PLAYING_THE_ODDS && underOdds(caster)) return tell(1062945); // That ability is already in effect.
          return undefined;
        case THRUST:
          if (!wields(caster, 'Fencing')) return tell(1155992); // You must have a fencing weapon equipped to use this ability!
          return undefined;
        case TOUGHNESS:
          if (!wields(caster, 'Mace Fighting')) return tell(1155983); // You must have a mace weapon equipped to use this ability!
          return undefined;
        case FOCUSED_EYE:
          if (!wields(caster, 'Swordsmanship')) return tell(1156006); // You must have a swordsmanship weapon equipped to use this ability.
          return undefined;
        case ELEMENTAL_FURY:
        case CALLED_SHOT:
          if (!wields(caster, 'Throwing')) return tell(1156016); // You must have a throwing weapon equipped to use this ability.
          return undefined;
        case SHIELD_BASH:
        case BODY_GUARD:
          if (!shielded(caster)) return tell(1156096); // You must be wielding a shield to use this ability!
          if (spell === SHIELD_BASH && goingOf(caster, spell)) return ' ';
          return undefined;
        case HEIGHTENED_SENSES:
          if (!shielded(caster) && !caster.weapon.thing) return tell(1156096); // You must be wielding a shield to use this ability!
          return undefined;
        case INJECTED_STRIKE:
          if (!caster.weapon.thing) return tell(1060179); // You must be wielding a weapon to use this ability!
          if (goingOf(caster, spell)) return tell(501775); // This spell is already in effect.
          return undefined;
        case RAMPAGE:
          if (!wields(caster, 'Wrestling')) return tell(1155979); // You may not wield a weapon and use this ability.
          return undefined;
        case WHISPERING:
        case COMBAT_TRAINING: {
          if (caster.isPlayer && (pets()?.petsOf(caster).length ?? 0) === 0) return tell(1156112); // This ability requires you to have pets.
          if (spell === WHISPERING && goingOf(caster, spell)) return tell(1155889); // You are already under the effect of this ability.
          return undefined;
        }
        default:
          return undefined;
      }
    }

    /** Why an ability will not do as aimed, once it is: nothing if it will. */
    function aimProblem(caster: Being, spell: number, aim: MasteryAim): string | undefined {
      const target = aim.being;
      const tell = (cliloc: number): string => {
        caster.tellCliloc(cliloc);
        return ' ';
      };
      switch (spell) {
        case DEATH_RAY:
          if (!target || target.is(caster)) return tell(1046439); // That is not a valid target.
          if (goingsOn(target, DEATH_RAY).some((one) => one.caster === caster.serial))
            return tell(1156094); // Your target is already under the effect of this ability.
          return undefined;
        case COMMAND_UNDEAD: {
          if (!target || target.isPlayer || !undead(target) || !commandable(target))
            return tell(1156015); // You cannot command that!
          const hands = pets();
          if (caster.isPlayer && hands && hands.handsFull(caster) + 2 > hands.hands)
            return tell(1049607); // You have too many followers to control that creature.
          if (target.masterSerial !== undefined || target.summoned) return tell(1156015); // You cannot command that!
          return undefined;
        }
        case REJUVENATE:
          if (!target) return tell(1046439); // That is not a valid target.
          if (target.data['animated'] || kindOf(target).includes('golem')) return tell(1046439);
          if (
            target.hits >= target.hitsMax &&
            target.stam >= target.stamMax &&
            target.mana >= target.manaMax
          )
            return tell(1155788); // Your target is already at full health, mana and stamina!
          return undefined;
        case BODY_GUARD:
          if (!target || target.dead) return tell(501857); // This spell won't work on that!
          if (target.is(caster)) return tell(501857);
          if (goingsOn(target, BODY_GUARD).length > 0) return tell(1156094); // Your target is already under the effect of this ability.
          if (engine.forbidden('help', caster, target) !== undefined) return tell(1001017); // You cannot perform beneficial acts on your target.
          if (caster.distanceTo(target) > 8) return tell(500643); // Target is too far away.
          return undefined;
        case COMBAT_TRAINING:
          if (!target || target.masterSerial !== caster.serial || target.summoned)
            return tell(1046439);
          if (caster.distanceTo(target) > 8) return tell(500643); // Target is too far away.
          return undefined;
        case SUMMON_REAPER:
          if (!aim.spot) return tell(501942); // That location is blocked.
          return undefined;
        default:
          return undefined;
      }
    }

    function begin(caster: Being, spell: number, aim: MasteryAim): void {
      if (caster.dead || caster.gone) return;
      const target = aim.being;
      const spot = aim.spot ?? (target ? here(target) : undefined);
      switch (spell) {
        case DEATH_RAY:
          return target ? deathRay(caster, target) : undefined;
        case ETHEREAL_BURST:
          return etherealBurst(caster);
        case NETHER_BLAST:
          return spot ? netherBlast(caster, spot) : undefined;
        case MYSTIC_WEAPON:
          return mysticWeapon(caster);
        case COMMAND_UNDEAD:
          return target ? commandUndead(caster, target) : undefined;
        case CONDUIT:
          return spot ? conduitAt(caster, spot) : undefined;
        case MANA_SHIELD:
          return manaShield(caster);
        case SUMMON_REAPER:
          return spot ? summonReaper(caster, spot) : undefined;
        case WARCRY:
          return warcry(caster);
        case REJUVENATE:
          return target ? rejuvenate(caster, target) : undefined;
        case HOLY_FIST:
          return target ? holyFist(caster, target) : undefined;
        case SHADOW:
          return shadowOn(caster);
        case WHITE_TIGER_FORM:
          return whiteTiger(caster);
        case FLAMING_SHOT:
          return spot ? flamingShot(caster, spot) : undefined;
        case PLAYING_THE_ODDS:
          return playingTheOdds(caster);
        case THRUST:
          return thrust(caster);
        case TOUGHNESS:
          return toughness(caster);
        case FOCUSED_EYE:
          return focusedEye(caster);
        case ELEMENTAL_FURY:
          return elementalFury(caster);
        case CALLED_SHOT:
          return calledShot(caster);
        case SHIELD_BASH:
          return shieldBash(caster);
        case BODY_GUARD:
          return target ? bodyGuard(caster, target) : undefined;
        case HEIGHTENED_SENSES:
          return heightenedSenses(caster);
        case TOLERANCE:
          return tolerance(caster);
        case INJECTED_STRIKE:
          return injectedStrike(caster);
        case RAMPAGE:
          return rampage(caster);
        case WHISPERING:
          return whispering(caster);
        case COMBAT_TRAINING:
          return target ? combatTraining(caster, target) : undefined;
        default:
          return undefined;
      }
    }

    /** The toggles: cast again, they end, at no cost. */
    const TOGGLES = new Set([
      MANA_SHIELD,
      SHADOW,
      THRUST,
      TOUGHNESS,
      FOCUSED_EYE,
      ELEMENTAL_FURY,
      CALLED_SHOT,
      BODY_GUARD,
      HEIGHTENED_SENSES,
      TOLERANCE,
      RAMPAGE,
      COMBAT_TRAINING,
    ]);
    function halt(caster: Being, spell: number): boolean {
      if (spell === WHITE_TIGER_FORM && moves()?.formOf?.(caster) === 'white tiger') {
        // Cast in the form, it is left; the mana is paid as a form is left.
        const mana = scaled(caster, 10);
        if (caster.mana >= mana) caster.setMana(caster.mana - mana);
        moves()?.endForm?.(caster);
        hide(caster, 'white tiger form');
        return true;
      }
      if (spell === BODY_GUARD && offers.has(caster.serial)) {
        withdraw(caster.serial);
        return true;
      }
      if (!TOGGLES.has(spell)) return false;
      const going = goingOf(caster, spell);
      if (!going) return false;
      end(going, spell === BODY_GUARD ? 1156103 : undefined); // Bodyguard has expired.
      return true;
    }

    // ---- Magery ------------------------------------------------------------------

    /** Whether a foe shrugs off an ability: by their Resisting Spells, against the caster's skill and the level. */
    function resists(caster: Being, target: Being, skill: string): boolean {
      const level = levelOf(caster, skill) * 2;
      const resist = target.skill('Resisting Spells');
      const first = resist / 5;
      const second = resist - ((caster.skill(skill) - 20) / 5 + (1 + level) * 5);
      const chance = Math.max(first, second) / 2 / 100;
      if (chance <= 0) return false;
      if (chance >= 1) return true;
      target.checkSkill('Resisting Spells', chance);
      return chance >= Math.random();
    }

    function deathRay(caster: Being, target: Being): void {
      engine.harmed(caster, target);
      if (resists(caster, target, 'Magery')) {
        target.tellCliloc(1156101); // You resist the effects of death ray.
        caster.tellCliloc(1156102); // Your target resists the effects of death ray.
        return;
      }
      engine.glow(target, 0x374a, 1, 15, 0);
      const level = levelOf(caster, 'Magery');
      const harmOf = (on: Being): number =>
        ((caster.baseSkill('Magery') + caster.baseSkill('Evaluating Intelligence')) * level * 0.8) /
        (on.isPlayer ? 5.15 : 2.5);
      const malus = Math.trunc(caster.skill('Evaluating Intelligence') / 12);
      layResist(target, `death ray ${caster.serial}`, { energy: -malus });
      show(caster, 'death ray', [Math.trunc(harmOf(target)), target.name]);
      show(target, 'death ray debuff', [malus]);
      start(caster, DEATH_RAY, {
        target,
        upkeep: 35,
        every: 3,
        seconds: 360 * 60,
        short: 1155874, // You do not have enough mana to keep your death ray active.
        extra: { x: caster.x, y: caster.y },
        n: { malus },
        tick: (going, by) => {
          const on = shard.being(going.target ?? 0);
          if (!on) return;
          if (by.x !== going.extra['x'] || by.y !== going.extra['y']) return end(going, 1155793); // This action disturbs the focus necessary to keep your death ray active and it dissipates.
          engine.glow(on, 0x374a, 1, 15, 0);
          // Spell Damage Increase raises it, as any spell's harm.
          const sdi = spellDamageAgainst(
            engine.era,
            by,
            on,
            'Magery',
            propertyOf(by, 'spellDamage'),
          );
          const harm = Math.trunc((harmOf(on) * (100 + sdi)) / 100);
          spell(() => combat()?.harm(on, Math.max(1, harm), { energy: 100 }, by));
        },
        ended: (going) => {
          const on = going.target !== undefined ? shard.being(going.target) : undefined;
          if (on) {
            layResist(on, `death ray ${going.caster}`, undefined);
            hide(on, 'death ray debuff');
          }
          const by = shard.being(going.caster);
          if (by) hide(by, 'death ray');
        },
      });
    }

    function etherealBurst(caster: Being): void {
      const level = levelOf(caster, 'Magery');
      if (engine.era.atLeast('ej')) {
        // The later rework: mana by the skills and the level, and a wait by the level.
        const mana = Math.min(
          caster.manaMax,
          Math.trunc(
            ((caster.skill('Magery') * 0.6 + caster.skill('Evaluating Intelligence') * 0.4) *
              level) /
              3,
          ),
        );
        caster.setMana(Math.min(caster.manaMax, caster.mana + mana));
        setWait(caster, ETHEREAL_BURST, (level >= 3 ? 120 : level === 2 ? 240 : 360) * 60);
        caster.sound(0x102);
        engine.glow(caster, 0x376a, 35, 90, 0);
        caster.tellCliloc(1155791); // You feel rejuvenated!
        announce(caster, 'Ethereal Burst', false);
        return;
      }
      caster.setMana(caster.manaMax);
      const skill =
        (caster.skill('Magery') + caster.skill('Evaluating Intelligence')) / 2.1 + level * 2;
      setWait(caster, ETHEREAL_BURST, (skill >= 120 ? 30 : skill >= 100 ? 60 : 120) * 60);
      caster.sound(0x102);
      engine.glow(caster, 0x376a, 35, 90, 0);
      caster.tellCliloc(1155789); // You feel completely rejuvenated!
      announce(caster, 'Ethereal Burst', false);
    }

    // ---- Mysticism ------------------------------------------------------------------

    /** The eight ways, as steps across and down. */
    const STEPS: readonly (readonly [number, number])[] = [
      [0, -1],
      [1, -1],
      [1, 0],
      [1, 1],
      [0, 1],
      [-1, 1],
      [-1, 0],
      [-1, -1],
    ];
    const stepToward = (from: Spot, to: Spot): readonly [number, number] => {
      const dx = Math.sign(to.x - from.x);
      const dy = Math.sign(to.y - from.y);
      return dx === 0 && dy === 0 ? STEPS[0]! : [dx, dy];
    };

    function netherBlast(caster: Being, at: Spot): void {
      const skill = (caster.skill('Mysticism') * 2 + boost(caster)) / 3;
      const seconds = 1 + skill / 40;
      const [dx, dy] = stepToward(here(caster), at);
      const pieces: Thing[] = [];
      let x = caster.x;
      let y = caster.y;
      for (let i = 0; i < 5; i++) {
        engine.later(i * 0.25, () => {
          x += dx;
          y += dy;
          const piece = engine.conjure(
            NETHER_PIECE,
            { map: caster.map, x, y, z: caster.z },
            { kind: 'nether blast', by: caster, magery: caster.skill('Mysticism'), blocks: false },
            seconds - i * 0.25,
          );
          if (piece) {
            pieces.push(piece);
            engine.sparkle({ map: caster.map, x, y, z: caster.z }, 0x376a, 0);
          }
        });
      }
      caster.sound(0x211);
      start(caster, NETHER_BLAST, {
        seconds,
        every: 1,
        extra: { pieces },
        tick: (_going, by) => {
          const struck = new Set<number>();
          for (const piece of pieces) {
            const spot = piece.spot;
            if (!piece.exists || !spot) continue;
            for (const other of engine.beingsNear({ ...spot, map: by.map }, 1)) {
              if (struck.has(other.serial) || other.is(by) || other.dead) continue;
              if (Math.abs(other.z - (spot.z ?? 0)) > 16 || !combat()?.canFight(by, other))
                continue;
              struck.add(other.serial);
              netherHarm(by, other);
            }
          }
        },
        ended: () => {
          for (const piece of pieces) if (piece.exists) piece.remove();
        },
      });
    }

    function netherHarm(caster: Being, target: Being): void {
      let harm =
        (caster.skill('Mysticism') + boost(caster) * 2) / 3 / (target.isPlayer ? 3.5 : 2) +
        random(-3, 3);
      const sdi = spellDamageAgainst(
        engine.era,
        caster,
        target,
        'Mysticism',
        propertyOf(caster, 'spellDamage'),
      );
      harm = Math.trunc((Math.max(0, harm) * (100 + sdi)) / 100);
      if (harm <= 0) return;
      engine.harmed(caster, target);
      const kinds = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
      spell(() => combat()?.harm(target, harm, { [kinds[random(0, 4)]!]: 100 }, caster));
      engine.glow(target, 0x374a, 1, 15, 0);
      const rip = Math.min(target.mana, Math.trunc(harm / 4));
      if (rip > 0) {
        target.setMana(target.mana - rip);
        caster.setMana(Math.min(caster.manaMax, caster.mana + rip));
      }
    }

    function mysticWeapon(caster: Being): void {
      const weapon = caster.weapon.thing;
      if (!weapon) return;
      const level = levelOf(caster, 'Mysticism');
      const seconds = (caster.skill('Mysticism') * 1.5 + boost(caster) + level * 50) * 2;
      // Mysticism less by fifteen, ten or five, by the level.
      const penalty = 20 - level * 5;
      caster.setSkillMod('mystic weapon', 'Mysticism', -penalty);
      caster.sound(0x64e);
      engine.glow(caster, 0x36cb, 1, 14, 0);
      show(caster, 'mystic weapon', undefined, seconds);
      start(caster, MYSTIC_WEAPON, {
        seconds,
        upkeep: 0,
        every: Math.min(2, seconds),
        extra: { weapon: weapon.serial },
        tick: (going, by) => {
          if (by.weapon.thing?.serial !== going.extra['weapon']) end(going);
        },
        ended: (_going, by) => {
          if (!by) return;
          by.setSkillMod('mystic weapon', 'Mysticism', undefined);
          hide(by, 'mystic weapon');
          by.tellCliloc(1115273); // The enchantment on your weapon has expired.
          by.sound(0x1ed);
        },
      });
    }

    // ---- Necromancy ----------------------------------------------------------------

    /** Whether a creature is of the undead a necromancer may command: not a champion, a renowned one, or one of the named. */
    const commandable = (target: Being): boolean =>
      target.data['championOf'] === undefined &&
      !kindOf(target).endsWith('renowned') &&
      !NO_COMMAND.has(kindOf(target)) &&
      !target.invulnerable;

    function commandUndead(caster: Being, target: Being): void {
      if (!target.isPlayer && (target.masterSerial !== undefined || target.summoned)) return;
      const difficulty = use<Barding>('barding')?.difficulty(target) ?? 100;
      const skill =
        (caster.skill('Necromancy') + caster.skill('Spirit Speak')) / 2 +
        levelOf(caster, 'Necromancy') * 3 +
        1;
      const chance = (skill - (difficulty - 25)) / 50;
      if (chance < Math.random()) {
        caster.tellCliloc(1156014); // The undead becomes enraged by your command attempt and attacks you.
        engine
          .creatures()
          .find((one) => one.serial === target.serial)
          ?.attack(caster);
        return;
      }
      const creature = engine.creatures().find((one) => one.serial === target.serial);
      if (!creature) return;
      creature.stopFighting();
      for (const thing of creature.pack?.contents() ?? []) thing.remove();
      pets()?.adopt(creature, caster, undefined, undefined, { slots: 2 });
      creature.data['commanded'] = caster.serial;
      creature.sound(0x5c4);
      caster.sound(0x5c4);
      caster.tellCliloc(1156013); // You command the undead to follow and protect you.
      announce(caster, 'Command Undead', false, target);
    }

    /** The undead someone commands are let go, as they leave Necromancy's path. */
    function releaseCommanded(master: Being): void {
      for (const pet of pets()?.petsOf(master) ?? [])
        if (pet.data['commanded'] === master.serial) {
          delete pet.data['commanded'];
          pets()?.release(pet);
        }
    }

    function conduitAt(caster: Being, at: Spot): void {
      const strength = Math.trunc(
        (caster.skill('Necromancy') +
          caster.skill('Spirit Speak') +
          levelOf(caster, 'Necromancy') * 20) /
          3.75,
      );
      // Six seconds from Publish 96 (four before), and a thirty-sixth of Necromancy and Spirit Speak.
      const seconds = 6 + (caster.skill('Necromancy') + caster.skill('Spirit Speak')) / 36;
      const zone = { map: caster.map, x: at.x - 3, y: at.y - 3, width: 6, height: 6 };
      const corners = [
        [zone.x, zone.y],
        [zone.x + zone.width, zone.y + zone.height],
        [zone.x + zone.width, zone.y],
        [zone.x, zone.y + zone.height],
        [zone.x + 3, zone.y + 3],
      ] as const;
      const skulls: Thing[] = [];
      for (const [x, y] of corners) {
        const skull = engine.conjure(
          SKULLS[random(0, 1)]!,
          { map: caster.map, x, y, z: at.z ?? caster.z },
          { kind: 'conduit', by: caster, magery: caster.skill('Necromancy'), blocks: false },
          seconds,
        );
        if (skull) skulls.push(skull);
      }
      engine.glow(caster, 0x36cb, 1, 14, 0);
      show(caster, 'conduit', [strength], seconds);
      start(caster, CONDUIT, {
        seconds,
        every: Math.min(2, seconds),
        n: {
          strength,
          x: zone.x,
          y: zone.y,
          width: zone.width,
          height: zone.height,
          map: zone.map,
        },
        ended: (_going, by) => {
          for (const skull of skulls) if (skull.exists) skull.remove();
          if (by) hide(by, 'conduit');
        },
      });
    }

    const inZone = (going: Going, who: Being): boolean =>
      who.map === going.n['map'] &&
      who.x >= going.n['x']! &&
      who.x <= going.n['x']! + going.n['width']! &&
      who.y >= going.n['y']! &&
      who.y <= going.n['y']! + going.n['height']!;

    function conduit(caster: Being, target: Being): { being: Being; strength: number }[] {
      const going = goingOf(caster, CONDUIT);
      if (!going || !inZone(going, target)) return [];
      const reached: { being: Being; strength: number }[] = [];
      for (const other of engine.beingsNear(here(target), 8)) {
        if (other.is(target) || other.is(caster) || !inZone(going, other)) continue;
        if (!combat()?.canFight(caster, other)) continue;
        reached.push({ being: other, strength: (going.n['strength'] ?? 0) / 100 });
      }
      return reached;
    }

    // ---- Spellweaving --------------------------------------------------------------

    const focusOf = (who: Being): number =>
      use<{ focusOf(who: Being): number }>('spellweaving')?.focusOf(who) ?? 0;

    function manaShield(caster: Being): void {
      const skill =
        (caster.skill('Spellweaving') + focusOf(caster) * 20) / 2 +
        levelOf(caster, 'Spellweaving') * 20 +
        20;
      const chance = skill / 13;
      caster.sound(0x29);
      engine.glow(caster, 0x4b8f, 1, 15, 0);
      show(caster, 'mana shield', [Math.trunc(chance), 50, 50], 600);
      start(caster, MANA_SHIELD, {
        seconds: 600,
        reveals: false,
        n: { chance },
        ended: (_going, by) => {
          if (!by) return;
          by.tellCliloc(1156087); // Your Mana Shield has expired.
          hide(by, 'mana shield');
        },
      });
    }

    function summonReaper(caster: Being, at: Spot): void {
      const focus = focusOf(caster);
      const sw = caster.skill('Spellweaving');
      const seconds = ((sw + focus * 20) / 240) * 75;
      const reaper = pets()?.summon(caster, 'summoned reaper', seconds, {
        at: { map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z },
      });
      if (!reaper) return void caster.tellCliloc(501942); // That location is blocked.
      const scale = 1 + (sw + levelOf(caster, 'Spellweaving') * 40 + focus * 20) / 1000;
      reaper.setBaseStat('str', random(Math.trunc(450 * scale), Math.trunc(500 * scale)));
      reaper.setBaseStat('dex', Math.trunc(130 * scale));
      reaper.setBaseStat('int', Math.trunc(247 * scale));
      // Enchanted Summoning's share on top (game/creatures/pets.ts laid it as the reaper came).
      const enchanted = Number(reaper.data['enchanted summoning'] ?? 0);
      reaper.setHitsMax(Math.floor(Math.trunc(450 * scale) * (1 + enchanted / 100)));
      reaper.setHits(reaper.hitsMax);
      for (const skill of ['Spellweaving', 'Anatomy', 'Resisting Spells', 'Tactics', 'Wrestling'])
        reaper.setSkill(skill, Math.max(100, 75 * scale));
      // As hard to dispel as a rising colossus by its summoner's skill (game/creatures/pets.ts).
      reaper.data['dispel difficulty'] =
        91 + Math.max(0, Math.trunc((caster.baseSkill('Spellweaving') - 83) / 5.2));
      reaper.data['reaper focus'] = focus;
      caster.sound(442);
      announce(caster, 'Summon Reaper', false);
    }

    // ---- Bushido ----------------------------------------------------------------

    function warcry(caster: Being): void {
      const skill = Math.trunc(sum(caster, 'Bushido', best(caster)));
      const radius = Math.trunc(skill / 40);
      const malus = Math.trunc(skill / 2.4);
      caster.say('Prepare Yourself!');
      caster.sound(caster.isPlayer ? (caster.female ? 0x338 : 0x44a) : 0x44a);
      // Twenty minutes from Publish 92 (an hour before).
      setWait(caster, WARCRY, 20 * 60);
      show(caster, 'warcry', [radius, malus], 10);
      start(caster, WARCRY, { seconds: 10, n: { radius, malus } });
    }

    // ---- Chivalry ---------------------------------------------------------------

    const karmaOf = (who: Being): number =>
      use<{ karmaOf(who: Being): number }>('fame')?.karmaOf(who) ?? 0;
    /** A paladin's ability takes a hundred tithing points, but where Lower Reagent Cost spares them. */
    function tithe(caster: Being): void {
      if (!caster.isPlayer) return;
      if (propertyOf(caster, 'lowerReagentCost') > random(0, 99)) return;
      use<{ spendTithing(who: Being, points: number): void }>('chivalry')?.spendTithing(
        caster,
        100,
      );
    }

    function rejuvenate(caster: Being, target: Being): void {
      tithe(caster);
      const level = levelOf(caster, 'Chivalry');
      const share = Math.min(1, (level * 33.3) / 100);
      const hits = target.hitsMax - target.hits;
      const stam = target.stamMax - target.stam;
      const mana = target.manaMax - target.mana;
      if (hits > 0) target.heal(Math.ceil(hits * share), caster);
      if (stam > 0) target.setStam(Math.min(target.stamMax, target.stam + Math.ceil(stam * share)));
      if (mana > 0) target.setMana(Math.min(target.manaMax, target.mana + Math.ceil(mana * share)));
      // By the paladin's karma, poison and curses are lifted too.
      if (karmaOf(caster) > random(0, 4999)) {
        afflictions()?.cure(target, caster);
        if (target.paralyzed) afflictions()?.free(target);
        afflictions()?.liftCurses(target);
        use<Necromancy>('necromancy')?.liftCurses(target);
        use<Necromancy>('necromancy')?.breakOath(target);
        use<{ heal(who: Being): void }>('weapon-abilities')?.heal(target);
      }
      caster.sound(0x102);
      target.tellCliloc(1155789); // You feel completely rejuvenated!
      if (!target.is(caster)) {
        target.sound(0x102);
        caster.tellCliloc(1155790); // Your target has been rejuvenated!
      }
      const skill = Math.trunc(sum(caster, 'Chivalry', best(caster)));
      setWait(caster, REJUVENATE, (skill >= 120 ? 60 : skill >= 110 ? 120 : 180) * 60);
      announce(caster, 'Rejuvenate', false, target);
    }

    function holyFist(caster: Being, target: Being): void {
      tithe(caster);
      engine.harmed(caster, target);
      const skill = sum(caster, 'Chivalry', best(caster));
      let harm = skill + karmaOf(caster) / 1000 + random(0, 5);
      if (undead(target)) harm *= 1.5;
      // Held to thirty-five on a player (Publish 92), before Spell Damage Increase raises it.
      else if (target.isPlayer) harm = Math.min(35, harm);
      const sdi = spellDamageAgainst(
        engine.era,
        caster,
        target,
        'Chivalry',
        propertyOf(caster, 'spellDamage'),
      );
      harm = (harm * (100 + sdi)) / 100;
      engine.fly(caster, target, 0x9bb5, 7, 0x5ce);
      combat()?.harm(target, Math.max(1, Math.trunc(harm)), { energy: 100 }, caster);
      if (target.dead || resists(caster, target, 'Chivalry')) return;
      // Unless resisted, they walk for a while (not in an animal form, which keeps its own pace).
      if (target.isPlayer && !moves()?.formOf?.(target) && target.speed === 'normal') {
        target.setSpeed('walk');
        after(skill / 60, () => {
          if (!target.gone && target.speed === 'walk') target.setSpeed('normal');
        });
      }
    }

    // ---- Ninjitsu ---------------------------------------------------------------

    const shadowSum = (who: Being): number =>
      (who.skill('Ninjitsu') + who.skill('Stealth') + levelOf(who, 'Ninjitsu') * 40) / 3;

    function shadowOn(caster: Being): void {
      const seconds = Math.trunc(shadowSum(caster) / 3.4);
      engine.glow(caster, 0x3709, 10, 30, 0x22f);
      show(caster, 'shadow', undefined, seconds);
      start(caster, SHADOW, {
        seconds,
        upkeep: 4,
        reveals: false,
        ended: (_going, by) => {
          if (by) hide(by, 'shadow');
        },
      });
    }

    function whiteTiger(caster: Being): void {
      const form = moves()?.formOf?.(caster);
      // Cast in another form, the form is left.
      if (form) {
        moves()?.endForm?.(caster);
        hide(caster, 'white tiger form');
        return;
      }
      const ninjitsu = caster.skill('Ninjitsu');
      if (ninjitsu < MASTERY_SKILL + 37.5 && (ninjitsu - MASTERY_SKILL) / 37.5 < Math.random()) {
        engine.glow(caster, 0x3735, 1, 30, 0x5c);
        return void caster.tell('The spell fizzles.');
      }
      if (!moves()?.takeForm?.(caster, 'white tiger')) return;
      const bleed = Math.trunc(shadowSum(caster) / 10);
      show(caster, 'white tiger form', [20, 5, '', bleed]);
      announce(caster, 'White Tiger Form', false);
    }
    const tiger = (who: Being): boolean => moves()?.formOf?.(who) === 'white tiger';
    /** When each tiger may next draw blood. */
    const bled = new Map<number, number>();

    // ---- Archery ----------------------------------------------------------------

    function flamingShot(caster: Being, at: Spot): void {
      const weapon = caster.weapon;
      const rules = use<CombatRules>('combat-rules');
      const foes = engine
        .beingsNear({ map: caster.map, x: at.x, y: at.y, z: at.z ?? caster.z }, 5)
        .filter((other) => !other.is(caster) && !other.dead && combat()?.canFight(caster, other));
      caster.sound(0x101);
      caster.showSwingAt(foes[0] ?? caster);
      for (const foe of foes) {
        engine.shoot(caster, foe, weapon.ranged?.effect ?? 0xf42);
        const chance = rules?.hitChance(caster, foe, weapon) ?? 0.5;
        if (Math.random() >= chance) continue;
        let harm = (40 + random(1, 5)) * 100;
        const bonus =
          Math.trunc(caster.int / 10) +
          spellDamageAgainst(engine.era, caster, foe, 'Archery', propertyOf(caster, 'spellDamage'));
        harm = Math.trunc((harm * (100 + bonus)) / 100);
        harm = Math.trunc((harm * (30 + (9 * caster.skill('Tactics') * 10) / 100)) / 100);
        harm = Math.trunc(harm / 100);
        if (foes.length > 2) harm = Math.trunc(harm / foes.length);
        engine.harmed(caster, foe);
        combat()?.harm(foe, Math.max(1, harm), { fire: 100 }, caster);
        after(0.8, () => {
          if (!foe.gone) engine.glow(foe, 0x36bd, 20, 10, 0x1dd);
        });
      }
    }

    const underOdds = (who: Being): boolean =>
      [...goings.values()].some(
        (going) =>
          going.spell === PLAYING_THE_ODDS &&
          ((going.extra['party'] as Set<number> | undefined)?.has(who.serial) ?? false),
      );

    function playingTheOdds(caster: Being): void {
      const skill = (caster.skill('Archery') + caster.skill('Tactics')) / 2;
      const hci = Math.trunc(Math.min(45, skill / 2.667));
      const ssi = Math.trunc(Math.min(30, skill / 4));
      const party = new Set<number>();
      const members = use<Parties>('parties')?.membersOf(caster) ?? [caster];
      for (const member of members.some((one) => one.is(caster)) ? members : [caster, ...members]) {
        if (!member.isPlayer || member.dead || member.map !== caster.map) continue;
        if (member.distanceTo(caster) > RANGE) continue;
        party.add(member.serial);
        member.data['laid playing the odds'] = { hitChance: hci, swingSpeed: ssi };
        member.sound(0x101);
        if (!member.is(caster)) show(member, 'playing the odds', [caster.name, hci, ssi], 60);
      }
      show(caster, 'playing the odds debuff', undefined, 60);
      caster.tellCliloc(1156091); // Your bow range has been reduced as you play the odds.
      setWait(caster, PLAYING_THE_ODDS, 90);
      // Everyone the archer may harm within five tiles has their defence lowered.
      const rules = use<CombatRules>('combat-rules');
      for (const other of engine.beingsNear(here(caster), 5)) {
        if (other.is(caster) || other.dead || !combat()?.canFight(caster, other)) continue;
        rules?.lower?.('defend', other, true);
        engine.harmed(caster, other);
      }
      start(caster, PLAYING_THE_ODDS, {
        seconds: 60,
        n: { hci, ssi },
        extra: { party },
        ended: (_going, by) => {
          for (const serial of party) {
            const member = shard.being(serial);
            if (!member) continue;
            delete member.data['laid playing the odds'];
            hide(member, 'playing the odds');
          }
          if (by) {
            hide(by, 'playing the odds debuff');
            by.tellCliloc(1156092); // Your bow range has returned to normal.
          }
        },
      });
    }

    // ---- Fencing ----------------------------------------------------------------

    function thrust(caster: Being): void {
      const level = levelOf(caster, 'Fencing');
      caster.sound(0x101);
      engine.glow(caster, 0x37c4, 1, 8, 0);
      caster.tell('*You enter a thrusting stance!*'); // 1155988
      show(caster, 'thrust', [level * 6, level * 6, scaled(caster, 30)]);
      start(caster, THRUST, {
        n: { level, phase: 1, defence: 0, until: 0 },
        ended: (going, by) => {
          if (by) hide(by, 'thrust');
          const foe = shard.being(Number(going.extra['target'] ?? 0));
          if (foe) hide(foe, 'thrust debuff');
        },
      });
    }

    // ---- Mace Fighting ------------------------------------------------------------

    function toughness(caster: Being): void {
      const hits = Math.trunc(sum(caster, 'Mace Fighting', caster.skill('Tactics')) / 4);
      engine.glow(caster, 0x37cc, 1, 40, 0x1ee);
      caster.data['laid toughness'] = { masteryHits: hits };
      refreshBody(caster);
      show(caster, 'toughness', [hits, scaled(caster, 20)]);
      start(caster, TOUGHNESS, {
        upkeep: 20,
        every: 3,
        n: { hits },
        ended: (_going, by) => {
          if (!by) return;
          delete by.data['laid toughness'];
          refreshBody(by);
          hide(by, 'toughness');
        },
      });
    }
    const refreshBody = (who: Being): void =>
      use<{ refresh(who: Being): void }>('item-properties')?.refresh(who);

    // ---- Swordsmanship ------------------------------------------------------------

    function focusedEye(caster: Being): void {
      const bonus = Math.trunc(
        (caster.skill('Swordsmanship') +
          caster.skill('Tactics') +
          levelOf(caster, 'Swordsmanship') * 40) /
          12,
      );
      caster.tell('*You focus your eye on your opponents!*'); // 1156002
      caster.sound(0x101);
      caster.data['laid focused eye'] = { hitChance: bonus };
      show(caster, 'focused eye', [bonus, scaled(caster, 20)]);
      start(caster, FOCUSED_EYE, {
        upkeep: 20,
        every: 3,
        n: { bonus },
        ended: (_going, by) => {
          if (!by) return;
          delete by.data['laid focused eye'];
          hide(by, 'focused eye');
        },
      });
    }

    // ---- Throwing ---------------------------------------------------------------

    /** A weapon's chief kind of harm: physical unless another is more. */
    function chiefKind(weapon: Weapon): 'physical' | 'fire' | 'cold' | 'poison' | 'energy' {
      const given = weapon.thing?.data['damageKinds'];
      const kinds = { fire: 0, cold: 0, poison: 0, energy: 0 } as Record<string, number>;
      if (given && typeof given === 'object')
        for (const kind of Object.keys(kinds))
          kinds[kind] = Number((given as Record<string, unknown>)[kind]) || 0;
      let chief: 'physical' | 'fire' | 'cold' | 'poison' | 'energy' = 'physical';
      let most = 100 - Object.values(kinds).reduce((a, b) => a + b, 0);
      for (const kind of ['fire', 'cold', 'poison', 'energy'] as const)
        if (kinds[kind]! > most) {
          chief = kind;
          most = kinds[kind]!;
        }
      return chief;
    }

    function elementalFury(caster: Being): void {
      const skill = sum(caster, 'Throwing', caster.skill('Tactics'));
      const most = Math.trunc(skill / 10) + random(-1, 0);
      const kind = chiefKind(caster.weapon);
      engine.glow(caster, 0x376a, 9, 32, 0x101);
      caster.tell('*Your throw is enhanced by the Elemental Fury!*'); // 1156017
      show(caster, 'elemental fury', [kind, 69, most], skill);
      const pools = new Map<number, number>();
      start(caster, ELEMENTAL_FURY, {
        seconds: skill,
        n: { skill, most },
        extra: { kind, pools },
        ended: (_going, by) => {
          if (by) hide(by, 'elemental fury');
          for (const serial of pools.keys()) {
            const foe = shard.being(serial);
            if (foe) hide(foe, 'elemental fury debuff');
          }
        },
      });
    }

    function calledShot(caster: Being): void {
      const hci = Math.trunc(caster.skill('Tactics') / 2.66);
      const damage = Math.trunc(caster.skill('Throwing') / 1.6);
      caster.sound(0x101);
      engine.glow(caster, 0x37c4, 10, 40, 0);
      caster.tell('*You call your next shot...*'); // 1156024
      caster.data['laid called shot'] = { hitChance: hci };
      setWait(caster, CALLED_SHOT, 60);
      show(caster, 'called shot', [hci, damage], 10);
      start(caster, CALLED_SHOT, {
        seconds: 10,
        n: { hci, damage },
        ended: (_going, by) => {
          if (!by) return;
          delete by.data['laid called shot'];
          hide(by, 'called shot');
        },
      });
    }

    // ---- Parrying ---------------------------------------------------------------

    const bashShare = (who: Being): number =>
      (best(who, HAND_SKILLS) + who.skill('Parrying') + levelOf(who, 'Parrying') * 40) / 360;

    function shieldBash(caster: Being): void {
      const seconds = Math.trunc(Math.max(3, 5 * bashShare(caster)));
      engine.glow(caster, 0x376a, 9, 32, 0x51a);
      caster.tellCliloc(1156022); // You ready your shield.
      show(caster, 'shield bash', undefined, seconds);
      start(caster, SHIELD_BASH, {
        seconds,
        every: 1,
        tick: (going, by) => {
          if (!shielded(by)) end(going);
        },
        ended: (_going, by) => {
          if (by) hide(by, 'shield bash');
        },
      });
    }

    /** A shield bash lands: its share of the blow, and then the foe held fast unless they resist it. */
    function bash(caster: Being, foe: Being): void {
      const going = goingOf(caster, SHIELD_BASH);
      if (!going) return;
      const pvp = caster.isPlayer && foe.isPlayer;
      const share = bashShare(caster);
      end(going);
      caster.tellCliloc(1156027); // You bash you target with your shield!
      after(0.1, () => {
        if (foe.dead || foe.gone) return;
        if (specials()?.paralysisImmune?.(foe)) {
          caster.tellCliloc(1070804); // Your target resists paralysis.
          foe.tellCliloc(1070813); // You resist paralysis.
          return;
        }
        const seconds = pvp ? share * 3 : share * 6;
        engine.glow(foe, 0x376a, 9, 32, 0x204);
        caster.tellCliloc(1060163); // You deliver a paralyzing blow!
        foe.tellCliloc(1060164); // The attack has temporarily paralyzed you!
        foe.disrupt();
        foe.paralyze(seconds);
        specials()?.spareParalysis?.(foe, seconds);
      });
    }

    /** Offers of Body Guard waiting on an answer, by the guard's serial. */
    const offers = new Map<number, { protectee: number; close: () => void; stop: () => void }>();
    function withdraw(guard: number): void {
      const offer = offers.get(guard);
      if (!offer) return;
      offers.delete(guard);
      offer.close();
      offer.stop();
      shard.being(guard)?.tellCliloc(1156103); // Bodyguard has expired.
      shard.being(offer.protectee)?.tellCliloc(1156103);
    }

    function bodyGuard(caster: Being, protectee: Being): void {
      engine.glow(caster, 0x376a, 9, 32, caster.female ? 0x338 : 0x44a);
      // A pet is guarded at once; a person is asked.
      if (!protectee.isPlayer) return guard(caster, protectee);
      const close = bodyGuardSheet({ guard: caster.name, protectee: protectee.name }).showThen(
        protectee,
        (answer) => {
          const offer = offers.get(caster.serial);
          if (!offer || offer.protectee !== protectee.serial) return;
          offers.delete(caster.serial);
          offer.stop();
          if (answer?.pressed !== 'okay') return;
          if (answer.on('yes')) return guard(caster, protectee);
          caster.tellCliloc(1049454, undefined, { args: `\t${protectee.name}` }); // ~2_NAME~ has declined your protection.
          protectee.tellCliloc(1049453, undefined, { args: caster.name }); // You have declined protection from ~1_NAME~.
        },
      );
      offers.set(caster.serial, {
        protectee: protectee.serial,
        close,
        stop: after(10, () => withdraw(caster.serial)),
      });
    }

    function guard(caster: Being, protectee: Being): void {
      if (caster.dead || protectee.dead || !shielded(caster)) return;
      const block = sum(caster, 'Parrying', best(caster)) / 2.4;
      caster.tellCliloc(1049452, undefined, { args: `\t${protectee.name}` }); // You are now protecting ~2_NAME~.
      protectee.tellCliloc(1049451, undefined, { args: caster.name }); // You are now being protected by ~1_NAME~.
      const args = [caster.name, Math.trunc(block + 5), protectee.name, Math.trunc(block)];
      show(caster, 'bodyguard', args, 90);
      show(protectee, 'bodyguard', args, 90);
      start(caster, BODY_GUARD, {
        target: protectee,
        seconds: 90,
        every: 1,
        n: { block },
        tick: (going, by) => {
          if (!shielded(by)) end(going, 1156103); // Bodyguard has expired.
        },
        ended: (going, by) => {
          const on = going.target !== undefined ? shard.being(going.target) : undefined;
          if (on) {
            on.tellCliloc(1156103); // Bodyguard has expired.
            hide(on, 'bodyguard');
          }
          if (by) hide(by, 'bodyguard');
        },
      });
    }

    function heightenedSenses(caster: Being): void {
      const bonus = Math.trunc(sum(caster, 'Parrying', best(caster)) / 10);
      engine.glow(caster, 0x376a, 9, 32, 0x5bc);
      caster.tellCliloc(1156023); // Your senses heighten!
      show(caster, 'heightened senses', [bonus, scaled(caster, 10)]);
      start(caster, HEIGHTENED_SENSES, {
        upkeep: 10,
        every: 3,
        n: { bonus },
        tick: (going, by) => {
          if (!shielded(by) && !by.weapon.thing) return end(going);
          engine.glow(by, 0x376a, 9, 32, 0);
        },
        ended: (_going, by) => {
          if (by) hide(by, 'heightened senses');
        },
      });
    }

    // ---- Poisoning ----------------------------------------------------------------

    function tolerance(caster: Being): void {
      caster.sound(0xf6);
      engine.glow(caster, 0x3709, 10, 30, 0);
      show(caster, 'tolerance');
      start(caster, TOLERANCE, {
        ended: (_going, by) => {
          if (by) hide(by, 'tolerance');
        },
      });
    }

    function tolerate(who: Being, level: number): number {
      if (!goingOf(who, TOLERANCE)) return level;
      if (who.poisonLevel !== undefined && who.poisonLevel >= level) return level;
      // Eighteen stamina, or more for little Poisoning.
      let cost = (who.baseSkill('Poisoning') + (levelOf(who, 'Poisoning') * 30 + 10)) / 2 / 4;
      cost = Math.trunc(Math.max(18, 25 - cost + 18));
      if (who.stam < cost) {
        who.tellCliloc(1156036, undefined, { args: String(cost) }); // You must have at least ~1_STAM_REQUIREMENT~ Stamina to use this ability.
        return level;
      }
      who.setStam(who.stam - cost);
      if (level - 1 < 0) {
        who.tellCliloc(1053092); // * You feel yourself resisting the effects of the poison *
        return -1;
      }
      return level - 1;
    }

    function injectedStrike(caster: Being): void {
      const weapon = caster.weapon.thing;
      if (!weapon) return;
      specials()?.choose(caster, 0);
      const charges = Number(weapon.data['poisonCharges']);
      const ready = (): void => {
        if (goingOf(caster, INJECTED_STRIKE)) return;
        caster.tellCliloc(1156138); // You ready your weapon to unleash an injected strike!
        engine.glow(caster, 0x3728, 1, 10, 0);
        show(caster, 'injected strike', [30, 15]);
        start(caster, INJECTED_STRIKE, {
          every: 1,
          extra: { weapon: weapon.serial },
          tick: (going, by) => {
            if (by.weapon.thing?.serial !== going.extra['weapon']) end(going);
          },
          ended: (_going, by) => {
            if (by) hide(by, 'injected strike');
          },
        });
      };
      if (charges > 0 && Number.isInteger(Number(weapon.data['poison']))) return ready();
      // A weapon without poison is first given a potion's.
      caster.tellCliloc(502137); // Select the poison you wish to use.
      caster.pickThen((picked) => {
        const potion = picked?.thing;
        const level = potion ? poisonPotionLevel(potion) : undefined;
        if (!potion || level === undefined) return void caster.tellCliloc(502143); // The poison vial not usable.
        if (!potion.holder?.is(caster)) return void caster.tellCliloc(1080058); // This must be in your backpack to use it.
        const [least, most] = POTION_SKILL[level] ?? [0, 100];
        const chance = (caster.skill('Poisoning') - least) / Math.max(1, most - least);
        if (!caster.checkSkill('Poisoning', chance)) return void caster.tellCliloc(1010518); // You fail to apply a sufficient dose of poison
        weapon.set('poison', level);
        weapon.set('poisonCharges', 18 - level * 2);
        caster.tellCliloc(1010517); // You apply the poison
        caster.sound(0x246);
        potion.consume(1);
        caster.give('empty bottle');
        ready();
      }, undefined);
    }
    /** What Poisoning a potion of each strength takes to apply, from and to. */
    const POTION_SKILL: Readonly<Record<number, readonly [number, number]>> = {
      0: [0, 60],
      1: [30, 70],
      2: [60, 100],
      3: [95, 100],
      4: [95, 100],
    };
    /** A poison potion's strength, if a thing is one. */
    function poisonPotionLevel(thing: Thing): number | undefined {
      const named = (thing.kind ?? '').toLowerCase();
      const levels: Record<string, number> = {
        'lesser poison potion': 0,
        'poison potion': 1,
        'greater poison potion': 2,
        'deadly poison potion': 3,
        'parasitic poison potion': 3,
        'darkglow poison potion': 2,
      };
      if (named in levels) return levels[named];
      const own = thing.data['poison'];
      return typeof own === 'number' && Number.isInteger(own) ? own : undefined;
    }

    /** The injected strike lands: a dose of the weapon's poison, and the foe's poison resistance lowered. */
    function inject(caster: Being, foe: Being): void {
      const going = goingOf(caster, INJECTED_STRIKE);
      if (!going) return;
      const weapon = caster.weapon.thing;
      const level = Number(weapon?.data['poison']);
      const charges = Number(weapon?.data['poisonCharges']);
      if (!weapon || !Number.isInteger(level) || !(charges > 0)) {
        caster.tellCliloc(1061141); // Your weapon must have a dose of poison to perform an infectious strike!
        return;
      }
      // Potency may spare the charge.
      const spare = art()?.passive(caster, POTENCY) ?? 0;
      if (spare > 0 && spare >= random(0, 99))
        caster.tellCliloc(1156095); // Your mastery of poisoning allows you to use your poison charge without consuming it.
      else {
        weapon.set('poisonCharges', charges - 1 > 0 ? charges - 1 : undefined);
        if (charges - 1 <= 0) weapon.set('poison', undefined);
      }
      const most = Math.min(4, Math.floor(caster.skill('Poisoning') / 20));
      let dose = Math.min(level, most);
      if (caster.skill('Poisoning') / 100 > Math.random() && dose < 3) {
        dose++;
        caster.tellCliloc(1060080); // Your precise strike has increased the level of the poison by 1
        foe.tellCliloc(1060081); // The poison seems extra effective!
      }
      foe.sound(0xdd);
      engine.glow(foe, 0x3728, 244, 25, 0);
      if (afflictions()?.poison(foe, dose, caster)) {
        caster.tellCliloc(1008096, undefined, { args: foe.name }); // You have poisoned your target :
        foe.tellCliloc(1008097, undefined, { args: caster.name }); // : poisoned you!
      }
      let malus = 30;
      if (foe.isPlayer) malus /= 2;
      if (caster.weapon.ranged) malus /= 2;
      malus = Math.trunc(malus);
      const key = `injected strike ${caster.serial}`;
      layResist(foe, key, { poison: -malus });
      show(foe, 'injected strike debuff', [malus, caster.name], 7);
      after(7, () => {
        if (!foe.gone) layResist(foe, key, undefined);
      });
      end(going);
    }

    // ---- Wrestling ----------------------------------------------------------------

    function rampage(caster: Being): void {
      engine.glow(caster, 0x37cc, 1, 40, 0x101);
      const level = levelOf(caster, 'Wrestling');
      const going = start(caster, RAMPAGE, {
        seconds: 60,
        n: { level, hits: 0, stam: 0, speed: 0, focus: 0 },
        ended: (_going, by) => {
          if (!by) return;
          delete by.data['laid rampage'];
          hide(by, 'rampage');
        },
      });
      showRampage(caster, going);
    }
    function showRampage(who: Being, going: Going): void {
      const n = going.n;
      who.data['laid rampage'] = {
        regenHits: n['hits']!,
        regenStam: n['stam']!,
        swingSpeed: n['speed']!,
        castingFocus: n['focus']!,
      };
      const level = n['level']!;
      show(
        who,
        'rampage',
        [1 + level, level, level, level, n['hits']!, n['stam']!, n['speed']!, n['focus']!],
        Math.max(0, (going.until ?? now()) - now()),
      );
    }
    function rampageGrows(who: Being): void {
      const going = goingOf(who, RAMPAGE);
      if (!going) return;
      const n = going.n;
      const level = n['level']!;
      n['hits'] = Math.min(18, n['hits']! + 1 + level);
      n['stam'] = Math.min(24, n['stam']! + level);
      n['focus'] = Math.min(12, n['focus']! + level);
      n['speed'] = Math.min(60, n['speed']! + level);
      who.sound(0x3b4);
      showRampage(who, going);
    }
    const rampageEnds = (who: Being): void => {
      const going = goingOf(who, RAMPAGE);
      if (going) end(going);
    };

    // ---- Animal Taming ------------------------------------------------------------

    function whispering(caster: Being): void {
      caster.reveal();
      const chance = Math.trunc(sum(caster, 'Animal Taming', caster.skill('Animal Lore')) / 1.26);
      for (const pet of pets()?.petsOf(caster) ?? [])
        if (pet.map === caster.map && pet.distanceTo(caster) <= RANGE)
          engine.glow(pet, 0x375a, 35, 90, 0x243);
      caster.sound(0x64e);
      caster.tell("You guide your pet's behaviors, enhancing its skill gains!");
      setWait(caster, WHISPERING, 30 * 60);
      show(caster, 'whispering', [chance], 600);
      start(caster, WHISPERING, {
        seconds: 600,
        reveals: false,
        n: { chance },
        ended: (_going, by) => {
          if (by) hide(by, 'whispering');
        },
      });
    }

    /**
     * The upkeep of Combat Training: by Animal Taming and half Animal Lore, as learnt; twice for As One,
     * and from Endless Journey six more ("Decreased mana cost from 2 x mana cost to mana cost + 6", Publish 108).
     */
    function trainingUpkeep(caster: Being, training: Training): number {
      const skill = caster.baseSkill('Animal Taming') + caster.baseSkill('Animal Lore') / 2;
      const base = skill < 150 ? 12 : skill < 165 ? 10 : skill < 180 ? 8 : 6;
      if (training !== 'as one') return base;
      return engine.era.atLeast('ej') ? base + AS_ONE_MORE_EJ : base * 2;
    }

    function combatTraining(caster: Being, pet: Being): void {
      // Both are tried, at an even chance, against the pet.
      caster.checkSkill('Animal Taming', 0.5);
      caster.checkSkill('Animal Lore', 0.5);
      engine.glow(caster, 0x3779, 10, 20, 0x64e);
      caster.tell('You ready your pet for combat, increasing its battle effectiveness!');
      const level = levelOf(caster, 'Animal Taming');
      const others = (pets()?.petsOf(caster) ?? []).filter((one) => !one.is(pet)).length;
      const offered = TRAININGS.filter(
        (one) => level >= one.level && (one.key !== 'as one' || others > 0),
      );
      trainingSheet(offered).showThen(caster, (answer) => {
        const chosen = TRAININGS.find((one) => one.key === answer?.pressed);
        if (!chosen || caster.dead || pet.dead || pet.gone) return void caster.tellCliloc(1156110); // Your ability was canceled.
        train(caster, pet, chosen.key);
      });
    }

    function train(caster: Being, pet: Being, training: Training): void {
      const name = TRAININGS.find((one) => one.key === training)!.name;
      const upkeep = trainingUpkeep(caster, training);
      engine.glow(pet, 0x373a, 10, 80, 0);
      show(caster, 'combat training', [name, pet.name, scaled(caster, upkeep)]);
      start(caster, COMBAT_TRAINING, {
        target: pet,
        upkeep,
        n: { phase: 0, stored: 0 },
        extra: { training },
        tick: (going, by) => {
          // From Publish 98.1 it breaks with the tamer held fast.
          if (by.paralyzed) return end(going);
          engine.glow(by, 0x376a, 10, 30, 0);
        },
        ended: (_going, by) => {
          if (!by) return;
          hide(by, 'combat training');
          by.sound(0x1ed);
        },
      });
    }

    /** The training on a pet, if it has one. */
    const trainingOn = (pet: Being): Going | undefined => goingsOn(pet, COMBAT_TRAINING)[0];
    /** A training's share: what was stored, of two thirds of the pet's most hit points, to one; nothing until it is unleashed, or for As One. */
    const trainingShare = (going: Going, pet: Being): number =>
      going.n['phase'] === 2 && going.extra['training'] !== 'as one'
        ? Math.min(1, (going.n['stored'] ?? 0) / Math.max(1, pet.hitsMax * 0.66))
        : 0;
    /** When each pet may next rage again (Berserk's minute). */
    const rageWait = new Map<number, number>();

    /** Harm on a trained pet: it begins storing, and after five seconds unleashes it for ten (eight for Berserk). */
    function store(going: Going, pet: Being, amount: number): void {
      const training = going.extra['training'] as Training;
      if (training === 'as one') return;
      if (training === 'berserk' && (rageWait.get(pet.serial) ?? 0) > now()) return;
      if ((going.n['phase'] ?? 0) >= 2) return;
      if (going.n['phase'] !== 1) {
        going.n['phase'] = 1;
        engine.glow(pet, 0x3779, 10, 30, 0);
        after(5, () => {
          if (!goings.has(going.id)) return;
          going.n['phase'] = 2;
          after(training === 'berserk' ? 8 : 10, () => {
            if (!goings.has(going.id)) return;
            going.n['phase'] = 0;
            going.n['stored'] = 0;
            delete pet.data['laid consume damage'];
            if (training === 'berserk') rageWait.set(pet.serial, now() + 60);
          });
          if (training === 'consume damage') {
            const share = trainingShare(going, pet);
            pet.data['laid consume damage'] = {
              hitChance: Math.trunc(45 * share),
              regenHits: Math.trunc(30 * share),
            };
          }
        });
      }
      going.n['stored'] = (going.n['stored'] ?? 0) + amount;
    }

    // ---- the moves --------------------------------------------------------------

    /** The mastery move each has readied. */
    const readiedMoves = new Map<number, number>();
    /** A Fists of Fury waiting for whoever harms the wrestler next, and the foe it is striking. */
    const fury = new Map<number, { until: number; striking?: number; hits: number }>();

    function readied(who: Being): number | undefined {
      const id = readiedMoves.get(who.serial);
      if (id === undefined) return undefined;
      const move = MOVES.get(id);
      if (
        !move ||
        (who.isPlayer && (!wields(who, move.skill) || art()?.current(who) !== move.skill))
      ) {
        clearMove(who);
        return undefined;
      }
      return id;
    }
    function clearMove(who: Being): void {
      const id = readiedMoves.get(who.serial);
      if (id === undefined) return;
      readiedMoves.delete(who.serial);
      fury.delete(who.serial);
      if (!who.gone) {
        who.showMoveIcon(id, false);
        if (id === FISTS_OF_FURY) hide(who, 'fists of fury');
      }
    }

    function ready(who: Being, id: number): void {
      const move = MOVES.get(id);
      if (!move) return;
      if (readiedMoves.get(who.serial) === id) return clearMove(who);
      const mastery = masteryOfAbility(id);
      if (who.isPlayer && mastery && art()?.current(who) !== mastery.skill)
        return void who.tellCliloc(1115664); // You are not on the correct path for using this mastery ability.
      if (who.isPlayer && who.skill(move.skill) < MASTERY_SKILL)
        return void who.tellCliloc(1115709); // Your skills are not high enough to invoke this mastery ability.
      if (!wields(who, move.skill)) return void who.tellCliloc(move.wrong);
      if (move.cooldown > 0 && waiting(who, id)) return;
      const mana = scaled(who, MOVE_MANA);
      // Fists of Fury is paid for as it is readied; the others as they land.
      if (who.isPlayer && who.mana < mana)
        return void who.tellCliloc(1060181, undefined, { args: String(mana) }); // You need ~1_MANA_REQUIREMENT~ mana to perform that attack
      clearMove(who);
      specials()?.choose(who, 0);
      moves()?.clear(who);
      readiedMoves.set(who.serial, id);
      who.showMoveIcon(id, true);
      who.tellCliloc(move.told);
      who.sound(who.isPlayer ? (who.female ? 0x338 : 0x44a) : 0x44a);
      if (id === FISTS_OF_FURY) {
        if (who.isPlayer) who.setMana(who.mana - mana);
        setWait(who, FISTS_OF_FURY, move.cooldown);
        const seconds =
          (who.skill('Wrestling') +
            Math.max(who.skill('Anatomy'), who.skill('Evaluating Intelligence'))) /
          24;
        fury.set(who.serial, { until: now() + seconds, hits: 0 });
        show(who, 'fists of fury', undefined, seconds);
        after(seconds, () => {
          if (readiedMoves.get(who.serial) === FISTS_OF_FURY && !fury.get(who.serial)?.striking)
            clearMove(who);
        });
      }
    }

    /** Pays for a readied move as it lands: false, and it is let go, if it cannot be. */
    function payMove(who: Being): boolean {
      // A creature's moves cost it nothing.
      if (!who.isPlayer) return true;
      const mana = scaled(who, MOVE_MANA);
      if (who.mana < mana) {
        who.tellCliloc(1060181, undefined, { args: String(mana) }); // You need ~1_MANA_REQUIREMENT~ mana to perform that attack
        clearMove(who);
        return false;
      }
      who.setMana(who.mana - mana);
      return true;
    }

    /** Pierce: the foe's stamina drained over ten seconds. */
    const pierced = new Map<number, () => void>();
    function pierce(attacker: Being, foe: Being): void {
      if (pierced.has(attacker.serial)) return void attacker.tellCliloc(1095215); // Your target is already under the effect of this attack.
      const drain = Math.trunc(sum(attacker, 'Fencing', attacker.skill('Tactics')) / 3);
      attacker.tell('You deliver a piercing blow!'); // 1155993
      engine.glow(foe, 0x36bd, 20, 10, 0);
      show(foe, 'pierce', [Math.trunc(drain / 10)], 10);
      let ticks = 0;
      const round = (): void => {
        if (foe.dead || foe.gone || ticks >= 10) return void pierced.delete(attacker.serial);
        ticks++;
        foe.setStam(Math.max(0, foe.stam - Math.max(0, Math.trunc(drain / 10) + random(-2, 2))));
        pierced.set(attacker.serial, after(1, round));
      };
      pierced.set(attacker.serial, after(1, round));
    }

    /** Stagger: the foe swings slower for ten seconds. */
    const staggered = new Map<number, number>();
    function stagger(attacker: Being, foe: Being): void {
      const slower = Math.trunc(sum(attacker, 'Mace Fighting', attacker.skill('Tactics')) / 2);
      attacker.tell('You stagger your opponent!'); // 1155984
      engine.glow(foe, 0x3779, 20, 10, 0);
      setWait(attacker, STAGGER, 2);
      if ((staggered.get(foe.serial) ?? 0) > now()) return;
      const until = now() + 10;
      staggered.set(foe.serial, until);
      foe.data['laid stagger'] = { swingSpeed: -slower };
      show(foe, 'stagger', [slower], 10);
      after(10, () => {
        if (staggered.get(foe.serial) !== until) return;
        staggered.delete(foe.serial);
        delete foe.data['laid stagger'];
      });
    }

    /** Onslaught: the foe's resistance to the weapon's chief kind lowered. */
    const onslaughts = new Map<number, number>();
    function onslaught(attacker: Being, foe: Being): void {
      if (onslaughts.get(attacker.serial) === foe.serial) return;
      const kind = chiefKind(attacker.weapon);
      let amount = Math.trunc((attacker.skill('Swordsmanship') + attacker.skill('Tactics')) / 12);
      if (foe.isPlayer) amount = Math.trunc(amount / 2);
      const seconds = levelOf(attacker, 'Swordsmanship') * 2 + 1;
      const key = `onslaught ${attacker.serial}`;
      layResist(foe, key, { [kind]: -amount });
      attacker.tell('You deliver an onslaught of sword strikes!'); // 1156008
      show(foe, 'onslaught', [amount, kind], seconds);
      engine.glow(foe, 0x37b9, 10, 5, 0);
      onslaughts.set(attacker.serial, foe.serial);
      after(seconds, () => {
        if (!foe.gone) layResist(foe, key, undefined);
        if (onslaughts.get(attacker.serial) === foe.serial) onslaughts.delete(attacker.serial);
      });
    }

    /** Fists of Fury: whoever harms the wrestler within two tiles is struck three times at once. */
    function furyStrikes(wrestler: Being, foe: Being): void {
      const held = fury.get(wrestler.serial);
      if (!held || held.striking !== undefined || held.until < now()) return;
      if (!wields(wrestler, 'Wrestling')) {
        wrestler.tellCliloc(1155979); // You may not wield a weapon and use this ability.
        return clearMove(wrestler);
      }
      if (wrestler.distanceTo(foe) > 2 || !combat()?.canFight(wrestler, foe)) return;
      held.striking = foe.serial;
      held.hits = 0;
      for (let i = 0; i < 3 && !foe.dead; i++) combat()?.swingAt(wrestler, foe, 1);
      if (held.hits > 0) engine.glow(foe, 0x36bd, 20, 10, 0x3b3);
      clearMove(wrestler);
    }

    // ---- the fight ----------------------------------------------------------------

    /** The blow on its way, by its attacker: whether it was a special move's, for what works only on a plain blow. */
    const blowing = new Map<number, { target: number; special: boolean }>();

    function forBlow(attacker: Being, target: Being) {
      const special = specialBlow(attacker);
      blowing.set(attacker.serial, { target: target.serial, special });
      let scalar = 1;
      let cap: number | undefined;
      let before: number | undefined;
      let physical = false;
      const pvp = attacker.isPlayer && target.isPlayer;
      // The readied move.
      const id = readied(attacker);
      if (id === STAGGER) {
        scalar += target.isPlayer ? 0.25 : 0.5;
        if (pvp) cap = 35;
      }
      if (!special) {
        const thrusting = goingOf(attacker, THRUST);
        if (thrusting) {
          const n = thrusting.n;
          const phase = thrustFoe(thrusting) === target.serial ? (n['phase'] ?? 1) : 1;
          scalar += ((n['level'] ?? 0) * 6 * phase) / 100;
        }
        const called = goingOf(attacker, CALLED_SHOT);
        if (called) {
          scalar += (called.n['damage'] ?? 0) / 100;
          if (target.isPlayer) before = 100;
        }
        if (goingOf(attacker, SHIELD_BASH) && shielded(attacker)) {
          const share = bashShare(attacker);
          scalar += (pvp ? share * 3 : share * 7) - 1;
          if (pvp) cap = Math.min(cap ?? 35, 35);
          physical = true;
        }
      }
      // Knockout: bare hands harder.
      if (!attacker.weapon.thing && attacker.weapon.skill === 'Wrestling') {
        const knock = art()?.passive(attacker, KNOCKOUT, target.isPlayer) ?? 0;
        scalar += knock / 100;
      }
      if (scalar === 1 && cap === undefined && before === undefined && !physical) return undefined;
      return {
        scalar,
        ...(cap !== undefined ? { cap } : {}),
        ...(before !== undefined ? { before } : {}),
        ...(physical ? { physical } : {}),
      };
    }

    function landed(attacker: Being, target: Being, weapon: Weapon, harm: number): void {
      const was = blowing.get(attacker.serial);
      blowing.delete(attacker.serial);
      const special = was?.target === target.serial ? was.special : specialBlow(attacker);
      // The readied move, paid for as it lands.
      const id = readied(attacker);
      if (id !== undefined && id !== FISTS_OF_FURY && payMove(attacker)) {
        clearMove(attacker);
        if (id === PIERCE) pierce(attacker, target);
        else if (id === STAGGER) stagger(attacker, target);
        else if (id === ONSLAUGHT) onslaught(attacker, target);
      }
      // Fists of Fury's three: the third, if all have landed, adds its direct harm.
      for (const [serial, held] of fury)
        if (serial === attacker.serial && held.striking === target.serial) {
          held.hits++;
          if (held.hits >= 3) {
            const level = levelOf(attacker, 'Wrestling');
            combat()?.damage(
              target,
              random(level + 1, Math.max(level + 1, level * 7 - 1)),
              attacker,
            );
          }
        }
      // Rampage grows with each blow.
      rampageGrows(attacker);
      if (goingOf(attacker, SHIELD_BASH) && !special) bash(attacker, target);
      if (!special) {
        const thrusting = goingOf(attacker, THRUST);
        if (thrusting) thrustLanded(thrusting, attacker, target);
        const elemental = goingOf(attacker, ELEMENTAL_FURY);
        if (elemental) furyLanded(elemental, attacker, target, harm);
        const called = goingOf(attacker, CALLED_SHOT);
        if (called) end(called);
        if (goingOf(attacker, INJECTED_STRIKE)) inject(attacker, target);
      }
      // The white tiger draws blood now and then, once a minute at most.
      if (tiger(attacker) && (bled.get(attacker.serial) ?? 0) <= now()) {
        if (shadowSum(attacker) / 15 / 100 > Math.random()) {
          if (specials()?.beginBleed?.(attacker, target, false))
            bled.set(attacker.serial, now() + 60);
        }
      }
      void weapon;
    }

    function thrustLanded(going: Going, attacker: Being, foe: Being): void {
      const n = going.n;
      const level = n['level'] ?? 0;
      if (thrustFoe(going) !== foe.serial) {
        // A new foe: this was the first blow at them.
        const before = going.extra['target'] as number | undefined;
        if (before !== undefined && before !== foe.serial) {
          const was = shard.being(before);
          if (was) hide(was, 'thrust debuff');
        }
        n['phase'] = 2;
        n['defence'] = level * 6;
      } else {
        n['defence'] = Math.min(level * 18, (n['defence'] ?? 0) + level * 6);
        n['phase'] = ((n['phase'] ?? 1) % 3) + 1;
      }
      going.extra['target'] = foe.serial;
      n['until'] = now() + 8;
      engine.glow(foe, 0x36bd, 1, 14, 0);
      show(foe, 'thrust debuff', [n['defence'] ?? 0], 8);
      show(attacker, 'thrust', [level * 6 * (n['phase'] ?? 1), level * 6, scaled(attacker, 30)]);
      // Each blow takes its mana; short of it, the stance is left.
      const mana = scaled(attacker, 30);
      if (attacker.mana < mana) return end(going);
      attacker.setMana(attacker.mana - mana);
    }
    /** The foe a Thrust's numbers are on now, while its eight seconds hold. */
    const thrustFoe = (going: Going): number | undefined =>
      (going.n['until'] ?? 0) > now() ? (going.extra['target'] as number | undefined) : undefined;

    function furyLanded(going: Going, attacker: Being, foe: Being, harm: number): void {
      const pools = going.extra['pools'] as Map<number, number>;
      const pool = (pools.get(foe.serial) ?? 0) + Math.min(going.n['most'] ?? 0, harm);
      show(foe, 'elemental fury debuff');
      if (pool < 69) return void pools.set(foe.serial, pool);
      pools.delete(foe.serial);
      hide(foe, 'elemental fury debuff');
      engine.glow(foe, 0x3709, 10, 30, 0x208);
      const skill = going.n['skill'] ?? 0;
      let burst = foe.isPlayer ? Math.trunc(skill / 6) : Math.trunc(skill / 3) + random(40, 60);
      if (foe.isPlayer && attacker.isPlayer) burst = Math.min(35, burst);
      combat()?.harm(foe, burst, { [going.extra['kind'] as string]: 100 }, attacker);
    }

    function missed(attacker: Being, _target: Being): void {
      blowing.delete(attacker.serial);
      rampageEnds(attacker);
    }

    function parried(attacker: Being, defender: Being): void {
      blowing.delete(attacker.serial);
      rampageEnds(attacker);
      // A shield bash answers the parried blow.
      if (goingOf(defender, SHIELD_BASH) && combat()?.canFight(defender, attacker))
        combat()?.strikeAlso(defender, attacker);
    }

    function evades(defender: Being): boolean {
      if (!tiger(defender)) return false;
      if (levelOf(defender, 'Ninjitsu') + 2 > random(0, 99)) {
        defender.emote('*evades*');
        return true;
      }
      return false;
    }

    // Harm, however it comes: Warcry, Mana Shield, Body Guard, Thrust's defence, and the trainings.
    adjust('harm', (target, from, damage) => {
      let harm = damage;
      if (harm <= 0) return harm;
      if (from) {
        // Warcry: less from those within its reach.
        const cry = goingOf(target, WARCRY);
        if (cry && from.distanceTo(target) <= (cry.n['radius'] ?? 0)) {
          harm -= Math.trunc((harm * (cry.n['malus'] ?? 0)) / 100);
          engine.glow(target, 0x3779, 10, 20, 0);
        }
        // Thrust: its foe's blows at the fencer softer, unless the fencer's Feint softens them already.
        const thrusting = goingOf(target, THRUST);
        if (
          thrusting &&
          thrustFoe(thrusting) === from.serial &&
          blowing.get(from.serial)?.target === target.serial &&
          (specials()?.feint(target, from) ?? 0) <= 0
        )
          harm -= Math.trunc((harm * (thrusting.n['defence'] ?? 0)) / 100);
        // A trained pet's harm: Empowerment's share more, and Berserk's on its blows.
        const training = trainingOn(from);
        if (training) {
          const kind = training.extra['training'];
          const share = trainingShare(training, from);
          if (kind === 'empowerment' || (kind === 'berserk' && blowing.has(from.serial)))
            harm += Math.trunc(harm * share);
        }
      }
      // A trained pet's own harm.
      const training = trainingOn(target);
      if (training) {
        const kind = training.extra['training'];
        if (kind === 'as one') {
          const master = shard.being(training.caster);
          const shared = (master ? (pets()?.petsOf(master) ?? []) : []).filter(
            (pet) =>
              !pet.is(target) && !pet.dead && pet.map === target.map && pet.distanceTo(target) <= 3,
          );
          if (shared.length > 0) {
            harm = Math.trunc(harm / (shared.length + 1));
            for (const pet of shared) combat()?.damage(pet, harm, from);
          }
        } else {
          const stored = harm;
          if (kind === 'berserk' && training.n['phase'] === 2)
            harm -= Math.trunc(harm * trainingShare(training, target));
          if (kind === 'consume damage' && (training.n['phase'] ?? 0) < 2) harm = 0;
          store(training, target, stored);
        }
      }
      // Body Guard: less to the guarded, and the guard takes their share.
      for (const going of goingsOn(target, BODY_GUARD)) {
        const guardian = shard.being(going.caster);
        if (!guardian || guardian.dead || guardian.distanceTo(target) > 2) continue;
        const block = (going.n['block'] ?? 0) / 100;
        const whole = harm;
        harm -= Math.trunc(whole * block);
        let share = Math.trunc(whole * (block + 0.05));
        // A spell's harm, half as much to the guard.
        if (combat()?.bySpell?.()) share = Math.trunc(share / 2);
        if (share > 0) after(0, () => combat()?.damage(guardian, share, from));
      }
      // Mana Shield: by its chance, half of it from mana.
      const shield = goingOf(target, MANA_SHIELD);
      if (shield && (shield.n['chance'] ?? 0) / 100 >= Math.random()) {
        const half = Math.trunc(harm / 2);
        const paid = Math.min(target.mana, half);
        target.setMana(target.mana - paid);
        harm -= paid;
      }
      return Math.max(0, harm);
    });

    // Whispering: a pet that learns may learn two to five tenths at once, as by a scroll of alacrity.
    adjust('skillGainAmount', (who, _skill, tenths) => {
      if (who.isPlayer || who.masterSerial === undefined) return tenths;
      const master = shard.being(who.masterSerial);
      const going = master ? goingOf(master, WHISPERING) : undefined;
      if (!master || !going || master.map !== who.map || master.distanceTo(who) > RANGE)
        return tenths;
      return (going.n['chance'] ?? 0) >= random(0, 99) ? Math.max(tenths, random(2, 5)) : tenths;
    });

    onHurt((who, by, amount) => {
      if (amount <= 0) return;
      // Death Ray: any harm breaks the mage's focus.
      const ray = goingOf(who, DEATH_RAY);
      if (ray) end(ray, 1155793); // This action disturbs the focus necessary to keep your death ray active and it dissipates.
      // Fists of Fury: whoever harms the wrestler.
      if (by && !by.is(who) && fury.has(who.serial)) furyStrikes(who, by);
    });

    // Death Ray holds the mage to the spot.
    onArrive((who) => {
      const ray = goingOf(who, DEATH_RAY);
      if (ray && (who.x !== ray.extra['x'] || who.y !== ray.extra['y'])) end(ray, 1155793);
    });

    // Gear: a Mystic Weapon or an Injected Strike goes with its weapon.
    onGearChange((who) => {
      for (const spell of [MYSTIC_WEAPON, INJECTED_STRIKE]) {
        const going = goingOf(who, spell);
        if (going && who.weapon.thing?.serial !== going.extra['weapon']) end(going);
      }
      readied(who);
    });

    onDeath((victim) => {
      endAll(victim);
      for (const going of goingsOn(victim)) end(going);
      pierced.get(victim.serial)?.();
      pierced.delete(victim.serial);
    });
    onLogout(({ serial }) => {
      for (const going of [...goings.values()]) if (going.caster === serial) end(going);
      readiedMoves.delete(serial);
      fury.delete(serial);
      offers.delete(serial);
      // What they wait for is kept with them; this run's note of it goes.
      for (const key of [...waits.keys()]) if (key.startsWith(`${serial} `)) waits.delete(key);
    });

    // What abilities laid was taken down with the scripts: take it off, the players' and the creatures' (a pet's
    // consumed damage, a foe's stagger), and the resistance changes laid on anyone.
    for (const who of [...shard.players(), ...engine.creatures()]) {
      let body = false;
      for (const key of [
        'playing the odds',
        'focused eye',
        'called shot',
        'stagger',
        'rampage',
        'consume damage',
      ]) {
        if (!(`laid ${key}` in who.data)) continue;
        delete who.data[`laid ${key}`];
        body = true;
      }
      if ('laid toughness' in who.data) {
        delete who.data['laid toughness'];
        body = true;
      }
      const mods = who.data[RESIST_MODS];
      if (Array.isArray(mods)) {
        for (const key of mods) if (typeof key === 'string') who.setResistMod(key, undefined);
        delete who.data[RESIST_MODS];
      }
      if (who.isPlayer) who.setSkillMod('mystic weapon', 'Mysticism', undefined);
      if (body) refreshBody(who);
    }

    provide('mastery-abilities', {
      going(who: Being, spell: number) {
        const found = goingOf(who, spell);
        return found ? { upkeep: found.upkeep } : undefined;
      },
      castProblem,
      aimProblem,
      begin,
      halt,
      ready,
      readied,
      /** The seconds before someone may use an ability (a move) again, for a shard's own system: none, 0. */
      waitLeft: (who: Being, spell: number) => Math.max(0, waitLeft(who, spell)),
      moveChosen(who: Being) {
        clearMove(who);
        const injected = goingOf(who, INJECTED_STRIKE);
        if (injected) end(injected);
      },
      endAll(who: Being) {
        endAll(who);
        if (tiger(who)) {
          moves()?.endForm?.(who);
          hide(who, 'white tiger form');
        }
        releaseCommanded(who);
      },
      forBlow,
      evades,
      landed,
      missed,
      parried,
      reach: (who: Being, weapon: Weapon, reach: number) =>
        weapon.ranged && !thrown(weapon) && goingOf(who, PLAYING_THE_ODDS)
          ? Math.trunc(reach / 2)
          : reach,
      parryBonus: (who: Being) => (goingOf(who, HEIGHTENED_SENSES)?.n['bonus'] ?? 0) / 100,
      defendCap: (who: Being) => (tiger(who) ? 5 : 0),
      attackSkill: (who: Being, skill: string) =>
        goingOf(who, MYSTIC_WEAPON) && who.skill('Mysticism') > who.skill(skill)
          ? 'Mysticism'
          : skill,
      castFailed: rampageEnds,
      harmfulCast: rampageGrows,
      tolerate,
      shadow: (who: Being) => (goingOf(who, SHADOW) ? shadowSum(who) / 150 : 0),
      conduit,
      describe: (who: Being) => ({
        going: goingsOf(who).map((going) => ({
          ability: going.name,
          target: going.target ?? (going.extra['target'] as number | undefined) ?? null,
          secondsLeft:
            going.until !== undefined ? Math.max(0, Math.ceil(going.until - now())) : null,
          upkeep: going.upkeep > 0 ? scaled(who, going.upkeep) : 0,
          ...(going.extra['training'] ? { training: going.extra['training'] } : {}),
        })),
        on: goingsOn(who).map((going) => ({ ability: going.name, caster: going.caster })),
        readied: (() => {
          const id = readied(who);
          return id === undefined ? null : (MOVES.get(id)?.name ?? null);
        })(),
        waits: waitsOf(who).map(({ spell, left }) => ({
          ability: masteryAbilityName(spell),
          secondsLeft: Math.ceil(left),
        })),
        whiteTiger: tiger(who),
      }),
      /** Whispering's chance for a pet's skill gain, by its master's. */
      whisper(pet: Being): number {
        const master = pet.masterSerial !== undefined ? shard.being(pet.masterSerial) : undefined;
        const going = master ? goingOf(master, WHISPERING) : undefined;
        if (!master || !going || master.map !== pet.map || master.distanceTo(pet) > RANGE) return 0;
        return (going.n['chance'] ?? 0) / 100;
      },
      /**
       * A creature uses a mastery's ability as a master would (the anchisaur's Rampage and Fists
       * of Fury): a move is readied, anything else begun at once. Whether it was.
       */
      creatureUse(creature: Being, spell: number): boolean {
        if (creature.isPlayer || creature.dead) return false;
        if (MOVES.has(spell)) {
          if (readiedMoves.get(creature.serial) === spell) return false;
          ready(creature, spell);
          return readiedMoves.get(creature.serial) === spell;
        }
        if (goingOf(creature, spell)) return false;
        // What is aimed is aimed at its foe (a tribesman's Flaming Shot).
        const foe = (creature as Creature).target;
        begin(creature, spell, foe && !foe.dead ? { being: foe } : {});
        return goingOf(creature, spell) !== undefined;
      },
      /** Whether someone has an ability going. */
      has: (who: Being, spell: number) => goingOf(who, spell) !== undefined,
      /** A Combat Training's caster is out of range: from Publish 98.1, it breaks. */
      trainingOf: (pet: Being) => {
        const going = trainingOn(pet);
        return going ? String(going.extra['training']) : undefined;
      },
    } satisfies MasteryArts & Record<string, unknown>);
  },
  {
    about:
      "The abilities of Time of Legends' sixteen skill masteries: the casters' Death Ray, Ethereal Burst, Nether Blast, Mystic Weapon, Command Undead, Conduit, Mana Shield and Summon Reaper; Warcry, Rejuvenate, Holy Fist, Shadow and White Tiger Form; the weapons' Flaming Shot, Playing the Odds, Thrust, Pierce, Stagger, Toughness, Onslaught, Focused Eye, Elemental Fury and Called Shot; Shield Bash, Body Guard, Heightened Senses, Tolerance, Injected Strike, Rampage, Fists of Fury, Whispering and Combat Training.",
    since: 'tol',
  },
);

/** An ability's name by its number. */
export function masteryAbilityName(spell: number): string {
  return ABILITY_NAMES[spell] ?? `ability ${spell}`;
}
const ABILITY_NAMES: Readonly<Record<number, string>> = {
  [DEATH_RAY]: 'Death Ray',
  [ETHEREAL_BURST]: 'Ethereal Burst',
  [NETHER_BLAST]: 'Nether Blast',
  [MYSTIC_WEAPON]: 'Mystic Weapon',
  [COMMAND_UNDEAD]: 'Command Undead',
  [CONDUIT]: 'Conduit',
  [MANA_SHIELD]: 'Mana Shield',
  [SUMMON_REAPER]: 'Summon Reaper',
  [WARCRY]: 'Warcry',
  [REJUVENATE]: 'Rejuvenate',
  [HOLY_FIST]: 'Holy Fist',
  [SHADOW]: 'Shadow',
  [WHITE_TIGER_FORM]: 'White Tiger Form',
  [FLAMING_SHOT]: 'Flaming Shot',
  [PLAYING_THE_ODDS]: 'Playing the Odds',
  [THRUST]: 'Thrust',
  [PIERCE]: 'Pierce',
  [STAGGER]: 'Stagger',
  [TOUGHNESS]: 'Toughness',
  [ONSLAUGHT]: 'Onslaught',
  [FOCUSED_EYE]: 'Focused Eye',
  [ELEMENTAL_FURY]: 'Elemental Fury',
  [CALLED_SHOT]: 'Called Shot',
  [SHIELD_BASH]: 'Shield Bash',
  [BODY_GUARD]: 'Body Guard',
  [HEIGHTENED_SENSES]: 'Heightened Senses',
  [TOLERANCE]: 'Tolerance',
  [INJECTED_STRIKE]: 'Injected Strike',
  [RAMPAGE]: 'Rampage',
  [FISTS_OF_FURY]: 'Fists of Fury',
  [WHISPERING]: 'Whispering',
  [COMBAT_TRAINING]: 'Combat Training',
};
