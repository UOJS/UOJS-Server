import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The fisher guildmaster: one joins the fishers' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('fisher guildmaster', guildmaster('fisher'));
