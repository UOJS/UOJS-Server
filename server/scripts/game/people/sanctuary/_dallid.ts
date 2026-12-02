import { look } from '../_giver.ts';

/**
 * Dallid the cook, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Dallid',
  title: 'the cook',
  female: false,
  race: 'elf',
  hue: 0x8376,
  hair: [0x2fcd, 0x100],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x901], // boots
    [0x152e, 4, 0x733], // short pants
    [0x1517, 5, 0x70e], // shirt
    [0x153d, 17, 0x1be], // full apron
    [0xec3, 1, 0x0], // cleaver
  ],
});
