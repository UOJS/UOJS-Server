import { look } from '../_giver.ts';

/**
 * Landy the soil nurturer, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Landy',
  title: 'the soil nurturer',
  female: false,
  race: 'elf',
  hue: 0x8384,
  hair: [0x2fce, 0x91],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x901], // sandals
    [0x1fa1, 17, 0x719], // tunic
    [0x152e, 4, 0x1bb], // short pants
    [0x2fc6, 7, 0x1bb], // leaf gloves
  ],
});
