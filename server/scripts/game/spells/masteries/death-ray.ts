import { spell } from '@uojs/server/scripting';
import { DEATH_RAY } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Magery's: energy harm every three seconds on a foe who does not resist it, and their energy resistance less, while the mage stands still and has the mana. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Death Ray',
  tolAbility(DEATH_RAY, { words: 'In Grav Corp', mana: 50, target: 'harmful' }),
);
