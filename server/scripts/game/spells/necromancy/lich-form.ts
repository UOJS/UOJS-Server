import { spell } from '@uojs/server/scripting';
import { formProblem, necromancy } from './_necro.ts';

/** The caster becomes a lich: mana comes back fast, cold and poison hurt less and fire more, and a hit point is lost every two seconds. Cast again, it is undone. A necromancer's spell, from Age of Shadows on. */
export default spell('Lich Form', {
  book: 107,
  circle: 1,
  words: 'Rel Xen Corp Ort',
  reagents: ['grave dust', 'daemon blood', 'nox crystal'],
  skill: 70,
  mana: 23,
  castSeconds: 2.25,
  since: 'aos',
  canCast: formProblem,
  cast: (caster) => necromancy(caster)?.transform(caster, 'lich form'),
});
