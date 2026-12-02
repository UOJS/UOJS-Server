import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';
import { TINKER_WARES } from '../shopkeepers/_tinker-wares.ts';

/**
 * The golem crafter: sells and buys a vagabond's wares, each ware by its
 * graphic, and a tinker's whole list (shopkeepers/_tinker-wares.ts).
 */
export default creature(
  'golem crafter',
  townsperson('the golem crafter', 0, {
    sells: [
      { item: 0x108a, price: 27, stock: 20, buys: 13 }, // gold ring
      { item: 0x1085, price: 26, stock: 20, buys: 13 }, // necklace
      { item: 0x1088, price: 27, stock: 20, buys: 13 }, // gold necklace
      { item: 0x1089, price: 27, stock: 20, buys: 13 }, // gold bead necklace
      { item: 0x108b, price: 27, stock: 20, buys: 13 }, // beads
      { item: 0x1086, price: 27, stock: 20, buys: 13 }, // gold bracelet
      { item: 0x1087, price: 27, stock: 20, buys: 13 }, // gold earrings
      { item: 0x1bd7, price: 3, stock: 20, buys: 1 }, // board
      { item: 0x1bf2, price: 6, stock: 20, buys: 3 }, // iron ingot
      { item: 0x0f0f, price: 125, stock: 20, buys: 62 }, // star sapphire
      { item: 0x0f10, price: 100, stock: 20, buys: 50 }, // emerald
      { item: 'sapphire', price: 100, stock: 20, buys: 50 },
      { item: 0x0f13, price: 75, stock: 20, buys: 37 }, // ruby
      { item: 0x0f15, price: 50, stock: 20, buys: 25 }, // citrine
      { item: 0x0f16, price: 100, stock: 20, buys: 50 }, // amethyst
      { item: 0x0f18, price: 75, stock: 20, buys: 47 }, // tourmaline
      { item: 0x0f25, price: 50, stock: 20, buys: 25 }, // amber
      { item: 0x0f26, price: 200, stock: 20, buys: 100 }, // diamond
      // The tinker's list besides, but for the board and iron ingot, which are above.
      ...TINKER_WARES.filter((one) => one.item !== 'board' && one.item !== 'iron ingot'),
    ],
  }),
);
