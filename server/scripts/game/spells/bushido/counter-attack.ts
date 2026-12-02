import { spell } from '@uojs/server/scripting';
import { bushido } from './_bushido.ts';

/** For thirty seconds the next blow the samurai parries from within a tile is answered at once; a weapon or a shield in hand (game/combat/moves.ts). Bushido 40, from Samurai Empire on. */
export default spell('Counter Attack', {
  book: 404,
  circle: 1,
  words: '',
  skill: 40,
  mana: 5,
  castSeconds: 0.25,
  walking: true,
  since: 'se',
  canCast: (caster) => bushido(caster)?.counterProblem(caster),
  cast: (caster) => bushido(caster)?.counterAttack(caster),
});
