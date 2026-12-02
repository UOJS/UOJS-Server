import { spell } from '@uojs/server/scripting';
import { bushido } from './_bushido.ts';

/** For eight seconds the samurai parries half as well again and may turn a spell aside; a weapon or a shield in hand, and not again for twenty seconds (game/combat/moves.ts). Bushido 60, from Samurai Empire on. */
export default spell('Evasion', {
  book: 403,
  circle: 1,
  words: '',
  skill: 60,
  mana: 10,
  castSeconds: 0.25,
  walking: true,
  since: 'se',
  canCast: (caster) => bushido(caster)?.evasionProblem(caster),
  cast: (caster) => bushido(caster)?.evasion(caster),
});
