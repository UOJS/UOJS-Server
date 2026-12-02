import { spell } from '@uojs/server/scripting';
import { SHIELD_BASH } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Parrying's: the next blow that lands or is parried is a bash with the shield that holds the foe fast. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Shield Bash', tolAbility(SHIELD_BASH, { mana: 40, seconds: 1 }));
