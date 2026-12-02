import { look } from '../_giver.ts';

/**
 * Salaenih the expeditionist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Salaenih',
  title: 'the expeditionist',
  female: true,
  race: 'elf',
  hue: 0x851d,
  hair: [0x2fcd, 0x324],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x2d2f, 2, 0x0], // war cleaver
    [0x2b6b, 4, 0x1bb], // woodland legs
    [0x2b6c, 19, 0x1bb], // woodland arms
    [0x2b67, 13, 0x1bb], // woodland chest
    [0x2b68, 12, 0x597], // woodland belt
    [0x2b72, 6, 0x1bb], // vulture helm
  ],
});
