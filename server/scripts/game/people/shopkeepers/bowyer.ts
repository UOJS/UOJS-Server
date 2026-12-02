import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells and buys bows and crossbows, the newer of Age of Shadows from then
 * on, and what they shoot, and a fletcher's tools and makings.
 *
 * The game's list and prices. The third number is what the
 * shopkeeper pays for one, where it buys them at all: a price in its own
 * right, set by hand, usually near half. The fourth is how many it stocks
 * (twenty if not said).
 */
export default creature(
  'bowyer',
  townsperson('the bowyer', 0, {
    outfit: {
      feet: { man: 'boots', woman: 'thighBoots' },
      plainFeet: true,
      then: (self) => {
        wear(self, 'bow');
        wear(self, 'leatherGorget');
      },
    },
    sells: [
      ware('bow', 40, 17),
      ware('crossbow', 55, 25),
      ware('heavy crossbow', 55, 27),
      ware('repeating crossbow', 46, 22, undefined, 'aos'),
      ware('composite bow', 45, 23, undefined, 'aos'),
      ware('arrow', 2, 1, 60),
      ware('crossbow bolt', 2, 1, 60),
      // For those who would sooner make their own.
      ware("fletcher's tools", 2, 1),
      ware('feather', 2, 1, 60),
      ware('shaft', 3, 1, 60),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.bowyer,
    ],
  }),
);
