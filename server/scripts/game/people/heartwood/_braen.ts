import { look } from '../_giver.ts';

/**
 * Braen the thaumaturgist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Braen',
  title: 'the thaumaturgist',
  female: false,
  race: 'elf',
  hue: 0x876c,
  hair: [0x2fbf, 0x2c2],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x722], // sandals
    [0x0df2, 1, 0x0], // a wand
  ],
});
