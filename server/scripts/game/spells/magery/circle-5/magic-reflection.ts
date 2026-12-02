import { spell } from '@uojs/server/scripting';
import { noOtherWard } from '../_makers.ts';

/** A ward that turns harmful spells back on whoever cast them. A spell of the fifth circle. */
export default spell('Magic Reflection', {
  book: 36,
  circle: 5,
  words: 'In Jux Sanct',
  reagents: ['garlic', 'mandrake root', "spiders' silk"],
  gesture: 242,
  // Before Age of Shadows; from it on, magic-reflection-aos.ts.
  until: 'aos',
  canCast: noOtherWard,
  cast: (caster, _target, magic) => {
    // It turns back spells until it has turned so many circles' worth: eight, and seven more for a grandmaster of Magery and Inscription both.
    magic.reflect(
      Math.floor(8 + Math.floor((magic.magery + caster.skill('Inscription')) / 200) * 7),
    );
    magic.glow(caster, 0x375a, 10, 15, 0x1e9);
  },
});
