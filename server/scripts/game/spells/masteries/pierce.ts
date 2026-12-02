import { spell } from '@uojs/server/scripting';
import { PIERCE } from '../../skills/_masteries.ts';
import { tolMove } from './_mastery.ts';

/** Fencing's: the next blow drains the foe's stamina. A skill mastery's move, readied from the book, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Pierce', tolMove(PIERCE));
