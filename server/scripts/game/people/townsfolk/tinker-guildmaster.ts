import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The tinker guildmaster: one joins the tinkers' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('tinker guildmaster', guildmaster('tinker'));
