import { spell } from '@uojs/server/scripting';
import { embraceProblem, necromancy } from './_necro.ts';

/** The caster becomes a vampire: a fifth of all harm they do comes back as life, stamina and mana come back faster, poison short of lethal is shrugged off, but fire and garlic burn. Cast again, it is undone. A necromancer's spell, from Age of Shadows on. */
export default spell('Vampiric Embrace', {
  book: 113,
  circle: 1,
  words: 'Rel Xen An Sanct',
  reagents: ['bat wing', 'nox crystal', 'pig iron'],
  skill: 99,
  mana: 23,
  castSeconds: 2.25,
  since: 'aos',
  canCast: embraceProblem,
  cast: (caster) => necromancy(caster)?.transform(caster, 'vampiric embrace'),
});
