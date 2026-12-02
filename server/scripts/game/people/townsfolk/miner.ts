import { creature } from '@uojs/server/scripting';
import { hue, oneOf, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The miner: sells and buys a miner's wares, each ware by its graphic.
 */
export default creature(
  'miner',
  townsperson('the miner', 0, {
    outfit: {
      only: true,
      then: (self) => {
        wear(self, 'fancyShirt', 0x3e4);
        wear(self, 'longPants', 0x192);
        wear(self, 'thighBoots', 0x283);
        wear(self, 'pickaxe');
        if (Math.random() < 1 / 3) wear(self, 'doublet', hue.nondyed());
        if (self.female && Math.random() < 5 / 6)
          wear(self, oneOf(['kilt', 'kilt', 'skirt', 'skirt', 'skirt'] as const), hue.nondyed());
      },
    },
    sells: [
      { item: 0x0e76, price: 6, stock: 20, buys: 3 }, // bag
      { item: 0x0a28, price: 6, stock: 10, buys: 3 }, // candle
      { item: 0x0f6b, price: 8, stock: 10, buys: 3 }, // torch
      { item: 0x0a25, price: 2, stock: 10, buys: 1 }, // lantern
      { item: 0x0e86, price: 25, stock: 10, buys: 12 }, // pickaxe
      { item: 0x0f39, price: 12, stock: 10, buys: 6 }, // shovel
    ],
  }),
);
