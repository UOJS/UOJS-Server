import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';
import { scrollBuys, scrollWares } from './_magery-scrolls.ts';

/**
 * The variety dealer: sells and buys a variety dealer's wares, each ware by
 * its graphic; arrows and crossbow bolts, the scrolls of the first three
 * circles (12, 22 and 32) and the magical wizard's hat (11) by name. It buys
 * back the scrolls of every circle, ten gold for the first and five more for
 * each circle above.
 */
export default creature(
  'variety dealer',
  townsperson('the variety dealer', 0, {
    sells: [
      { item: 0x0e21, price: 5, stock: 20, buys: 1 }, // bandage
      { item: 0x0e34, price: 5, stock: 999, buys: 3 }, // blank scroll
      { item: 'night sight potion', price: 15, stock: 10, buys: 7 },
      { item: 'agility potion', price: 15, stock: 10, buys: 7 },
      { item: 'strength potion', price: 15, stock: 10, buys: 7 },
      { item: 'refresh potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser cure potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser heal potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser poison potion', price: 15, stock: 10, buys: 7 },
      { item: 'lesser explosion potion', price: 21, stock: 10, buys: 10 },
      // The game stocks from 30 to 59 of each.
      { item: 'crossbow bolt', price: 6, stock: 45, buys: 3 },
      { item: 'arrow', price: 3, stock: 45, buys: 2 },
      { item: 0x0f7a, price: 5, stock: 999, buys: 3 }, // black pearl
      { item: 0x0f7b, price: 5, stock: 999, buys: 3 }, // bloodmoss
      { item: 0x0f86, price: 3, stock: 999, buys: 2 }, // mandrake root
      { item: 0x0f84, price: 3, stock: 999, buys: 2 }, // garlic
      { item: 0x0f85, price: 3, stock: 999, buys: 2 }, // ginseng
      { item: 0x0f88, price: 3, stock: 999, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 999, buys: 2 }, // spiders silk
      { item: 0x0f8c, price: 3, stock: 999, buys: 2 }, // sulfurous ash
      { item: 0x103b, price: 7, stock: 10, buys: 3 }, // bread loaf
      { item: 0x09b2, price: 15, stock: 20, buys: 7 }, // backpack
      ...scrollWares(3, 5),
      { item: 0x0f78, price: 3, stock: 999, buys: 2, since: 'aos' }, // bat wing
      { item: 0x0f8f, price: 3, stock: 999, buys: 2, since: 'aos' }, // grave dust
      { item: 0x0f7d, price: 6, stock: 999, buys: 3, since: 'aos' }, // daemon blood
      { item: 0x0f8e, price: 6, stock: 999, buys: 3, since: 'aos' }, // nox crystal
      { item: 0x0f8a, price: 5, stock: 999, buys: 3, since: 'aos' }, // pig iron
      { item: 0x2253, price: 115, stock: 10, since: 'aos' }, // necromancer spellbook
      { item: 0x1f14, price: 15, stock: 10, buys: 8 }, // recall rune
      { item: 0x0efa, price: 18, stock: 10, buys: 9 }, // spellbook
      { item: 'magic wizards hat', price: 11, stock: 10 },
    ],
    alsoBuys: scrollBuys(3, 5),
  }),
);
