import { spell } from '@uojs/server/scripting';
import { PLAYING_THE_ODDS } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Archery's: the archer's party swings faster and hits oftener for a minute, their foes about them less able to defend, and the archer's bow reaches half as far. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Playing the Odds', tolAbility(PLAYING_THE_ODDS, { mana: 25 }));
