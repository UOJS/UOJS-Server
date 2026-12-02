import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** For five to eleven seconds by karma, every blow of the weapon in hand strikes at the target's weakest resistance. A paladin's spell, from Age of Shadows on. */
export default spell('Consecrate Weapon', {
  book: 203,
  circle: 1,
  words: 'Consecrus Arma',
  skill: 15,
  mana: 10,
  tithing: 10,
  castSeconds: 0.5,
  walking: true,
  since: 'aos',
  // A creature consecrates what it fights with by nature (a pet trained in Chivalry).
  canCast: (caster) =>
    caster.weapon.thing || !caster.isPlayer ? undefined : 'You must be holding a weapon.',
  cast(caster) {
    const problem = chivalry(caster)?.consecrate(caster);
    if (problem) caster.tell(problem);
  },
});
