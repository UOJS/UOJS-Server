import { spell } from '@uojs/server/scripting';
import { ONSLAUGHT } from '../../skills/_masteries.ts';
import { tolMove } from './_mastery.ts';

/** Swordsmanship's: the next blow lowers a resistance of the foe's. A skill mastery's move, readied from the book, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Onslaught', tolMove(ONSLAUGHT));
