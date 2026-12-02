import { spell } from '@uojs/server/scripting';
import { toggleProtection } from '../_makers.ts';

/**
 * Protection from Age of Shadows on: on until it is cast again. No blow breaks
 * the caster's spells while it is, at the cost of some physical resistance,
 * some Resisting Spells, and slower casting (see toggleProtection).
 */
export default spell('Protection', {
  book: 15,
  circle: 2,
  words: 'Uus Sanct',
  reagents: ['garlic', 'ginseng', 'sulfurous ash'],
  gesture: 236,
  since: 'aos',
  cast: (caster, _target, magic) => void toggleProtection(caster, caster, magic),
});
