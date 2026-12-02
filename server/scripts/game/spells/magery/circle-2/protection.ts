import { spell } from '@uojs/server/scripting';
import { noOtherWard } from '../_makers.ts';

/** A ward that may keep a blow from breaking the caster's spells. A spell of the second circle. */
export default spell('Protection', {
  book: 15,
  circle: 2,
  words: 'Uus Sanct',
  reagents: ['garlic', 'ginseng', 'sulfurous ash'],
  gesture: 236,
  // Before Age of Shadows; from it on, protection-aos.ts.
  until: 'aos',
  canCast: noOtherWard,
  cast: (caster, _target, magic) => {
    // A quarter of Evaluating Intelligence, Meditation and Inscription together is the chance that a blow will not break a spell.
    const chance = Math.min(
      75,
      Math.floor(
        (caster.skill('Evaluating Intelligence') +
          caster.skill('Meditation') +
          caster.skill('Inscription')) /
          4,
      ),
    );
    magic.protect(Math.max(1, chance), Math.min(240, Math.max(15, magic.magery * 2)));
    magic.glow(caster, 0x375a, 9, 20, 0x1ed);
  },
});
