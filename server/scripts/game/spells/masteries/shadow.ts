import { spell } from '@uojs/server/scripting';
import { SHADOW } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Ninjitsu's: harder to find while hidden, for a while. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Shadow', tolAbility(SHADOW, { mana: 10 }));
