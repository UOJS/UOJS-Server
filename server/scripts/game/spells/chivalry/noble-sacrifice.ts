import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** Cures, heals, frees and may raise everyone within six paces who is no criminal or murderer, leaving the paladin with a single hit point, stamina and mana. A paladin's spell, from Age of Shadows on. */
export default spell('Noble Sacrifice', {
  book: 208,
  circle: 1,
  words: 'Dium Prostra',
  skill: 65,
  mana: 20,
  tithing: 30,
  castSeconds: 1.5,
  walking: true,
  since: 'aos',
  cast: (caster) => chivalry(caster)?.nobleSacrifice(caster),
});
