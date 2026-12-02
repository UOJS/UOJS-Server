import { look } from '../_giver.ts';

/**
 * Koole the arcanist, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Koole',
  title: 'the arcanist',
  female: false,
  race: 'elf',
  hue: 0x83e5,
  hair: [0x2fbf, 0x386],
  stats: [100, 100, 25],
  wears: [
    [0x170b, 3, 0x901], // boots
    [0x2b6f, 6, 0x0], // royal circlet
    [0x2fca, 4, 0x0], // leaf tonlet
    [0x2fc5, 13, 0x1bb], // leaf chest
    [0x2fc8, 19, 0x1bb], // leaf arms
  ],
});
