import { look } from '../_giver.ts';

/**
 * Lorekeeper Siarra the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Siarra',
  title: 'the keeper of tradition',
  female: true,
  race: 'elf',
  hue: 0x8384,
  hair: [0x2fc1, 0x33],
  stats: [100, 100, 25],
  wears: [
    [0x170d, 3, 0x1bb], // sandals
    [0x2fca, 4, 0x0], // leaf tonlet
    [0x3175, 5, 0x0], // elven shirt
    [0x2b70, 6, 0x0], // gemmed circlet
  ],
});
