import { spell } from '@uojs/server/scripting';
import { SUMMON_REAPER } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Spellweaving's: a reaper that never moves, harming everyone about it. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Summon Reaper',
  tolAbility(SUMMON_REAPER, { words: 'Lartarisstree', mana: 50, target: 'spot' }),
);
