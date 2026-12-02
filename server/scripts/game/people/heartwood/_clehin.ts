import { look } from '../_giver.ts';

/**
 * Clehin the soil nurturer, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Clehin',
  title: 'the soil nurturer',
  female: true,
  race: 'elf',
  hue: 0x8362,
  hair: [0x2fc2, 0x324],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x2fca, 4, 0x0], // leaf tonlet
    [0x3175, 5, 0x0], // elven shirt
  ],
});
