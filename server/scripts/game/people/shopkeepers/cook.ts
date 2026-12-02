import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells cooked food, bowls of vegetables, stew and soup, a cook's tools and
 * flour and honey, and buys them back.
 *
 * The game's list and prices. Its empty pewter bowl is left out: here that
 * graphic is the plant bowl, which the provisioner sells. The third number
 * is what the cook pays for one.
 */
export default creature(
  'cook',
  townsperson('the cook', 0, {
    outfit: {
      feet: ['sandals', 'shoes'],
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    sells: [
      ware('loaf of bread', 5, 2),
      ware('apple pie', 7, 3),
      ware('cake', 13, 5),
      ware('muffins', 3, 1),
      ware('cheese wheel', 21, 12, 10),
      ware('cooked bird', 17, 8),
      ware('leg of lamb', 8, 4),
      ware('chicken leg', 5, 3),
      // Bowls of vegetables, stew and soup, by their graphics, as the innkeeper's.
      { item: 0x15f9, price: 3, buys: 1 }, // wooden bowl of carrots
      { item: 0x15fa, price: 3, buys: 1 }, // wooden bowl of corn
      { item: 0x15fb, price: 3, buys: 1 }, // wooden bowl of lettuce
      { item: 0x15fc, price: 3, buys: 1 }, // wooden bowl of peas
      { item: 0x15ff, price: 3, buys: 1 }, // pewter bowl of corn
      { item: 0x1600, price: 3, buys: 1 }, // pewter bowl of lettuce
      { item: 0x1601, price: 3, buys: 1 }, // pewter bowl of peas
      { item: 0x1602, price: 3, buys: 1 }, // pewter bowl of potatoes
      { item: 0x1604, price: 3, buys: 1 }, // wooden bowl of stew
      { item: 0x1606, price: 3, buys: 1 }, // wooden bowl of tomato soup
      ware('roast pig', 106, 53),
      ware('sack of flour', 3, 1),
      ware('jar of honey', 3, 1),
      ware('rolling pin', 2, 1),
      ware('flour sifter', 2, 1),
      ware('skillet', 3, 1),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.cook,
    ],
  }),
);
