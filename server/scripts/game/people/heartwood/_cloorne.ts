import { look } from '../_giver.ts';

/**
 * Cloorne the expeditionist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Cloorne',
  title: 'the expeditionist',
  female: false,
  race: 'elf',
  hue: 0x8376,
  hair: [0x2fbf, 0x386],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x3b3], // elven boots
    [0x2b73, 6, 0x0], // winged helm
    [0x2d33, 1, 0x0], // radiant scimitar
    [0x2b6b, 4, 0x732], // woodland legs
    [0x2b74, 13, 0x727], // hide chest
    [0x2fc8, 19, 0x749], // leaf arms
  ],
});
