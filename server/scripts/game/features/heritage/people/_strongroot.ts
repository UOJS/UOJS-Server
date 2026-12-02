import { look } from '../../../people/_giver.ts';

/**
 * Strongroot, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Strongroot',
  female: false,
  body: 301,
  stats: [100, 100, 25],
});
