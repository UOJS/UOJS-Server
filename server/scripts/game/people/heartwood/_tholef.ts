import { look } from '../_giver.ts';

/**
 * Tholef the grape tender, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tholef',
  title: 'the grape tender',
  female: false,
  race: 'elf',
  hue: 0x876c,
  hair: [0x2fc2, 0x15a],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x152e, 4, 0x28c], // short pants
    [0x1517, 5, 0x28c], // shirt
    [0x153d, 17, 0x72b], // full apron
    [0x2fc8, 19, 0x28c], // leaf arms
  ],
});
