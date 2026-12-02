import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The cobbler: sells and buys a cobbler's wares, each ware by its graphic.
 */
export default creature(
  'cobbler',
  townsperson('the cobbler', 0, {
    outfit: {
      feet: ['sandals', 'shoes'],
    },
    sells: [
      { item: 0x1711, price: 15, stock: 20, buys: 7 }, // thigh boots
      { item: 0x170f, price: 8, stock: 20, buys: 4 }, // shoes
      { item: 0x170b, price: 10, stock: 20, buys: 5 }, // boots
      { item: 0x170d, price: 5, stock: 20, buys: 2 }, // sandals
    ],
  }),
);
