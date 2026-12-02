import { look } from '../_giver.ts';

/**
 * Elder Alejaha the wise, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Alejaha',
  title: 'the wise',
  female: true,
  race: 'elf',
  hue: 0x8361,
  hair: [0x2fcd, 0x852],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x1bb], // sandals
    [0x1515, 20, 0x59], // cloak
    [0x1516, 24, 0x901], // skirt
    [0x2b70, 6, 0x0], // gemmed circlet
  ],
});
