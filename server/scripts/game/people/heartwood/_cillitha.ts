import { look } from '../_giver.ts';

/**
 * Cillitha the bowcrafter, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Cillitha',
  title: 'the bowcrafter',
  female: true,
  race: 'elf',
  hue: 0x83e6,
  hair: [0x2fc2, 0x8e],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x3175, 5, 0x714], // elven shirt
    [0x2fc9, 4, 0x0], // leaf legs
  ],
});
