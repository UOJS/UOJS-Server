import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Sends the ghosts about a champion spawn's altar, whose bodies lie elsewhere, to the nearest shrine. A necromancer's spell, from Samurai Empire on: it takes a grandmaster's Spirit Speak, and costs no karma. */
export default spell('Exorcism', {
  book: 117,
  circle: 1,
  words: 'Ort Corp Grav',
  reagents: ['nox crystal', 'grave dust'],
  skill: 80,
  mana: 40,
  castSeconds: 2,
  since: 'se',
  canCast: (caster) => necromancy(caster)?.exorcismProblem(caster),
  cast: (caster) => necromancy(caster)?.exorcism(caster),
});
