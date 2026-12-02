import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** The caster becomes a spirit that creatures do not set upon, for a while; any aggressive act ends it, and it is not to be cast again for five minutes after. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Ethereal Voyage', {
  book: 613,
  circle: 1,
  words: 'Orlavdra',
  skill: 24,
  mana: 32,
  castSeconds: 3.5,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.voyageProblem(caster),
  cast: (caster, _target, magic) => spellweaving(caster)?.etherealVoyage(caster, magic.focus),
});
