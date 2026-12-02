import { look } from '../../../people/_giver.ts';

/**
 * Huntsman, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Huntsman',
  female: false,
  body: 101,
  stats: [100, 100, 25],
});
