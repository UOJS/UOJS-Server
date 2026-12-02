import { look } from '../_giver.ts';

/**
 * Canir the thaumaturgist, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Canir',
  title: 'the thaumaturgist',
  female: true,
  race: 'elf',
  hue: 0x876c,
  hair: [0x2fd0, 0x33],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170d, 3, 0x1bb], // sandals
    [0x2fb9, 22, 0x5a5], // male elven robe
    [0x0df2, 1, 0x0], // a wand
    [0x2b70, 6, 0x0], // gemmed circlet
  ],
});
