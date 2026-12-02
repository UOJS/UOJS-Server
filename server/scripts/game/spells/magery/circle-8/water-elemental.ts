import { spell } from '@uojs/server/scripting';
import { canSummon, serves } from '../_summons.ts';

/** Calls up a water elemental to serve the caster. A spell of the eighth circle. */
export default spell('Water Elemental', {
  book: 64,
  circle: 8,
  words: 'Kal Vas Xen An Flam',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk"],
  gesture: 269,
  canCast: canSummon('summoned water elemental'),
  cast: serves('summoned water elemental'),
});
