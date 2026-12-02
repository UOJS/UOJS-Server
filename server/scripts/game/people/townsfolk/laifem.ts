import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Laifem the weaver, of the Royal City, from Stygian Abyss on: a gargoyle
 * woman who gives "Shearing Knowledge" and the rest of her chain
 * (game/quests/royal-city.ts and game/quests/), and sells her decorative
 * carpets, each piece by its graphic, only to one who has helped her master
 * Britannian weaving (the "sa-givers" system's rule; 1113266 to anyone
 * else): blue and red pieces at 100 gold, blue and gold, brown and gold and
 * brown and red at 200, the fancy ones at 500. She buys scissors, dyes, dye
 * tubs, bolts of cloth and yarn.
 */

/** A run of carpet pieces by their first graphic, how many there are, and the price of each. */
const CARPETS: readonly (readonly [first: number, count: number, price: number])[] = [
  [0x56b8, 13, 100], // blue
  [0x56c5, 11, 100], // red
  [0x56d0, 9, 200], // blue and gold
  [0x56d9, 9, 200], // brown and gold
  [0x56e2, 9, 200], // brown and red
  [0x56eb, 10, 500], // fancy
];

export default creature('laifem', {
  ...look({
    name: 'Laifem',
    title: 'the Weaver',
    female: true,
    race: 'gargoyle',
    hair: ['random', 'hair'],
    stands: true,
    wears: [
      [0x405, 13, 'neutral'], // gargish cloth chest
      [0x407, 24, 'neutral'], // gargish cloth kilt
      [0x409, 4, 'neutral'], // gargish cloth legs
    ],
    since: 'sa',
  }),
  sells: CARPETS.flatMap(([first, count, price]) =>
    Array.from({ length: count }, (_, i) => ({
      item: first + i,
      price,
      stock: 20,
      since: 'sa' as const,
    })),
  ),
  alsoBuysGraphics: [
    { graphic: 0x0f9f, price: 6 }, // scissors
    { graphic: 0x0fa9, price: 4 }, // dyes
    { graphic: 0x0fab, price: 4 }, // dye tub
    { graphic: 0x0f95, price: 60 }, // bolt of cloth
    { graphic: 0x0e1f, price: 9 }, // light yarn unraveled
    { graphic: 0x0e1e, price: 9 }, // light yarn
    { graphic: 0x0e1d, price: 9 }, // dark yarn
  ],
});
