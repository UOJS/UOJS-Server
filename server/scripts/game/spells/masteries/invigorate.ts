import { spell } from '@uojs/server/scripting';
import { INVIGORATE } from '../../skills/_masteries.ts';
import { ability } from './_mastery.ts';

/** The bard's party has more hit points, strength, dexterity and intelligence, and is healed every four seconds. Provocation's. A bard mastery's ability, from Stygian Abyss on. */
export default spell('Invigorate', ability(INVIGORATE, 'An Zu', 22, false));
