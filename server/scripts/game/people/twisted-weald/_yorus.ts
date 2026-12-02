import { look } from '../_giver.ts';

/**
 * Yorus the tinker, a giver of Mondain's Legacy's quests (game/quests/twisted-weald.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Yorus',
  title: 'the tinker',
  female: false,
  hue: 0x841d,
  stats: [100, 100, 25],
  wears: [
    [0x170f, 3, 0x755], // shoes
    [0x1539, 4, 0x1bb], // long pants
    [0x1efd, 5, 0x71e], // fancy shirt
    [0x1515, 20, 0x59], // cloak
  ],
});
