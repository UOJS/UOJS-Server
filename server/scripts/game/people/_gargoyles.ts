import type { Being } from '@uojs/server/scripting';

/**
 * The numbers of the gargoyles' gifts, from Stygian Abyss on (gargoyles.ts
 * says what they are). Not a script itself: a file whose name begins with
 * an underscore is a helper for the scripts beside it.
 */

/** Deadly Aim: the Hit Chance Increase a gargoyle player has of its own, and its cap. */
export const GARGOYLE_HIT_CHANCE = 5;
export const GARGOYLE_HIT_CHANCE_CAP = 50;
/** The points of Mana Regeneration a gargoyle player has of its own. */
export const GARGOYLE_MANA_REGEN = 2;

/** Whether someone is a gargoyle player in an era that has them: who has the gargoyles' gifts. */
export const gargoylePlayer = (who: Being): boolean =>
  who.isPlayer && who.race === 'gargoyle' && who.engine.era.atLeast('sa');

/**
 * Berserk at so much health: for each whole fifth of it lost, 15% more
 * weapon damage and 3% more spell damage, at most four fifths' worth (60%
 * and 12%).
 */
export function berserkOf(hits: number, hitsMax: number): { damage: number; spell: number } {
  if (hitsMax <= 0) return { damage: 0, spell: 0 };
  const lost = Math.max(0, 1 - Math.max(0, hits) / hitsMax);
  const fifths = Math.min(4, Math.floor(lost * 5 + 1e-9));
  return { damage: 15 * fifths, spell: 3 * fifths };
}
