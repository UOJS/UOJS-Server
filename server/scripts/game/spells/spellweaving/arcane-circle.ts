import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Two arcanists or more on and beside the centre of a circle (an arcane circle, a pentagram, an abbatoir) weave each of them an arcane focus, as strong as there are of them, for an hour and more. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Arcane Circle', {
  book: 601,
  circle: 1,
  words: 'Myrshalee',
  skill: 0,
  mana: 24,
  castSeconds: 0.5,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.circleProblem(caster),
  cast: (caster) => spellweaving(caster)?.arcaneCircle(caster),
});
