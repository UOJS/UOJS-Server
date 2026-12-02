import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Maribel: sells and buys a waiter's wares, each ware by its graphic. One of the
 * seven humble citizens of the Cloak of Humility (quests/cloak-of-humility.ts),
 * dressed as the quest has them, from Mondain's Legacy on; the quest plays their
 * part in it and places them (`[humility`).
 */
export default creature('maribel', {
  ...look({
    name: 'Maribel',
    title: 'the Waitress',
    female: true,
    hue: 0x83ea,
    hair: [0x2049, 'hair'],
    wears: [
      [0x170d, 3, 0], // sandals
      [0x1f00, 22, 2205], // a fancy dress
    ],
  }),
  sells: [
    { item: 0x099f, price: 7, stock: 20 }, // bottle of ale
    { item: 0x09c7, price: 7, stock: 20 }, // bottle of wine
    { item: 0x099b, price: 7, stock: 20 }, // bottle of liquor
    { item: 0x09c8, price: 13, stock: 20 }, // jug of cider
    { item: 0x09f0, price: 7, stock: 20 }, // pitcher of milk
    { item: 0x1f95, price: 11, stock: 20 }, // pitcher of ale
    { item: 0x1f97, price: 11, stock: 20 }, // pitcher of cider
    { item: 0x1f99, price: 11, stock: 20 }, // pitcher of liquor
    { item: 0x1f9b, price: 11, stock: 20 }, // pitcher of wine
    { item: 0x1f9d, price: 11, stock: 20 }, // pitcher of water
    { item: 0x103b, price: 6, stock: 10 }, // bread loaf
    { item: 0x097e, price: 21, stock: 10 }, // cheese wheel
    { item: 0x09b7, price: 17, stock: 20 }, // cooked bird
    { item: 0x160a, price: 8, stock: 20 }, // lamb leg
    { item: 0x15f9, price: 3, stock: 20 }, // wooden bowl of carrots
    { item: 0x15fa, price: 3, stock: 20 }, // wooden bowl of corn
    { item: 0x15fb, price: 3, stock: 20 }, // wooden bowl of lettuce
    { item: 0x15fc, price: 3, stock: 20 }, // wooden bowl of peas
    { item: 0x15fd, price: 2, stock: 20 }, // empty pewter bowl
    { item: 0x15ff, price: 3, stock: 20 }, // pewter bowl of corn
    { item: 0x1600, price: 3, stock: 20 }, // pewter bowl of lettuce
    { item: 0x1601, price: 3, stock: 20 }, // pewter bowl of peas
    { item: 0x1602, price: 3, stock: 20 }, // pewter bowl of potatoes
    { item: 0x1604, price: 3, stock: 20 }, // wooden bowl of stew
    { item: 0x1606, price: 3, stock: 20 }, // wooden bowl of tomato soup
    { item: 0x1041, price: 7, stock: 20 }, // apple pie
  ],
});
