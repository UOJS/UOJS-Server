import { spell } from '@uojs/server/scripting';
import { INTUITION } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** The warriors' arts' passive: more mana, by the level. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Intuition', tolPassive(INTUITION));
