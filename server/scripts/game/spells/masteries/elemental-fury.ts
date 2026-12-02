import { spell } from '@uojs/server/scripting';
import { ELEMENTAL_FURY } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Throwing's: each blow fills its foe's pool of fury, which bursts. A toggle. A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Elemental Fury', tolAbility(ELEMENTAL_FURY, { mana: 20 }));
