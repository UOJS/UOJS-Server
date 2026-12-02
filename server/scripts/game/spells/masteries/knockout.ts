import { spell } from '@uojs/server/scripting';
import { KNOCKOUT } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** Wrestling's passive: bare hands harder, by the level. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Knockout', tolPassive(KNOCKOUT));
