import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { healTheYoung } from './_heal-young.ts';

/**
 * Offers to raise any ghost who comes near, each time it looks about, and
 * sells what the wounded need: bandages, potions and their reagents, at a
 * healer's usual prices.
 *
 * A young player who comes near it hurt is made whole, no more than once in
 * five minutes (_heal-young.ts).
 */
export default creature(
  'healer',
  townsperson('the healer', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'robe', hue.yellow());
      },
    },
    healer: true,
    stepSeconds: 0.6,
    sells: [
      ware('bandage', 5, 1),
      ware('lesser heal potion', 15, 7),
      ware('refresh potion', 15, 7),
      ware('ginseng', 3, 2),
      ware('garlic', 3, 2),
    ],
    onThink(self) {
      self.engine.offerLife(self);
      healTheYoung(self);
    },
  }),
);
