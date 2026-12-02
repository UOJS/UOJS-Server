import { spell } from '@uojs/server/scripting';
import { CONDUIT } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Necromancy's: a field where a targeted Necromancy spell reaches everyone in it. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell(
  'Conduit',
  tolAbility(CONDUIT, { words: 'Uus Corp Grav', mana: 40, target: 'spot' }),
);
