import { look } from '../_giver.ts';

/**
 * Anolly the bark weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Anolly',
  title: 'the bark weaver',
  female: false,
  race: 'elf',
  hue: 0x8835,
  hair: [0x2fc0, 0x325],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x153d, 17, 0x1bb], // full apron
    [0x152e, 4, 0x3b2], // short pants
    [0x13e3, 1, 0x0], // smith hammer
  ],
});
