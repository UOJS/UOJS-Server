import { look } from '../_giver.ts';

/**
 * Aulan the expeditionist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Aulan',
  title: 'the expeditionist',
  female: false,
  race: 'elf',
  hue: 0x847e,
  hair: [0x2fc1, 0x852],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x725], // elven boots
    [0x2fc3, 4, 0x3b3], // elven pants
    [0x1515, 20, 0x16a], // cloak
    [0x2b6e, 6, 0x0], // circlet
    [0x2b75, 7, 0x224], // hide gloves
    [0x2b74, 13, 0x224], // hide chest
    [0x2b77, 19, 0x224], // hide pauldrons
  ],
});
