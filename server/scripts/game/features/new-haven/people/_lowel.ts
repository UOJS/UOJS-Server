import { look } from '../../../people/_giver.ts';

/**
 * Lowel the carpenter, a giver of Mondain's Legacy's quests (game/features/new-haven/quests.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lowel',
  title: 'the carpenter',
  female: false,
  hue: 0x83f6,
  hair: [0x203c, 0x6b1],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x543], // boots
    [0x152e, 4, 0x758], // short pants
    [0x1efd, 5, 0x53a], // fancy shirt
    [0x153b, 12, 0x6d2], // half apron
  ],
});
