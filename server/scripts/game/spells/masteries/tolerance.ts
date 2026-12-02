import { spell } from '@uojs/server/scripting';
import { TOLERANCE } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Poisoning's: poison weaker as it takes hold, for stamina. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Tolerance', tolAbility(TOLERANCE, { mana: 20 }));
