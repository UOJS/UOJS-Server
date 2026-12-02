import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** Cold on everyone within five paces of the caster, worse on the good. A necromancer's spell, from Age of Shadows on. */
export default spell('Wither', {
  book: 115,
  circle: 1,
  words: 'Kal Vas An Flam',
  reagents: ['nox crystal', 'grave dust', 'pig iron'],
  skill: 60,
  mana: 23,
  castSeconds: 1.5,
  since: 'aos',
  cast: (caster) => necromancy(caster)?.wither(caster),
});
