import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** Restores stamina, and for a while blows are likelier, quicker and harder, but the paladin is easier to hit. A paladin's spell, from Age of Shadows on. */
export default spell('Divine Fury', {
  book: 205,
  circle: 1,
  words: 'Divinum Furis',
  skill: 25,
  mana: 15,
  tithing: 10,
  castSeconds: 1,
  walking: true,
  since: 'aos',
  cast: (caster) => chivalry(caster)?.divineFury(caster),
});
