import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The bard guildmaster: one joins the bards' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('bard guildmaster', guildmaster('bard'));
