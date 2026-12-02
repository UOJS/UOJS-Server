import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The furtrader: sells and buys a furtrader's wares, each ware by its
 * graphic.
 */
export default creature(
  'furtrader',
  townsperson('the furtrader', 0, {
    sells: [
      { item: 0x1079, price: 3, stock: 40, buys: 2 }, // hides
    ],
  }),
);
