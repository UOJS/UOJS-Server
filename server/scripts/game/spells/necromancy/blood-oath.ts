import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Binds the caster and the target: what the target does to the caster comes back to them, and lands a fifth harder on the caster. A necromancer's spell, from Age of Shadows on. */
export default spell('Blood Oath', {
  book: 102,
  circle: 1,
  words: 'In Jux Mani Xen',
  reagents: ['daemon blood'],
  skill: 20,
  mana: 13,
  castSeconds: 1.75,
  target: 'harmful',
  since: 'aos',
  cast(caster, { being }, magic) {
    if (!being) return;
    const problem = necromancy(caster)?.bloodOath(caster, being);
    if (problem) return caster.tell(problem);
    magic.blame(being);
  },
});
