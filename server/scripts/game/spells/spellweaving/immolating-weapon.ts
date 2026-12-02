import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Each blow of the weapon in hand burns as well, for ten seconds and more. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Immolating Weapon', {
  book: 603,
  circle: 1,
  words: 'Thalshara',
  skill: 10,
  mana: 32,
  castSeconds: 1,
  since: 'ml',
  canCast: (caster) => spellweaving(caster)?.immolateProblem(caster),
  cast: (caster, _target, magic) => spellweaving(caster)?.immolatingWeapon(caster, magic.focus),
});
