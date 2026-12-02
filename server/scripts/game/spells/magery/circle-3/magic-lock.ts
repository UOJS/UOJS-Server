import { spell } from '@uojs/server/scripting';
import { locks, notAChest } from '../_chests.ts';

/** Locks a chest by magic: it will not open, and nothing comes out of it, until a spell of Unlock. Not a chest whose lock has no strength (a Khaldun puzzle chest). A spell of the third circle. */
export default spell('Magic Lock', {
  book: 19,
  circle: 3,
  words: 'An Por',
  reagents: ['bloodmoss', 'garlic', 'sulfurous ash'],
  gesture: 215,
  target: 'item',
  canTarget: (caster, { thing }) =>
    notAChest(caster, thing, 'You cannot lock that.') ??
    (thing && locks(caster)?.isLocked(thing)
      ? 'That is locked already.'
      : thing && locks(caster)?.lockStrength(thing) === 0
        ? 'Target must be an unlocked chest.'
        : undefined),
  cast(caster, { thing }, magic) {
    if (!thing) return;
    locks(caster)?.lock(thing);
    magic.sparkleAt(thing.spot ?? caster, 0x376a, 0x1ff);
    caster.tell('The chest is locked.');
  },
});
