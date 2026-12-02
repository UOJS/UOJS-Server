import { spell } from '@uojs/server/scripting';
import { canSummon, serves } from '../_summons.ts';

/** Calls up a fire elemental to serve the caster. A spell of the eighth circle. */
export default spell('Fire Elemental', {
  book: 63,
  circle: 8,
  words: 'Kal Vas Xen Flam',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk", 'sulfurous ash'],
  gesture: 269,
  canCast: canSummon('summoned fire elemental'),
  cast: serves('summoned fire elemental'),
});
