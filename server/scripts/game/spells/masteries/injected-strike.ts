import { spell } from '@uojs/server/scripting';
import { INJECTED_STRIKE } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Poisoning's: the next blow poisons, whatever the weapon, and lowers poison resistance. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Injected Strike', tolAbility(INJECTED_STRIKE, { mana: 30, seconds: 1 }));
