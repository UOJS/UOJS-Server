import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The hair stylist: sells hair dye (60 gold, twenty of it) and buys it back
 * for 30, and the special beard dye and special hair dye of the bright
 * colours at 500,000 gold each, bought back for 250,000
 * (game/people/hair-items.ts).
 */
export default creature(
  'hair stylist',
  townsperson('the hair stylist', 0, {
    sells: [
      { item: 'special beard dye', price: 500000, stock: 20, buys: 250000 },
      { item: 'special hair dye', price: 500000, stock: 20, buys: 250000 },
      { item: 0x0eff, price: 60, stock: 20, buys: 30 }, // hair dye
    ],
  }),
);
