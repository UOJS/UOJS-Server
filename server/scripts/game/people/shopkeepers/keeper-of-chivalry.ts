import { creature } from '@uojs/server/scripting';
import { hue, oneOf, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * A keeper of chivalry, from Age of Shadows on: sells the Book of Chivalry.
 * In plate (tunic, arms, gloves and legs) with a studded gorget, one of four
 * helms, a body sash, doublet or tunic of white, boots or thigh boots, a
 * broadsword and a metal kite shield of some colour.
 */
export default creature('keeper of chivalry', {
  ...townsperson('the keeper of chivalry', 0, {
    sells: [ware('book of chivalry', 140, undefined, 20)],
    outfit: {
      only: true,
      then: (self) => {
        wear(self, 'plateArms');
        wear(self, 'plateChest');
        wear(self, 'plateGloves');
        wear(self, 'studdedGorget');
        wear(self, 'plateLegs');
        wear(self, oneOf(['plateHelm', 'norseHelm', 'closeHelm', 'helmet'] as const));
        wear(self, oneOf(['bodySash', 'doublet', 'tunic'] as const), 0x482);
        wear(self, 'broadsword');
        wear(self, 'metalKiteShield', hue.nondyed());
        wear(self, oneOf(['boots', 'thighBoots'] as const));
      },
    },
  }),
  since: 'aos',
});
