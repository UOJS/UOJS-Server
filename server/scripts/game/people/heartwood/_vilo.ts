import { look } from '../_giver.ts';

/**
 * Vilo the guard, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Vilo',
  title: 'the guard',
  female: false,
  race: 'elf',
  hue: 0x8579,
  hair: [0x2fc0, 0x389],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x2b68, 12, 0x592], // woodland belt
    [0x2b67, 13, 0x0], // woodland chest
    [0x2b6a, 7, 0x0], // woodland gloves
    [0x2b6b, 4, 0x0], // woodland legs
    [0x2b69, 10, 0x0], // woodland gorget
    [0x2b6c, 19, 0x0], // woodland arms
    [0x2b72, 6, 0x0], // vulture helm
    [0x2d28, 2, 0x0], // ornate axe
  ],
});
