import { spell } from '@uojs/server/scripting';
import { HEIGHTENED_SENSES } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Parrying's: a better chance to parry while it is kept up. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Heightened Senses', tolAbility(HEIGHTENED_SENSES, { mana: 10, seconds: 1 }));
