import { spell } from '@uojs/server/scripting';
import { WHITE_TIGER_FORM } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Ninjitsu's: the form of a white tiger, which evades, defends and draws blood. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('White Tiger Form', tolAbility(WHITE_TIGER_FORM, { mana: 10 }));
