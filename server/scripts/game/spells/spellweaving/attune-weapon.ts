import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Soaks up so much of the blows that land on the caster, for a minute and more; two minutes' wait after. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Attune Weapon', {
  book: 604,
  circle: 1,
  words: 'Haeldril',
  skill: 0,
  mana: 24,
  castSeconds: 1,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.attuneProblem(caster),
  cast: (caster, _target, magic) => spellweaving(caster)?.attuneWeapon(caster, magic.focus),
});
