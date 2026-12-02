import { spell } from '@uojs/server/scripting';
import { TRIBULATION } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** A foe hits less often, does less harm with spells, and harm done to it may burst into more. Discordance's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Tribulation', ability(TRIBULATION, 'In Jux Hur Rel', 24, true));
