import { look } from '../../../people/_giver.ts';

/**
 * Lissbet The Flower Girl, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this escort looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lissbet',
  title: 'The Flower Girl',
  female: true,
  hue: 0x8411,
  hair: [0x203d, 0x1bb],
  escort: true,
  wears: [
    [0x170d, 3, 0x0], // sandals
    [0x1efd, 5, 0x6bf], // fancy shirt
    [0x1537, 24, 0x6aa], // kilt
  ],
});
