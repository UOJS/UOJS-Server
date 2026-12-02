import { spell } from '@uojs/server/scripting';
import { canSummon, serves } from '../_summons.ts';

/** Calls up a daemon to serve the caster. A spell of the eighth circle. */
export default spell('Summon Daemon', {
  book: 61,
  circle: 8,
  words: 'Kal Vas Xen Corp',
  reagents: ['bloodmoss', 'mandrake root', "spiders' silk", 'sulfurous ash'],
  gesture: 269,
  canCast: canSummon('summoned daemon'),
  cast: serves('summoned daemon'),
});
