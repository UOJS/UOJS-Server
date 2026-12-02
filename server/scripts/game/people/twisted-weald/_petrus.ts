import { look } from '../_giver.ts';

/**
 * Petrus the bee keeper, a giver of Mondain's Legacy's quests (game/quests/twisted-weald.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Petrus',
  title: 'the bee keeper',
  female: false,
  hue: 0x840c,
  hair: [0x203c, 0x3b3],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x1bb], // sandals
    [0x152e, 4, 0x71c], // short pants
    [0x1fa1, 17, 0x5ef], // tunic
  ],
});
