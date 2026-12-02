import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Energy on everyone about the caster; a spell it breaks leaves its caster slower to recover. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Thunderstorm', {
  book: 605,
  circle: 1,
  words: 'Erelonia',
  skill: 10,
  mana: 32,
  castSeconds: 1.5,
  since: 'ml',
  cast: (caster, _target, magic) => spellweaving(caster)?.thunderstorm(caster, magic.focus),
});
