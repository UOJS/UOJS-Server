import { look } from '../_giver.ts';

/**
 * Brinnae the wise, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Brinnae',
  title: 'the wise',
  female: true,
  race: 'elf',
  hue: 0x8382,
  hair: [0x2fd0, 0x852],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x1bb], // elven boots
    [0x2fc8, 19, 0x0], // leaf arms
    [0x2fcb, 13, 0x0], // female leaf chest
    [0x2b78, 4, 0x0], // hide pants
    [0x2d1e, 2, 0x0], // elven composite longbow
  ],
});
