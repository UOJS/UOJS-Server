import { look } from '../_giver.ts';

/**
 * Patricus The Trader, a giver of Mondain's Legacy's quests (game/quests/britannia.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Patricus',
  title: 'The Trader',
  female: false,
  wears: [
    [0x170f, 3, 0x74b], // shoes
    [0x1539, 4, 0x1c], // long pants
    [0x1efd, 5, 0x71b], // fancy shirt
    [0x1515, 20, 0x1bb], // cloak
  ],
});
