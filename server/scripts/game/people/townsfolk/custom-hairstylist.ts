import { creature } from '@uojs/server/scripting';
import { between, hue, wear } from '../_people.ts';
import { townsperson } from '../_townsperson.ts';

/**
 * The hairstylist of the towns: sells nothing over the counter and buys
 * nothing, but asked "vendor buy" (or from its menu) offers new styles and
 * colours of hair and beard, paid from the bank
 * (game/people/hair-stylists.ts). In a robe of one of the pink colours over
 * a townsperson's clothes, shoes or sandals, with hair of a bright colour.
 */
export default creature(
  'custom hairstylist',
  townsperson('the hairstylist', 0, {
    outfit: {
      feet: ['shoes', 'sandals'],
      hairColour: hue.bright,
      then: (self) => {
        wear(self, 'robe', between(1201, 1254));
      },
    },
  }),
);
