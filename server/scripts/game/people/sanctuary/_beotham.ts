import { look } from '../_giver.ts';

/**
 * Beotham the bowcrafter, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Beotham',
  title: 'the bowcrafter',
  female: false,
  race: 'elf',
  hue: 0x876c,
  hair: [0x2fc0, 0x238],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x1539, 4, 0x52c], // long pants
    [0x1efd, 5, 0x546], // fancy shirt
    [0x2fc6, 7, 0x901], // leaf gloves
  ],
});
