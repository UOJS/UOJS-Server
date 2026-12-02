import { spell } from '@uojs/server/scripting';
import { locks, notAChest } from '../_chests.ts';

/**
 * Takes the trap a Magic Trap laid off a chest: on any other trap (a
 * tinker's, a dungeon's or a treasure chest's) the spell fizzles, with
 * nothing spent. From Endless Journey not an Endless Journey
 * treasure chest's, which only the Remove Trap skill takes apart
 * (game/features/treasure-maps/forgotten-treasures.ts). A spell of the second circle.
 */
export default spell('Remove Trap', {
  book: 14,
  circle: 2,
  words: 'An Jux',
  reagents: ['bloodmoss', 'sulfurous ash'],
  gesture: 212,
  target: 'item',
  canTarget(caster, { thing }, magic) {
    const unfit =
      notAChest(caster, thing, "That doesn't appear to be trapped.") ??
      (thing && locks(caster)?.isTrapped(thing) ? undefined : "That doesn't appear to be trapped.");
    if (unfit || !thing || locks(caster)?.isMagicTrap(thing)) return unfit;
    // A trap that no spell laid: the puff and pop of a spell come to nothing.
    magic.glow(caster, 0x3735, 6, 30, 0x5c);
    return 'The spell fizzles.';
  },
  cast(caster, { thing }, magic) {
    if (!thing) return;
    if (locks(caster)?.refused(thing, caster, 'untrap')) return;
    locks(caster)?.disarm(thing);
    magic.sparkleAt(thing.spot ?? caster, 0x376a, 0x1f0);
  },
});
