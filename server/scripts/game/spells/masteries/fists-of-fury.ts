import { spell } from '@uojs/server/scripting';
import { FISTS_OF_FURY } from '../../skills/_masteries.ts';
import { tolMove } from './_mastery.ts';

/** Wrestling's: the next one to harm the wrestler is struck three times at once. A skill mastery's move, readied from the book, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Fists of Fury', tolMove(FISTS_OF_FURY));
