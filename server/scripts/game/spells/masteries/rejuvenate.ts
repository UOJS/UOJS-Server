import { spell } from '@uojs/server/scripting';
import { REJUVENATE } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Chivalry's: a share of what someone lacks of life, stamina and mana, and by karma their poison and curses lifted. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Rejuvenate',
  tolAbility(REJUVENATE, { words: 'In Vas Ort Grav Mani', mana: 10, target: 'helpful' }),
);
