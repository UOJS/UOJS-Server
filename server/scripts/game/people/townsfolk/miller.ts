import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The miller: sells and buys a miller's wares, each ware by its graphic.
 */
export default creature(
  'miller',
  townsperson('the miller', 0, {
    sells: [
      { item: 0x1039, price: 3, stock: 20, buys: 1 }, // sack flour
      { item: 0x0f36, price: 2, stock: 20, buys: 1 }, // sheaf of hay
    ],
  }),
);
