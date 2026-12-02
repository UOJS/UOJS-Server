import { look } from '../_giver.ts';

/**
 * Sleen the trinket weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Sleen',
  title: 'the trinket weaver',
  female: true,
  race: 'elf',
  hue: 0x83e6,
  hair: [0x2fc0, 0x386],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x153d, 17, 0x1bb], // full apron
    [0x152e, 4, 0x71], // short pants
    [0x1515, 20, 0x73c], // cloak
    [0x3175, 5, 0x0], // elven shirt
    [0x13e3, 1, 0x0], // smith hammer
  ],
});
