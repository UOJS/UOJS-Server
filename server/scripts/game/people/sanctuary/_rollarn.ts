import { look } from '../_giver.ts';

/**
 * Lorekeeper Rollarn the keeper of tradition, a giver of Mondain's Legacy's quests (game/quests/sanctuary.ts): how
 * this giver looks and that it stands where it is.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Lorekeeper Rollarn',
  title: 'the keeper of tradition',
  female: false,
  race: 'elf',
  hue: 0x84de,
  hair: [0x2fc1, 0x320],
  stats: [100, 100, 25],
  stands: true,
  wears: [
    [0x170f, 3, 0x1bb], // shoes
    [0x2b6e, 6, 0x0], // circlet
    [0x1515, 20, 0x296], // cloak
    [0x2fc5, 13, 0x0], // leaf chest
    [0x2fc8, 19, 0x0], // leaf arms
    [0x2fc9, 4, 0x74e], // leaf legs
  ],
});
