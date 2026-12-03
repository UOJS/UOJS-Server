import type { Loot } from '@uojs/server/scripting';

/**
 * The arcanist's scrolls the creatures of Mondain's Legacy carry: so many (from the least to the
 * most), each one of the sixteen spellweaving scrolls at random (game/magic/arcanist-items.ts).
 * Only from Mondain's Legacy, when there are such scrolls.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the creature
 * scripts beside it.
 */
const SCROLLS: readonly number[] = Array.from({ length: 16 }, (_, i) => 0x2d51 + i);

export const arcanistScrolls = (least: number, most: number): Loot => ({
  of: [{ item: SCROLLS }],
  times: [least, most],
  since: 'ml',
});
