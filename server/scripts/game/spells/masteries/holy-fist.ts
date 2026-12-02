import { spell } from '@uojs/server/scripting';
import { HOLY_FIST } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Chivalry's: energy harm by skill and karma, more on the undead, and a slowing; fifty mana and two and a half seconds from Publish 96. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Holy Fist',
  tolAbility(HOLY_FIST, { words: 'Kal Vas Grav', mana: 50, seconds: 2.5, target: 'harmful' }),
);
