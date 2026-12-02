import { spell } from '@uojs/server/scripting';
import { locks, notAChest } from '../_chests.ts';

/**
 * Lays a trap on a chest, which goes off in the face of whoever next opens
 * it: a single point of harm before Age of Shadows, ten to fifty from it on.
 * It is marked as the spell's own (game/items/locks.ts), the only kind of
 * trap the Remove Trap spell lifts. A spell of the second circle.
 */
export default spell('Magic Trap', {
  book: 13,
  circle: 2,
  words: 'In Jux',
  reagents: ['garlic', "spiders' silk", 'sulfurous ash'],
  gesture: 212,
  target: 'item',
  canTarget: (caster, { thing }) =>
    notAChest(caster, thing, "You can't trap that.") ??
    (thing && locks(caster)?.isTrapped(thing) ? 'That is trapped already.' : undefined),
  cast(caster, { thing }, magic) {
    if (!thing) return;
    // From Age of Shadows on ten to fifty, enough to kill the careless and not the wary; before it, a sting of one.
    locks(caster)?.trap(
      thing,
      caster.engine.era.atLeast('aos') ? 10 + Math.floor(Math.random() * 41) : 1,
      undefined,
      true,
    );
    const at = thing.spot ?? caster;
    magic.sparkleAt(at, 0x376a, 0x1ef);
  },
});
