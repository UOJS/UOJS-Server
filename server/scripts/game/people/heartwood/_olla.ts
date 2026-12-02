import { look } from '../_giver.ts';

/**
 * Olla the metal weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Olla',
  title: 'the metal weaver',
  female: true,
  race: 'elf',
  hue: 0x824e,
  hair: [0x2fce, 0x8f],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x1539, 4, 0x3b3], // long pants
    [0x3175, 5, 0x0], // elven shirt
    [0x13e3, 1, 0x0], // smith hammer
    [0x153d, 17, 0x1bb], // full apron
  ],
});
