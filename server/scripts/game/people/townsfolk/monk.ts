import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The Monk: sells and buys a monk's wares, each ware by its graphic.
 */
export default creature(
  'monk',
  townsperson('the Monk', 0, {
    outfit: {
      only: true,
      then: (self) => {
        wear(self, 'sandals');
        wear(self, 'monkRobe', 0x21e);
      },
    },
    sells: [
      { item: 0x2687, price: 136, stock: 20, hue: 542, since: 'aos' }, // monk robe
    ],
  }),
);
