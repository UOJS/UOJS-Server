import { look } from '../_giver.ts';

/**
 * Thallary the cloth weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Thallary',
  title: 'the cloth weaver',
  female: false,
  race: 'elf',
  hue: 0x8389,
  hair: [0x2fcf, 0x33],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x1539, 4, 0x721], // long pants
    [0x1515, 20, 0x3b3], // cloak
    [0x1efd, 5, 0x62], // fancy shirt
  ],
});
