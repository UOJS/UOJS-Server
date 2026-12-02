import { look } from '../_giver.ts';

/**
 * The Ghost of Frederic Smithson, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'The Ghost of Frederic Smithson',
  body: 26,
  hue: 0x455,
  stats: [100, 100, 25],
  stands: true,
});
