import { look } from '../../../people/_giver.ts';

/**
 * Belulah The Scorned, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Belulah',
  title: 'The Scorned',
  female: true,
  hue: 0x83f7,
  hair: [0x2046, 0x463],
  wears: [
    [0x170b, 3, 0x0], // boots
    [0x1539, 4, 0x6c7], // long pants
    [0x1efd, 5, 0x6bb], // fancy shirt
    [0x1515, 20, 0x59], // cloak
  ],
});
