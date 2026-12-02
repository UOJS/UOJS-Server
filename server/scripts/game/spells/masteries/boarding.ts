import { spell } from '@uojs/server/scripting';
import { BOARDING } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** Animal Taming's passive: a stall more in the stables for each level. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Boarding', tolPassive(BOARDING));
