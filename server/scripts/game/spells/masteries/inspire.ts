import { spell } from '@uojs/server/scripting';
import { INSPIRE } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** The bard's party hits more often and harder, and their spells do more harm, for as long as the song is kept up. Provocation's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Inspire', ability(INSPIRE, 'Uus Por', 16, false));
