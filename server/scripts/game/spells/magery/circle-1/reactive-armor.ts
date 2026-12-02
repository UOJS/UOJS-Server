import { spell } from '@uojs/server/scripting';
import { noOtherWard } from '../_makers.ts';

/** A ward that soaks up blows it can take whole and gives a fifth of each back. A spell of the first circle. */
export default spell('Reactive Armor', {
  book: 7,
  circle: 1,
  words: 'Flam Sanct',
  reagents: ['garlic', "spiders' silk", 'sulfurous ash'],
  gesture: 236,
  // Before Age of Shadows; from it on, reactive-armor-aos.ts.
  until: 'aos',
  canCast: noOtherWard,
  cast: (caster, _target, magic) => {
    // A third of Magery, Meditation and Inscription together, and never more than 75.
    magic.reactiveArmour(
      Math.min(
        75,
        Math.floor((magic.magery + caster.skill('Meditation') + caster.skill('Inscription')) / 3),
      ),
    );
    magic.glow(caster, 0x376a, 9, 32, 0x1f2);
  },
});
