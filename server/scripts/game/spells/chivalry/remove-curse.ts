import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/**
 * By a chance with karma, lifts every curse: a mage's and a necromancer's, paralysis and a mortal wound. A paladin's spell, from Age of Shadows on.
 * A second and a half to cast; two from Endless Journey ("Increased casting time from 1.5 to 2 seconds", Publish 108).
 */
export default spell('Remove Curse', {
  book: 209,
  circle: 1,
  words: 'Extermo Vomica',
  skill: 5,
  mana: 20,
  tithing: 10,
  castSeconds: 1.5,
  castSecondsSince: { ej: 2 },
  target: 'helpful',
  disturbable: true,
  since: 'aos',
  cast(caster, { being }) {
    if (being) chivalry(caster)?.removeCurse(caster, being);
  },
});
