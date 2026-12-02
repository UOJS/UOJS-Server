import { spell } from '@uojs/server/scripting';
import { ninjitsu } from './_ninjitsu.ts';

/** A clone of the ninja, which may take a blow meant for them (game/combat/moves.ts). Not while mounted, and it takes a place for a follower. Ninjitsu 40, from Samurai Empire until Mondain's Legacy (mirror-image-ml.ts). */
export default spell('Mirror Image', {
  book: 508,
  circle: 1,
  words: '',
  skill: 40,
  mana: 10,
  castSeconds: 1.5,
  walking: true,
  since: 'se',
  until: 'ml',
  canCast: (caster) => ninjitsu(caster)?.mirrorImageProblem(caster),
  cast: (caster) => ninjitsu(caster)?.mirrorImage(caster),
});
