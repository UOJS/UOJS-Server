import { spell } from '@uojs/server/scripting';
import { PERSEVERANCE } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** The bard's party is harder to hit, takes less harm and holds its spells better. Peacemaking's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Perseverance', ability(PERSEVERANCE, 'Uus Jux Sanct', 18, false));
