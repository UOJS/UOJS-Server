import { creature } from '@uojs/server/scripting';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells bread, pies, cakes, flour and honey, and from High Seas fresh
 * ginger; buys a baker's goods back.
 *
 * The game's list and prices. The third number is what the baker pays for
 * one.
 */
export default creature(
  'baker',
  townsperson('the baker', 0, {
    sells: [
      ware('loaf of bread', 6, 3),
      ware('french bread', 5, 1),
      ware('apple pie', 7, 5),
      ware('cake', 13, 5),
      ware('muffins', 3, 2),
      ware('cookies', 3, 3),
      ware('cheese pizza', 8, 4, 10),
      ware('sack of flour', 3, 1),
      ware('jar of honey', 3, 1),
      ware('bowl of flour', 7),
      // From High Seas, whose fresh ginger it is.
      ware('fresh ginger', 505, undefined, 10, 'hs'),
    ],
    alsoBuys: { 'peach cobbler': 5, quiche: 6, dough: 4, 'pitcher of water': 5, eggs: 1 },
  }),
);
