import { spell } from '@uojs/server/scripting';
import { necromancy } from './_necro.ts';

/** For a few seconds, by Spirit Speak, the caster's blows with the weapon in hand give half their harm back as life. A necromancer's spell, from Age of Shadows on. */
export default spell('Curse Weapon', {
  book: 104,
  circle: 1,
  words: 'An Sanct Gra Char',
  reagents: ['pig iron'],
  skill: 0,
  mana: 7,
  castSeconds: 1,
  since: 'aos',
  canCast: (caster) => (caster.weapon.thing ? undefined : 'You must be holding a weapon.'),
  cast(caster) {
    const problem = necromancy(caster)?.curseWeapon(caster);
    if (problem) caster.tell(problem);
  },
});
