import { look } from '../../../people/_giver.ts';

/**
 * Ioseph the exporter, a giver of Mondain's Legacy's quests (game/features/heritage/quests.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Ioseph',
  title: 'the exporter',
  female: false,
  hue: 0x8404,
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x737], // shoes
    [0x1539, 4, 0x1bb], // long pants
    [0x1efd, 5, 0x535], // fancy shirt
  ],
});
