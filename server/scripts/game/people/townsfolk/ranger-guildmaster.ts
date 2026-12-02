import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The ranger guildmaster: one joins the rangers' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('ranger guildmaster', guildmaster('ranger'));
