import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The warrior guildmaster: one joins the warriors' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('warrior guildmaster', guildmaster('warrior'));
