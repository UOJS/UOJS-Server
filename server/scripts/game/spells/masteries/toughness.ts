import { spell } from '@uojs/server/scripting';
import { TOUGHNESS } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Mace Fighting's: more hit points while it is kept up. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Toughness', tolAbility(TOUGHNESS, { mana: 20 }));
