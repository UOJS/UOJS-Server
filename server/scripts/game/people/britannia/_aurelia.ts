import { look } from '../_giver.ts';

/**
 * Aurelia the architect's daughter, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aurelia',
  title: "the architect's daughter",
  female: true,
  hue: 0x83f7,
  hair: [0x2047, 0x457],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x4b7], // sandals
    [0x1516, 24, 0x4b4], // skirt
    [0x1efd, 5, 0x659], // fancy shirt
  ],
});
