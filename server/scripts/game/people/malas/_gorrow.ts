import { look } from '../_giver.ts';

/**
 * Gorrow the mayor, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Gorrow',
  title: 'the mayor',
  female: false,
  hue: 0x8412,
  hair: [0x2047, 0x465],
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x1bb], // shoes
    [0x1539, 4, 0x901], // long pants
    [0x1fa1, 17, 0x70a], // tunic
    [0x1515, 20, 0x675], // cloak
  ],
});
