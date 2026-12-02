import type { Recipe } from '@uojs/server/scripting';

/**
 * A house's hitching post (Mondain's Legacy) and its hitching rope: their
 * numbers and the post's recipe. house-hitching-posts.ts says what they do.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** A hitching post (replica)'s stalls of rope when new or resupplied, and how many times it may be resupplied. */
export const POST_USES = 15;
export const POST_CHARGES = 2;
/** The Pet Castle's (game/features/store-items/index.ts), which has no limit to its resupplying. */
export const CASTLE_USES = 30;

const IRON = [0x1bf2, 0x1bef];

/**
 * The tinker's hitching post (replica): 90 to 160 Tinkering, of fifty iron
 * ingots, an animal pheromone, two hitching ropes and Phillip's wooden steed.
 * Its words, 1071127, are Mondain's Legacy's, and so is the recipe; the
 * content folder leaves it out (the post is made by no plain look).
 */
export const HITCHING_POST_RECIPE: Recipe = {
  label: 'hitching post',
  graphic: 0x14e7,
  alsoGraphics: [0x14e8],
  group: 'Assemblies',
  skill: [90, 160],
  needs: [
    { label: 'iron ingot', graphics: IRON, amount: 50 },
    { label: 'animal pheromone', graphics: [0x182f], amount: 1 },
    { label: 'hitching rope', graphics: [0x14f8], amount: 2 },
    { label: 'phillips wooden steed', graphics: [16382], amount: 1 },
  ],
  alsoSkills: [],
  all: false,
  plain: false,
  since: 'ml',
};
