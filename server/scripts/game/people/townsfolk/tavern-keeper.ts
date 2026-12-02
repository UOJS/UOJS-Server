import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The tavern keeper: sells and buys a tavern keeper's wares, each ware by
 * its graphic; and, by name, the contracts it sells for a
 * player's vendor and barkeeper (economy/player-vendors.ts).
 */
export default creature(
  'tavern keeper',
  townsperson('the tavern keeper', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    sells: [
      { item: 'contract of employment', price: 1252, stock: 20 },
      { item: 'barkeep contract', price: 1252, stock: 20 },
      { item: 'vendor rental contract', price: 1252, stock: 20, since: 'aos' },
      { item: 0x099f, price: 7, stock: 20, buys: 3 }, // bottle of ale
      { item: 0x09c7, price: 7, stock: 20, buys: 3 }, // bottle of wine
      { item: 0x099b, price: 7, stock: 20, buys: 3 }, // bottle of liquor
      { item: 0x09c8, price: 13, stock: 20, buys: 6 }, // jug of cider
      { item: 0x09f0, price: 7, stock: 20, buys: 5 }, // pitcher of milk
      { item: 0x1f95, price: 11, stock: 20, buys: 5 }, // pitcher of ale
      { item: 0x1f97, price: 11, stock: 20, buys: 5 }, // pitcher of cider
      { item: 0x1f99, price: 11, stock: 20, buys: 5 }, // pitcher of liquor
      { item: 0x1f9b, price: 11, stock: 20, buys: 5 }, // pitcher of wine
      { item: 0x1f9d, price: 11, stock: 20, buys: 5 }, // pitcher of water
      { item: 0x103b, price: 6, stock: 10, buys: 3 }, // bread loaf
      { item: 0x097e, price: 21, stock: 10, buys: 12 }, // cheese wheel
      { item: 0x09b7, price: 17, stock: 20 }, // cooked bird
      { item: 0x160a, price: 8, stock: 20 }, // lamb leg
      { item: 0x1608, price: 5, stock: 20 }, // chicken leg
      { item: 0x09f2, price: 7, stock: 20, buys: 6 }, // ribs
      { item: 0x15f9, price: 3, stock: 20, buys: 1 }, // wooden bowl of carrots
      { item: 0x15fa, price: 3, stock: 20, buys: 1 }, // wooden bowl of corn
      { item: 0x15fb, price: 3, stock: 20, buys: 1 }, // wooden bowl of lettuce
      { item: 0x15fc, price: 3, stock: 20, buys: 1 }, // wooden bowl of peas
      { item: 0x15fd, price: 2, stock: 20, buys: 1 }, // empty pewter bowl
      { item: 0x15ff, price: 3, stock: 20, buys: 1 }, // pewter bowl of corn
      { item: 0x1600, price: 3, stock: 20, buys: 1 }, // pewter bowl of lettuce
      { item: 0x1601, price: 3, stock: 20, buys: 1 }, // pewter bowl of peas
      { item: 0x1602, price: 3, stock: 20, buys: 1 }, // pewter bowl of potatoes
      { item: 0x1604, price: 3, stock: 20, buys: 1 }, // wooden bowl of stew
      { item: 0x1606, price: 3, stock: 20, buys: 1 }, // wooden bowl of tomato soup
      { item: 0x1041, price: 7, stock: 20 }, // apple pie
      { item: 0x0e1c, price: 2, stock: 20, buys: 1 }, // backgammon
      { item: 'chessboard', price: 2, stock: 20, buys: 1 },
      { item: 'checkerboard', price: 2, stock: 20, buys: 1 },
      { item: 0x0fa7, price: 2, stock: 20, buys: 1 }, // dices
    ],
    alsoBuys: { 'contract of employment': 626 },
    alsoBuysGraphics: [
      { graphic: 0x0ff6, price: 5 }, // empty pitcher
      { graphic: 0x1f81, price: 1 }, // empty mug
      { graphic: 0x09d2, price: 1 }, // peach
      { graphic: 0x0994, price: 1 }, // pear
      { graphic: 0x09d1, price: 1 }, // grapes
      { graphic: 0x09d0, price: 1 }, // apple
      { graphic: 0x171f, price: 1 }, // banana
      { graphic: 0x0a28, price: 3 }, // candle
    ],
  }),
);
