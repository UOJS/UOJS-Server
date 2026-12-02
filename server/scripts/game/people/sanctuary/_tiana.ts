import { look } from '../_giver.ts';

/**
 * Tiana the guard, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tiana',
  title: 'the guard',
  female: true,
  race: 'elf',
  hue: 0x824e,
  hair: [0x2fcc, 0x385],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x2b78, 4, 0x0], // hide pants
    [0x2b79, 13, 0x0], // hide female chest
    [0x2b77, 19, 0x0], // hide pauldrons
    [0x2b68, 12, 0x657], // woodland belt
    [0x2b71, 6, 0x1bb], // raven helm
  ],
});
