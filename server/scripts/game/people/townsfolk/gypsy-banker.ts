import { creature } from '@uojs/server/scripting';
import { LAYER, hue, oneOf, wear } from '../_people.ts';
import { brighten, townsperson } from '../_townsperson.ts';

/**
 * The gypsy banker of Ilshenar's gypsy camps: a banker by another
 * name, in a townsperson's clothes made a gypsy's: shirt, legs and shoes
 * each of a bright colour, and three times in four a jester's hat, a
 * bandana or a skull cap of one.
 */
export default creature(
  'gypsy banker',
  townsperson('the gypsy banker', 0, {
    banker: true,
    skills: { Begging: 82 },
    outfit: {
      then: (self) => {
        const hat = oneOf(['jesterHat', 'bandana', 'skullCap', undefined] as const);
        if (hat) wear(self, hat, hue.bright());
        brighten(self, [LAYER.pants, LAYER.shoes, LAYER.outerLegs, LAYER.outerTorso, LAYER.shirt]);
      },
    },
  }),
);
