import { look } from '../_giver.ts';

/**
 * Tamm the guard, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tamm',
  title: 'the guard',
  female: false,
  race: 'elf',
  hue: 0x8353,
  hair: [0x2fbf, 0x386],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x2d1e, 2, 0x0], // elven composite longbow
    [0x2b78, 4, 0x0], // hide pants
    [0x2b77, 19, 0x0], // hide pauldrons
    [0x2b74, 13, 0x0], // hide chest
  ],
});
