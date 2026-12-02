import { spell } from '@uojs/server/scripting';
import { ENCHANTED_SUMMONING } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** The casters' passive: what they summon is the hardier and harder to dispel. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Enchanted Summoning', tolPassive(ENCHANTED_SUMMONING));
