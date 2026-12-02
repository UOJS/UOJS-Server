import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * A fishmonger, from High Seas: double-clicked by one with a ship near, it
 * offers or takes in the guild's orders (game/skills/professional-fishing.ts,
 * which places one at each port's docks). Dressed for the docks: short
 * pants, a shirt and sandals.
 */
export default creature(
  'fishmonger',
  townsperson('the fish monger', 0, {
    since: 'hs',
    bodies: [400],
    skills: { Fishing: 100 },
    wears: [
      [0x152e, 4, 0], // short pants
      [0x1517, 5, 0], // a shirt
      [0x170d, 3, 0], // sandals
    ],
  }),
);
