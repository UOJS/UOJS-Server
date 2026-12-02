import { look } from '../_giver.ts';

/**
 * Regina the noble, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Regina',
  title: 'the noble',
  female: true,
  hue: 0x83ee,
  hair: [0x2049, 0x599],
  stats: [100, 100, 25],
  wears: [
    [0x170b, 3, 0x0], // boots
    [0x230e, 22, 0x0], // gilded dress
  ],
});
