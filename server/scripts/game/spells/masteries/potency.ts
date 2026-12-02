import { spell } from '@uojs/server/scripting';
import { POTENCY } from '../../skills/_masteries.ts';
import { tolPassive } from './_mastery.ts';

/** Poisoning's passive: a chance that a poisoned blow spends no charge. A skill mastery's passive, never cast, from Time of Legends on (game/skills/). */
export default spell('Potency', tolPassive(POTENCY));
