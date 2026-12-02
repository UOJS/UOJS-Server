import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The mystic: sells and buys a mystic's wares, each ware by its graphic.
 * Ortlem the Mystic of Ter Mur keeps the same shop (ortlem.ts).
 */
export const MYSTIC_WARES = [
  { item: 0x2da0, price: 18, stock: 10, buys: 9 }, // purge magic scroll
  { item: 0x2da1, price: 23, stock: 10, buys: 11 }, // enchant scroll
  { item: 0x2da2, price: 28, stock: 10, buys: 14 }, // sleep scroll
  { item: 0x2da3, price: 33, stock: 10, buys: 16 }, // eagle strike scroll
  { item: 0x2da4, price: 38, stock: 10, buys: 19 }, // animated weapon scroll
  { item: 0x2da5, price: 43, stock: 10, buys: 21 }, // stone form scroll
  { item: 'mysticism book', price: 18, stock: 10, buys: 9 },
  { item: 0x0fbf, price: 8, stock: 10 }, // scribes pen
  { item: 0x0e34, price: 5, stock: 20 }, // blank scroll
  { item: 0x1f14, price: 15, stock: 10, buys: 13 }, // recall rune
  { item: 'refresh potion', price: 15, stock: 10 },
  { item: 'agility potion', price: 15, stock: 10 },
  { item: 'night sight potion', price: 15, stock: 10 },
  { item: 'lesser heal potion', price: 15, stock: 10 },
  { item: 'strength potion', price: 15, stock: 10 },
  { item: 'lesser poison potion', price: 15, stock: 10 },
  { item: 'lesser cure potion', price: 15, stock: 10 },
  { item: 'lesser explosion potion', price: 21, stock: 10 },
  { item: 0x0f7a, price: 5, stock: 20, buys: 3 }, // black pearl
  { item: 0x0f7b, price: 5, stock: 20, buys: 4 }, // bloodmoss
  { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
  { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
  { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
  { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
  { item: 0x0f8c, price: 3, stock: 20, buys: 2 }, // sulfurous ash
  { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders silk
  { item: 0x0f7e, price: 3, stock: 20 }, // bone
  { item: 0x0f81, price: 3, stock: 20 }, // fertile dirt
  { item: 0x2d9e, price: 8, stock: 20, buys: 4 }, // nether bolt scroll
  { item: 0x2d9f, price: 13, stock: 20, buys: 6 }, // healing stone scroll
];

export default creature(
  'mystic',
  townsperson('the mystic', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
      then: (self) => {
        wear(self, 'robe', hue.blue());
      },
    },
    since: 'sa',
    sells: MYSTIC_WARES,
  }),
);
