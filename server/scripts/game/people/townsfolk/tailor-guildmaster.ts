import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The tailor guildmaster: one joins the tailors' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('tailor guildmaster', guildmaster('tailor'));
