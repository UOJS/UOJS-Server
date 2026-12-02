import { spell } from '@uojs/server/scripting';
import { ETHEREAL_BURST } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Magery's: all of the mage's mana back at once, and not again for up to two hours. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Ethereal Burst',
  tolAbility(ETHEREAL_BURST, { words: 'Uus Ort Grav', mana: 0 }),
);
