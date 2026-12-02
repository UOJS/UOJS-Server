import { spell } from '@uojs/server/scripting';
import { formProblem, necromancy } from './_necro.ts';

/** The caster becomes a horrific beast: claws that strike harder, wounds that close fast, and no spells but the forms. Cast again, it is undone. A necromancer's spell, from Age of Shadows on. */
export default spell('Horrific Beast', {
  book: 106,
  circle: 1,
  words: 'Rel Xen Vas Bal',
  reagents: ['bat wing', 'daemon blood'],
  skill: 40,
  mana: 11,
  castSeconds: 2.25,
  since: 'aos',
  canCast: formProblem,
  cast: (caster) => necromancy(caster)?.transform(caster, 'horrific beast'),
});
