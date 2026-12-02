import { look } from '../_giver.ts';

/**
 * Natalie the lady of Skara Brae, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Natalie',
  title: 'the lady of Skara Brae',
  female: true,
  hue: 0x8400,
  hair: [0x2045, 0x740],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170f, 3, 0x727], // shoes
    [0x1efd, 5, 0x53c], // fancy shirt
    [0x1516, 24, 0x534], // skirt
  ],
});
