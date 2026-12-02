import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells what a farm grows, eggs, fruit and milk, and buys them back; from
 * High Seas fresh ginger too.
 *
 * The game's list and prices. Its hoe is left out: the game's later lists
 * no longer have it, and this server's hoe is another thing. The third number is what the farmer pays for one.
 */
export default creature(
  'farmer',
  townsperson('the farmer', 0, {
    outfit: {
      feet: 'thighBoots',
      plainFeet: true,
      then: (self) => {
        wear(self, 'wideBrimHat', hue.neutral());
      },
    },
    sells: [
      ware('cabbage', 5, 2),
      ware('cantaloupe', 6, 3),
      ware('carrot', 3, 1),
      ware('honeydew melon', 7, 3),
      ware('squash', 3, 1),
      ware('lettuce', 5, 2),
      ware('onion', 3, 1),
      ware('pumpkin', 11, 5),
      ware('green gourd', 3, 1),
      ware('yellow gourd', 3, 1),
      ware('watermelon', 7, 3),
      ware('eggs', 3, 1),
      ware('peach', 3, 1),
      ware('pear', 3, 1),
      ware('lemon', 3, 1),
      ware('lime', 3, 1),
      ware('grapes', 3, 1),
      ware('apple', 3, 1),
      ware('sheaf of hay', 2, 1),
      { item: 0x09ad, price: 7, stock: 20, buys: 5 }, // pitcher of milk
      // From High Seas, whose fresh ginger it is.
      ware('fresh ginger', 505, undefined, 10, 'hs'),
    ],
  }),
);
