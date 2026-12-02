import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';
import { TINKER_WARES } from '../shopkeepers/_tinker-wares.ts';

/**
 * Frazer the vagabond: sells and buys a jeweller's wares, each ware by its
 * graphic, and a tinker's whole list (shopkeepers/_tinker-wares.ts). The
 * game's broadcast and receiver crystals, which he sells too, are not made
 * here, and are left out. A man of his own looks: a shaven crown and a pointed beard, a
 * fancy shirt, long pants, shoes and a jester's hat.
 */
export default creature(
  'frazer',
  townsperson('the vagabond', 0, {
    givenNames: ['Frazer'],
    bodies: [400],
    hue: 0x840f,
    wears: [
      [0x204a, 11, 0x45a], // his hair
      [0x204d, 16, 0x45a], // and beard
      [0x170f, 3, 0x735], // shoes
      [0x1539, 4, 0x4c0], // long pants
      [0x1efd, 5, 0x3], // a fancy shirt
      [0x171c, 6, 0x74a], // a jester's hat
    ],
    sells: [
      { item: 0x108a, price: 27, stock: 20, buys: 13 }, // gold ring
      { item: 0x1085, price: 26, stock: 20, buys: 13 }, // necklace
      { item: 0x1088, price: 27, stock: 20, buys: 13 }, // gold necklace
      { item: 0x1089, price: 27, stock: 20, buys: 13 }, // gold bead necklace
      { item: 0x108b, price: 27, stock: 20, buys: 13 }, // beads
      { item: 0x1086, price: 27, stock: 20, buys: 13 }, // gold bracelet
      { item: 0x1087, price: 27, stock: 20, buys: 13 }, // gold earrings
      { item: 0x0f0f, price: 125, stock: 20, buys: 62 }, // star sapphire
      { item: 0x0f10, price: 100, stock: 20, buys: 50 }, // emerald
      { item: 'sapphire', price: 100, stock: 20, buys: 50 },
      { item: 0x0f13, price: 75, stock: 20, buys: 37 }, // ruby
      { item: 0x0f15, price: 50, stock: 20, buys: 25 }, // citrine
      { item: 0x0f16, price: 100, stock: 20, buys: 50 }, // amethyst
      { item: 0x0f18, price: 75, stock: 20, buys: 47 }, // tourmaline
      { item: 0x0f25, price: 50, stock: 20, buys: 25 }, // amber
      { item: 0x0f26, price: 200, stock: 20, buys: 100 }, // diamond
      // The tinker's list besides.
      ...TINKER_WARES,
    ],
  }),
);
