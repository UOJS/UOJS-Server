import { look } from '../_giver.ts';

/**
 * Jamal the fisherman, a giver of Mondain's Legacy's quests (game/quests/blighted-grove.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jamal',
  title: 'the fisherman',
  female: false,
  hue: 0x83fb,
  hair: [0x2049, 0x45e],
  stats: [100, 100, 25],
  wears: [
    [0x1711, 3, 0x901], // thigh boots
    [0x152e, 4, 0x730], // short pants
    [0x1517, 5, 0x1bb], // shirt
  ],
});
