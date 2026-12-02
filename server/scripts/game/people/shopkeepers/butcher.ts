import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells meat, raw and cured, and the knives to cut it, and buys them back.
 *
 * Prices are a butcher's usual ones. The third number is what the butcher pays for one.
 */
export default creature(
  'butcher',
  townsperson('the butcher', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'halfApron');
        wear(self, 'cleaver');
      },
    },
    sells: [
      ware('bacon', 7, 3),
      ware('ham', 26, 13),
      ware('sausage', 18, 9),
      ware('raw chicken leg', 6, 3),
      ware('raw bird', 9, 4),
      ware('raw leg of lamb', 9, 4),
      ware('raw ribs', 16, 8),
      ware('butcher knife', 13, 7),
      ware('cleaver', 13, 7),
      ware('skinning knife', 13, 7),
    ],
  }),
);
