import { spell } from '@uojs/server/scripting';
import { RAMPAGE } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Wrestling's: each blow that lands adds regeneration, swing speed and casting focus, until a miss. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Rampage', tolAbility(RAMPAGE, { mana: 20 }));
