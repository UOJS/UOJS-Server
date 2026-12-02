import { system } from '@uojs/server/scripting';

/**
 * A place of learning: a round patch of ground where skills come twice as
 * easily, and whose traders will not deal with ghosts.
 *
 * It shows three things a system can do beyond being told what happened:
 * mark out ground that is not a rectangle, change a number the server works
 * out, and lay down a rule on trade.
 *
 * The circle is [x, y, radius] in tiles; this one is north of Britain's
 * bank. Move it to wherever suits your shard.
 */
export default system(
  'academy',
  ({ region, adjust, forbid }) => {
    region('the academy', [{ circle: [1430, 1650, 8] }], {
      onEnter: (who) => who.tell('Your mind feels keener here.'),
      onLeave: (who) => who.tell('The keenness fades.'),
    });

    // Handed the chance as the server reckoned it; hands back what it should be.
    adjust('skillGain', (who, _skill, chance) =>
      who.in('the academy') ? Math.min(1, chance * 2) : chance,
    );

    // Asked before a vendor shows their wares. Words forbid it, and the vendor says them.
    forbid(
      'buy',
      (buyer, vendor) => vendor.in('the academy') && buyer.dead && 'I do not trade with spirits.',
    );
  },
  'An example: a place where skills are learnt twice as fast.',
);
