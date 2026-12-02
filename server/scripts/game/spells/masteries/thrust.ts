import { spell } from '@uojs/server/scripting';
import { THRUST } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Fencing's: a stance in which each blow at one foe is harder, and their blows softer. A toggle, paid for blow by blow. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Thrust', tolAbility(THRUST, { mana: 30 }));
