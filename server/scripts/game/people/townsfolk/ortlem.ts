import { creature } from '@uojs/server/scripting';
import { look } from '../_giver.ts';
import { MYSTIC_WARES } from './mystic.ts';

/**
 * Ortlem the Mystic, a gargoyle of Ter Mur from Stygian Abyss on: keeps a
 * mystic's shop (mystic.ts) and teaches what a mystic knows. He stands where
 * he is put, in a cloth chest, arms and kilt with a glass staff. The game
 * places him nowhere of itself: staff put him where they will.
 *
 * His quest, "A Mystic's Journey" (a hundred dragon's blood and a hundred
 * daemon bone for a crystal ball of knowledge), is not made here.
 */
export default creature('ortlem', {
  ...look({
    name: 'Ortlem',
    title: 'the Mystic',
    race: 'gargoyle',
    hue: 0x86ed,
    hair: [0x4258, 0x38a],
    stands: true,
    since: 'sa',
    wears: [
      [0x905, 2, 0], // a glass staff
      [0x406, 13, 0x64f], // gargish cloth chest
      [0x404, 19, 0x64f], // gargish cloth arms
      [0x408, 24, 0x643], // gargish cloth kilt
    ],
  }),
  // The game draws each from 65 to 90: the middle of that.
  skills: {
    'Evaluating Intelligence': 77.5,
    Meditation: 77.5,
    'Resisting Spells': 77.5,
    Mysticism: 77.5,
  },
  sells: MYSTIC_WARES,
});
