import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** Energy on everyone within three paces, by the paladin's karma and Chivalry. A paladin's spell, from Age of Shadows on. */
export default spell('Holy Light', {
  book: 207,
  circle: 1,
  words: 'Augus Luminos',
  skill: 55,
  mana: 10,
  tithing: 10,
  castSeconds: 1.75,
  walking: true,
  since: 'aos',
  cast: (caster, _target, magic) => chivalry(caster)?.holyLight(caster, magic.around(caster, 3)),
});
