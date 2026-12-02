import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The beekeeper: sells and buys a beekeeper's wares, each ware by its
 * graphic.
 */
export default creature(
  'beekeeper',
  townsperson('the beekeeper', 0, {
    outfit: {
      feet: 'boots',
    },
    sells: [
      { item: 0x09ec, price: 3, stock: 20, buys: 1 }, // jar honey
      { item: 0x1422, price: 2, stock: 20, buys: 1 }, // beeswax
    ],
  }),
);
