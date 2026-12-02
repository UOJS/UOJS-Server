import { look } from '../_giver.ts';

/**
 * Lorekeeper Ryal the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Ryal',
  title: 'the keeper of tradition',
  female: false,
  race: 'elf',
  hue: 0x82fe,
  hair: [0x2fc2, 0x324],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x1bb], // elven boots
    [0x1515, 20, 0x219], // cloak
    [0x2fca, 4, 0x0], // leaf tonlet
    [0x13f8, 2, 0x0], // gnarled staff
  ],
});
