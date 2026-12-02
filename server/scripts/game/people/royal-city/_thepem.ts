import { look } from '../_giver.ts';
import { ALCHEMIST_SHOP } from '../shopkeepers/alchemist.ts';

/**
 * Thepem the Apprentice, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks. She keeps an alchemist's shop (people/shopkeepers/alchemist.ts).
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default {
  ...look({
    name: 'Thepem',
    title: 'the Apprentice',
    female: true,
    race: 'gargoyle',
    hue: 0x86e1,
    hair: [0x42ab, 0x385],
    stats: [100, 100, 25],
    since: 'sa',
    wears: [
      [0x409, 4, 0x70f], // female gargish cloth legs
      [0x407, 24, 0x742], // female gargish cloth kilt
      [0x405, 13, 0x4c3], // female gargish cloth chest
      [0x403, 19, 0x738], // female gargish cloth arms
    ],
  }),
  ...ALCHEMIST_SHOP,
};
