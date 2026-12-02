import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';

/**
 * Jason: sells and buys a healer's wares, each ware by its graphic. One of the
 * seven humble citizens of the Cloak of Humility (quests/cloak-of-humility.ts),
 * dressed as the quest has them, from Mondain's Legacy on; the quest plays their
 * part in it and places them (`[humility`).
 */
export default creature('jason', {
  ...look({
    name: 'Jason',
    title: 'the Healer',
    hair: ['random', 'hair'],
    wears: [
      [0x170d, 3, 0], // sandals
      [0x1f03, 22, 'yellow'], // a robe
    ],
  }),
  sells: [
    { item: 0x0e21, price: 5, stock: 20, buys: 1 }, // bandage
    { item: 'lesser heal potion', price: 15, stock: 20, buys: 7 },
    { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
    { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
    { item: 'refresh potion', price: 15, stock: 20, buys: 7 },
  ],
});
