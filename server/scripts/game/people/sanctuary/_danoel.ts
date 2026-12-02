import { look } from '../_giver.ts';

/**
 * Danoel the metal weaver, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Danoel',
  title: 'the metal weaver',
  female: true,
  race: 'elf',
  hue: 0x8579,
  hair: [0x2fc0, 0x206],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x2fc3, 4, 0x386], // elven pants
    [0x3175, 5, 0x71d], // elven shirt
    [0x13e3, 1, 0x0], // smith hammer
    [0x2b6f, 6, 0x0], // royal circlet
    [0x153d, 17, 0x1bb], // full apron
  ],
});
