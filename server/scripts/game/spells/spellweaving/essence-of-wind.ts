import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Cold on everyone about the caster, and slower casting and swinging for those who do not resist. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Essence of Wind', {
  book: 611,
  circle: 1,
  words: 'Anathrae',
  skill: 52,
  mana: 40,
  castSeconds: 3,
  since: 'ml',
  cast: (caster, _target, magic) => spellweaving(caster)?.essenceOfWind(caster, magic.focus),
});
