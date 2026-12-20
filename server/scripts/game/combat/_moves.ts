import type { Being, Weapon } from '@uojs/server/scripting';

/**
 * Bushido's and Ninjitsu's abilities, from Samurai Empire on: what the rest
 * of the game asks of the system that offers them under the name "moves";
 * the game's own is moves.ts. Before that era there is no such system, and
 * nothing asks it.
 *
 * Each ability is known by its spell number, the client's, as the Book of
 * Bushido and the Book of Ninjitsu hold them. Some are moves, readied for the
 * next blow; the rest are spells, cast:
 *
 * - Bushido (401 to 406): Honorable Execution (move), Confidence, Evasion,
 *   Counter Attack (spells), Lightning Strike, Momentum Strike (moves).
 * - Ninjitsu (501 to 508): Focus Attack, Death Strike (moves), Animal Form
 *   (spell), Ki Attack, Surprise Attack, Backstab (moves), Shadowjump, Mirror
 *   Image (spells).
 *
 * How a request comes: the client asks to cast one of these numbers (from
 * its book, a macro or an ability icon: 0xBF 0x1C, 0x12 0x27 or 0x56), and
 * the network's way of asking for magic (game/engines/magic.ts) checks that
 * a book they carry holds it ("You do not have that spell!", 500015; staff
 * need no book) and hands it to `request`. Without a "moves" system it goes
 * to magic as any other number does, which has no such spell.
 *
 * What a "moves" system has to hand:
 * - `Being.showMoveIcon(id, lit)` lights the ability's icon in the client
 *   (0xBF 0x25), as a move is readied or let go, and as the stances
 *   (Confidence, Evasion, Counter Attack) do while they hold.
 * - `Being.setSpeed('mount')` and `setSpeed('normal')` for the animal forms
 *   that run as fast as a rider (0xBF 0x26).
 * - The Ninjitsu and Bushido skills by name ('Ninjitsu', 'Bushido').
 *
 * One move is readied at a time: readying another lets the
 * first go, readying the same one again lets it go, and readying one lets go
 * of a weapon's special move (weapon-abilities.ts, `Specials.choose(who, 0)`),
 * as choosing a weapon's lets go of the readied move. A move is checked
 * (skill, mana, what is held, not in an animal form where it says so) when
 * it is readied and again before each swing, and is let go where it no
 * longer holds.
 *
 * The fight (combat.ts and combat-rules-aos.ts) asks it as the swing is
 * made: `beforeSwing`, `accuracy` (in the Hit Chance Increase that is held
 * at 45), `forBlow` (a share of the harm, added to a weapon special move's,
 * and whether armour is ignored), `beforeDamage`, `landed` (after the weapon
 * special move's) and `missed`. A blow that is parried spends the readied move at no
 * cost from Samurai Empire on: the fight asks `current`, and `clear`s it
 * with "Your attack was parried!" (1061140).
 *
 * The methods marked optional are where the rest of the fight reaches into
 * Bushido and Ninjitsu (the parry, Evasion, Counter Attack, Confidence,
 * Honorable Execution's penalty, the animal forms, Mirror Image, Focus
 * Attack, Surprise Attack): without them the fight goes on as if none of
 * those were in effect. Combat offers `counter(defender, attacker)`
 * for Counter Attack's riposte.
 *
 * The weapon special moves (weapon-abilities.ts) ask `barsWeaponMoves` before
 * one is chosen or used, and `clear` the readied move when one is chosen.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Moves {
  /**
   * The client asked for a Bushido or Ninjitsu ability by its number, which
   * a book of theirs holds: a move is readied (or let go, if it was the one
   * readied), a spell is cast.
   */
  request(who: Being, id: number): void;
  /** The move someone has readied, by its number, if it still holds. */
  current(who: Being): number | undefined;
  /** The Bushido stance someone holds now (Confidence, Evasion or Counter Attack), by its number, if any. */
  stance(who: Being): number | undefined;
  /** Lets go of the move someone has readied, darkening its icon. */
  clear(who: Being): void;
  /** A swing is about to be made: the readied move is checked, and may fall away. */
  beforeSwing(attacker: Being, target: Being): void;
  /**
   * What the readied move adds to the chance to hit, in per cent, and what
   * else of Ninjitsu's lends accuracy: twenty in the wolf's or the
   * bake-kitsune's form. Counted
   * into Hit Chance Increase, which is held at 45.
   */
  accuracy(attacker: Being): number;
  /** How a blow that landed is changed by the readied move: a share of its harm, and whether armour is ignored. */
  forBlow(attacker: Being, target: Being): { scalar: number; ignoreArmour: boolean } | undefined;
  /** Before the blow's harm lands. */
  beforeDamage(attacker: Being, target: Being): void;
  /** After the blow's harm has landed: the move does what it does, and is spent. */
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): void;
  /** The swing missed. */
  missed(attacker: Being, target: Being): void;

  // ---- where the rest of the fight reaches into Bushido and Ninjitsu (optional) ----

  /**
   * What someone's chance to parry is multiplied by while Evasion holds
   * (half as much again before Mondain's Legacy);
   * 1, or nothing, otherwise. Asked for every parry from Samurai Empire on.
   */
  parryScalar?(defender: Being): number;
  /**
   * `defender` has just parried a blow of `attacker`'s, which does nothing
   * (in this order): a successful block removes
   * Honorable Execution's penalty from the defender; a defender who is
   * Countering, and within a tile of the attacker, answers with a blow of
   * their own at once (combat's `counter(defender, attacker)`) and stops
   * Countering; a Confident defender is told "Your confidence reassures
   * you as you successfully block your opponent's blow." (1063117) and
   * mends 1 to Bushido/12 hit points and 1 to Bushido/5 stamina.
   */
  parriedBy?(defender: Being, attacker: Being): void;
  /**
   * Whether someone may not use a weapon's special move just now: under
   * Honorable Execution's penalty, or in an animal form. The weapon special moves are refused with
   * "You cannot perform this special move right now." (1063024), when
   * chosen and as they are used.
   */
  barsWeaponMoves?(who: Being): boolean;
  /**
   * What the chances of a landed blow's hit properties (leeches, hit spells,
   * hit areas, Hit Lower Attack and Defense) are multiplied by, for the
   * readied move (Focus Attack's); 1, or nothing, if not.
   */
  propertyBonus?(attacker: Being): number;
  /**
   * Who takes a blow that has landed, in place of the one it was aimed at:
   * a Mirror Image clone of theirs that turns it, or
   * nothing for the target themselves. The blow, and all that follows from
   * it, is then the clone's.
   */
  deflect?(attacker: Being, target: Being): Being | undefined;
  /**
   * Any blow that has landed, readied move or not, after `landed`, at the
   * very end of the blow: in the giant serpent's form a hand-to-hand
   * blow gives lesser poison, and whoever strikes one in the bullfrog's form
   * hand to hand is given regular poison.
   */
  struck?(attacker: Being, target: Being, weapon: Weapon): void;
  /**
   * What someone's chance to avoid a blow loses for now, in per cent of
   * Defense Chance Increase: Surprise Attack's malus.
   */
  defendMalus?(who: Being): number;
  /**
   * Whether someone may not begin a spell of this number now: in an animal
   * form nothing may be cast but Animal Form, Mirror Image and Shadowjump.
   * Magic says "You cannot cast that spell in this form." (1061091).
   */
  barsSpell?(caster: Being, spell: number): boolean;
  /**
   * Whether a Magery spell's harm at someone is evaded: while Evasion holds, a parry that comes off turns the spell aside whole.
   */
  evadesSpell?(target: Being): boolean;
  /** Whether a poison's bite is shrugged off and the poison cured (the unicorn's form). */
  shrugsPoison?(who: Being): boolean;
  /** What someone's form lends to the chance to hit, in per cent: twenty in the wolf's or the bake-kitsune's. Asked by the ninja's thrown weapons, which have no readied move. */
  formAccuracy?(who: Being): number;
  /** The animal form someone is in, by its key ("white tiger"), if any. */
  formOf?(who: Being): string | undefined;
  /** Takes a form outright, its chance asked already (White Tiger Form, from Time of Legends). Whether it was taken. */
  takeForm?(who: Being, key: string): boolean;
  /** Leaves the form someone is in. Whether they were in one. */
  endForm?(who: Being): boolean;
}

/** The numbers of Bushido's and Ninjitsu's abilities, as their books hold them. */
export const BUSHIDO = {
  honorableExecution: 401,
  confidence: 402,
  evasion: 403,
  counterAttack: 404,
  lightningStrike: 405,
  momentumStrike: 406,
} as const;
export const NINJITSU = {
  focusAttack: 501,
  deathStrike: 502,
  animalForm: 503,
  kiAttack: 504,
  surpriseAttack: 505,
  backstab: 506,
  shadowjump: 507,
  mirrorImage: 508,
} as const;

/** Whether a spell number is one of Bushido's or Ninjitsu's. */
export const isMoveSchool = (id: number): boolean =>
  (id >= BUSHIDO.honorableExecution && id <= BUSHIDO.momentumStrike) ||
  (id >= NINJITSU.focusAttack && id <= NINJITSU.mirrorImage);
