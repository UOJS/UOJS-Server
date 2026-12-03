import { item, type Being, type Thing } from '@uojs/server/scripting';
import type { Locks } from './locks.ts';

/**
 * A key, as a tinker makes it (an iron key blank, 20 to 70 Tinkering, of
 * three ingots) and as a chest made lockable comes with it (a copper key,
 * items/locks.ts). A key's `keyValue` is the lock it turns; a blank has none.
 *
 * Used, a key must be in its owner's pack (501661). One with a value asks
 * what to use it on (501662), within three paces: a chest whose key it is is
 * locked or unlocked (locks.ts); so is a door whose key it is (1048000,
 * 1048001): a door given a lock of its own (`keyValue` on it), and before
 * Age of Shadows a house's door, which is locked from the first and which
 * its key leaves unlocked for anyone to open (`unlocked`), as for a shop,
 * until it is locked again; from Age of Shadows a house's doors have no
 * locks. Itself, to be given a description, shown with its name (501665);
 * anything else will not do (501666, 501668). `useKeyOn` is that for any
 * key with a value: a house's key too (game/housing/houses-items.ts).
 *
 * A blank asks which key to copy (501663): another blank will not do
 * (501675); a key with a value is copied with Tinkering, from nothing to 75
 * (501676), its value, description and house carried over; failed, one time
 * in ten the blank is destroyed (501677, 501678). A house's or a ship's key
 * copied makes the blank a key of that house or ship, in the blank's own
 * look. Anything else is not a key (501688).
 */

const REACH = 3;
const KEY_KINDS = new Set(['key', 'house key', 'ship key']);

const locks = (by: Being): Locks | undefined => by.engine.service<Locks>('locks');

/** Where a thing is, for the reach of a key: its holder's spot, or its own on the ground. */
function placeOf(thing: Thing): { map: number; x: number; y: number } | undefined {
  const holder = thing.holder;
  if (holder) return { map: holder.map, x: holder.x, y: holder.y };
  const spot = thing.spot;
  for (let inside = thing.container; inside; inside = inside.container) {
    const at = inside.holder ?? inside.spot;
    if (at) return { map: inside.holder?.map ?? inside.map ?? 0, x: at.x, y: at.y };
  }
  return spot && thing.map !== undefined ? { map: thing.map, x: spot.x, y: spot.y } : undefined;
}

/** Whether someone carries a key of a value, on a key ring or not, however deep in their pack. */
export function hasKeyFor(by: Being, value: number): boolean {
  const look = (where: Thing | undefined, depth: number): boolean =>
    depth < 16 &&
    (where?.contents() ?? []).some(
      (thing) =>
        (KEY_KINDS.has(thing.kind ?? '') && Number(thing.data['keyValue'] ?? 0) === value) ||
        (thing.kind === 'key ring' &&
          ((thing.data['keys'] as number[] | undefined) ?? []).includes(value)) ||
        (thing.isContainer && look(thing, depth + 1)),
    );
  return look(by.pack, 0);
}

const carriedBy = (key: Thing, by: Being): boolean => {
  for (let at: Thing | undefined = key; at; at = at.container) if (at.holder?.is(by)) return true;
  return false;
};

/**
 * The lock a door has, if it has one: its own (`keyValue` on it, locked while
 * `locked`), or before Age of Shadows its house's, locked while not
 * `unlocked`. Nothing for a door with no lock, and for anything not a door.
 */
export function doorLock(
  door: Thing,
): { keyValue: number; locked: boolean; field: 'locked' | 'unlocked' } | undefined {
  const { engine } = door;
  if (engine.doorIsOpen(door) === undefined) return undefined;
  const own = Number(door.data['keyValue'] ?? 0);
  if (own) return { keyValue: own, locked: door.data['locked'] === true, field: 'locked' };
  if (engine.era.atLeast('aos')) return undefined;
  const house = engine.service<{ doorKey?(door: Thing): number | undefined }>('houses');
  const value = house?.doorKey?.(door);
  return value
    ? { keyValue: value, locked: door.data['unlocked'] !== true, field: 'unlocked' }
    : undefined;
}

/** Locks or unlocks a door with a key of a value: false, and nothing done, if it is not that door's key. */
function turnDoorKey(door: Thing, value: number, by: Being): boolean {
  const lock = doorLock(door);
  if (!lock || lock.keyValue !== value) return false;
  const nowLocked = !lock.locked;
  door.set(lock.field, (lock.field === 'locked' ? nowLocked : !nowLocked) || undefined);
  by.tellCliloc(nowLocked ? 1048000 : 1048001); // You lock it. / You unlock it.
  return true;
}

/** A key with a value used: what shall it be used on. For any kind of key, a house's too. */
export function useKeyOn(key: Thing, by: Being): void {
  useOn(key, by);
}

function useOn(key: Thing, by: Being): void {
  const value = Number(key.data['keyValue'] ?? 0);
  by.tellCliloc(501662); // What shall I use this key on?
  by.pickThen((picked) => {
    if (!key.exists || !carriedBy(key, by)) return by.tellCliloc(501661); // That key is unreachable.
    const target = picked?.thing;
    if (target && target.serial === key.serial) {
      by.tellCliloc(501665); // Enter a description for this key.
      return by.promptThen((text) => {
        if (text === undefined) return;
        if (!key.exists || !carriedBy(key, by)) return by.tellCliloc(501661); // That key is unreachable.
        key.set('description', text.trim() || undefined);
      });
    }
    const at = target ? placeOf(target) : undefined;
    // A door with a lock.
    if (target && doorLock(target)) {
      if (!at || at.map !== by.map || by.distanceTo(at) > REACH) return by.tellCliloc(500446); // That is too far away.
      if (!turnDoorKey(target, value, by)) by.tellCliloc(501668); // This key doesn't seem to unlock that.
      return;
    }
    const lock = locks(by);
    if (!target || !lock?.isChest(target) || lock.keyValueOf(target) === undefined)
      return by.tellCliloc(501666); // You can't unlock that!
    if (!at || at.map !== by.map || by.distanceTo(at) > REACH) return by.tellCliloc(500446); // That is too far away.
    if (!lock.turnKey(target, value, by)) by.tellCliloc(501668); // This key doesn't seem to unlock that.
  });
}

function copy(blank: Thing, by: Being): void {
  by.tellCliloc(501663); // This key is a key blank. Which key would you like to make a copy of?
  by.pickThen((picked) => {
    if (!blank.exists || !carriedBy(blank, by)) return by.tellCliloc(501661); // That key is unreachable.
    const source = picked?.thing;
    if (!source || !KEY_KINDS.has(source.kind ?? '') || source.serial === blank.serial)
      return by.tellCliloc(501688); // Not a key.
    const at = placeOf(source);
    if (!at || at.map !== by.map || by.distanceTo(at) > REACH) return by.tellCliloc(500446); // That is too far away.
    const value = Number(source.data['keyValue'] ?? 0);
    if (!value) return by.tellCliloc(501675); // This key is also blank.
    if (!by.checkSkill('Tinkering', Math.min(1, by.skill('Tinkering') / 75), source)) {
      by.tellCliloc(501677); // You fail to make a copy of the key.
      if (Math.random() <= 0.1) {
        by.tellCliloc(501678); // The key was destroyed in the attempt.
        blank.remove();
      }
      return;
    }
    // A house's or a ship's key is a kind of its own: the copy is one, in the blank's look and where the blank was.
    let made: Thing | undefined = blank;
    if (source.kind !== 'key') {
      const where = blank.container;
      made = where ? where.add(source.kind!, 1, { apart: true }) : by.give(source.kind!, 1);
      if (made) {
        by.engine.setGraphic(made, blank.graphic);
        blank.remove();
      }
    }
    if (!made) return by.tellCliloc(501677); // You fail to make a copy of the key.
    made.set('keyValue', value);
    for (const field of ['description', 'house'])
      made.set(field, source.data[field] as string | number | undefined);
    by.tellCliloc(501676); // You make a copy of the key.
  });
}

export default item('key', {
  name: 'a key',
  graphic: 0x1010,
  onUse(key, by) {
    if (!carriedBy(key, by)) return by.tellCliloc(501661); // That key is unreachable.
    if (Number(key.data['keyValue'] ?? 0)) useOn(key, by);
    else copy(key, by);
  },
  // Its description, or that it is a blank, after its name.
  onLook(key) {
    if (!Number(key.data['keyValue'] ?? 0)) return 'a key (blank)';
    const description = key.data['description'];
    return typeof description === 'string' && description ? `a key (${description})` : undefined;
  },
});
