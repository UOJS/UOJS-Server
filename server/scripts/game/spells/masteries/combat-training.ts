import { spell } from '@uojs/server/scripting';
import { COMBAT_TRAINING } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Animal Taming's: a pet trained in Empowerment, Berserk, Consume Damage or As One. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Combat Training', tolAbility(COMBAT_TRAINING, { mana: 40, target: 'being' }));
