import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The miner guildmaster: one joins the miners' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('miner guildmaster', guildmaster('miner'));
