import { creature } from '@uojs/server/scripting';
import { oneOf, wear } from '../_people.ts';
import { guildmaster } from '../_townsperson.ts';

/** The thief guildmaster: one joins the thiefs' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature(
  'thief guildmaster',
  guildmaster('thief', {
    outfit: {
      then: (self) => {
        wear(self, oneOf(['kryss', 'dagger'] as const));
      },
    },
  }),
);
