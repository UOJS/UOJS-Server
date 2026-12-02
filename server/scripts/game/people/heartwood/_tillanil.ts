import { look } from '../_giver.ts';

/**
 * Tillanil the wine tender, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Tillanil',
  title: 'the wine tender',
  female: true,
  race: 'elf',
  hue: 0x8383,
  hair: [0x2fd0, 0x127],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x1bb], // sandals
    [0x1fa1, 17, 0x712], // tunic
    [0x152e, 4, 0x30], // short pants
  ],
});
