import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import barkeeper from './barkeeper.ts';

/**
 * The tavern keeper of the Sea Market's Winds Tavern, from High Seas
 * (game/features/sea-market/index.ts places one): a barkeeper's wares, and the
 * seasonings the fish pies take (game/crafting/crafting.ts): Mento
 * seasoning, Samuel's secret sauce and dark truffles; from Endless Journey,
 * salt for fresh seasoning.
 */
export default creature(
  'sea market tavern keeper',
  townsperson('the tavern keeper', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    since: 'hs',
    sells: [
      ware('mento seasoning', 1002, undefined, 10),
      ware('samuels secret sauce', 1007, undefined, 10),
      ware('dark truffle', 1001, undefined, 10),
      // From Endless Journey the salt of fresh seasoning (Publish 106: "dried herbs & salt (purchasable from the sea market)").
      ware('salt', 1052, undefined, 500, 'ej'),
      ...(barkeeper.script.sells ?? []),
    ],
  }),
);
