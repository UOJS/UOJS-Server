import { look } from '../_giver.ts';

/**
 * Lucius the adventurer, a giver of Mondain's Legacy's quests (game/quests/paroxysmus.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lucius',
  title: 'the adventurer',
  female: false,
  hue: 0x83f3,
  hair: [0x2047, 0x393],
  beard: [0x203f, 0x393],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170b, 3, 0x717], // boots
    [0x1539, 4, 0x1bb], // long pants
    [0x1515, 20, 0x71], // cloak
  ],
});
