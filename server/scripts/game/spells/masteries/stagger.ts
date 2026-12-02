import { spell } from '@uojs/server/scripting';
import { STAGGER } from '../../skills/_masteries.ts';
import { tolMove } from './_mastery.ts';

/** Mace Fighting's: the next blow harder, and the foe slower to swing. A skill mastery's move, readied from the book, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Stagger', tolMove(STAGGER));
