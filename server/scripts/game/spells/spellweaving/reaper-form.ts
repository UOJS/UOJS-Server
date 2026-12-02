import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** The caster becomes a reaper: quicker blows and stronger spells, hardier against all but fire, and only walking. Cast again, it is undone. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Reaper Form', {
  book: 609,
  circle: 1,
  words: 'Tarisstree',
  skill: 24,
  mana: 34,
  castSeconds: 2.5,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.formProblem(caster),
  cast: (caster, _target, magic) => spellweaving(caster)?.reaperForm(caster, magic.focus),
});
