import { spell } from '@uojs/server/scripting';
import { MANA_SHIELD } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Spellweaving's: a chance that half of any harm is taken from mana. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Mana Shield', tolAbility(MANA_SHIELD, { words: 'Faerkulggen', mana: 40 }));
