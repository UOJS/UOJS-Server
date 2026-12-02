import { spell } from '@uojs/server/scripting';
import { RESILIENCE } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** The bard's party regenerates faster, may shrug off poison, and its wounds, bleeding and curses are shorter. Peacemaking's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Resilience', ability(RESILIENCE, 'Kal Mani Tym', 16, false));
