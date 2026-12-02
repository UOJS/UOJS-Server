import { spell } from '@uojs/server/scripting';
import { CALLED_SHOT } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Throwing's: the next shot likelier and harder; forty mana from Publish 96. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Called Shot', tolAbility(CALLED_SHOT, { mana: 40 }));
