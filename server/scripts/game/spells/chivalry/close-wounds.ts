import { spell } from '@uojs/server/scripting';
import { chivalry } from './_paladin.ts';

/** Heals someone within two paces, by the paladin's karma and Chivalry. A paladin's spell, from Age of Shadows on. */
export default spell('Close Wounds', {
  book: 202,
  circle: 1,
  words: 'Obsu Vulni',
  skill: 0,
  mana: 10,
  tithing: 10,
  castSeconds: 1.5,
  target: 'helpful',
  // Twelve tiles still, from Mondain's Legacy on, when most spells reach ten.
  reach: (caster) => (caster.engine.era.atLeast('ml') ? 12 : undefined),
  disturbable: true,
  since: 'aos',
  cast(caster, { being }) {
    if (!being) return;
    const problem = chivalry(caster)?.closeWounds(caster, being);
    if (problem) caster.tell(problem);
  },
});
