import { creature } from '@uojs/server/scripting';
import { oneOf, wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';

/**
 * Sells animals, each made beside the buyer as their pet, and keeps a
 * stable: "stable" boards a pet, "claim" (or "claim <name>") brings pets
 * back (game/creatures/stables.ts).
 *
 * Prices are an animal trainer's usual ones; the eagle, the bears, the
 * panther, the timber wolf and the rat only before Age of Shadows.
 * Each is shown in the shop by its figurine.
 */
const animal = (name: string, price: number, figurine: number, before?: true) => ({
  ...ware(name, price, undefined, 10),
  shows: figurine,
  ...(before ? { until: 'aos' as const } : {}),
});

export default creature(
  'animal trainer',
  townsperson('the animal trainer', 0, {
    outfit: {
      feet: { man: 'boots', woman: 'thighBoots' },
      plainFeet: true,
      then: (self) => {
        wear(self, oneOf(['quarterStaff', 'shepherdsCrook'] as const));
      },
    },
    sells: [
      animal('cat', 132, 0x211b),
      animal('dog', 170, 0x2588),
      animal('horse', 550, 0x259a),
      animal('pack horse', 631, 0x2126),
      animal('pack llama', 565, 0x2127),
      animal('rabbit', 106, 0x2125),
      animal('eagle', 402, 0x211d, true),
      animal('brown bear', 855, 0x2118, true),
      animal('grizzly bear', 1767, 0x211e, true),
      animal('panther', 1271, 0x25b5, true),
      animal('timber wolf', 768, 0x25d3, true),
      animal('rat', 107, 0x2123, true),
    ],
  }),
);
