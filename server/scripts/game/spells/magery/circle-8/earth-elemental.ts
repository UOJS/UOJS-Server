import { spell } from '@uojs/server/scripting';
import { canSummon, serves } from '../_summons.ts';

/** Calls up an earth elemental to serve the caster. A spell of the eighth circle. */
export default spell('Earth Elemental', {
  book: 62,
  circle: 8,
  words: 'Kal Vas Xen Ylem',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 269,
  canCast: canSummon('summoned earth elemental'),
  cast: serves('summoned earth elemental'),
});
