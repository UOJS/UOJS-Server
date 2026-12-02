import { look } from '../_giver.ts';

/**
 * Thaliae the bride, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Thaliae',
  title: 'the bride',
  female: true,
  hue: 0x8412,
  hair: [0x2049, 0x470],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x8fd], // sandals
    [0x1f00, 22, 0x8fd], // fancy dress
  ],
});
