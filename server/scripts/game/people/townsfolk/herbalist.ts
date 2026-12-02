import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The herbalist: sells and buys a herbalist's wares, each ware by its
 * graphic.
 */
export default creature(
  'herbalist',
  townsperson('the herbalist', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
    },
    sells: [
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
      { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f7b, price: 5, stock: 20, buys: 3 }, // bloodmoss
      { item: 0x0e9b, price: 8, stock: 20, buys: 4 }, // mortar pestle
      { item: 0x0f0e, price: 5, stock: 20, buys: 3 }, // bottle
    ],
  }),
);
