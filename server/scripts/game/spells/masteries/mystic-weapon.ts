import { spell } from '@uojs/server/scripting';
import { MYSTIC_WEAPON } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Mysticism's: the weapon in hand struck with Mysticism, for a while. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Mystic Weapon',
  tolAbility(MYSTIC_WEAPON, { words: 'Vas Ylem Wis', mana: 40 }),
);
