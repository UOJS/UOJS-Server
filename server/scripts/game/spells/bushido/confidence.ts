import { spell } from '@uojs/server/scripting';
import { bushido } from './_bushido.ts';

/** For fifteen seconds a parried blow mends the samurai, and some hit points come back over five seconds (game/combat/moves.ts). Bushido 25, from Samurai Empire on. */
export default spell('Confidence', {
  book: 402,
  circle: 1,
  words: '',
  skill: 25,
  mana: 10,
  castSeconds: 0.25,
  walking: true,
  since: 'se',
  cast: (caster) => bushido(caster)?.confidence(caster),
});
