import { spell } from '@uojs/server/scripting';
import { ANTICIPATE_HIT } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** Bushido's passive: Confidence's mending holds when hit, by a chance, and a parry mends more. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Anticipate Hit', tolPassive(ANTICIPATE_HIT));
