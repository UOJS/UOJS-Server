import { look } from '../_giver.ts';

/**
 * Verity the librarian, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Verity',
  title: 'the librarian',
  female: true,
  hue: 0x83ef,
  hair: [0x2047, 0x3b3],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x754], // shoes
    [0x1517, 5, 0x653], // shirt
    [0x1715, 6, 0x901], // cap
    [0x1537, 24, 0x901], // kilt
  ],
});
