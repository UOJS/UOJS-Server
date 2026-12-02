import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { guildmaster } from '../_townsperson.ts';

/** The healer guildmaster: one joins the healers' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature(
  'healer guildmaster',
  guildmaster('healer', {
    outfit: {
      feet: 'sandals',
      then: (self) => {
        wear(self, 'robe', hue.yellow());
      },
    },
  }),
);
