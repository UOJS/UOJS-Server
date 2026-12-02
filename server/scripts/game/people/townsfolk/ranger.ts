import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * The ranger: sells bandages, by their graphic, and the animals a ranger
 * keeps, each made beside the buyer as their pet and shown in the shop by
 * its figurine: a cat, a dog, a pack llama and a pack horse.
 */
export const RANGER_WARES = [
  { ...ware('cat', 138, undefined, 20), shows: 0x211b },
  { ...ware('dog', 181, undefined, 20), shows: 0x2588 },
  { ...ware('pack llama', 491, undefined, 20), shows: 0x2127 },
  { ...ware('pack horse', 606, undefined, 20), shows: 0x2126 },
  { item: 0x0e21, price: 5, stock: 20 }, // bandage
];

export default creature(
  'ranger',
  townsperson('the ranger', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'shirt', hue.neutral());
        wear(self, 'longPants', hue.neutral());
        wear(self, 'thighBoots', hue.neutral());
        wear(self, 'bow');
      },
    },
    sells: RANGER_WARES,
  }),
);
