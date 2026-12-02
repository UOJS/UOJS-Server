import { spell } from '@uojs/server/scripting';
import { spellweaving } from './_arcanist.ts';

/** Sets a spot ablaze for some seconds: fire on everyone near it, every second. An arcanist's spell, from Mondain's Legacy on. */
export default spell('Wildfire', {
  book: 610,
  circle: 1,
  words: 'Haelyn',
  skill: 66,
  mana: 50,
  castSeconds: 2.5,
  since: 'ml',
  target: 'spot',
  reach: () => 12,
  notInTown: true,
  cast(caster, { spot }) {
    if (spot) spellweaving(caster)?.wildfire(caster, spot);
  },
});
