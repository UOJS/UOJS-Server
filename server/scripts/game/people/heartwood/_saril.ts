import { look } from '../_giver.ts';

/**
 * Saril the guard, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Saril',
  title: 'the guard',
  female: true,
  race: 'elf',
  hue: 0x8361,
  hair: [0x2fc1, 0x127],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x3b2], // elven boots
    [0x2b73, 6, 0x0], // winged helm
    [0x2d33, 1, 0x0], // radiant scimitar
    [0x2b6b, 4, 0x0], // woodland legs
    [0x2b6c, 19, 0x0], // woodland arms
    [0x2b67, 13, 0x0], // woodland chest
    [0x2b68, 12, 0x0], // woodland belt
  ],
});
