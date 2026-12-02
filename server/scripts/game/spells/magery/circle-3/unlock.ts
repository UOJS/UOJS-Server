import { spell } from '@uojs/server/scripting';
import { locks, notAChest } from '../_chests.ts';

/**
 * Opens a lock. One laid by magic gives way to any caster; one that takes a
 * key gives way if the caster's Magery is a match for it (four fifths of
 * their Magery, less four, against the lock's strength, or a dungeon's
 * treasure chest's against the Lockpicking it asks). A lock of no
 * strength (a Khaldun puzzle chest's) it cannot open.
 *
 * A treasure chest of a map's (game/features/treasure-maps/index.ts) it opens only to the
 * second level ("My spell does not seem to have an effect on that lock.");
 * from Endless Journey a Stash, a Supply or a Cache, with 50, 80 and 100
 * Magery and nothing else asked, and never while the chest's guardians live
 * (game/features/treasure-maps/forgotten-treasures.ts).
 * A spell of the third circle.
 */
export default spell('Unlock', {
  book: 23,
  circle: 3,
  words: 'Ex Por',
  reagents: ['bloodmoss', 'sulfurous ash'],
  gesture: 215,
  target: 'item',
  canTarget: (caster, { thing }) =>
    notAChest(caster, thing, 'This does not appear to be locked.') ??
    (thing && locks(caster)?.isLocked(thing) ? undefined : 'That did not need to be unlocked.'),
  cast(caster, { thing }, magic) {
    const chests = locks(caster);
    if (!thing || !chests) return;
    magic.sparkleAt(thing.spot ?? caster, 0x376a, 0x1ff);
    const strength = chests.lockStrength(thing);
    if (strength === 0) return caster.tellCliloc(501666); // You can't unlock that!
    if (chests.refused(thing, caster, 'unlock')) return;
    // An Endless Journey treasure chest asks only its level's Magery, which it has been asked.
    const byLevel = thing.kind === 'treasure chest' && thing.data['ej'] === true;
    // A dungeon's treasure chest asks what its lock asks of a picker (game/world/_treasure-chests.ts).
    const asked =
      typeof thing.data['lockRequired'] === 'number' ? thing.data['lockRequired'] : strength;
    if (!byLevel && asked !== undefined && magic.magery * 0.8 - 4 < asked)
      return caster.tell('My spell does not seem to have an effect on that lock.');
    chests.unlock(thing);
    caster.tell('The lock gives way.');
  },
});
