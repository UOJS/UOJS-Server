import { look } from '../_giver.ts';

/**
 * Kodar the lost villager, a giver of Mondain's Legacy's quests (game/quests/paroxysmus.ts): how
 * this escort looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Kodar',
  title: 'the lost villager',
  female: false,
  hue: 0x83fe,
  hair: [0x204a, 0x44e],
  beard: [0x204d, 0x44e],
  stats: [100, 100, 25],
  escort: true,
  wears: [
    [0x1539, 4, 0x6bf], // long pants
    [0x1efd, 5, 0x0], // fancy shirt
    [0x1711, 3, 0x0], // thigh boots
  ],
});
