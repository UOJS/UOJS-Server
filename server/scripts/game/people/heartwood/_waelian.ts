import { look } from '../_giver.ts';

/**
 * Waelian the trinket weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Waelian',
  title: 'the trinket weaver',
  female: false,
  race: 'elf',
  hue: 0x8835,
  hair: [0x2fbf, 0x2c2],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x2b70, 6, 0x0], // gemmed circlet
    [0x1539, 4, 0x340], // long pants
    [0x13e3, 1, 0x0], // smith hammer
    [0x2fc5, 13, 0x344], // leaf chest
  ],
});
