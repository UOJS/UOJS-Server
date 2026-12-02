import { spell } from '@uojs/server/scripting';
import { ninjitsu } from './_ninjitsu.ts';

/**
 * Animal Form from Mondain's Legacy on: as before (animal-form.ts), but it
 * costs ten mana, spent only as a form is taken or left (game/combat/moves.ts),
 * and the wait after it is two and a half seconds, not a second and three
 * quarters.
 */
export default spell('Animal Form', {
  book: 503,
  circle: 1,
  words: '',
  skill: 0,
  mana: 10,
  castSeconds: 1,
  recoverySeconds: 2.5,
  walking: true,
  since: 'ml',
  canCast: (caster) => ninjitsu(caster)?.animalFormProblem(caster),
  cast: (caster) => ninjitsu(caster)?.animalForm(caster),
});
