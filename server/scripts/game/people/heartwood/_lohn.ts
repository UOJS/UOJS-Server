import { look } from '../_giver.ts';

/**
 * Lohn the metal weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lohn',
  title: 'the metal weaver',
  female: false,
  race: 'elf',
  hue: 0x8385,
  hair: [0x2fc2, 0x26b],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x1539, 4, 0x359], // long pants
    [0x3175, 5, 0x359], // elven shirt
    [0x13e3, 1, 0x0], // smith hammer
    [0x153d, 17, 0x1bb], // full apron
    [0x2b70, 6, 0x0], // gemmed circlet
  ],
});
