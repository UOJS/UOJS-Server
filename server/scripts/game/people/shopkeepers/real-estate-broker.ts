import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * Buys house deeds: a deed given to the
 * broker is paid for at four fifths of its price, into the bank; "appraise"
 * asks what a deed is worth (game/housing/houses.ts). Over the counter it
 * sells blank scrolls and scribe's pens, each by its graphic, and buys them
 * back.
 */
export default creature(
  'real estate broker',
  townsperson('the real estate broker', 0, {
    sells: [
      { item: 0x0e34, price: 5, stock: 20, buys: 2 }, // blank scroll
      { item: 0x0fbf, price: 8, stock: 20, buys: 4 }, // scribe's pen
    ],
  }),
);
