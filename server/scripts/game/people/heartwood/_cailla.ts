import { look } from '../_giver.ts';

/**
 * Cailla the guard, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Cailla',
  title: 'the guard',
  female: false,
  race: 'elf',
  hue: 0x876b,
  hair: [0x2fce, 0x2c8],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x2d2b, 2, 0x0], // magical shortbow
    [0x2b78, 4, 0x0], // hide pants
    [0x2b77, 19, 0x0], // hide pauldrons
    [0x2b75, 7, 0x0], // hide gloves
    [0x2b79, 13, 0x0], // hide female chest
    [0x2b68, 12, 0x0], // woodland belt
    [0x2b71, 6, 0x1bb], // raven helm
  ],
});
