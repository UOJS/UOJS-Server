import { look } from '../_giver.ts';
import { ware } from '../_townsperson.ts';
import { ALCHEMIST_SHOP } from '../shopkeepers/alchemist.ts';

/**
 * Zosilem the Alchemist, a giver of Stygian Abyss's quests (game/quests/royal-city.ts): how
 * this giver looks. She keeps an alchemist's shop (people/shopkeepers/alchemist.ts),
 * and sells as well the glassblower's two books and the blowpipe, as the glassblower does
 * (people/townsfolk/glassblower.ts).
 *
 * Written by tools/content-extract (--ml-quest-scripts) as a starting point: once here it is
 * the game's own, and writing the quests again leaves it as it is.
 */
export default {
  ...look({
    name: 'Zosilem',
    title: 'the Alchemist',
    female: true,
    race: 'gargoyle',
    hue: 0x86ea,
    hair: [0x4273, 0x323],
    stats: [100, 100, 25],
    since: 'sa',
    wears: [
      [0x409, 4, 0x736], // female gargish cloth legs
      [0x407, 24, 0x73d], // female gargish cloth kilt
      [0x405, 13, 0x38b], // female gargish cloth chest
      [0x403, 19, 0x711], // female gargish cloth arms
    ],
  }),
  ...ALCHEMIST_SHOP,
  sells: [
    ...ALCHEMIST_SHOP.sells,
    ware('glassblowing book', 10637, 5000, 30),
    ware('sand mining book', 10637, 5000, 30),
    ware('blowpipe', 21, 10, 100),
  ],
};
