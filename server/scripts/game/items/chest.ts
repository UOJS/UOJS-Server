import { item } from '@uojs/server/scripting';
import { CHESTS, type Locks } from './locks.ts';

/**
 * A chest: a box, a crate, a chest of wood or metal. Used, it opens, unless
 * it is locked; and if it is trapped, the trap goes off. Which it is, and
 * what a trap does, is the locks system's (game/items/locks.ts).
 */
const [first = 0x0e42, ...rest] = CHESTS;

export default item('chest', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(chest, by) {
    const locks = by.engine.service<Locks>('locks');
    if (locks) locks.open(chest, by);
    else by.lookIn(chest);
  },
  onLook(chest) {
    const locks = chest.engine.service<Locks>('locks');
    return locks?.isLocked(chest) ? `${chest.name} (locked)` : undefined;
  },
});
