import { spell } from '@uojs/server/scripting';
import { FOCUSED_EYE } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Swordsmanship's: more Hit Chance Increase while it is kept up. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Focused Eye', tolAbility(FOCUSED_EYE, { mana: 20 }));
