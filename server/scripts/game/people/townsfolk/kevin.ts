import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Kevin: sells and buys a butcher's wares, each ware by its graphic. One of the
 * seven humble citizens of the Cloak of Humility (quests/cloak-of-humility.ts),
 * dressed as the quest has them, from Mondain's Legacy on; the quest plays their
 * part in it and places them (`[humility`).
 */
export default creature('kevin', {
  ...look({
    name: 'Kevin',
    title: 'the butcher',
    hair: ['random', 'hair'],
    wears: [
      [0x170f, 3, 0], // shoes
      [0x1517, 5, 'nondyed'], // a shirt
      [0x1539, 4, 'nondyed'], // long pants
      [0x153b, 12, 0], // a half apron
      [0x0ec3, 1, 0], // a cleaver
    ],
  }),
  sells: [
    { item: 0x0979, price: 7, stock: 20, buys: 3 }, // bacon
    { item: 0x09c9, price: 26, stock: 20, buys: 13 }, // ham
    { item: 0x09c0, price: 18, stock: 20, buys: 9 }, // sausage
    { item: 0x1607, price: 6, stock: 20, buys: 3 }, // raw chicken leg
    { item: 0x09b9, price: 9, stock: 20, buys: 4 }, // raw bird
    { item: 0x1609, price: 9, stock: 20, buys: 4 }, // raw lamb leg
    { item: 0x09f1, price: 16, stock: 20, buys: 8 }, // raw ribs
    { item: 0x13f6, price: 13, stock: 20, buys: 7 }, // butcher knife
    { item: 0x0ec3, price: 13, stock: 20, buys: 7 }, // cleaver
    { item: 0x0ec4, price: 13, stock: 20, buys: 7 }, // skinning knife
  ],
});
