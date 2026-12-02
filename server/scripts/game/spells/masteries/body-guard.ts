import { spell } from '@uojs/server/scripting';
import { BODY_GUARD } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Parrying's: someone guarded, the guard taking a share of their harm. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Body Guard',
  tolAbility(BODY_GUARD, { mana: 40, seconds: 1, target: 'helpful' }),
);
