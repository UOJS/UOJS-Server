import { spell } from '@uojs/server/scripting';
import { formProblem, necromancy } from './_necro.ts';

/** The caster becomes a wraith: harm they do drinks the victim's mana, and blows hurt less but fire and energy more. Cast again, it is undone. A necromancer's spell, from Age of Shadows on. */
export default spell('Wraith Form', {
  book: 116,
  circle: 1,
  words: 'Rel Xen Um',
  reagents: ['nox crystal', 'pig iron'],
  skill: 20,
  mana: 17,
  castSeconds: 2.25,
  since: 'aos',
  canCast: formProblem,
  cast: (caster) => necromancy(caster)?.transform(caster, 'wraith form'),
});
