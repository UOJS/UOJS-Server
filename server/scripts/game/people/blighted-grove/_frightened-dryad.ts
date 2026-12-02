import { look } from '../_giver.ts';

/**
 * The Frightened Dryad, a giver of Mondain's Legacy's quests (game/quests/blighted-grove.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'The Frightened Dryad',
  female: true,
  body: 266,
  stats: [100, 100, 25],
});
