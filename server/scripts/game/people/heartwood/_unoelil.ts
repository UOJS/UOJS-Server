import { look } from '../_giver.ts';

/**
 * Unoelil the bark weaver, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Unoelil',
  title: 'the bark weaver',
  female: false,
  race: 'elf',
  hue: 0x8362,
  hair: [0x2fcd, 0x31d],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x1bb], // elven boots
    [0x1fa1, 17, 0x64f], // tunic
    [0x152e, 4, 0x1bb], // short pants
  ],
});
