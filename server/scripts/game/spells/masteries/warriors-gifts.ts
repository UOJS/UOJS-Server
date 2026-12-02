import { spell } from '@uojs/server/scripting';
import { WARRIORS_GIFTS } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** The weapons' passive (Publish 96): hit and defence chance, strength and damage, by the level. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell("Warrior's Gifts", tolPassive(WARRIORS_GIFTS));
