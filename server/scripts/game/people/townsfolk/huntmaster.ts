import { creature } from '@uojs/server/scripting';
import { townsperson } from '../_townsperson.ts';

/**
 * The Huntmaster of the Skara Brae Ranger's Guild, from High Seas'
 * Publish 88: who sells hunting permits, takes in the kills documented on
 * them for the month's contest and gives its rewards
 * (game/features/huntmaster/index.ts, which places one in the guild on Felucca and
 * Trammel). Dressed for the woods: a shirt, long pants and boots.
 */
export default creature(
  'huntmaster',
  townsperson('the huntmaster', 0, {
    since: 'hs',
    wears: [
      [0x1517, 5, 0x59c], // a shirt
      [0x1539, 4, 0x1bb], // long pants
      [0x170b, 3, 0], // boots
    ],
  }),
);
