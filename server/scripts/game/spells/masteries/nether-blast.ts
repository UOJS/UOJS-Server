import { spell } from '@uojs/server/scripting';
import { NETHER_BLAST } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Mysticism's: a field toward a spot whose pieces harm and rip mana from whoever is about them, each second it lasts. Two seconds to cast from Publish 96. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Nether Blast',
  tolAbility(NETHER_BLAST, {
    words: 'In Vas Por Grav',
    mana: 40,
    seconds: 2,
    target: 'spot',
    notInTown: true,
  }),
);
