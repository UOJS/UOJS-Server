import { look } from '../_giver.ts';

/**
 * Aniel the aborist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aniel',
  title: 'the aborist',
  female: false,
  race: 'elf',
  hue: 0x8384,
  hair: [0x2fc2, 0x36],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x153b, 12, 0x759], // half apron
    [0x2fc3, 4, 0x901], // elven pants
    [0x2fc5, 13, 0x0], // leaf chest
  ],
});
