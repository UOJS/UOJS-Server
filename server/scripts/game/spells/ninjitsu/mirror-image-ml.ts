import { spell } from '@uojs/server/scripting';
import { ninjitsu } from './_ninjitsu.ts';

/** Mirror Image from Mondain's Legacy on: as before (mirror-image.ts), for Ninjitsu 20 rather than 40. */
export default spell('Mirror Image', {
  book: 508,
  circle: 1,
  words: '',
  skill: 20,
  mana: 10,
  castSeconds: 1.5,
  walking: true,
  since: 'ml',
  canCast: (caster) => ninjitsu(caster)?.mirrorImageProblem(caster),
  cast: (caster) => ninjitsu(caster)?.mirrorImage(caster),
});
