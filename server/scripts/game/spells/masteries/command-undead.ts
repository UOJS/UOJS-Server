import { spell } from '@uojs/server/scripting';
import { COMMAND_UNDEAD } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Necromancy's: an undead creature made the necromancer's, by a chance against its difficulty. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Command Undead',
  tolAbility(COMMAND_UNDEAD, { words: 'In Corp Xen Por', mana: 40, seconds: 3, target: 'being' }),
);
