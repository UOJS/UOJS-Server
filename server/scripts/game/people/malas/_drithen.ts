import { look } from '../_giver.ts';

/**
 * Drithen the fierce, a giver of Mondain's Legacy's quests (game/quests/malas.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Drithen',
  title: 'the fierce',
  female: false,
  hue: 0x840f,
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x723], // elven boots
    [0x1539, 4, 0x549], // long pants
    [0x1fa1, 17, 0x72b], // tunic
    [0x1515, 20, 0x30], // cloak
  ],
});
