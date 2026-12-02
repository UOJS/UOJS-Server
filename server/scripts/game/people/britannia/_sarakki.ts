import { look } from '../_giver.ts';

/**
 * Sarakki the notary, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Sarakki',
  title: 'the notary',
  female: true,
  hue: 0x841e,
  hair: [0x2049, 0x1bb],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x740], // shoes
    [0x1efd, 5, 0x72c], // fancy shirt
    [0x1516, 24, 0x53c], // skirt
  ],
});
