import { creature } from '@uojs/server/scripting';
import { guildmaster } from '../_townsperson.ts';

/** The merchant guildmaster: one joins the merchants' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature('merchant guildmaster', guildmaster('merchant'));
