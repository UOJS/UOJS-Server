import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The gardener: sells and buys a gardener's wares, each ware by its graphic;
 * from High Seas New Magincia's hoe and gardening contract (game/features/plants/index.ts).
 */
export default creature(
  'gardener',
  townsperson('the gardener', 0, {
    outfit: {
      feet: 'thighBoots',
      plainFeet: true,
      then: (self) => {
        wear(self, 'wideBrimHat', hue.neutral());
      },
    },
    sells: [
      { item: 0x1f9d, price: 11, stock: 20, buys: 5 }, // pitcher of water
      // New Magincia's: the hoe from Publish 70 (High Seas), the gardening contract from Publish 89 (February 2015, still High Seas').
      { item: 'hoe', price: 17, stock: 20, buys: 8, since: 'hs' },
      { item: 'gardening contract', price: 10156, stock: 500, since: 'hs' },
      { item: 'plant bowl', price: 2, stock: 20, buys: 1 },
    ],
    alsoBuysGraphics: [
      { graphic: 0x0ff6, price: 5 }, // empty pitcher
    ],
  }),
);
