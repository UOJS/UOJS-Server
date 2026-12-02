import { spell } from '@uojs/server/scripting';
import { WHISPERING } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Animal Taming's: the tamer's pets learn faster, for ten minutes. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Whispering', tolAbility(WHISPERING, { mana: 40 }));
