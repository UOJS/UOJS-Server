import { spell } from '@uojs/server/scripting';
import { WARCRY } from '../../skills/_masteries.ts';
import { tolAbility } from './_mastery.ts';

/** Bushido's: less harm from those near, for ten seconds; twenty minutes between (Publish 92). A skill mastery's ability, from Time of Legends on (game/skills/mastery-abilities.ts). */
export default spell('Warcry', tolAbility(WARCRY, { mana: 40 }));
