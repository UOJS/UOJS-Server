/**
 * When a creature that fights as a fighter does (`fleesByChance`) runs from
 * a fight. Once hurt to its kind's share of its health, each time it thinks
 * it runs one time in ten, or more by as many hits as its foe has above its
 * own; and once running it keeps on until it has more than half its health.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** Whether it begins to run now: `roll` is a whole number from 0 to 99. */
export function beginsToRun(
  hits: number,
  hitsMax: number,
  share: number,
  foeHits: number,
  roll: number,
): boolean {
  if (hits > hitsMax * share) return false;
  return roll <= Math.max(10, 10 + foeHits - hits);
}

/** Whether, running, it runs on: until it has more than half its health. */
export const runsOn = (hits: number, hitsMax: number): boolean => hits <= hitsMax / 2;
