import { look } from '../_giver.ts';

/**
 * Szandor the late architect, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Szandor',
  title: 'the late architect',
  body: 50,
  hue: 0x83f2,
  stats: [100, 100, 25],
});
