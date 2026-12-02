import { spell, type Being } from '@uojs/server/scripting';
import type { Disguises } from '../../../magic/disguises.ts';
import { incognitoProblem } from '../../../magic/_guises.ts';

const disguises = (caster: Being): Disguises | undefined =>
  caster.engine.service<Disguises>('disguises');

/**
 * The caster goes by another name, with another colour of skin, for a
 * while: a little over a second for each point of Magery, and never more
 * than two minutes and twenty-four seconds. A spell of the fifth circle.
 */
export default spell('Incognito', {
  book: 35,
  circle: 5,
  words: 'Kal In Ex',
  reagents: ['bloodmoss', 'garlic', 'nightshade'],
  gesture: 206,
  canCast(caster) {
    const now = disguises(caster)?.kind(caster);
    if (now === 'kit') return "You can't do that while disguised."; // 1061631
    const no = incognitoProblem(caster);
    if (no) return no;
    return now === 'polymorph'
      ? 'You cannot disguise yourself while polymorphed.'
      : now === 'incognito'
        ? 'You are already disguised.'
        : undefined;
  },
  cast(caster, _target, magic) {
    disguises(caster)?.incognito(caster, Math.min(144, magic.magery * 1.2 + 1));
    magic.glow(caster, 0x373a, 10, 15, 0x3bd);
    caster.tell('You are disguised.');
  },
});
