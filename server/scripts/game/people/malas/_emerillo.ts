import { look } from '../_giver.ts';

/**
 * Emerillo the cook, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Emerillo',
  title: 'the cook',
  female: false,
  hue: 0x83f4,
  hair: [0x203c, 0x454],
  beard: [0x204c, 0x454],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x75d], // sandals
    [0x1539, 4, 0x529], // long pants
    [0x1517, 5, 0x38b], // shirt
    [0x153b, 12, 0x8fd], // half apron
  ],
});
