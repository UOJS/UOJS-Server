import { spell } from '@uojs/server/scripting';
import { FLAMING_SHOT } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Archery's: a volley of flaming arrows at everyone about a spot. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Flaming Shot', tolAbility(FLAMING_SHOT, { mana: 30, target: 'spot' }));
