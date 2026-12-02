import { creature } from '@uojs/server/scripting';
import { hue, wear } from '../_people.ts';
import { guildmaster } from '../_townsperson.ts';

/** The mage guildmaster: one joins the mages' guild with them ("join", and five hundred gold; see game/people/npc-guilds.ts). */
export default creature(
  'mage guildmaster',
  guildmaster('mage', {
    outfit: {
      feet: ['shoes', 'sandals'],
      then: (self) => {
        wear(self, 'robe', hue.blue());
        wear(self, 'gnarledStaff');
      },
    },
  }),
);
