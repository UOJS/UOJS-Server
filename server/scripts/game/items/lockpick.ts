import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Locks } from './locks.ts';

/**
 * A lockpick. Used, it asks what
 * to pick; aimed at a locked chest within a step, the lock is tried a moment
 * later with Lockpicking.
 *
 * A lock has a strength: it takes ten points more than that
 * to try at all (502072), and the skill is checked from the strength to fifty
 * above it. A lock of no strength cannot be picked (502073), nor one laid by
 * magic. Each failure has one chance in four of breaking the pick, and the
 * chest may take a hook of its own (`onPickFailed`, which a treasure chest
 * uses to break something inside).
 */
function usePick(pick: Thing, by: Being): void {
  const locks = by.engine.service<Locks>('locks');
  if (!locks) return;
  by.tellCliloc(502068); // What do you want to pick?
  by.pickThen(
    (picked) => {
      const chest = picked?.thing;
      if (!chest || !pick.exists) return;
      if (!locks.isChest(chest) || !locks.isLocked(chest)) return by.tellCliloc(502069); // This does not appear to be locked
      if (!within(by, chest)) return by.tellCliloc(500446); // That is too far away.
      by.sound(0x241);
      by.engine.later(0.2, () => locks.pick(chest, by, pick));
    },
    undefined,
    { ground: false },
  );
}

/**
 * A skeleton key, from Stygian Abyss on (Publish 67, August 2010: "a
 * lockpicking skill bonus for the next attempt", with limited charges), found
 * in treasure chests: a lockpick that adds ten to Lockpicking for each try,
 * with ten uses, one spent on each lock it opens; it never breaks.
 */
export const SKELETON_KEY = { bonus: 10, uses: 10 } as const;

export default [
  item('lockpick', {
    graphic: 0x14fc,
    alsoGraphics: [0x14fb, 0x14fd, 0x14fe],
    everyOne: true,
    onUse: usePick,
  }),
  item('skeleton key', {
    graphic: 0x410a,
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', 1095522); // skeleton key
      thing.set('pickBonus', SKELETON_KEY.bonus);
      thing.set('uses', SKELETON_KEY.uses);
    },
    onUse: usePick,
    tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
  // The master skeleton key, from High Seas on a find of the hardest treasure chests, and from Endless Journey (Publish 105) an Assassin's Supply find: a hundred more for each try, ten uses.
  item('master skeleton key', {
    graphic: 0x410a,
    since: 'hs',
    onCreate(thing) {
      thing.set('cliloc', 1095523); // master skeleton key
      thing.set('pickBonus', MASTER_SKELETON_KEY.bonus);
      thing.set('uses', MASTER_SKELETON_KEY.uses);
    },
    onUse: usePick,
    tooltip: (thing) => [{ cliloc: 1060584, args: String(Number(thing.data['uses'] ?? 0)) }], // uses remaining: ~1_val~
  }),
];

/** The master skeleton key: a skeleton key of a hundred points. */
export const MASTER_SKELETON_KEY = { bonus: 100, uses: 10 } as const;

/** Within a step of a chest: on the ground beside them (or in something that is), or in their pack. */
function within(by: Being, chest: Thing): boolean {
  if (chest.holder) return chest.holder.is(by);
  let outer = chest;
  while (outer.container) outer = outer.container;
  return outer.spot !== undefined && outer.map === by.map && by.distanceTo(outer.spot) <= 1;
}
