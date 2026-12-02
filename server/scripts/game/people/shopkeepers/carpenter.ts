import { creature } from '@uojs/server/scripting';
import { wear } from '../_people.ts';
import { townsperson, ware } from '../_townsperson.ts';
import { TOKUNO_WARES } from './_tokuno-wares.ts';

/**
 * Sells a carpenter's tools, nails, axles and boards, instruments, staves
 * and the wooden shield, and a woodsman's hatchet; buys them back, and logs
 * and clubs.
 *
 * The game's list and prices; the hatchet is this server's own. It buys
 * back, as the game's carpenter does, the crates, the wooden chest, the
 * tables, stools, chairs, the bench and the thrones carpenters make, each by
 * its graphics (every way it faces): the only kind those graphics have is
 * the chest (items/chest.ts), which every chest and crate is. A thing of a
 * kind of its own with the same look is not bought. The third number
 * is what the shopkeeper pays for one, where it buys them at all; the fourth
 * is how many it stocks (twenty if not said).
 */

/** What the carpenter pays for a piece of furniture, and its graphics. */
const FURNITURE: readonly (readonly [price: number, graphics: readonly number[]])[] = [
  [5, [0x09a9, 0x0e7e]], // small crate
  [6, [0x0e3f, 0x0e3e]], // medium crate
  [7, [0x0e3d, 0x0e3c]], // large crate
  [15, [0x0e43, 0x0e42]], // wooden chest
  [10, [0x0b90, 0x0b7d]], // large table
  [7, [0x0b35, 0x0b34]], // nightstand
  [10, [0x0b8f, 0x0b7c]], // yew wood table
  [24, [0x0b33, 0x0b32]], // throne
  [6, [0x0b2e, 0x0b2f, 0x0b31, 0x0b30]], // wooden throne
  [6, [0x0a2a]], // stool
  [6, [0x0b5e]], // foot stool
  [12, [0x0b4f, 0x0b4e, 0x0b50, 0x0b51]], // fancy wooden chair
  [10, [0x0b53, 0x0b52, 0x0b54, 0x0b55]], // wooden chair (cushioned)
  [8, [0x0b57, 0x0b56, 0x0b59, 0x0b58]], // wooden chair
  [6, [0x0b5b, 0x0b5a, 0x0b5c, 0x0b5d]], // bamboo chair
  [6, [0x0b2d, 0x0b2c]], // wooden bench
];
export default creature(
  'carpenter',
  townsperson('the carpenter', 0, {
    outfit: {
      then: (self) => {
        wear(self, 'halfApron');
      },
    },
    sells: [
      ware('nails', 3, 1),
      ware('axle', 2, 1),
      ware('board', 3, 2, 100),
      ware('draw knife', 10, 6),
      ware('froe', 10, 6),
      ware('scorp', 10, 6),
      ware('inshave', 10, 6),
      ware('dovetail saw', 12, 7),
      ware('saw', 15, 9),
      ware('hammer', 17, 14),
      ware('moulding plane', 11, 6),
      ware('smoothing plane', 10, 6),
      ware('jointing plane', 11, 6),
      ware('hatchet', 25, 12),
      ware('drums', 21, 10),
      ware('tambourine', 21, 10),
      ware('lap harp', 21, 10),
      ware('lute', 21, 10),
      ware('black staff', 22, 11),
      ware('gnarled staff', 16, 8),
      ware('quarter staff', 19, 9),
      ware('shepherds crook', 20, 10),
      ware('wooden shield', 30, 15),
      // From High Seas, Armor Refinement's raw material (Publish 81: 50 gold, at least 500 in stock).
      ware('solvent flask', 50, undefined, 500, 'hs'),
      // On Tokuno, from Samurai Empire on.
      ...TOKUNO_WARES.carpenter,
    ],
    alsoBuys: { log: 1, club: 13, 'wooden box': 7 },
    alsoBuysGraphics: FURNITURE.flatMap(([price, graphics]) =>
      graphics.map((graphic) => ({ graphic, price })),
    ),
  }),
);
