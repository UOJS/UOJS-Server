import { spell } from '@uojs/server/scripting';
import { canSummon, serves } from '../_summons.ts';

/** Calls up an air elemental to serve the caster. A spell of the eighth circle. */
export default spell('Air Elemental', {
  book: 60,
  circle: 8,
  words: 'Kal Vas Xen Hur',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 269,
  canCast: canSummon('summoned air elemental'),
  cast: serves('summoned air elemental'),
});
