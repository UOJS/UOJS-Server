import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Chaos on one target, or death outright on a creature near its end. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Word of Death', {
  book: 614,
  circle: 1,
  words: 'Nyraxle',
  skill: 83,
  mana: 50,
  castSeconds: 3.5,
  since: 'ml',
  target: 'harmful',
  cast(caster, { being }, magic) {
    if (being) spellweaving(caster)?.wordOfDeath(caster, being, magic.focus);
  },
});
