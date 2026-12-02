import { spell } from '@uojs/server/scripting';
import { DESPAIR } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** A foe loses strength and is harmed every two seconds. Discordance's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Despair', ability(DESPAIR, 'Kal Des Mani Tym', 26, true));
