import { system, type Being, type Weapon } from '@uojs/server/scripting';
import { propertiesOf, propertyOf } from '../items/_properties.ts';
import { lowerManaCostOf } from './_armour-revamp.ts';
import type { Moves } from './_moves.ts';
import type { Specials } from './_specials.ts';
import type { Mounts } from '../creatures/mounts.ts';
import type { BuffIcons } from './_buff-icons.ts';
import { poisonSortOf, poisonWith } from './_poison-sorts.ts';
import type { Throwing } from './throwing.ts';
import { CREATURE_MOVE_CHANCE, CREATURE_MOVES } from '../creatures/_creature-moves.ts';
import { icyWind } from '../creatures/_monster-abilities.ts';
import { sparedByArea } from '../magic/_indirect.ts';

const random = (n: number): number => Math.floor(Math.random() * n);

/**
 * Weapon special moves, from Age of Shadows on. Every weapon has two, its primary and its secondary
 * (bare hands: Disarm and Paralyzing Blow); the client shows them as icons,
 * and a player chooses one, which then goes with their next blow.
 *
 * The primary takes 70 in the weapon's skill, the secondary 90 (or that in
 * any of the three hand-to-hand skills with Use Best Weapon Skill). Each
 * costs mana: its own, five less for someone with two hundred points in the
 * fighting skills and ten less for three hundred, Lower Mana Cost off that,
 * and double if another was used within three seconds. A chosen move that
 * can no longer be paid for or performed falls away; one whose blow is
 * parried is spent all the same (paid for in Age of Shadows, free from
 * Samurai Empire on).
 *
 * Some creatures make moves of their own (game/creatures/_creature-moves.ts): as a swing
 * begins one readies one of its kind's at random, mostly four times in ten, needing
 * no skill and no weapon that has it, only the mana.
 *
 * - Armor Ignore (30): nine tenths of the blow, through all resistances.
 * - Bleed Attack (30): five wounds two seconds apart, each less than the last, twice as hard on a creature; none on one in a lich's or wraith's form, or a creature whose kind does not bleed (`bleedImmune`).
 * - Concussion Blow (20): ten more harm, and up to twenty more by how far apart the target's health and mana stand.
 * - Crushing Blow (20): half as hard again.
 * - Disarm (20): the target's weapon goes to their pack, and they cannot take one up for five seconds. (A Britannian infantryman takes theirs up again three to ten seconds after that.)
 * - Dismount (20): only on the mounted, and not from a mount: the rider falls, dazed for ten seconds, and takes 15 to 25 harm; the attacker may not ride for as long. A rider may Dismount with a lance, another who holds a lance and nobody else, and then the fall does no harm.
 * - Double Strike (30): nine tenths of the blow, and another at once, as much softer.
 * - Infectious Strike (20): a dose of the poison on the weapon, as strong as Poisoning allows, and by Poisoning's chance one stronger.
 * - Mortal Strike (30): nothing heals the target for six seconds (a creature twelve).
 * - Moving Shot (20): an archer may loose on the move, a quarter less likely to hit.
 * - Paralyzing Blow (30): held fast three seconds (a creature six), and then not again for eight more.
 * - Shadow Strike (20): a quarter harder, and the attacker, with eighty in Stealth, hides.
 * - Whirlwind Attack (15): everyone else within reach is struck too; from Samurai Empire on the harder for a samurai the more are struck (by the square of a sixtieth of Bushido for each, in per cent, to twice as hard).
 *
 * What a move adds to a blow or takes from it is one bonus among the
 * blow's others (a slayer's, Enemy of One's), added to them, not multiplied.
 *
 * From Samurai Empire on, Bushido and Ninjitsu count among the fighting
 * skills that lower the cost; no weapon move may be used under Honorable
 * Execution's penalty or in an animal form ("You cannot perform this special
 * move right now.", 1063024, as the "moves" system says: _moves.ts); and
 * choosing a weapon's move lets go of a readied Bushido or Ninjitsu move.
 * The era brings ten moves of its own, for its weapons (none of them before
 * it: "You must upgrade to Samurai Empire in order to use that ability.",
 * 1063456):
 *
 * - Riding Swipe (25, Bushido 50): only on the mounted. On foot, the rider is knocked off, their living mount takes 10 to 25 harm by Bushido and may not be ridden by them again until it is healed, and the attacker may not ride for ten seconds; from a mount, the rider takes that harm and is held fast three seconds (not if they resist paralysis, as after a Paralyzing Blow), then not again for eight.
 * - Frenzied Whirlwind (30, Bushido or Ninjitsu 50): everyone within two tiles, the target among them, is struck at once and every half second for two seconds, 5 to 17 harm each time (10 to 32 at a hundred in either skill); paid for only if anyone is there.
 * - Block (20, Bushido or Ninjitsu 50): a quarter less likely to hit with it; then for three seconds, 35 to 57 Defense Chance Increase by the better of the two skills, blows at the blocker 80, 65 or 55 per cent weaker and spells 70, 40 or 20 (by Parrying: to 70, to 100, above), and the blocker's own blows 30 per cent weaker.
 * - Defense Mastery (20, Bushido or Ninjitsu 50): for three seconds, 50 more physical resistance and 80 per cent less Damage Increase, each 30 better at 120 in the better of the two skills.
 * - Nerve Strike (30, Bushido 50): 10 to 25 harm by Bushido, through all resistances, and held where they stand for two seconds, which a blow does not undo; not at one already held, and not if they resist paralysis; not again for eight seconds.
 * - Talon Strike (20, Ninjitsu 50): a fifth harder, and 5 to 15 more harm by Ninjitsu over three seconds, not shown; not at one already bleeding from one.
 * - Feint (30, Bushido or Ninjitsu 50): for six seconds the target does the attacker 20 to 50 per cent less harm, by the better of the two skills, with blows, hit spells and spells.
 * - Dual Wield (20, Bushido or Ninjitsu 50): for eight seconds each blow that lands has a one-in-four chance of a second at six tenths; used again meanwhile, the chance grows by a quarter, to three in four, and two seconds are added.
 * - Double Shot (35, Bushido or Ninjitsu 50): only mounted; hit or miss, a second arrow at once.
 * - Armor Pierce (30, Bushido or Ninjitsu 50): half as hard again.
 *
 * Choices made: in Samurai Empire the second skills are its own (50 in
 * Bushido, in Ninjitsu, or in either, with the messages 1070768, 1063352
 * and 1063347). Block and Dual Wield are written above as High Seas has
 * them; before it they are as Samurai Empire brought them: Block six
 * seconds of the same Defense Chance Increase and nothing else, Dual Wield
 * (Ninjitsu 50) six seconds of blows 20% to 50% faster by Ninjitsu.
 *
 * The costs above are High Seas' (Publish 81, 16 April 2013, and Publish
 * 86 for Dismount). Before it: Block, Defense Mastery, Dual Wield, Talon
 * Strike, Riding Swipe and Frenzied Whirlwind 30, Concussion Blow and
 * Crushing Blow 25, Double Shot 30, Infectious Strike, Moving Shot and
 * Force Arrow 15, Serpent Arrow and Force of Nature 40, Mystic Arc 25,
 * Bladeweave 30, Dismount 20 (Frenzied Whirlwind is 20 from High Seas,
 * Bladeweave 15). Shadow Strike stays 20: Publish 81 says it fell from 30,
 * but Age of Shadows' own was 20.
 *
 * From High Seas, as its publishes reworked them:
 *
 * - Publish 71 (21 July 2011): Defense Mastery holds five seconds, its
 *   physical resistance may pass the cap (to 100), and the Damage Increase
 *   lost goes from 60 to 10 by Bushido or Ninjitsu; Psychic Attack used
 *   again while it holds doubles, once; Force Arrow strikes a fifth harder,
 *   and another while it holds takes five more and adds two seconds.
 * - Publish 81: one disarmed by a weapon may not be disarmed again for ten
 *   seconds (1111827, 1111828); a Double Strike's second blow and a Double
 *   Shot's second arrow are fifteen likelier to hit; Armor Pierce strikes
 *   no harder, but for three seconds the target takes a tenth more harm
 *   from blows and spells (1153764), a bow's not lengthening one that holds;
 *   a Mortal Strike always takes the place of the last, and one within eight
 *   seconds of one wearing off lasts half as long; a slow weapon's (3.5
 *   seconds or more) Crushing Blow takes ten stamina, and its Paralyzing
 *   Blow spares the target six to eight seconds after, not eight.
 * - Publish 86 (25 September 2014): a Dismount from a bow keeps the rider
 *   off eight seconds.
 *
 * From Time of Legends, as its publishes reworked them:
 *
 * - Publish 90 (8 October 2015): Frenzied Whirlwind's slowing of a player
 *   by a player (four seconds at a walk, from Mondain's Legacy) is a second
 *   and a half.
 * - Publish 94 (10 August 2016): Mortal Strike's blow is 70% of the harm on
 *   one it may wound and 130% on one wounded already or immune, which it
 *   does not wound again; the wound is eight seconds on a player and
 *   fourteen on a creature, half from a bow; eight seconds' immunity follow
 *   its end, however it ends.
 * - Publish 96 (9 February 2017): the moves take Tactics 30 for the primary
 *   and 60 for the secondary (1157351), the weapon skill still 70 and 90;
 *   Block holds six seconds; one disarmed by a melee weapon is spared
 *   fifteen seconds; Double Shot costs 30; Moving Shot is 35 less likely to
 *   hit (the note says only "increased") and all physical; between players
 *   Armor Ignore does 35 at most, 30 from a bow.
 * - Publish 98.1 (2017): a pet makes a move at a player once in thirty
 *   seconds at most.
 *
 * Left out of those publishes, for want of numbers: Concussion Blow's 10 to
 * 15 by the weapon's speed, Talon Strike's longer bleeding by skill, Bleed's
 * five seconds of "effect reduction", Frenzied Whirlwind's and Force of
 * Nature's rewording (theirs is already the scaled and delayed harm), and
 * Bladeweave's offensive and defensive modes.
 *
 * From Mondain's Legacy on, for a player:
 *
 * - Every move but Infectious Strike and Shadow Strike (and Disarm with bare
 *   hands) needs Tactics as well, as much as the weapon skill it takes (70
 *   for the primary, 90 for the secondary: "You need ~1_SKILL_REQUIREMENT~
 *   weapon and tactics skill to perform that attack", 1079308); Tactics is
 *   then the second skill of Samurai Empire's moves too, but for Nerve
 *   Strike and Riding Swipe, which still want 50 in Bushido as well.
 * - No move may be used while casting a spell (1063024).
 * - A blow through all armour does a player no more than 35 (the fight's
 *   own rule, combat.ts: Armor Ignore's, and a Lightning Strike's).
 * - Disarm takes a spellbook from the hand too.
 * - Dismount and Riding Swipe also knock one in an animal form out of it
 *   (1114066), and a lesser hiryu's Dismount misses four times in five;
 *   a pet's Dismount keeps its master off a mount for ten seconds.
 * - Nerve Strike does 0 to 25 harm, through all resistances (fifteen
 *   seventieths of the Bushido above fifty, and up to nine by chance), and
 *   paralyses for two seconds by a chance of five in ten at fifty Bushido to
 *   eight in ten at a hundred, unless they resist it; it may be aimed at one
 *   already frozen.
 *
 *
 * Mondain's Legacy brings six moves of its own, for its weapons (and none of
 * them before it, "You cannot perform this special move right now.",
 * 1063024):
 *
 * - Bladeweave (30): as each swing begins, the blade weaves into one of nine other moves at random (Armor Ignore, Bleed Attack, Concussion Blow, Crushing Blow, Double Strike, Mortal Strike, Paralyzing Blow, Block or Feint: "You weave your blade to the ~1_type~ position", 1072841), which that blow then is in every way; Bladeweave's own thirty is what is paid, whichever it is.
 * - Force Arrow (15; 20 from High Seas): for ten seconds the target is ten less able to dodge the archer's blows (Defense Chance Increase, against them alone; a second arrow while it holds begins the ten seconds again), and four times in ten they lose sight of whom they were fighting.
 * - Lightning Arrow (20): lightning strikes the target, and arcs to as many as two others within five tiles of them whom the archer could shoot, 29 to 40 energy harm each; the shot spends no arrow.
 * - Psychic Attack (30): for ten seconds the target's Spell Damage Increase and Lower Mana Cost are each 15 less (begun again by another while it holds).
 * - Serpent Arrow (40; 25 from High Seas): poisons the target, by the archer's Poisoning: lesser, regular above 65, greater above 85, deadly at 100.
 * - Force of Nature (40; 35 from High Seas): a second later the target takes 15 to 35 harm through all resistances; and for up to thirty-six seconds the attacker's blows at them are harder by the attacker's strength less fifty, in per cent (fifty at least, a hundred at most). It ends sooner if the target dies, goes more than ten tiles off or to another facet, or twenty seconds go by without a blow of the attacker's landing on them; a new one by the same attacker takes its place. From High Seas' Publish 81 every twelfth blow at the target (the first being the blow that laid it) stuns them for two seconds, one at 90 Resisting Spells or more (1004013, 1004014), and taking up or putting away a weapon begins the count again.
 *
 * Choices made for these: Bladeweave is the woven move whole (its harm,
 * its accuracy, its effect), for Bladeweave's own mana; Force Arrow and
 * Psychic Attack do not grow when used again, and have no buff icon, until
 * High Seas (whose Publish 71 brought both: the icons of Dual Wield, Block,
 * Force Arrow, Feint, Psychic Attack and pierced armour are shown from that
 * era); Serpent Arrow's poison goes by Poisoning alone, at any distance.
 *
 * Mondain's Legacy's Frenzied Whirlwind slows a player struck by a player
 * to a walk for four seconds. What else it changed is not here: Armor
 * Pierce's lowering of resistances and its "Your armor has been pierced!". Frenzied Whirlwind strikes five times (at once and every
 * half second to two seconds), never a sixth by a timer's rounding. A Talon
 * Strike's last point of harm kills, rather than leaving the target at none
 * and alive.
 *
 * Stygian Abyss brings two moves of its own, for the thrown weapons (and
 * none of them before it, 1063024), and Throwing counts among the fighting
 * skills that lower a move's cost:
 *
 * - Infused Throw (25): 15 chaos harm; then a rider or a gargoyle in the air
 *   is knocked down as by a Dismount (one in an animal form out of it), if
 *   the thrower is on foot, or else the target is held fast three seconds (a
 *   creature six).
 * - Mystic Arc (20): 15 energy harm, and the weapon goes on to one other foe
 *   within reach who is fighting the thrower (one at random): a throw at
 *   them at once, which if it lands does 15 energy harm more. (The game's
 *   own scripts deal the first as chaos and keep each thrower's second foe
 *   in one place shared by all; the expansion's publish says energy, and
 *   each throw here keeps its own.)
 *
 * And it changed two older things:
 *
 * - Concussion Blow (from the expansion's publish): 10 harm through all
 *   resistances, and half the target's mana taken for six seconds, then
 *   given back; one drained so is not drained again until ten seconds after
 *   it is given back (the publish says only "if it happens too often").
 * - Blood Drinker (game/items/sa-properties.ts): what a bleed draws, from a Bleed Attack
 *   or a splinter of a weapon with it, heals its wielder (1113606).
 */

/** A second skill a move needs, from Samurai Empire on: fifty in any of these, or the message. */
interface Second {
  skills: readonly string[];
  cliloc: number;
}
const BUSHIDO: Second = { skills: ['Bushido'], cliloc: 1070768 }; // You need ~1_SKILL_REQUIREMENT~ Bushido skill to perform that attack!
const NINJITSU: Second = { skills: ['Ninjitsu'], cliloc: 1063352 }; // You need ~1_SKILL_REQUIREMENT~ Ninjitsu skill to perform that attack!
const EITHER: Second = { skills: ['Bushido', 'Ninjitsu'], cliloc: 1063347 }; // You need ~1_SKILL_REQUIREMENT~ Bushido or Ninjitsu skill to perform that attack!

interface Move {
  readonly name: string;
  /** What it costs from High Seas on (Publish 81's numbers, and Publish 86's for Dismount). */
  readonly mana: number;
  /** What it cost before High Seas, where that was other. */
  readonly manaBefore?: number;
  /** What it does to the blow's harm. */
  readonly scalar: number;
  /** What it adds to the chance to hit, in per cent. */
  readonly accuracy?: number;
  /** Samurai Empire's, with the second skill it needs. */
  readonly se?: Second;
  /** The second skill it needed before High Seas, where that was other. */
  readonly seBefore?: Second;
  /** Mondain's Legacy's: none before it. */
  readonly ml?: boolean;
  /** Stygian Abyss's: none before it. */
  readonly sa?: boolean;
  /** The client's words for its name, by number: what Bladeweave says it has woven into. */
  readonly cliloc?: number;
}

/** The moves by the client's number for them (from 1). */
const MOVES: readonly Move[] = [
  { name: 'ArmorIgnore', mana: 30, scalar: 0.9, cliloc: 1028838 },
  { name: 'BleedAttack', mana: 30, scalar: 1, cliloc: 1028839 },
  { name: 'ConcussionBlow', mana: 20, manaBefore: 25, scalar: 1, cliloc: 1028840 },
  { name: 'CrushingBlow', mana: 20, manaBefore: 25, scalar: 1.5, cliloc: 1028841 },
  { name: 'Disarm', mana: 20, scalar: 1 },
  { name: 'Dismount', mana: 25, manaBefore: 20, scalar: 1 },
  { name: 'DoubleStrike', mana: 30, scalar: 0.9, cliloc: 1028844 },
  { name: 'InfectiousStrike', mana: 20, manaBefore: 15, scalar: 1 },
  { name: 'MortalStrike', mana: 30, scalar: 1, cliloc: 1028846 },
  { name: 'MovingShot', mana: 20, manaBefore: 15, scalar: 1, accuracy: -25 },
  { name: 'ParalyzingBlow', mana: 30, scalar: 1, cliloc: 1028848 },
  { name: 'ShadowStrike', mana: 20, scalar: 1.25 },
  { name: 'WhirlwindAttack', mana: 15, scalar: 1 },
  { name: 'RidingSwipe', mana: 25, manaBefore: 30, scalar: 1, se: BUSHIDO },
  { name: 'FrenziedWhirlwind', mana: 20, manaBefore: 30, scalar: 1, se: EITHER },
  {
    name: 'Block',
    mana: 20,
    manaBefore: 30,
    scalar: 1,
    accuracy: -15,
    se: EITHER,
    cliloc: 1028853,
  },
  { name: 'DefenseMastery', mana: 20, manaBefore: 30, scalar: 1, se: EITHER },
  { name: 'NerveStrike', mana: 30, scalar: 1, se: BUSHIDO },
  { name: 'TalonStrike', mana: 20, manaBefore: 30, scalar: 1.2, se: NINJITSU },
  { name: 'Feint', mana: 30, scalar: 1, se: EITHER, cliloc: 1028857 },
  { name: 'DualWield', mana: 20, manaBefore: 30, scalar: 1, se: EITHER, seBefore: NINJITSU },
  { name: 'DoubleShot', mana: 35, manaBefore: 30, scalar: 1, se: EITHER },
  { name: 'ArmorPierce', mana: 30, scalar: 1.5, se: EITHER },
  { name: 'Bladeweave', mana: 15, manaBefore: 30, scalar: 1, ml: true },
  { name: 'ForceArrow', mana: 20, manaBefore: 15, scalar: 1, ml: true },
  { name: 'LightningArrow', mana: 20, scalar: 1, ml: true },
  { name: 'PsychicAttack', mana: 30, scalar: 1, ml: true },
  { name: 'SerpentArrow', mana: 25, manaBefore: 40, scalar: 1, ml: true },
  { name: 'ForceOfNature', mana: 35, manaBefore: 40, scalar: 1, ml: true },
  { name: 'InfusedThrow', mana: 25, scalar: 1, sa: true },
  { name: 'MysticArc', mana: 20, manaBefore: 25, scalar: 1, sa: true },
  // A creature's alone, never a weapon's: a trained pet's, from Time of Legends (game/creatures/pet-training.ts).
  { name: 'ColdWind', mana: 20, scalar: 1.5, cliloc: 1157402 },
];
const moveNamed = (name: string): Move => MOVES.find((move) => move.name === name)!;
const BLADEWEAVE = moveNamed('Bladeweave');
/** What a Bladeweave may weave into. */
const WOVEN: readonly Move[] = [
  'ArmorIgnore',
  'BleedAttack',
  'ConcussionBlow',
  'CrushingBlow',
  'DoubleStrike',
  'MortalStrike',
  'ParalyzingBlow',
  'Block',
  'Feint',
].map(moveNamed);

/** The skills whose total lowers what a move costs; Bushido and Ninjitsu join them from Samurai Empire on. */
const FIGHTING_SKILLS = [
  'Swordsmanship',
  'Mace Fighting',
  'Fencing',
  'Archery',
  'Parrying',
  'Lumberjacking',
  'Stealth',
  'Poisoning',
];
const SE_FIGHTING_SKILLS = ['Bushido', 'Ninjitsu'];
/** Stygian Abyss's: Throwing counts among them too. */
const SA_FIGHTING_SKILLS = ['Throwing'];
const HAND_SKILLS = ['Swordsmanship', 'Mace Fighting', 'Fencing'];
/** The moves that, from Mondain's Legacy on, need no Tactics. */
const NO_TACTICS = new Set(['InfectiousStrike', 'ShadowStrike']);
/** The moves that, struck bare-handed, need no Tactics: a wrestler's own. */
const WRESTLERS_OWN = new Set(['Disarm', 'ParalyzingBlow']);
/**
 * From Time of Legends (Publish 96), the second skill a move asks in place of
 * Tactics, where it is not Tactics: Samurai Empire's moves the better of
 * Bushido and Ninjitsu, Serpent Arrow Poisoning.
 */
const TOL_SECOND: Readonly<Record<string, 'either' | 'Poisoning'>> = {
  Block: 'either',
  DefenseMastery: 'either',
  Feint: 'either',
  FrenziedWhirlwind: 'either',
  DualWield: 'either',
  DoubleShot: 'either',
  ArmorPierce: 'either',
  TalonStrike: 'either',
  SerpentArrow: 'Poisoning',
};
/** Samurai Empire's moves that still want their own 50 in Bushido from Mondain's Legacy on. */
const KEEPS_BUSHIDO = new Set(['NerveStrike', 'RidingSwipe']);
/** A lance and a gargish lance, by graphic: the one weapon a rider may Dismount with, and only another who holds one. */
const LANCES = new Set([0x26c0, 0x26ca, 0x48ca, 0x48cb]);
const holdsLance = (who: Being): boolean => {
  const held = who.weapon.thing;
  return held !== undefined && LANCES.has(held.graphic);
};
/** Creatures that take a weapon struck from their hands up again, a few seconds after they may: the Britannian infantry. */
const REARMS = new Set(['britannianinfantry']);
/** Riders nothing unseats, whatever the move: the chaos dragoons. */
const NEVER_DISMOUNTED = new Set(['chaosdragoon', 'chaosdragoonelite']);
const kindKey = (who: Being): string => who.kind.replace(/[^a-z]/gi, '').toLowerCase();
/** The books of spells, by graphic, which a Disarm takes from the hand from Mondain's Legacy on. */
const SPELLBOOKS = new Set([0x0efa, 0x2252, 0x2253, 0x238c, 0x23a0, 0x2d50]);
/** How long after a paralysis (or a Nerve Strike) the same target resists another, in seconds. */
const PARALYSIS_IMMUNITY = 8;
/** How long Block and Defense Mastery hold, Feint, and Dual Wield at first, in seconds. */
const BLOCK_SECONDS = 3;
const MASTERY_SECONDS = 3;
const FEINT_SECONDS = 6;
const DUAL_WIELD_SECONDS = 8;
/** Mondain's Legacy's: how long Force Arrow and Psychic Attack hold, and what each takes away. */
const FORCE_ARROW_SECONDS = 10;
const FORCE_ARROW_MALUS = 10;
const PSYCHIC_SECONDS = 10;
const PSYCHIC_MALUS = 15;
/** Force of Nature: its longest, how long without a blow ends it, and how far off the target may go. */
const NATURE_SECONDS = 36;
const NATURE_IDLE_SECONDS = 20;
const NATURE_RANGE = 10;
/** High Seas' Publish 81: every twelfth blow at its target stuns them, two seconds, one at 90 Resisting Spells or more. */
const NATURE_STUN_HITS = 12;
const NATURE_STUN = { seconds: 2, less: 1, resisted: 90 } as const;
/** Stygian Abyss's: the harm of Infused Throw and of each blow of a Mystic Arc; Concussion Blow's. */
const THROW_MOVE_HARM = 15;
const CONCUSSION = { harm: 10, seconds: 6, immune: 10 } as const;
/** High Seas' Publish 81: what a Double Strike's second blow or a Double Shot's second arrow adds to the chance to hit. */
const FOLLOW_UP_ACCURACY = 15;
/** Publish 81: how long one disarmed by a weapon cannot be disarmed again; how long armour pierced takes a tenth more harm, and how much. */
const DISARM_IMMUNITY = 10;
const PIERCED = { seconds: 3, percent: 10 } as const;
/** Publish 81: a slow weapon's (3.5 seconds or more) Crushing Blow takes this much stamina; its Paralyzing Blow spares the target 6 to 8 seconds after. */
const SLOW_WEAPON_SECONDS = 3.5;
const CRUSHING_STAMINA = 10;
/** Publish 81: after a mortal wound ends of itself, one dealt within this long lasts half as long. */
const MORTAL_REDUCTION_SECONDS = 8;
/** Before High Seas: Block's and Dual Wield's six seconds. */
const OLD_BLOCK_SECONDS = 6;
const OLD_DUAL_WIELD_SECONDS = 6;
/** Publish 71: Defense Mastery's five seconds; Psychic Attack doubled once; Force Arrow's more harm, and what another adds while it holds. */
const HS_MASTERY_SECONDS = 5;
const FORCE_ARROW_HS = { scalar: 1.2, more: 5, seconds: 2 } as const;
/** Publish 86: a Dismount from a bow keeps the rider off for eight seconds, not ten. */
const RANGED_DISMOUNT_SECONDS = 8;
/** Time of Legends' Publish 96: Block "from 3 to 6 seconds"; Disarm's immunity "from 10 to 15 seconds for melee weapons". */
const TOL_BLOCK_SECONDS = 6;
const TOL_MELEE_DISARM_IMMUNITY = 15;
/** Publish 96: the moves' skill: "30 Tactics & 70 Weapon Skill" for the primary, "60 Tactics & 90 Weapon Skill" for the secondary. */
const TOL_TACTICS = { primary: 30, secondary: 60 } as const;
/** Publish 96: Moving Shot's hit chance penalty "increased" (the notes give no number: 35 is the reference server's); Double Shot "from 35 to 30". */
const TOL_MOVING_SHOT_ACCURACY = -35;
const TOL_DOUBLE_SHOT_MANA = 30;
/** Publish 96, between players: Armor Ignore's "direct damage cap on ranged weapons has been reduced from 35 to 30". */
const ARMOUR_IGNORE_CAP = { melee: 35, ranged: 30 } as const;
/**
 * Publish 94 (10 August 2016): a Mortal Strike's blow does 70% of its harm on
 * one not already mortally wounded, 130% on one who is or is immune to it;
 * it lasts 8 seconds on a player, 14 on a creature, half from a bow; and an
 * immunity of 8 seconds follows its end.
 */
const TOL_MORTAL = {
  fresh: 0.7,
  again: 1.3,
  player: 8,
  creature: 14,
  immune: 8,
} as const;
/** Frenzied Whirlwind's slowing of a player struck by a player: Publish 90 "reduced to 1.5 seconds from 4 seconds". */
const FRENZY_SLOW = { before: 4, tol: 1.5 } as const;
/** Publish 98.1: "Special move AI now properly sets a 30 seconds cooldown for pets vs players." */
const PET_MOVE_SECONDS = 30;

interface Combat {
  damage(target: Being, amount: number, from?: Being): void;
  harm(
    target: Being,
    amount: number,
    kinds: Partial<Record<'physical' | 'fire' | 'cold' | 'poison' | 'energy', number>>,
    from?: Being,
  ): void;
  setHits(who: Being, hits: number): void;
  canFight(attacker: Being, target: Being | undefined): boolean;
  stop(who: Being): void;
  /** Strikes someone else with a blow of the attacker's weapon, as it would land: for Whirlwind Attack. */
  strikeAlso(attacker: Being, target: Being, bonus?: number): void;
  /** A thrown weapon sent on from one it struck to another (Mystic Arc): true if it landed. */
  arc?(attacker: Being, from: Being, target: Being): boolean;
  /** How far someone reaches with a weapon. */
  reachOf?(who: Being, weapon: Weapon): number;
}

export default system(
  'weapon-abilities',
  ({ engine, shard, provide, use, forbid, adjust, onDeath, onLogout }) => {
    const combat = (): Combat | undefined => use<Combat>('combat');
    const mounts = (): Mounts | undefined => use<Mounts>('mounts');
    /** The icons by the status bar, from Mondain's Legacy on (buff-icons.ts). */
    const icons = (): BuffIcons | undefined => use<BuffIcons>('buff-icons');
    /** The share of a wound's or a bleeding's time a bard's Resilience takes off, from Stygian Abyss (game/skills/masteries.ts). */
    const resilience = (who: Being): number =>
      use<{ resilience(who: Being): number }>('masteries')?.resilience(who) ?? 0;
    /** Bushido's and Ninjitsu's moves, from Samurai Empire on (_moves.ts). */
    const bushido = (): Moves | undefined => use<Moves>('moves');
    const se = (): boolean => engine.era.atLeast('se');
    const ml = (): boolean => engine.era.atLeast('ml');
    const sa = (): boolean => engine.era.atLeast('sa');
    const hs = (): boolean => engine.era.atLeast('hs');
    const tol = (): boolean => engine.era.atLeast('tol');
    const throwing = (): Throwing | undefined => use<Throwing>('throwing');
    const phasing = (): { phased(who: Being): boolean; spendPhase(who: Being): void } | undefined =>
      use('treasure-artifacts');
    /** How far someone reaches with what they hold. */
    const reach = (who: Being, weapon: Weapon): number =>
      combat()?.reachOf?.(who, weapon) ?? weapon.ranged?.range ?? 1;
    /** The move each has chosen, by serial. */
    const chosen = new Map<number, Move>();
    /** From High Seas: whose next blow is a Double Strike's second or a Double Shot's second arrow. */
    const following = new Set<number>();
    /** Whose next blow is a Double Strike's second: it lands a tenth softer, as the first did. */
    const striking = new Set<number>();
    /** From High Seas: whose mortal wound wore off, until when the next is shorter; whose armour is pierced, until when; who may not be disarmed, until when. */
    const woreOff = new Map<number, number>();
    const pierced = new Map<number, number>();
    const disarmSpared = new Map<number, number>();
    /** From Time of Legends: until when a pet may not make another move at a player. */
    const petMoveAt = new Map<number, number>();
    /** Until when (by the game's clock) a move used costs double the next time. */
    const recently = new Map<number, number>();
    /** Who bleeds, mortally wounded until when, held fast and then spared until when, and who cannot rearm until when. */
    const bleeding = new Set<number>();
    /** Which bleeding each is in, counted, so that wounds of one stopped do not go on. */
    const bleedRuns = new Map<number, number>();
    const wounds = new Map<number, number>();
    const spared = new Map<number, number>();
    const unarmed = new Map<number, number>();
    /** Samurai Empire's: who blocks (and how), who masters their defence, whose feint holds against whom, who wields two, who bleeds from talons, who is held by a nerve strike, and whose whirlwind is turning. */
    const blocks = new Map<number, { spell: number; melee: number; until: number }>();
    const masteries = new Map<number, number>();
    const feints = new Map<number, { enemy: number; reduction: number; until: number }>();
    const wielding = new Map<number, { chance: number; until: number }>();
    const taloned = new Set<number>();
    const nerved = new Map<number, number>();
    const whirling = new Map<number, object>();
    /** Mondain's Legacy's: what each one's Bladeweave has woven into for this swing; whose Force Arrows hold on whom, until when (by archer, then target); whose mind a Psychic Attack holds, until when; and whose Force of Nature is on whom. */
    const weaving = new Map<number, Move>();
    const forceArrows = new Map<number, Map<number, { until: number; malus: number }>>();
    const psychic = new Map<number, number>();
    const natures = new Map<
      number,
      { target: number; until: number; lastHit: number; hits: number }
    >();
    /** Stygian Abyss's Concussion Blow: whose mana is drained (what is owed back, and until when), and who is spared another until when. */
    const concussed = new Map<number, { owed: number; until: number }>();
    const concussionSpared = new Map<number, number>();
    /** Whose bleeding heals whom (Blood Drinker): the bleeder's serial to the drinker's, for the bleeding now. */
    const drinkers = new Map<number, number>();

    /**
     * A weapon's two moves in the world's era: the catalogue's, which are
     * already the era's (Publish 81 of April 2013 gave some weapons others, a
     * gnarled staff Force of Nature for Paralyzing Blow, from High Seas on).
     */
    const movesFor = (listed: readonly string[] | undefined): readonly string[] => listed ?? [];
    /** A creature's own moves in the world's era (game/creatures/_creature-moves.ts), if its kind has any. */
    const creatureMoves = (who: Being): readonly string[] | undefined => {
      if (who.isPlayer) return undefined;
      // One whose script gave it moves of its own, by what it holds (an Eodon tribesman's weapon's two), has those.
      const given = who.data['weaponMoves'];
      if (Array.isArray(given)) return given as string[];
      const own = creatureMovesOf(who);
      if (own?.later && engine.era.atLeast(own.later.since)) return own.later.moves;
      return own && engine.era.atLeast(own.since) ? own.moves : undefined;
    };
    const creatureMovesOf = (who: Being) =>
      CREATURE_MOVES[who.kind.replace(/[^a-z]/gi, '').toLowerCase()];
    const movesOf = (who: Being): readonly string[] =>
      creatureMoves(who) ?? movesFor(who.weapon.aos?.abilities);
    const immune = (who: Being): boolean => (spared.get(who.serial) ?? 0) > engine.now();
    /** The better of Bushido and Ninjitsu for a player; a creature's Bushido (as Block and Feint ask it). */
    const eastern = (who: Being): number =>
      who.isPlayer ? Math.max(who.skill('Bushido'), who.skill('Ninjitsu')) : who.skill('Bushido');

    /** What a move does to the blow's harm in the era: from High Seas Armor Pierce no more than any blow, and Force Arrow a fifth more (Publishes 81 and 71). */
    function scalarOf(move: Move, target?: Being): number {
      // From Time of Legends' Publish 94 a Mortal Strike is a lesser blow on one it may wound, and a greater on one wounded already or immune.
      if (tol() && move.name === 'MortalStrike' && target)
        return mortalHolds(target) ? TOL_MORTAL.again : TOL_MORTAL.fresh;
      if (hs() && move.name === 'ArmorPierce') return 1;
      if (hs() && move.name === 'ForceArrow') return FORCE_ARROW_HS.scalar;
      return move.scalar;
    }
    /** A weapon's swing in seconds, where its numbers say (from Mondain's Legacy on). */
    const swingSeconds = (weapon: Weapon): number => weapon.aos?.ml?.seconds ?? 0;

    function clear(who: Being): void {
      weaving.delete(who.serial);
      if (chosen.delete(who.serial)) who.clearSpecialMove();
    }

    /** What a move costs this person now. */
    function manaFor(who: Being, move: Move): number {
      // From Stygian Abyss on, in a mana phasing orb's phase a move costs none (game/features/treasure-maps/artifacts.ts).
      if (phasing()?.phased(who)) return 0;
      let mana: number =
        tol() && move.name === 'DoubleShot'
          ? TOL_DOUBLE_SHOT_MANA
          : hs()
            ? move.mana
            : (move.manaBefore ?? move.mana);
      const skills = [
        ...FIGHTING_SKILLS,
        ...(se() ? SE_FIGHTING_SKILLS : []),
        ...(sa() ? SA_FIGHTING_SKILLS : []),
      ];
      const total = skills.reduce((sum, skill) => sum + who.skill(skill), 0);
      if (total >= 300) mana -= 10;
      else if (total >= 200) mana -= 5;
      // Mind Rot raises it as it raises a spell's, and Purge Magic's curse by a half more; Lower Mana Cost takes its share off.
      // (A Psychic Attack may take Lower Mana Cost below none: it costs no more for that.)
      const rotted = use<{ manaScalar(who: Being): number }>('necromancy')?.manaScalar(who) ?? 1;
      const purged =
        use<{ purgeCursed?(who: Being): boolean }>('mysticism')?.purgeCursed?.(who) === true
          ? 0.5
          : 0;
      mana = Math.trunc(mana * (rotted + purged - lowerManaCostOf(who) / 100));
      if ((recently.get(who.serial) ?? 0) > engine.now()) mana *= 2;
      // From Time of Legends a pet pays a player's cost and never less than fifteen: "Pet special move cost increased to
      // match player cost or a minimum of 15 mana" (Publish 97).
      if (tol() && !who.isPlayer && who.masterSerial !== undefined && !who.summoned)
        mana = Math.max(15, mana);
      return mana;
    }

    /** Whether someone may perform a move with what is in their hands; they are told why not. */
    function valid(who: Being, move: Move): boolean {
      // A move a Bladeweave has woven into is the Bladeweave's to be performed, and paid for.
      if (weaving.get(who.serial) === move) return valid(who, BLADEWEAVE);
      // A move of a later expansion is refused with a word, asked before whether the weapon has it:
      // no weapon of an earlier era lists it, and the asker would hear nothing.
      if (!creatureMoves(who)) {
        if ((move.ml && !ml()) || (move.sa && !sa())) {
          who.tellCliloc(1063024); // You cannot perform this special move right now.
          return false;
        }
        if (move.se && !se()) {
          who.tellCliloc(1063456); // You must upgrade to Samurai Empire in order to use that ability.
          return false;
        }
      }
      const at = movesOf(who).indexOf(move.name);
      if (at < 0) return false;
      // A creature's own moves need no skill, only their mana.
      if (creatureMoves(who)) return who.mana >= manaFor(who, move);
      if (bushido()?.barsWeaponMoves?.(who)) {
        who.tellCliloc(1063024); // You cannot perform this special move right now.
        return false;
      }
      // From Mondain's Legacy on a player's moves are as that expansion has them.
      const mlPlayer = ml() && who.isPlayer;
      if (mlPlayer && who.casting) {
        who.tellCliloc(1063024); // You cannot perform this special move right now.
        return false;
      }
      const second = hs() ? move.se : (move.seBefore ?? move.se);
      if (
        second &&
        (!mlPlayer || KEEPS_BUSHIDO.has(move.name)) &&
        !second.skills.some((skill) => who.skill(skill) >= 50)
      ) {
        who.tellCliloc(second.cliloc, undefined, { args: '50' });
        return false;
      }
      const needs = at === 0 ? 70 : 90;
      const weapon = who.weapon;
      // From Time of Legends' Publish 96 the second skill asked is 30 for the primary and 60 for the secondary, the weapon skill still 70 and 90.
      // Disarm and Paralyzing Blow struck bare-handed ask none.
      const tactics =
        mlPlayer &&
        !NO_TACTICS.has(move.name) &&
        !(WRESTLERS_OWN.has(move.name) && weapon.skill === 'Wrestling')
          ? tol()
            ? at === 0
              ? TOL_TACTICS.primary
              : TOL_TACTICS.secondary
            : needs
          : 0;
      // That second skill is Tactics, but from Time of Legends Samurai Empire's moves ask the better of Bushido and Ninjitsu
      // in its place, and Serpent Arrow asks Poisoning.
      const tolSecond = mlPlayer && tol() ? TOL_SECOND[move.name] : undefined;
      if (tactics > 0 && tolSecond === 'either') {
        if (Math.max(who.skill('Bushido'), who.skill('Ninjitsu')) < tactics) {
          who.tellCliloc(1063347, undefined, { args: String(tactics) }); // You need ~1_SKILL_REQUIREMENT~ Bushido or Ninjitsu skill to perform that attack!
          return false;
        }
      } else if (tactics > 0 && tolSecond === 'Poisoning') {
        if (who.skill('Poisoning') < tactics) {
          who.tellCliloc(1060184); // You lack the required poisoning to perform that attack
          return false;
        }
      } else if (tactics > 0 && who.skill('Tactics') < tactics) {
        if (tol()) who.tellCliloc(1157351, undefined, { args: String(tactics) });
        // You need ~1_SKILL_REQUIREMENT~ tactics skill to perform that attack
        else who.tellCliloc(1079308, undefined, { args: String(tactics) }); // You need ~1_SKILL_REQUIREMENT~ weapon and tactics skill to perform that attack
        return false;
      }
      const ubws = weapon.thing
        ? Number(
            (weapon.thing.data['properties'] as Record<string, unknown> | undefined)?.[
              'useBestSkill'
            ] ?? 0,
          ) > 0
        : false;
      if (
        who.skill(weapon.skill) < needs &&
        !(ubws && HAND_SKILLS.some((skill) => who.skill(skill) >= needs))
      ) {
        // You need ~1_SKILL_REQUIREMENT~ weapon (and tactics) skill to perform that attack
        who.tellCliloc(tactics > 0 && !tol() ? 1079308 : 1060182, undefined, {
          args: String(needs),
        });
        return false;
      }
      if (move.name === 'Dismount' && mounts()?.isMounted(who) && !holdsLance(who)) {
        who.tellCliloc(1061283); // You cannot perform that attack while mounted or flying!
        return false;
      }
      if (move.name === 'ShadowStrike' && who.skill('Stealth') < 80) {
        who.tellCliloc(1060183); // You lack the required stealth to perform that attack
        return false;
      }
      const mana = manaFor(who, move);
      if (who.mana < mana) {
        who.tellCliloc(1060181, undefined, { args: String(mana) }); // You need ~1_MANA_REQUIREMENT~ mana to perform that attack
        return false;
      }
      if (move.name === 'DoubleShot' && !mounts()?.isMounted(who)) {
        who.tellCliloc(1070770); // You can only execute this attack while mounted or flying!
        return false;
      }
      return true;
    }

    /** Pays for a move: false, and nothing paid, if it cannot be. */
    function pay(who: Being, move: Move): boolean {
      if (!valid(who, move)) return false;
      const phase = phasing();
      // A move made in a mana phasing orb's phase spends one of the phase's uses, and no mana.
      if (phase?.phased(who)) phase.spendPhase(who);
      else
        who.setMana(who.mana - manaFor(who, weaving.get(who.serial) === move ? BLADEWEAVE : move));
      if ((recently.get(who.serial) ?? 0) <= engine.now())
        recently.set(who.serial, engine.now() + 3);
      return true;
    }

    /**
     * The chosen move, if it still holds (it falls away when it can no longer
     * be performed): for a Bladeweave, what it has woven into this swing, once
     * it has.
     */
    function current(who: Being, checking = true): Move | undefined {
      const move = chosen.get(who.serial);
      if (!move) return undefined;
      if (
        !movesOf(who).includes(move.name) ||
        (checking && move.name !== 'MovingShot' && !valid(who, move))
      ) {
        clear(who);
        return undefined;
      }
      return (move === BLADEWEAVE && weaving.get(who.serial)) || move;
    }

    /**
     * A Bladeweave weaves, as a swing begins, into one of its nine moves; a
     * player weaves into Block and Feint only with the Bushido or Ninjitsu
     * those moves ask of the Bladeweave's place on the weapon (70 for the
     * primary, 90 for the secondary; from Time of Legends 30 and 60).
     */
    function weave(who: Being): void {
      let can = WOVEN;
      if (!creatureMoves(who)) {
        const at = movesOf(who).indexOf(BLADEWEAVE.name);
        const asked = tol()
          ? at === 0
            ? TOL_TACTICS.primary
            : TOL_TACTICS.secondary
          : at === 0
            ? 70
            : 90;
        if (Math.max(who.skill('Bushido'), who.skill('Ninjitsu')) < asked)
          can = WOVEN.filter((move) => move.name !== 'Block' && move.name !== 'Feint');
      }
      weaving.set(who.serial, can[Math.floor(Math.random() * can.length)]!);
    }

    const specials: Specials = {
      piercedDamage(target, amount) {
        return (pierced.get(target.serial) ?? 0) > engine.now()
          ? amount + Math.trunc((amount * PIERCED.percent) / 100)
          : amount;
      },
      choose(who, index) {
        if (index === 0) return clear(who);
        const move = MOVES[index - 1];
        // From Endless Journey (Publish 99): "Special moves can no longer be toggled while these items are casting", an invisibility potion taking hold.
        if (
          move &&
          engine.era.atLeast('ej') &&
          who.isPlayer &&
          use<{ takingHold(who: Being): boolean }>('potions')?.takingHold(who)
        ) {
          who.tellCliloc(1063024); // You cannot perform this special move right now.
          return clear(who);
        }
        if (!move || !who.isPlayer || !valid(who, move)) return clear(who);
        chosen.set(who.serial, move);
        // A weapon's move and a readied Bushido or Ninjitsu move exclude each other; and from Time of Legends a mastery's move, and Injected Strike.
        bushido()?.clear(who);
        use<{ moveChosen(who: Being): void }>('mastery-abilities')?.moveChosen(who);
      },
      weaponMoves: (_graphic, listed) => movesFor(listed),
      chosen: (who) => (current(who, false) ? chosen.get(who.serial)?.name : undefined),
      accuracy(who) {
        const move = current(who, false);
        // Before High Seas a Block made a blow no less likely to hit.
        const own =
          move?.name === 'Block' && !hs()
            ? 0
            : move?.name === 'MovingShot' && tol()
              ? TOL_MOVING_SHOT_ACCURACY
              : (move?.accuracy ?? 0);
        // From High Seas' Publish 81 the second blow of a Double Strike or arrow of a Double Shot is likelier.
        return own + (following.has(who.serial) ? FOLLOW_UP_ACCURACY : 0);
      },
      shootsMoving: (who) => current(who, false)?.name === 'MovingShot',
      // From Time of Legends' Publish 96 a Moving Shot is "always physical regardless of other damage modifiers including quivers and Consecrate Weapon".
      allPhysical: (who) => tol() && current(who, false)?.name === 'MovingShot',
      // A Lightning Arrow spends no arrow.
      spendsNoAmmo: (who) => current(who, false)?.name === 'LightningArrow',
      defendMalus(defender, attacker) {
        const held = forceArrows.get(attacker.serial)?.get(defender.serial);
        return held && held.until > engine.now() ? held.malus : 0;
      },

      beforeSwing(attacker, target) {
        // A second blow that never came (its target fell, or went out of reach) is not owed to the next swing.
        following.delete(attacker.serial);
        striking.delete(attacker.serial);
        // A creature with moves of its own readies one of them now and then, or none.
        const own = creatureMoves(attacker);
        if (own) {
          chosen.delete(attacker.serial);
          // From Time of Legends a pet makes a move at a player no oftener than every thirty seconds (Publish 98.1).
          const petAtPlayer = tol() && attacker.masterSerial !== undefined && target.isPlayer;
          if (
            !(petAtPlayer && (petMoveAt.get(attacker.serial) ?? 0) > engine.now()) &&
            Math.random() <
              ((mounts()?.isMounted(target) ? creatureMovesOf(attacker)?.riderChance : undefined) ??
                creatureMovesOf(attacker)?.chance ??
                CREATURE_MOVE_CHANCE)
          ) {
            const move = MOVES.find((one) => one.name === own[random(own.length)]);
            if (move && valid(attacker, move)) {
              chosen.set(attacker.serial, move);
              if (petAtPlayer) petMoveAt.set(attacker.serial, engine.now() + PET_MOVE_SECONDS);
            }
          }
        }
        // A Bladeweave weaves anew with every swing, if it can still be performed.
        weaving.delete(attacker.serial);
        if (chosen.get(attacker.serial) === BLADEWEAVE) {
          if (!current(attacker)) return;
          weave(attacker);
        }
        const move = current(attacker, false);
        if (!move) return;
        // Moving Shot is paid for as the arrow is loosed; a Paralyzing Blow or a Nerve Strike is not wasted on the frozen.
        if (move.name === 'MovingShot' && !pay(attacker, move)) return clear(attacker);
        // From Mondain's Legacy on a Nerve Strike is not held back from the frozen.
        if (
          (move.name === 'ParalyzingBlow' && target.paralyzed) ||
          (move.name === 'NerveStrike' && target.frozen && !ml())
        ) {
          attacker.tellCliloc(1061923); // The target is already frozen.
          clear(attacker);
        }
      },

      forBlow(attacker, target) {
        const move = current(attacker);
        // A Force of Nature on the target makes the attacker's blows at it harder.
        const nature = target ? natureBonus(attacker, target) / 100 : 0;
        // The second blow of a Double Strike is a tenth softer, as the first was.
        const second = striking.has(attacker.serial) ? -0.1 : 0;
        if (!move && nature === 0 && second === 0) return undefined;
        const ignoreArmour = move?.name === 'ArmorIgnore';
        return {
          scalar: (move ? scalarOf(move, target) : 1) + nature + second,
          ignoreArmour,
          // From Time of Legends' Publish 96, between players, Armor Ignore's harm is held to 35, and from a bow to 30.
          ...(ignoreArmour && tol() && attacker.isPlayer && target?.isPlayer
            ? {
                cap: attacker.weapon.ranged ? ARMOUR_IGNORE_CAP.ranged : ARMOUR_IGNORE_CAP.melee,
              }
            : {}),
        };
      },

      parried(attacker) {
        following.delete(attacker.serial);
        striking.delete(attacker.serial);
        const move = current(attacker);
        if (!move) return false;
        // From Samurai Empire on a parried move costs nothing.
        const spent = se() || move.name === 'MovingShot' || pay(attacker, move);
        clear(attacker);
        return spent;
      },

      beforeDamage(attacker, target) {
        const move = current(attacker);
        if (move?.name !== 'ConcussionBlow' || !pay(attacker, move)) return;
        if (weaving.get(attacker.serial) === move)
          attacker.tellCliloc(1072841, undefined, { args: `#${move.cliloc}` }); // You weave your blade to the ~1_type~ position
        clear(attacker);
        attacker.tellCliloc(1060165); // You have delivered a concussion!
        target.tellCliloc(1060166); // You feel disoriented!
        target.sound(0x213);
        engine.glow(target, 0x377a, 1, 32, 0);
        // From Stygian Abyss on: ten through all resistances, and half the mana for a while.
        if (sa()) return concussion(attacker, target);
        const hits = target.hitsMax > 0 ? (target.hits / target.hitsMax) * 100 : 0;
        const mana = target.manaMax > 0 ? (target.mana / target.manaMax) * 100 : 0;
        combat()?.damage(
          target,
          10 + Math.min(Math.trunc(Math.abs(hits - mana) / 4), 20),
          attacker,
        );
      },

      landed(attacker, target, weapon, _dealt) {
        following.delete(attacker.serial);
        striking.delete(attacker.serial);
        // A blow at the target of one's Force of Nature keeps it going.
        const nature = natures.get(attacker.serial);
        if (nature?.target === target.serial) {
          nature.lastHit = engine.now();
          if (hs() && ++nature.hits % NATURE_STUN_HITS === 0) natureStun(attacker, target, nature);
        }
        const move = current(attacker, false);
        const woven = move !== undefined && weaving.get(attacker.serial) === move;
        if (woven && move.name !== 'ConcussionBlow' && valid(attacker, move))
          attacker.tellCliloc(1072841, undefined, { args: `#${move.cliloc}` }); // You weave your blade to the ~1_type~ position
        if (!move || move.name === 'ConcussionBlow') return false;
        if (move.name === 'MovingShot') {
          clear(attacker);
          attacker.tellCliloc(1060216); // Your shot was successful
          return false;
        }
        if (move.ml) return landedML(attacker, target, move);
        if (move.sa) return landedSA(attacker, target, move);
        if (move.se) return landedSE(attacker, target, move);
        // Disarm and Dismount are paid for only if they can be done; the rest before anything.
        const paidFirst =
          move.name !== 'Disarm' && move.name !== 'Dismount' && move.name !== 'InfectiousStrike';
        if (paidFirst ? !pay(attacker, move) : !valid(attacker, move)) return false;
        clear(attacker);
        switch (move.name) {
          case 'ArmorIgnore':
            attacker.tellCliloc(1060076); // Your attack penetrates their armor!
            target.tellCliloc(1060077); // The blow penetrated your armor!
            target.sound(0x56);
            engine.glow(target, 0x3728, 200, 25, 0);
            return false;
          case 'BleedAttack':
            bleed(attacker, target);
            return false;
          case 'ColdWind':
            // The icy wind as the lady of the snow's blows it (game/creatures/_monster-abilities.ts): the blow half as hard again above.
            icyWind(attacker, target);
            return false;
          case 'CrushingBlow':
            attacker.tellCliloc(1060090); // You have delivered a crushing blow!
            target.tellCliloc(1060091); // You take extra damage from the crushing attack!
            target.sound(0x1e1);
            // From High Seas' Publish 81 a slow weapon's takes stamina too.
            if (hs() && swingSeconds(weapon) >= SLOW_WEAPON_SECONDS)
              target.setStam(Math.max(0, target.stam - CRUSHING_STAMINA));
            return false;
          case 'Disarm':
            return (void disarm(attacker, target, move), false);
          case 'Dismount':
            return (void dismount(attacker, target, move), false);
          case 'DoubleStrike':
            if (target.dead || attacker.distanceTo(target) > reach(attacker, weapon)) return false;
            attacker.tellCliloc(1060084); // You attack with lightning speed!
            target.tellCliloc(1060085); // Your attacker strikes with lightning speed!
            target.sound(0x3bb);
            engine.glow(target, 0x37b9, 244, 25, 0);
            if (hs()) following.add(attacker.serial);
            striking.add(attacker.serial);
            return true;
          case 'InfectiousStrike':
            return (void infect(attacker, target, move), false);
          case 'MortalStrike':
            attacker.tellCliloc(1060086); // You deliver a mortal wound!
            target.tellCliloc(1060087); // You have been mortally wounded!
            target.sound(0x1e1);
            engine.glow(target, 0x37b9, 244, 25, 0);
            // From Time of Legends' Publish 94: eight seconds on a player and fourteen on a creature, half from a bow; not on one wounded already, nor
            // for eight seconds after a wound ends (the blow was the harder for it).
            if (tol()) {
              if (mortalHolds(target)) return false;
              const seconds = target.isPlayer ? TOL_MORTAL.player : TOL_MORTAL.creature;
              wound(target, weapon.ranged ? seconds / 2 : seconds);
              // From High Seas' Publish 81 a new one always takes the place of the last, and lasts half as long just after one has worn off.
            } else if (hs()) {
              const seconds = target.isPlayer ? 6 : 12;
              wound(
                target,
                (woreOff.get(target.serial) ?? 0) > engine.now() ? seconds / 2 : seconds,
              );
            } else if (!wounds.has(target.serial)) wound(target, target.isPlayer ? 6 : 12);
            return false;
          case 'ParalyzingBlow':
            if (immune(target)) {
              attacker.tellCliloc(1070804); // Your target resists paralysis.
              target.tellCliloc(1070813); // You resist paralysis.
              return false;
            }
            engine.glow(target, 0x376a, 9, 32, 0x204);
            attacker.tellCliloc(1060163); // You deliver a paralyzing blow!
            target.tellCliloc(1060164); // The attack has temporarily paralyzed you!
            {
              const seconds = target.isPlayer ? 3 : 6;
              target.paralyze(seconds);
              // From High Seas' Publish 81 a slow weapon's spares the target six to eight seconds after, not eight.
              const after =
                hs() && swingSeconds(weapon) >= SLOW_WEAPON_SECONDS
                  ? 6 + Math.random() * 2
                  : PARALYSIS_IMMUNITY;
              spared.set(target.serial, engine.now() + seconds + after);
            }
            return false;
          case 'ShadowStrike':
            attacker.tellCliloc(1060078); // You strike and hide in the shadows!
            target.tellCliloc(1060079); // You are dazed by the attack and your attacker vanishes!
            attacker.sound(0x482);
            engine.glow(target, 0x37be, 20, 25, 0);
            combat()?.stop(attacker);
            attacker.setWarMode(false);
            attacker.hide();
            return false;
          case 'WhirlwindAttack': {
            engine.glow(attacker, 0x3728, 10, 15, 0x2a1);
            const reach = weapon.ranged?.range ?? 1;
            const fight = combat();
            const others = engine.beingsNear(attacker, reach).filter(
              (other) =>
                !other.is(attacker) &&
                !other.is(target) &&
                other.masterSerial !== attacker.serial &&
                // As any harm struck all about: not the attacker's party, guild allies, the innocent, nor a wild creature's kin.
                !sparedByArea(attacker, other) &&
                fight?.canFight(attacker, other) === true,
            );
            // From Samurai Empire on a samurai's whirlwind is the harder the more it strikes: by the square of a
            // sixtieth of Bushido for each of them, in per cent, to twice as hard at the most.
            const bonus = se()
              ? Math.min(2, 1 + ((others.length * attacker.skill('Bushido')) / 60) ** 2 / 100)
              : 1;
            for (const other of others) {
              attacker.tellCliloc(1060161); // The whirling attack strikes a target!
              other.tellCliloc(1060162); // You are struck by the whirling attack and take damage!
              fight?.strikeAlso(attacker, other, bonus);
            }
            return false;
          }
        }
        return false;
      },

      missed(attacker, target) {
        following.delete(attacker.serial);
        striking.delete(attacker.serial);
        // What a Bladeweave wove into is gone with the swing; it weaves again with the next.
        weaving.delete(attacker.serial);
        const move = chosen.get(attacker.serial);
        // A thrown weapon held back for a Mystic Arc comes back after all.
        if (move?.name === 'MysticArc') throwing()?.fly(target, attacker, attacker.weapon, false);
        if (move?.name === 'DoubleShot') return doubleShot(attacker, target, move);
        if (move?.name !== 'MovingShot') return false;
        clear(attacker);
        attacker.tellCliloc(1060089); // You fail to execute your special move
        return false;
      },

      wounded: (who) => (wounds.get(who.serial) ?? 0) > engine.now(),
      heal(who) {
        if (!wounds.delete(who.serial)) return;
        // From Time of Legends' Publish 94 an immunity follows however it is removed.
        if (tol()) woreOff.set(who.serial, engine.now() + TOL_MORTAL.immune);
        who.setYellowBar(false);
        icons()?.hide(who, 'mortal strike');
        who.tellCliloc(1060208); // You are no longer mortally wounded.
      },
      // The wounds still to come stop with it (bleed's ticks look first).
      stopBleeding(who) {
        icons()?.hide(who, 'bleed');
        drinkers.delete(who.serial);
        return bleeding.delete(who.serial);
      },
      beginBleed: (attacker, target, splinter) => bleed(attacker, target, splinter),
      wound: (who, seconds) => wound(who, seconds),
      bleeding: (who) => bleeding.has(who.serial),

      blocking(who, kind) {
        const block = blocks.get(who.serial);
        return block && block.until > engine.now() ? block[kind] : 0;
      },
      feint(defender, attacker) {
        const feint = feints.get(defender.serial);
        return feint && feint.enemy === attacker.serial && feint.until > engine.now()
          ? feint.reduction
          : 0;
      },
      secondBlow(attacker) {
        const dual = wielding.get(attacker.serial);
        return (
          hs() && dual !== undefined && dual.until > engine.now() && dual.chance > Math.random()
        );
      },
    };

    // ---- Mondain's Legacy's moves ----------------------------------------------

    /** A blow with one of Mondain's Legacy's moves has landed (a Bladeweave's has become the move it wove into). */
    function landedML(attacker: Being, target: Being, move: Move): boolean {
      if (!pay(attacker, move)) return false;
      clear(attacker);
      switch (move.name) {
        case 'ForceArrow':
          forceArrow(attacker, target);
          break;
        case 'LightningArrow':
          lightningArrow(attacker, target);
          break;
        case 'PsychicAttack':
          psychicAttack(attacker, target);
          break;
        case 'SerpentArrow':
          serpentArrow(attacker, target);
          break;
        case 'ForceOfNature':
          forceOfNature(attacker, target);
          break;
      }
      return false;
    }

    /** For ten seconds the target is less able to dodge the archer; and now and then they lose sight of their foe. */
    function forceArrow(attacker: Being, target: Being): void {
      attacker.tellCliloc(1074381); // You fire an arrow of pure force.
      target.tellCliloc(1074382); // You are struck by a force arrow!
      if (Math.random() < 0.4) {
        combat()?.stop(target);
        target.setWarMode(false);
      }
      let mine = forceArrows.get(attacker.serial);
      if (!mine) forceArrows.set(attacker.serial, (mine = new Map()));
      // From High Seas (Publish 71) another while it holds takes five more and adds two seconds.
      const held = mine.get(target.serial);
      const stacking = hs() && held !== undefined && held.until > engine.now();
      const until = stacking
        ? held.until + FORCE_ARROW_HS.seconds
        : engine.now() + FORCE_ARROW_SECONDS;
      const malus = stacking ? held.malus + FORCE_ARROW_HS.more : FORCE_ARROW_MALUS;
      mine.set(target.serial, { until, malus });
      if (hs())
        icons()?.show(target, 'force arrow', { seconds: until - engine.now(), args: [malus] });
      engine.later(until - engine.now(), () => {
        const now = forceArrows.get(attacker.serial);
        if (now?.get(target.serial)?.until !== until) return;
        now.delete(target.serial);
        if (now.size === 0) forceArrows.delete(attacker.serial);
      });
    }

    /** Lightning on the target, and arcing to as many as two others near them whom the archer could shoot. */
    function lightningArrow(attacker: Being, target: Being): void {
      const fight = combat();
      const reach = attacker.weapon.ranged?.range ?? 1;
      const others = engine
        .beingsNear(target, 5)
        .filter(
          (other) =>
            !other.is(target) &&
            !other.is(attacker) &&
            !other.dead &&
            !other.hidden &&
            other.map === attacker.map &&
            other.masterSerial !== attacker.serial &&
            attacker.distanceTo(other) <= reach &&
            attacker.lineTo(other) &&
            !sparedByArea(attacker, other) &&
            fight?.canFight(attacker, other) === true,
        );
      target.lightning();
      while (others.length > 2) others.splice(Math.floor(Math.random() * others.length), 1);
      for (const other of others) {
        other.lightning();
        fight?.harm(other, 29 + Math.floor(Math.random() * 12), { energy: 100 }, attacker);
      }
    }

    /**
     * For ten seconds the target's spells are weaker and cost them more. From
     * High Seas (Publish 71) a second while it holds doubles that, once, and
     * does not lengthen it.
     */
    function psychicAttack(attacker: Being, target: Being): void {
      attacker.tellCliloc(1074383); // Your shot sends forth a wave of psychic energy.
      target.tellCliloc(1074384); // Your mind is attacked by psychic force!
      engine.glow(target, 0x3789, 10, 25, 0x1f8);
      const held = psychic.get(target.serial);
      if (hs() && held !== undefined && held > engine.now()) {
        target.data['laid psychic attack'] = {
          spellDamage: -PSYCHIC_MALUS * 2,
          lowerManaCost: -PSYCHIC_MALUS * 2,
        };
        icons()?.show(target, 'psychic attack', {
          seconds: held - engine.now(),
          args: [PSYCHIC_MALUS * 2, PSYCHIC_MALUS * 2],
        });
        return;
      }
      const until = engine.now() + PSYCHIC_SECONDS;
      psychic.set(target.serial, until);
      target.data['laid psychic attack'] = {
        spellDamage: -PSYCHIC_MALUS,
        lowerManaCost: -PSYCHIC_MALUS,
      };
      if (hs())
        icons()?.show(target, 'psychic attack', {
          seconds: PSYCHIC_SECONDS,
          args: [PSYCHIC_MALUS, PSYCHIC_MALUS],
        });
      engine.later(PSYCHIC_SECONDS, () => {
        if (psychic.get(target.serial) === until) endPsychic(target);
      });
    }

    function endPsychic(who: Being): void {
      if (!psychic.delete(who.serial)) return;
      delete who.data['laid psychic attack'];
      if (!who.gone) icons()?.hide(who, 'psychic attack');
    }

    /** Poisoned, as strongly as the archer's Poisoning allows. */
    function serpentArrow(attacker: Being, target: Being): void {
      const skill = attacker.skill('Poisoning');
      const level = skill >= 100 ? 3 : skill > 85 ? 2 : skill > 65 ? 1 : 0;
      engine.glow(target, 0x374a, 10, 15, 0x474);
      poisonWith(target, level, attacker, undefined);
    }

    /** Harm a second later, and the attacker's blows at the target harder for a while. */
    function forceOfNature(attacker: Being, target: Being): void {
      attacker.tellCliloc(1074374); // You attack your enemy with the force of nature!
      target.tellCliloc(1074375); // You are assaulted with great force!
      engine.glow(target, 0x36cb, 1, 9, 0x22f);
      engine.glow(target, 0x374a, 1, 17, 0);
      const nature = {
        target: target.serial,
        until: engine.now() + NATURE_SECONDS,
        lastHit: engine.now(),
        // The blow that laid it is the first of the twelve (High Seas' Publish 81).
        hits: 1,
      };
      natures.set(attacker.serial, nature);
      const goes = (): boolean =>
        natures.get(attacker.serial) === nature &&
        !attacker.dead &&
        !attacker.gone &&
        !target.dead &&
        !target.gone &&
        target.map === attacker.map &&
        attacker.distanceTo(target) <= NATURE_RANGE &&
        engine.now() - nature.lastHit <= NATURE_IDLE_SECONDS &&
        engine.now() < nature.until;
      const tick = (first: boolean): void => {
        engine.later(1, () => {
          if (natures.get(attacker.serial) !== nature) return;
          if (!goes()) return void natures.delete(attacker.serial);
          if (first) combat()?.damage(target, 15 + Math.floor(Math.random() * 21), attacker);
          tick(false);
        });
      };
      tick(true);
    }

    /**
     * Every twelfth blow at the target of one's Force of Nature stuns them,
     * from High Seas' Publish 81: two seconds, one for a target of 90
     * Resisting Spells or more; the count begins again.
     */
    function natureStun(attacker: Being, target: Being, nature: { hits: number }): void {
      nature.hits = 0;
      target.paralyze(
        target.skill('Resisting Spells') >= NATURE_STUN.resisted
          ? NATURE_STUN.less
          : NATURE_STUN.seconds,
      );
      attacker.tellCliloc(1004013); // You successfully stun your opponent!
      target.tellCliloc(1004014); // You have been stunned!
    }

    /** Taking up a weapon, or putting one away, begins a Force of Nature's count of blows again (Publish 81). */
    function natureHandsChanged(who: Being): void {
      const nature = natures.get(who.serial);
      if (nature) nature.hits = 0;
    }

    /** What a Force of Nature adds to the attacker's blows at a target, in per cent: none if it is not on them. */
    function natureBonus(attacker: Being, target: Being): number {
      const nature = natures.get(attacker.serial);
      if (!nature || nature.target !== target.serial || engine.now() >= nature.until) return 0;
      return Math.min(100, Math.max(50, attacker.str - 50));
    }

    // ---- Stygian Abyss's moves ------------------------------------------------

    /** A blow with one of Stygian Abyss's moves has landed. */
    function landedSA(attacker: Being, target: Being, move: Move): boolean {
      if (!pay(attacker, move)) {
        if (move.name === 'MysticArc') throwing()?.fly(target, attacker, attacker.weapon, false);
        return false;
      }
      clear(attacker);
      if (move.name === 'InfusedThrow') infusedThrow(attacker, target);
      else mysticArc(attacker, target);
      return false;
    }

    /** Chaos harm, then the target knocked down if a rider or flying, or else held fast. */
    function infusedThrow(attacker: Being, target: Being): void {
      attacker.tellCliloc(1149563); // The infused projectile strikes a target!
      target.tellCliloc(1149564); // You are struck by the infused projectile and take damage!
      const five = ['physical', 'fire', 'cold', 'poison', 'energy'] as const;
      const kind = five[Math.floor(Math.random() * five.length)]!;
      combat()?.harm(target, THROW_MOVE_HARM, { [kind]: 100 }, attacker);
      if (target.dead) return;
      const riding = mounts();
      if (riding?.unseatable(target) && !riding.isMounted(attacker)) {
        target.sound(0x140);
        engine.glow(target, 0x3728, 10, 15, 0);
        fallen(attacker, target);
        riding.dismount(target, { dazedSeconds: 10 });
        if (attacker.isPlayer) riding.recover(attacker, 10);
        return;
      }
      engine.glow(target, 0x376a, 9, 32, 0x204);
      target.paralyze(target.isPlayer ? 3 : 6);
    }

    /** Energy harm, and the weapon on to one other foe of the thrower's within reach. */
    function mysticArc(attacker: Being, target: Being): void {
      const fight = combat();
      fight?.harm(target, THROW_MOVE_HARM, { energy: 100 }, attacker);
      const weapon = attacker.weapon;
      const within = reach(attacker, weapon);
      const others = engine
        .beingsNear(attacker, within)
        .filter(
          (other) =>
            !other.is(target) &&
            !other.is(attacker) &&
            !other.dead &&
            other.fighting?.is(attacker) === true &&
            attacker.lineTo(other) &&
            fight?.canFight(attacker, other) === true,
        );
      const next = others[Math.floor(Math.random() * others.length)];
      if (!next || !fight?.arc) {
        throwing()?.fly(target, attacker, weapon, false);
        return;
      }
      engine.later(1 / 3, () => {
        if (attacker.dead || attacker.gone || next.dead || next.gone) return;
        if (fight.arc?.(attacker, target, next))
          fight.harm(next, THROW_MOVE_HARM, { energy: 100 }, attacker);
      });
    }

    /** Stygian Abyss's Concussion Blow: ten through all resistances, and half the target's mana for six seconds. */
    function concussion(attacker: Being, target: Being): void {
      combat()?.damage(target, CONCUSSION.harm, attacker);
      if (target.dead || concussed.has(target.serial)) return;
      if ((concussionSpared.get(target.serial) ?? 0) > engine.now()) return;
      const owed = Math.trunc(target.mana / 2);
      if (owed <= 0) return;
      target.setMana(target.mana - owed);
      const until = engine.now() + CONCUSSION.seconds;
      concussed.set(target.serial, { owed, until });
      engine.later(CONCUSSION.seconds, () => endConcussion(target, until));
    }

    function endConcussion(who: Being, until?: number): void {
      const held = concussed.get(who.serial);
      if (!held || (until !== undefined && held.until !== until)) return;
      concussed.delete(who.serial);
      concussionSpared.set(who.serial, engine.now() + CONCUSSION.immune);
      if (who.gone || who.dead) return;
      who.setMana(Math.min(who.manaMax, who.mana + held.owed));
    }

    // ---- Samurai Empire's moves ------------------------------------------------

    /** A blow with one of Samurai Empire's moves has landed. True if the attacker shoots again at once (Double Shot). */
    function landedSE(attacker: Being, target: Being, move: Move): boolean {
      switch (move.name) {
        case 'RidingSwipe':
          if (!mounts()?.unseatable(target)) {
            attacker.tellCliloc(1060848); // This attack only works on mounted or flying targets
            clear(attacker);
            return false;
          }
          if (!pay(attacker, move)) return false;
          clear(attacker);
          ridingSwipe(attacker, target);
          return false;
        case 'FrenziedWhirlwind': {
          // Paid for only if there is anyone to strike.
          if (!valid(attacker, move)) return false;
          clear(attacker);
          const fight = combat();
          const caught = engine
            .beingsNear(attacker, 2)
            .filter(
              (other) =>
                !other.is(attacker) &&
                other.masterSerial !== attacker.serial &&
                !sparedByArea(attacker, other) &&
                fight?.canFight(attacker, other) === true,
            );
          if (caught.length > 0 && pay(attacker, move)) whirl(attacker, caught, target);
          return false;
        }
        case 'TalonStrike':
          // Not on one already bleeding from talons: the move stays chosen, and nothing is paid.
          if (taloned.has(target.serial) || !pay(attacker, move)) return false;
          clear(attacker);
          talon(attacker, target);
          return false;
        case 'DoubleShot':
          return doubleShot(attacker, target, move);
        case 'DualWield':
          if (!pay(attacker, move)) return false;
          clear(attacker);
          dualWield(attacker);
          return false;
      }
      if (!pay(attacker, move)) return false;
      clear(attacker);
      switch (move.name) {
        case 'Block':
          block(attacker, target);
          break;
        case 'DefenseMastery':
          defenseMastery(attacker);
          break;
        case 'NerveStrike':
          nerveStrike(attacker, target);
          break;
        case 'Feint':
          feint(attacker, target);
          break;
        case 'ArmorPierce':
          attacker.tellCliloc(1063350); // You pierce your opponent's armor!
          if (hs()) target.tellCliloc(1153764); // Your armor has been pierced!
          target.tellCliloc(1063351); // Your attacker pierced your armor!
          target.sound(0x28e);
          engine.glow(target, 0x3728, 1, 26, 0);
          if (hs()) pierce(attacker, target);
          break;
      }
      return false;
    }

    /** Knocks a rider down from foot, hurting what they rode; or, from a mount, hurts and holds the rider. */
    function ridingSwipe(attacker: Being, target: Being): void {
      const amount = 10 + Math.trunc((10 * (attacker.skill('Bushido') - 50)) / 70 + 5);
      const riding = mounts();
      // From foot, or from the air (a gargoyle's flight is no mount to swipe from): the target comes down.
      if (!riding?.mountOf(attacker)) {
        attacker.tellCliloc(1060082); // The force of your attack has dislodged them from their mount!
        fallen(attacker, target);
        // Not dazed: they may not get back on that mount until it is healed.
        const mount = riding?.dismount(target, { untilHealed: target.isPlayer });
        if (attacker.isPlayer) riding?.recover(attacker, 10);
        if (mount) combat()?.harm(mount, amount, { physical: 100 }, attacker);
        target.sound(0x140);
        engine.glow(target, 0x3728, 10, 15, 0);
        return;
      }
      combat()?.harm(target, amount, { physical: 100 }, attacker);
      if (immune(target)) {
        attacker.tellCliloc(1070804); // Your target resists paralysis.
        target.tellCliloc(1070813); // You resist paralysis.
        return;
      }
      if (target.dead) return;
      target.paralyze(3);
      spared.set(target.serial, engine.now() + PARALYSIS_IMMUNITY);
    }

    /** Strikes all those caught at once, and every half second for two seconds while they stay within two tiles. */
    function whirl(attacker: Being, caught: readonly Being[], target: Being): void {
      const turn = {};
      whirling.set(attacker.serial, turn);
      // From Mondain's Legacy a player whirled at by a player walks for a while: four seconds, and from Time of Legends' Publish 90 a second and a half.
      if (ml() && attacker.isPlayer && target.isPlayer)
        slow(target, tol() ? FRENZY_SLOW.tol : FRENZY_SLOW.before);
      const strike = (): void => {
        for (const other of caught) {
          if (other.dead || other.gone || other.map !== attacker.map) continue;
          if (attacker.distanceTo(other) > 2) continue;
          engine.glow(attacker, 0x3728, 10, 15, 0x2a1);
          const skill = Math.trunc(
            attacker.isPlayer
              ? Math.max(attacker.skill('Bushido'), attacker.skill('Ninjitsu'))
              : attacker.skill('Ninjitsu'),
          );
          const least = Math.max(5, Math.trunc(skill / 50) * 5);
          const harm = least + Math.floor(Math.random() * (least * 2 + 3));
          combat()?.harm(other, harm, { physical: 100 }, attacker);
        }
      };
      engine.glow(attacker, 0x3728, 10, 15, 0x2a1);
      strike();
      for (let half = 1; half <= 4; half++)
        engine.later(half / 2, () => {
          if (whirling.get(attacker.serial) !== turn || attacker.dead || attacker.gone) return;
          strike();
          if (half === 4) whirling.delete(attacker.serial);
        });
    }

    /** Whom a Frenzied Whirlwind has slowed to a walk, until when. */
    const slowed = new Map<number, number>();
    function slow(who: Being, seconds: number): void {
      const until = engine.now() + seconds;
      slowed.set(who.serial, until);
      who.setSpeed('walk');
      // From High Seas (Publish 81) its icon, for as long: Slowed.
      if (hs()) icons()?.show(who, 'slowed', { seconds });
      engine.later(seconds, () => {
        if (slowed.get(who.serial) !== until) return;
        slowed.delete(who.serial);
        if (!who.gone) who.setSpeed('normal');
      });
    }

    /**
     * From High Seas (Publish 71's rework), for three seconds: harder to hit,
     * blows and spells at them weaker, their own blows weaker too. Before it,
     * as Samurai Empire brought it, six seconds of the same Defense Chance
     * Increase and nothing more.
     */
    function block(attacker: Being, target: Being): void {
      attacker.tellCliloc(1063345); // You block an attack!
      target.tellCliloc(1063346); // Your attack was blocked!
      engine.glow(attacker, 0x37c4, 1, 16, 0);
      const parry = Math.trunc(attacker.skill('Parrying'));
      const dci = Math.trunc(10 * ((eastern(attacker) - 50) / 70 + 5));
      endBlock(attacker, false);
      // From Time of Legends' Publish 96 the rework holds six seconds, as Samurai Empire's did.
      const seconds = tol() ? TOL_BLOCK_SECONDS : hs() ? BLOCK_SECONDS : OLD_BLOCK_SECONDS;
      const until = engine.now() + seconds;
      blocks.set(attacker.serial, {
        spell: !hs() ? 0 : parry <= 70 ? 70 : parry <= 100 ? 40 : 20,
        melee: !hs() ? 0 : parry <= 70 ? 80 : parry <= 100 ? 65 : 55,
        until,
      });
      attacker.data['laid block'] = hs()
        ? { defendChance: dci, damageIncrease: -30 }
        : { defendChance: dci };
      attacker.refreshStatus();
      const laid = blocks.get(attacker.serial);
      if (hs() && laid)
        icons()?.show(attacker, 'block', { seconds, args: [dci, laid.spell, laid.melee, 15, 30] });
      engine.later(seconds, () => {
        if (blocks.get(attacker.serial)?.until === until) endBlock(attacker, hs());
      });
    }

    function endBlock(who: Being, tell: boolean): void {
      if (!blocks.delete(who.serial)) return;
      delete who.data['laid block'];
      if (who.gone) return;
      icons()?.hide(who, 'block');
      who.refreshStatus();
      if (tell) who.tellCliloc(1150286); // You no longer try to block the next attack.
    }

    /**
     * For three seconds: more physical resistance, and much less Damage
     * Increase. From High Seas (Publish 71) for five seconds, the physical
     * resistance it lends may pass the cap (to 100 at most), and the Damage
     * Increase lost goes from 60 at fifty of Bushido or Ninjitsu to 10 at
     * 120. (The notes say Parrying counts towards the resistance too, but not
     * by how much: it does not here.)
     */
    function defenseMastery(attacker: Being): void {
      attacker.tellCliloc(1063353); // You perform a masterful defense!
      engine.glow(attacker, 0x375a, 1, 17, 0);
      const better = Math.max(attacker.skill('Bushido'), attacker.skill('Ninjitsu'));
      const modifier = Math.trunc(30 * ((better - 50) / 70));
      const seconds = hs() ? HS_MASTERY_SECONDS : MASTERY_SECONDS;
      const until = engine.now() + seconds;
      masteries.set(attacker.serial, until);
      const physical = 50 + modifier;
      attacker.setResistMod('defense mastery', { physical });
      const malus = hs()
        ? Math.round(Math.max(10, Math.min(60, 60 - (50 * (better - 50)) / 70)))
        : 80 - modifier;
      attacker.data['laid defense mastery'] = hs()
        ? { damageIncrease: -malus, physicalResistCap: Math.min(physical, 30) }
        : { damageIncrease: -malus };
      attacker.refreshStatus();
      engine.later(seconds, () => {
        if (masteries.get(attacker.serial) === until) endMastery(attacker);
      });
    }

    function endMastery(who: Being): void {
      if (!masteries.delete(who.serial)) return;
      delete who.data['laid defense mastery'];
      if (who.gone) return;
      who.setResistMod('defense mastery', undefined);
      who.refreshStatus();
    }

    /** What a player is told on being knocked down: out of an animal form, from Mondain's Legacy on, or off a mount. */
    function fallen(attacker: Being, target: Being): void {
      if (!target.isPlayer) return;
      if (!mounts()?.isMounted(target) && mounts()?.inAnimalForm(target))
        target.tellCliloc(1114066, undefined, { args: attacker.name }); // ~1_NAME~ knocked you out of animal form!
      else if (!mounts()?.isMounted(target) && target.flying)
        target.tellCliloc(1113590, undefined, { args: attacker.name }); // You have been grounded by ~1_NAME~!
      else target.tellCliloc(1060083); // You fall off of your mount and take damage!
    }

    /**
     * Harm through all resistances, and held fast for two seconds unless they
     * resist it; from Mondain's Legacy on less harm, and paralysed by a chance.
     */
    function nerveStrike(attacker: Being, target: Being): void {
      const resists = immune(target);
      const skill = attacker.skill('Bushido');
      combat()?.damage(
        target,
        ml()
          ? Math.trunc((15 * (skill - 50)) / 70 + Math.floor(Math.random() * 10))
          : Math.trunc((15 * (skill - 50)) / 70 + 10),
        attacker,
      );
      if (ml()) {
        if (resists) {
          attacker.tellCliloc(1070804); // Your target resists paralysis.
          target.tellCliloc(1070813); // You resist paralysis.
        } else {
          attacker.tellCliloc(1063356); // You cripple your target with a nerve strike!
          target.tellCliloc(1063357); // Your attacker dealt a crippling nerve strike!
          if (!target.dead && (150 / 7 + (4 * skill) / 7) / 100 > Math.random()) {
            target.paralyze(2);
            attacker.sound(0x204);
            engine.glow(target, 0x376a, 9, 32, 0);
            engine.glow(target, 0x37c4, 1, 8, 0);
          }
        }
        spared.set(target.serial, engine.now() + PARALYSIS_IMMUNITY);
        return;
      }
      if (resists) {
        attacker.tellCliloc(1070804); // Your target resists paralysis.
        target.tellCliloc(1070813); // You resist paralysis.
      } else {
        attacker.tellCliloc(1063356); // You cripple your target with a nerve strike!
        target.tellCliloc(1063357); // Your attacker dealt a crippling nerve strike!
        if (!target.dead) {
          // Held where they stand, frozen: a blow does not free them.
          const until = engine.now() + 2;
          nerved.set(target.serial, until);
          target.setFrozen(true);
          engine.later(2, () => {
            if (nerved.get(target.serial) !== until) return;
            nerved.delete(target.serial);
            if (!target.gone) target.setFrozen(false);
          });
        }
        attacker.sound(0x204);
        engine.glow(target, 0x376a, 9, 32, 0);
        engine.glow(target, 0x37c4, 1, 8, 0);
      }
      spared.set(target.serial, engine.now() + PARALYSIS_IMMUNITY);
    }

    /** 5 to 15 more harm by Ninjitsu, a little every quarter second for three seconds, not shown and not disturbing. */
    function talon(attacker: Being, target: Being): void {
      attacker.tellCliloc(1063358); // You deliver a talon strike!
      target.tellCliloc(1063359); // Your attacker delivers a talon strike!
      engine.glow(target, 0x373a, 1, 17, 0);
      taloned.add(target.serial);
      const total = Math.trunc((10 * (attacker.skill('Ninjitsu') - 50)) / 70 + 5);
      // From High Seas' Publish 71 the one struck has an icon for the wound while it bleeds them (twelve quarter
      // seconds): the client words it as hit point regeneration lost, so the harm it does a second.
      if (total > 0)
        icons()?.show(target, 'talon strike', {
          seconds: 3,
          args: [Math.max(1, Math.round(total / 3))],
        });
      const each = total / 12 + 0.01;
      let remaining = total;
      let owed = 0;
      let ticks = 0;
      const tick = (): void => {
        if (target.dead || target.gone || remaining <= 0) return void taloned.delete(target.serial);
        remaining -= each;
        owed += each;
        if (remaining <= 0 && owed < 1) owed = 1;
        const harm = Math.floor(owed);
        if (harm > 0) {
          owed -= harm;
          // Unshown, but a last point of harm kills as any other would.
          if (harm >= target.hits) combat()?.damage(target, harm, attacker);
          else combat()?.setHits(target, target.hits - harm);
        }
        ticks++;
        if (target.dead || remaining <= 0 || ticks >= 12) return void taloned.delete(target.serial);
        engine.later(0.25, tick);
      };
      tick();
    }

    /** For six seconds the target does the attacker less harm. */
    function feint(attacker: Being, target: Being): void {
      attacker.tellCliloc(1063360); // You baffle your target with a feint!
      target.tellCliloc(1063361); // You were deceived by an attacker's feint!
      engine.glow(attacker, 0x3728, 1, 13, 0);
      attacker.sound(0x525);
      const reduction = Math.trunc(20 + (3 * (eastern(attacker) - 50)) / 7);
      feints.set(attacker.serial, {
        enemy: target.serial,
        reduction,
        until: engine.now() + FEINT_SECONDS,
      });
      if (hs())
        icons()?.show(attacker, 'feint', {
          seconds: FEINT_SECONDS,
          args: [target.name, reduction],
        });
    }

    /**
     * Begins wielding two at once; used again while it holds, the chance of
     * the second blow grows (High Seas' Publishes 71 and 81). Before High Seas,
     * as Samurai Empire brought it: for six seconds blows come faster, by 20%
     * at fifty Ninjitsu up to 50% at a hundred.
     */
    function dualWield(attacker: Being): void {
      if (!hs()) {
        attacker.tellCliloc(1063362); // You dually wield for increased speed!
        engine.glow(attacker, 0x3779, 1, 15, 0);
        const bonus = Math.trunc(20 + (3 * (attacker.skill('Ninjitsu') - 50)) / 7);
        const until = engine.now() + OLD_DUAL_WIELD_SECONDS;
        wielding.set(attacker.serial, { chance: 0, until });
        attacker.data['laid dual wield'] = { swingSpeed: bonus };
        attacker.refreshStatus();
        engine.later(OLD_DUAL_WIELD_SECONDS, () => {
          if (wielding.get(attacker.serial)?.until !== until) return;
          wielding.delete(attacker.serial);
          delete attacker.data['laid dual wield'];
          if (!attacker.gone) attacker.refreshStatus();
        });
        return;
      }
      const dual = wielding.get(attacker.serial);
      if (dual && dual.until > engine.now()) {
        if (dual.chance < 0.75) {
          dual.until += 2;
          dual.chance += 0.25;
          attacker.tellCliloc(dual.chance === 0.75 ? 1150283 : 1150282); // Dual wield level increased to peak! / Dual wield level increased!
          icons()?.show(attacker, 'dual wield', {
            seconds: dual.until - engine.now(),
            args: [dual.chance * 100],
          });
          endWieldingAt(attacker, dual.until);
        }
        return;
      }
      attacker.tellCliloc(1150281); // You begin trying to strike with both your weapons at once.
      attacker.tellCliloc(1150284, undefined, { affix: { text: String(DUAL_WIELD_SECONDS) } }); // Remaining Duration (seconds):
      const until = engine.now() + DUAL_WIELD_SECONDS;
      wielding.set(attacker.serial, { chance: 0.25, until });
      engine.glow(attacker, 0x3779, 1, 15, 0);
      engine.soundAt(attacker, 0x524);
      icons()?.show(attacker, 'dual wield', { seconds: DUAL_WIELD_SECONDS, args: [25] });
      endWieldingAt(attacker, until);
    }

    function endWieldingAt(who: Being, until: number): void {
      engine.later(until - engine.now(), () => {
        const dual = wielding.get(who.serial);
        if (!dual || dual.until > engine.now()) return;
        wielding.delete(who.serial);
        if (who.gone) return;
        icons()?.hide(who, 'dual wield');
        who.tellCliloc(1150285); // You no longer try to strike with both weapons at the same time.
      });
    }

    /** A second arrow at once, hit or miss: paid for, and true, if it can be loosed. */
    function doubleShot(attacker: Being, target: Being, move: Move): boolean {
      if (!pay(attacker, move)) return false;
      clear(attacker);
      attacker.tellCliloc(1063348); // You launch two shots at once!
      target.tellCliloc(1063349); // You're attacked with a barrage of shots!
      engine.glow(target, 0x37b9, 1, 19, 0);
      if (hs()) following.add(attacker.serial);
      return true;
    }

    // ---- Age of Shadows' moves ---------------------------------------------------

    /**
     * Five wounds, two seconds apart, each less than the last; twice as hard on a creature; through any resistance.
     * A splinter (Stygian Abyss's Splintering Weapon) begins it again on one who bleeds already. False if no bleeding was begun.
     */
    function bleed(attacker: Being, target: Being, splinter = false): boolean {
      if (bleeding.has(target.serial) && !splinter) return false;
      // A lich or a wraith has no blood to lose, nor a creature whose kind does not bleed (the undead, elementals, constructs).
      if (
        target.natural?.bleedImmune === true ||
        use<{ bleedImmune(who: Being): boolean }>('necromancy')?.bleedImmune(target) ||
        // From Stygian Abyss on, a mystic in Stone Form may not bleed (game/magic/mysticism.ts).
        use<{ stoneResists(who: Being): boolean }>('mysticism')?.stoneResists(target)
      ) {
        attacker.tellCliloc(1062052); // Your target is not affected by the bleed attack!
        return false;
      }
      bleeding.add(target.serial);
      // From Stygian Abyss on, a weapon that drinks blood heals its wielder by what it draws.
      const held = attacker.weapon.thing;
      if (sa() && held && (propertiesOf(held)['bloodDrinker'] ?? 0) > 0)
        drinkers.set(target.serial, attacker.serial);
      else drinkers.delete(target.serial);
      attacker.tellCliloc(1060159); // Your target is bleeding!
      target.tellCliloc(1060160); // You are bleeding!
      // A player's bleeding is said over them, to them and to those who see them.
      if (target.isPlayer) {
        target.tellCliloc(1060757, target, { hue: 0x21 }); // You are bleeding profusely
        for (const watcher of target.watchers())
          if (!watcher.is(target))
            watcher.tellCliloc(1060758, target, { hue: 0x21, args: target.name }); // ~1_NAME~ is bleeding profusely
      }
      target.sound(0x133);
      engine.glow(target, 0x377a, 244, 25, 0);
      // Its icon: one to ten a wound, two seconds apart, for the ten seconds it runs.
      // Under a bard's Resilience it runs fewer rounds.
      const rounds = Math.max(1, Math.round(5 * (1 - resilience(target))));
      icons()?.show(target, 'bleed', { seconds: rounds * 2, args: [1, 10, 2] });
      // Each bleeding its own: one stopped (a talisman's) is not taken up again by the next.
      const run = (bleedRuns.get(target.serial) ?? 0) + 1;
      bleedRuns.set(target.serial, run);
      const tick = (count: number): void => {
        engine.later(2, () => {
          if (!bleeding.has(target.serial) || bleedRuns.get(target.serial) !== run) return;
          if (target.gone || target.dead) return void bleeding.delete(target.serial);
          const most = 5 - count;
          let harm = Math.max(1, most + Math.floor(Math.random() * (most + 1)));
          if (!target.isPlayer) harm *= 2;
          target.sound(0x133);
          const hitsBefore = target.hits;
          combat()?.damage(target, harm, attacker);
          drink(target, attacker, Math.max(0, hitsBefore - Math.max(0, target.hits)));
          if (count + 1 >= rounds || target.dead) {
            bleeding.delete(target.serial);
            bleedRuns.delete(target.serial);
            drinkers.delete(target.serial);
            icons()?.hide(target, 'bleed');
            if (!target.dead) target.tellCliloc(1060167); // The bleeding wounds have healed, you are no longer bleeding!
          } else tick(count + 1);
        });
      };
      tick(0);
      return true;
    }

    /** Blood Drinker: what the wound drew heals the one whose weapon drinks. */
    function drink(bleeder: Being, attacker: Being, drawn: number): void {
      if (drawn <= 0 || drinkers.get(bleeder.serial) !== attacker.serial) return;
      if (attacker.dead || attacker.gone || attacker.hits >= attacker.hitsMax) return;
      attacker.tellCliloc(1113606); // The blood drinker effect heals you.
      combat()?.setHits(attacker, Math.min(attacker.hitsMax, attacker.hits + drawn));
    }

    /** The target's weapon (from Mondain's Legacy on, or spellbook) to their pack, and no rearming for five seconds. Paid for only if it is done. */
    function disarm(attacker: Being, target: Being, move: Move): void {
      const held =
        target.weapon.thing ??
        (ml() ? target.inHands.find((thing) => SPELLBOOKS.has(thing.graphic)) : undefined);
      // From High Seas' Publish 81 one disarmed by a weapon may not be again for ten seconds: the move is spent, and nothing paid.
      if ((disarmSpared.get(target.serial) ?? 0) > engine.now()) {
        attacker.tellCliloc(1111827); // Your opponent is gripping their weapon too tightly to be disarmed.
        target.tellCliloc(1111828); // You will not be caught off guard by another disarm attack for some time.
        return;
      }
      if (!held || !target.pack) return attacker.tellCliloc(target.pack ? 1060849 : 1004001); // Your target is already unarmed! / You cannot disarm your opponent.
      if (!pay(attacker, move)) return;
      // From Time of Legends' Publish 96, fifteen seconds after a melee weapon's (a bow's stays ten).
      if (hs() && attacker.weapon.thing)
        disarmSpared.set(
          target.serial,
          engine.now() +
            (tol() && !attacker.weapon.ranged ? TOL_MELEE_DISARM_IMMUNITY : DISARM_IMMUNITY),
        );
      attacker.tellCliloc(1060092); // You disarm their weapon!
      target.tellCliloc(1060093); // Your weapon has been disarmed!
      target.sound(0x3b9);
      engine.glow(target, 0x37be, 232, 25, 0);
      const layer = held.wornOn;
      target.stow(held);
      unarmed.set(target.serial, engine.now() + 5);
      icons()?.show(target, 'no rearm', { seconds: 5 });
      // A soldier takes it up again, three to ten seconds after they may, if it is still in their pack.
      if (!target.isPlayer && layer !== undefined && REARMS.has(kindKey(target)))
        engine.later(5 + 3 + Math.floor(Math.random() * 8), () => {
          const pack = target.pack;
          if (target.gone || target.dead || !held.exists || !pack || !held.isWithin(pack)) return;
          target.putOn(held, layer);
        });
    }

    /** Knocks a rider off their mount (from Mondain's Legacy on, or out of an animal form): paid for only if they are riding. */
    function dismount(attacker: Being, target: Being, move: Move): void {
      const riding = mounts();
      // Nothing unseats a chaos dragoon; and from the saddle a lance unseats only another who holds a lance.
      if (NEVER_DISMOUNTED.has(kindKey(target))) return;
      if (riding?.isMounted(attacker) && !(holdsLance(attacker) && holdsLance(target))) return;
      if (!riding?.unseatable(target)) return attacker.tellCliloc(1060848); // This attack only works on mounted or flying targets
      if (!pay(attacker, move)) return;
      // From Mondain's Legacy on a lesser hiryu's misses four times in five, paid for all the same.
      if (ml() && attacker.kind === 'lesser hiryu' && Math.random() < 0.8) return;
      target.sound(0x140);
      engine.glow(target, 0x3728, 10, 15, 0);
      attacker.tellCliloc(1060082); // The force of your attack has dislodged them from their mount!
      fallen(attacker, target);
      // From High Seas' Publish 86 a Dismount from a bow keeps them off eight seconds.
      const off = hs() && attacker.weapon.ranged ? RANGED_DISMOUNT_SECONDS : 10;
      riding.dismount(target, { dazedSeconds: off });
      if (attacker.isPlayer) riding.recover(attacker, off);
      // From Mondain's Legacy on a pet's Dismount keeps its master off a mount as long.
      else if (ml() && attacker.masterSerial !== undefined) {
        const master = shard.being(attacker.masterSerial);
        if (master?.isPlayer) riding.recover(master, 10);
      }
      if (!riding.isMounted(attacker))
        combat()?.harm(target, 15 + Math.floor(Math.random() * 11), { physical: 100 }, attacker);
    }

    /** A dose of the weapon's poison, as strong as the attacker's Poisoning allows, and by its chance one stronger. Paid for only if there is poison. */
    function infect(attacker: Being, target: Being, move: Move): void {
      const thing = attacker.weapon.thing;
      const level = Number(thing?.data['poison']);
      const charges = Number(thing?.data['poisonCharges']);
      if (!thing || !Number.isInteger(level) || !(charges > 0)) return attacker.tellCliloc(1061141); // Your weapon must have a dose of poison to perform an infectious strike!
      if (!pay(attacker, move)) return;
      // Darkglow or parasitic, it poisons with its sort (_poison-sorts.ts).
      const sort = poisonSortOf(thing);
      // From Time of Legends, Poisoning's mastery's Potency may spare the charge (game/skills/masteries.ts).
      const potency =
        use<{ passive(who: Being, spell: number): number }>('masteries')?.passive(attacker, 739) ??
        0;
      if (potency > 0 && potency >= Math.floor(Math.random() * 100))
        attacker.tellCliloc(1156095); // Your mastery of poisoning allows you to use your poison charge without consuming it.
      else {
        thing.set('poisonCharges', charges - 1 > 0 ? charges - 1 : undefined);
        if (charges - 1 <= 0) {
          thing.set('poison', undefined);
          thing.set('poisonSort', undefined);
        }
      }
      const most = Math.min(4, Math.floor((attacker.skill('Poisoning') * 10) / 200));
      let dose = Math.min(level, most);
      if (attacker.skill('Poisoning') / 100 > Math.random() && dose + 1 <= most) {
        dose++;
        attacker.tellCliloc(1060080); // Your precise strike has increased the level of the poison by 1
        target.tellCliloc(1060081); // The poison seems extra effective!
      }
      target.sound(0xdd);
      engine.glow(target, 0x3728, 244, 25, 0);
      if (poisonWith(target, dose, attacker, sort)) {
        attacker.tellCliloc(1008096, undefined, { args: target.name }); // You have poisoned your target :
        target.tellCliloc(1008097, undefined, { args: attacker.name }); // : poisoned you!
      }
    }

    /** From Time of Legends: whether a Mortal Strike finds the target mortally wounded already, or immune since the last ended. */
    const mortalHolds = (target: Being): boolean =>
      (wounds.get(target.serial) ?? 0) > engine.now() ||
      (woreOff.get(target.serial) ?? 0) > engine.now();

    /** Nothing heals them until it ends; their bar shows it. */
    function wound(target: Being, seconds: number): void {
      // A bard's Resilience makes it shorter.
      seconds *= 1 - resilience(target);
      wounds.set(target.serial, engine.now() + seconds);
      target.setYellowBar(true);
      icons()?.show(target, 'mortal strike', { seconds });
      engine.later(seconds, () => {
        if ((wounds.get(target.serial) ?? 0) > engine.now()) return;
        if (!wounds.delete(target.serial)) return;
        // From High Seas a wound that wears off of itself leaves the next one shorter for a while; from Time of Legends none may be dealt for a while.
        if (tol()) woreOff.set(target.serial, engine.now() + TOL_MORTAL.immune);
        else if (hs()) woreOff.set(target.serial, engine.now() + MORTAL_REDUCTION_SECONDS);
        if (target.gone) return;
        target.setYellowBar(false);
        target.tellCliloc(1060208); // You are no longer mortally wounded.
      });
    }

    /**
     * From High Seas' Publish 81: armour pierced takes a tenth more harm from
     * blows and spells for three seconds (not from the moves that harm
     * directly, which come by no blow). A bow's does not lengthen one that
     * holds.
     */
    function pierce(attacker: Being, target: Being): void {
      const held = pierced.get(target.serial) ?? 0;
      if (held > engine.now() && attacker.weapon.ranged) return;
      const until = engine.now() + PIERCED.seconds;
      pierced.set(target.serial, until);
      icons()?.show(target, 'armor pierce', { seconds: PIERCED.seconds, args: [PIERCED.percent] });
      engine.later(PIERCED.seconds, () => {
        if (pierced.get(target.serial) === until) pierced.delete(target.serial);
      });
    }

    // Block and Feint take their share off spells too: Block's as Spell Damage Increase lost, Feint's as a share of the
    // spell's harm.
    adjust('spellDamage', (caster, target, damage) => {
      let amount = damage;
      const blocked = specials.blocking(target, 'spell');
      if (blocked > 0) {
        const sdi = Math.max(0, propertyOf(caster, 'spellDamage'));
        amount = (amount * Math.max(0, 100 + sdi - blocked)) / (100 + sdi);
      }
      const feinted = specials.feint(target, caster);
      if (feinted > 0) amount -= Math.trunc((damage * feinted) / 100);
      return Math.max(0, amount);
    });
    // And off blows, after the target's resistances (before or after, a share is a share).
    adjust('damage', (attacker, target, damage) => {
      const feinted = specials.feint(target, attacker);
      return feinted > 0 ? damage - Math.trunc((damage * feinted) / 100) : damage;
    });

    // Disarmed, nobody takes a weapon up again for five seconds.
    forbid('equip', (by, thing) =>
      (unarmed.get(by.serial) ?? 0) > engine.now() && thing.arms?.weapon
        ? 'You cannot rearm so soon.'
        : undefined,
    );
    onDeath((victim) => {
      clear(victim);
      bleeding.delete(victim.serial);
      if (wounds.delete(victim.serial)) victim.setYellowBar(false);
      taloned.delete(victim.serial);
      whirling.delete(victim.serial);
      feints.delete(victim.serial);
      wielding.delete(victim.serial);
      delete victim.data['laid dual wield'];
      endBlock(victim, false);
      endMastery(victim);
      if (nerved.delete(victim.serial)) victim.setFrozen(false);
      endPsychic(victim);
      natures.delete(victim.serial);
      forceArrows.delete(victim.serial);
      drinkers.delete(victim.serial);
      endConcussion(victim);
    });
    onLogout(({ serial }) => {
      weaving.delete(serial);
      psychic.delete(serial);
      natures.delete(serial);
      forceArrows.delete(serial);
      chosen.delete(serial);
      recently.delete(serial);
      blocks.delete(serial);
      masteries.delete(serial);
      feints.delete(serial);
      wielding.delete(serial);
      whirling.delete(serial);
      nerved.delete(serial);
      drinkers.delete(serial);
      concussionSpared.delete(serial);
      slowed.delete(serial);
      woreOff.delete(serial);
      pierced.delete(serial);
      disarmSpared.delete(serial);
      spared.delete(serial);
      unarmed.delete(serial);
      following.delete(serial);
      striking.delete(serial);
      bleeding.delete(serial);
      bleedRuns.delete(serial);
      taloned.delete(serial);
    });

    // Read again, the timers of what these moves laid on anyone have gone with the old scripts: what they laid goes too.
    for (const who of shard.players()) {
      delete who.data['laid psychic attack'];
      const held =
        who.data['laid block'] !== undefined ||
        who.data['laid defense mastery'] !== undefined ||
        who.data['laid dual wield'] !== undefined;
      delete who.data['laid block'];
      delete who.data['laid dual wield'];
      delete who.data['laid defense mastery'];
      if (who.resistMod('defense mastery') !== undefined)
        who.setResistMod('defense mastery', undefined);
      if (held) who.refreshStatus();
    }

    provide('weapon-abilities', {
      ...specials,
      handsChanged: natureHandsChanged,
      /** Whether someone is spared paralysis for now, after a Paralyzing Blow (or a mastery's Shield Bash). */
      paralysisImmune: immune,
      /** Someone held fast for so many seconds by a blow: spared it for as long after, as after a Paralyzing Blow. */
      spareParalysis: (who: Being, seconds: number) =>
        void spared.set(who.serial, engine.now() + seconds + PARALYSIS_IMMUNITY),
    });
  },
  {
    about:
      "Weapons' special moves, from Age of Shadows on: two for every weapon, chosen from the client's icons, each with its mana and its effect; Samurai Empire's ten among them from that era, Mondain's Legacy's six from that one, and Stygian Abyss's two for the thrown weapons from that one.",
    since: 'aos',
  },
);
