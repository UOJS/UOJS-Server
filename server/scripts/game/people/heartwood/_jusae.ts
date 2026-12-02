import { look } from '../_giver.ts';

/**
 * Jusae the bowcrafter, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jusae',
  title: 'the bowcrafter',
  female: false,
  race: 'elf',
  hue: 0x83e5,
  hair: [0x2fd0, 0x238],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x152e, 4, 0x651], // short pants
    [0x2d2b, 2, 0x0], // magical shortbow
    [0x2b74, 13, 0x27b], // hide chest
    [0x2b77, 19, 0x27e], // hide pauldrons
  ],
});
