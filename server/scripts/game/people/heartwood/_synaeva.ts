import { look } from '../_giver.ts';

/**
 * Synaeva the arcanist, a giver of Mondain's Legacy's quests (game/quests/heartwood.ts): how
 * this giver looks.
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default look({
  name: 'Synaeva',
  title: 'the arcanist',
  female: true,
  race: 'elf',
  hue: 0x8374,
  hair: [0x2b71, 0x385],
  stats: [100, 100, 25],
  wears: [
    [0x2fc4, 3, 0x0], // elven boots
    [0x2fc8, 19, 0x0], // leaf arms
    [0x2fcb, 13, 0x0], // female leaf chest
    [0x2fca, 4, 0x0], // leaf tonlet
    [0x2d25, 2, 0x0], // wild staff
    [0x2b71, 6, 0x583], // raven helm
  ],
});
