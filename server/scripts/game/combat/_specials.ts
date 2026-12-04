import type { Being, Weapon } from '@uojs/server/scripting';

/**
 * What the fight (combat.ts, and the era's rules in combat-rules-aos.ts)
 * asks of weapon special moves, from Age of Shadows on: the
 * "weapon-abilities" system (weapon-abilities.ts). Before that era there is
 * no such system, and a fight goes on without it.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export interface Specials {
  /** The client has chosen a move by its number (one of the weapon's two), or let go of it (0). */
  choose(who: Being, index: number): void;
  /**
   * A weapon's primary and secondary moves in the world's era, by its graphic:
   * those the item catalogue lists for the era (`listed`; a gnarled staff's
   * Paralyzing Blow before High Seas, Force of Nature from it, as Publish 81
   * gave it). What the panel and the API show.
   */
  weaponMoves(graphic: number, listed: readonly string[] | undefined): readonly string[];
  /** The move someone has chosen, by name, if it still holds. */
  chosen(who: Being): string | undefined;
  /** What the chosen move adds to, or takes from, the chance to hit, in per cent (Moving Shot and Block take 25 and 15). */
  accuracy(who: Being): number;
  /** Whether an archer may loose while moving (Moving Shot). */
  shootsMoving(who: Being): boolean;
  /** A swing is about to be made: a move readies itself, or falls away. */
  beforeSwing(attacker: Being, target: Being): void;
  /**
   * How a blow that landed on `target` is changed by the chosen move (and by
   * a Force of Nature the attacker has on them): a share of its harm,
   * whether resistances are ignored, and the most it may do (`cap`: Armor
   * Ignore's between players, from Time of Legends).
   */
  forBlow(
    attacker: Being,
    target?: Being,
  ): { scalar: number; ignoreArmour: boolean; cap?: number } | undefined;
  /** Whether the shot about to be loosed is all physical harm, whatever the weapon, quiver or consecration (Moving Shot, from Time of Legends). */
  allPhysical?(who: Being): boolean;
  /** Whether the shot about to be loosed spends no arrow (Lightning Arrow, from Mondain's Legacy on). */
  spendsNoAmmo?(who: Being): boolean;
  /** What `attacker`'s Force Arrow takes off `defender`'s Defense Chance Increase against them, from Mondain's Legacy on; 0 if none holds. */
  defendMalus?(defender: Being, attacker: Being): number;
  /**
   * The blow was parried: a move that still holds is spent all the same,
   * paid for in Age of Shadows and free from Samurai Empire on. True if one
   * was, for the fight to say "Your attack was parried!" (1061140).
   */
  parried(attacker: Being): boolean;
  /** A weapon was taken up or put away: a Force of Nature's count of blows begins again (from High Seas' Publish 81). */
  handsChanged?(who: Being): void;
  /** Before the blow's harm lands. */
  beforeDamage(attacker: Being, target: Being): void;
  /** After the blow's harm has landed. True if the attacker strikes again at once (Double Strike, Double Shot). */
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): boolean;
  /** The swing missed. True if the attacker shoots again at once (Double Shot). */
  missed(attacker: Being, target: Being): boolean;
  /** Whether someone is mortally wounded, and so cannot be healed. */
  wounded(who: Being): boolean;
  /** Wounds someone mortally for so many seconds, as a Vice vs Virtue shocking trap does (game/features/vice-vs-virtue/index.ts). */
  wound?(who: Being, seconds: number): void;
  /** Ends a mortal wound, as Remove Curse does. */
  heal(who: Being): void;
  /** Bonus to damage subject to resistances while the target's armor is pierced (Publish 81). */
  piercedDamage(target: Being, amount: number): number;
  /** Ends a Bleed Attack's bleeding, as a talisman of Lasting Damage Removal does. False if they were not bleeding. */
  stopBleeding?(who: Being): boolean;
  /** Whether someone bleeds from a Bleed Attack or a splinter now. */
  bleeding?(who: Being): boolean;
  /**
   * Begins a bleeding as a Bleed Attack's, from Stygian Abyss on for a
   * splinter (`splinter`: begun again on one who bleeds already). False if
   * none was begun (a lich, a creature that does not bleed).
   */
  beginBleed?(attacker: Being, target: Being, splinter: boolean): boolean;

  // ---- what Samurai Empire's moves leave behind them ----

  /** The per cent Block takes off the harm of blows (`melee`) and spells (`spell`) at someone while they block; 0 if they do not. */
  blocking(who: Being, kind: 'melee' | 'spell'): number;
  /** The per cent `defender`'s Feint takes off the harm `attacker` does them, blows, hit spells and spells; 0 if none holds. */
  feint(defender: Being, attacker: Being): number;
  /** Whether a blow that has landed is followed at once by one with the other hand, at six tenths (Dual Wield's chance). */
  secondBlow(attacker: Being): boolean;
}
