import { creature } from '@uojs/server/scripting';
import { townsperson } from '../../people/_townsperson.ts';

/**
 * Vice vs Virtue's people, from High Seas (game/features/vice-vs-virtue/index.ts places them
 * and says what they do): the Silver Trader by each battle city's bank on
 * Felucca, who trades silver for rewards, in a hooded robe; and the Priests
 * of Vice and of Virtue, who come to a battle's city when its sigil is first
 * taken and take it in, each robed in their side's colour (the system dresses
 * them).
 */
const trader = creature(
  'silver trader',
  townsperson('the Silver Trader', 0, {
    since: 'hs',
    bodies: [400],
    wears: [
      [0x2684, 22, 1109], // a hooded robe
      [0x170f, 3, 0], // shoes
    ],
  }),
);

const priest = creature(
  'vvv priest',
  townsperson('the Priest of Virtue', 0, {
    since: 'hs',
    bodies: [400],
    wears: [[0x170f, 3, 0]],
  }),
);

export default [trader, priest];
