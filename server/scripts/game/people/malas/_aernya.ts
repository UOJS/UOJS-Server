import { look } from '../_giver.ts';

/**
 * Aernya the mistress of admissions, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aernya',
  title: 'the mistress of admissions',
  female: true,
  hue: 0x8404,
  hair: [0x2047, 0x465],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x743], // sandals
    [0x1efd, 5, 0x3b3], // fancy shirt
    [0x1515, 20, 0x3], // cloak
    [0x1516, 24, 0x0], // skirt
  ],
});
