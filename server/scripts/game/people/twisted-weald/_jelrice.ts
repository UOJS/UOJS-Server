import { look } from '../_giver.ts';

/**
 * Jelrice the trader, a giver of Mondain's Legacy's quests (game/quests/twisted-weald.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Jelrice',
  title: 'the trader',
  female: true,
  hue: 0x8410,
  hair: [0x2047, 0x471],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x1bb], // shoes
    [0x1516, 24, 0xd], // skirt
    [0x1efd, 5, 0x65f], // fancy shirt
  ],
});
