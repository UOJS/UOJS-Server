import type { ResistKind } from '@uojs/server/scripting';
import { SA_CAPS } from './_properties.ts';

/**
 * The numbers of Stygian Abyss's item properties and of Throwing, as plain
 * functions (sa-properties.ts and game/combat/throwing.ts say what each does in the
 * game). Not a script itself: a file whose name begins with an underscore is
 * a helper for the scripts beside it.
 */

const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];

/**
 * What the eaters heal of a harm of so much, made of kinds by their share:
 * for each kind in it, its own eater's per cent of that part (held at 30),
 * or Damage Eater's (held at 18) where that is the better. One heal for each
 * kind an eater takes from, as the game gives them, each whole points.
 */
export function eaten(
  amount: number,
  kinds: Partial<Record<ResistKind, number>>,
  eaters: Partial<Record<ResistKind, number>>,
  all: number,
): number[] {
  const every = Math.max(0, Math.min(SA_CAPS.eaterAll, all));
  const heals: number[] = [];
  for (const kind of KINDS) {
    const share = Math.max(0, kinds[kind] ?? 0);
    if (share <= 0) continue;
    const own = Math.max(0, Math.min(SA_CAPS.eater, eaters[kind] ?? 0));
    if (own <= 0 && every <= 0) continue;
    const part = (amount * share) / 100;
    heals.push(Math.floor((part * Math.max(own, every)) / 100));
  }
  return heals;
}

/** The most heals the eaters keep waiting at once for one person. */
export const EATER_PENDING = 20;
/** Seconds between a harm and what the eaters heal of it. */
export const EATER_DELAY = 3;

/**
 * Battle Lust: a point for a heavy blow taken (30 or more), at most one in
 * two seconds and fifteen in all, one lost every six. A blow is harder by
 * the points for each foe the wielder has attacked: 15% a foe at the full
 * fifteen, held at 45% on a player and 90% on a creature.
 */
export const LUST = { least: 30, most: 15, gainSeconds: 2, loseSeconds: 6 } as const;
export function lustBonus(points: number, foes: number, onPlayer: boolean): number {
  const bonus = Math.max(0, Math.min(LUST.most, points)) * Math.max(1, foes);
  return Math.min(onPlayer ? 45 : 90, bonus);
}

/** Soul Charge: what it gives back as mana (30% of the harm), and how long before it may again. */
export const SOUL_CHARGE = { share: 30, seconds: 40 } as const;

/** Reactive Paralyze: its chance on a parry, and how long the attacker is held, in seconds. */
export const REACTIVE_CHANCE = 30;
export function reactiveSeconds(bearerEvalInt: number, attackerResist: number): number {
  return Math.max(1, Math.trunc(Math.max(8, bearerEvalInt / 10) - attackerResist / 10));
}

/** Hit Mana Drain and Hit Fatigue take a fifth of the blow's harm. */
export const DRAIN_SHARE = 20;
/** Hit Curse: ten points off each stat, for thirty seconds. */
export const HIT_CURSE = { points: 10, seconds: 30 } as const;
/** A splinter: walking only, and not again on the same target by the same hand, for four seconds. */
export const SPLINTER_SECONDS = 4;
/**
 * From Endless Journey a player splintered is immune to another splinter's
 * bleeding, and from Publish 108 its slowing too, for so long after: sixteen
 * seconds of the bleeding at Publish 103, and "now includes force walk and
 * now lasts 15 seconds" at Publish 108, which is the era's.
 */
export const SPLINTER_IMMUNE_SECONDS = 15;
/** The moves that never splinter from Endless Journey (Publish 103), the weapons' and Injected Strike's. */
export const UNSPLINTERING_MOVES: ReadonlySet<string> = new Set(['Disarm', 'InfectiousStrike']);

/**
 * The most Hit Life Leech and Hit Mana Leech a weapon can have, from
 * Stygian Abyss on, by how fast it is: its swing in seconds times 2500 over
 * a hundred and its Swing Speed Increase; half that for a weapon that
 * shoots or is thrown. A slow two-hander may have the whole hundred, a fast
 * dagger far less.
 */
export function leechCap(seconds: number, swingSpeed: number, ranged: boolean): number {
  const most = Math.trunc((seconds * 2500) / (100 + Math.max(0, swingSpeed)));
  return ranged ? Math.trunc(most / 2) : most;
}

/**
 * What a hit leeches from Stygian Abyss on: always, anywhere from nothing to
 * the property's per cent of the share of the harm (30% for life, 40% for
 * mana), drawn by `roll` (0 to 1).
 */
export function leeched(dealt: number, percent: number, share: number, roll: number): number {
  if (percent <= 0 || dealt <= 0) return 0;
  const most = Math.trunc((Math.trunc((dealt * percent) / 100) * share) / 100);
  return Math.floor(roll * (most + 1));
}

// ---- Throwing -----------------------------------------------------------------

/**
 * How far a thrown weapon reaches in someone's hands: its least (`best` less
 * three), and a tile more for each third of the strength between what it
 * needs and 140, to three more at 140; past that further still, to eleven at
 * most, but beyond its best its blows are weaker (throwDamage).
 */
export const THROW_MOST = 11;
export function throwReach(best: number, strength: number, needs: number): number {
  const least = best - 3;
  const step = Math.max(1, Math.trunc((140 - needs) / 3));
  const more = Math.trunc((strength - needs) / step);
  return Math.max(least, Math.min(THROW_MOST, least + more));
}

/** What a thrown weapon's blow loses beyond its best reach: 47 per cent. */
export const THROW_TOO_FAR = 47;

/**
 * The chance to hit with a thrown weapon, from what it would be: less when
 * the target is next to the thrower (12 per cent, which Swordsmanship makes
 * up, a tenth of a per cent for each point and a little more at Legendary),
 * or nearer than its least reach (12 per cent); and less by a share while
 * the thrower holds a shield (90 per cent, less by Parrying: 1200 over
 * Parrying, at most 90).
 */
export function throwChance(
  chance: number,
  distance: number,
  least: number,
  swordsmanship: number,
  shieldParrying: number | undefined,
): number {
  let made = chance;
  if (distance <= 1) made -= (12 - swordsmanship * 0.12) / 100;
  else if (distance < least) made -= 0.12;
  if (shieldParrying !== undefined) made -= made * (shieldMalus(shieldParrying) / 100);
  return made;
}

/** What a shield takes from a thrower's chance, and gives whoever strikes at one, in per cent: 1200 over Parrying, at most 90. */
export const shieldMalus = (parrying: number): number => Math.min(90, 1200 / Math.max(1, parrying));
