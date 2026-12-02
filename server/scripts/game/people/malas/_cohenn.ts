import { look } from '../_giver.ts';

/**
 * Master Cohenn the librarian, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Master Cohenn',
  title: 'the librarian',
  female: false,
  hue: 0x840c,
  hair: [0x2045, 0x453],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x74a], // sandals
    [0x1f03, 22, 0x498], // robe
  ],
});
