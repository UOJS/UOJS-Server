import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The Sorceress: Victoria, who sells and buys a mage's wares, each ware by
 * its graphic. A woman of her own looks: long pale hair, a plain dress,
 * skull cap and sandals of black, and a grimoire in hand.
 */
export default creature(
  'victoria',
  townsperson('the Sorceress', 0, {
    givenNames: ['Victoria'],
    bodies: [401],
    hue: 0x8835,
    wears: [
      [0x203c, 11, 0x482], // long hair
      [0x0efa, 1, 0x835], // the grimoire
      [0x170d, 3, 0x455], // sandals
      [0x1544, 6, 0x455], // a skull cap
      [0x1f01, 22, 0x455], // a plain dress
    ],
    sells: [
      { item: 0x0efa, price: 18, stock: 10, buys: 9 }, // spellbook
      { item: 0x2253, price: 115, stock: 10, since: 'aos' }, // necromancer spellbook
      { item: 0x0fbf, price: 8, stock: 10 }, // scribes pen
      { item: 0x0e34, price: 5, stock: 20 }, // blank scroll
      { item: 0x1f14, price: 15, stock: 10, buys: 13 }, // recall rune
      { item: 'refresh potion', price: 15, stock: 10 },
      { item: 'agility potion', price: 15, stock: 10 },
      { item: 'night sight potion', price: 15, stock: 10 },
      { item: 'lesser heal potion', price: 15, stock: 10 },
      { item: 'strength potion', price: 15, stock: 10 },
      { item: 'lesser poison potion', price: 15, stock: 10 },
      { item: 'lesser cure potion', price: 15, stock: 10 },
      { item: 'lesser explosion potion', price: 21, stock: 10 },
      { item: 0x0f7a, price: 5, stock: 20, buys: 3 }, // black pearl
      { item: 0x0f7b, price: 5, stock: 20, buys: 4 }, // bloodmoss
      { item: 0x0f84, price: 3, stock: 20, buys: 2 }, // garlic
      { item: 0x0f85, price: 3, stock: 20, buys: 2 }, // ginseng
      { item: 0x0f86, price: 3, stock: 20, buys: 2 }, // mandrake root
      { item: 0x0f88, price: 3, stock: 20, buys: 2 }, // nightshade
      { item: 0x0f8d, price: 3, stock: 20, buys: 2 }, // spiders silk
      { item: 0x0f8c, price: 3, stock: 20, buys: 2 }, // sulfurous ash
      { item: 0x0f78, price: 3, stock: 999, buys: 1, since: 'aos' }, // bat wing
      { item: 0x0f7d, price: 6, stock: 999, buys: 3, since: 'aos' }, // daemon blood
      { item: 0x0f8a, price: 5, stock: 999, buys: 2, since: 'aos' }, // pig iron
      { item: 0x0f8e, price: 6, stock: 999, buys: 3, since: 'aos' }, // nox crystal
      { item: 0x0f8f, price: 3, stock: 999, buys: 1, since: 'aos' }, // grave dust
    ],
    alsoBuysGraphics: [
      { graphic: 0x1718, price: 15 }, // wizards hat
    ],
  }),
);
