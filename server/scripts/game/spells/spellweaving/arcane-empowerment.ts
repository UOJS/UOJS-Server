import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** For a while the caster's spells do more harm, their healing heals more, and what they summon is hardier and harder to dispel. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Arcane Empowerment', {
  book: 616,
  circle: 1,
  words: 'Aslavdra',
  skill: 24,
  mana: 50,
  castSeconds: 3,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.empowerProblem(caster),
  cast: (caster) => spellweaving(caster)?.arcaneEmpowerment(caster),
});
