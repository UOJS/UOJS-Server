import { spell } from '@uojs/server/scripting';
import { ninjitsu } from './_ninjitsu.ts';

/** The ninja takes the form of an animal, chosen from a window of those their skill reaches (or the last one tried, cast on the move), or leaves the one they are in (game/combat/moves.ts). Never fails, and costs nothing, from Samurai Empire until Mondain's Legacy (animal-form-ml.ts). */
export default spell('Animal Form', {
  book: 503,
  circle: 1,
  words: '',
  skill: 0,
  mana: 0,
  castSeconds: 1,
  walking: true,
  since: 'se',
  until: 'ml',
  canCast: (caster) => ninjitsu(caster)?.animalFormProblem(caster),
  cast: (caster) => ninjitsu(caster)?.animalForm(caster),
});
