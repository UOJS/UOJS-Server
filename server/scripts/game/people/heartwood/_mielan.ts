import { look } from '../_giver.ts';

/**
 * Mielan the arcanist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Mielan',
  title: 'the arcanist',
  female: false,
  race: 'elf',
  hue: 0x8376,
  hair: [0x2fce, 0x368],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x901], // elven boots
    [0x2fc3, 4, 0x901], // elven pants
    [0x3175, 5, 0x0], // elven shirt
    [0x2b70, 6, 0x0], // gemmed circlet
  ],
});
