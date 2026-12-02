import { look } from '../_giver.ts';

/**
 * Elder Brae the wise, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Elder Brae',
  title: 'the wise',
  female: true,
  race: 'elf',
  hue: 0x80bf,
  hair: [0x2fc2, 0x8e],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x2b70, 6, 0x0], // gemmed circlet
    [0x2fba, 22, 0x44], // female elven robe
  ],
});
