import { client, item, system, type Being, type Thing } from '@uojs/server/scripting';
import { hasKeyFor } from './keys.ts';

/**
 * A door, used, opens or shuts. Every graphic a door can have is one.
 *
 * A house's door opens by the house's rules (game/housing/houses.ts): before
 * Age of Shadows to its keys or from inside, from it to whoever may come in.
 * Without that system, to its owner (and staff) alone. A door
 * left open shuts itself after a while, so that nobody's house, and no
 * town's gate, stands open for good: twenty seconds after it was last
 * opened, so that one shut by hand and opened again has its whole time.
 *
 * Which doors stand open is kept, so that one left open when the shard
 * stopped shuts itself twenty seconds after it starts again, as it would
 * have; and so does every door of a house found open then.
 *
 * A door may have a lock of its own (`keyValue`), locked or not with its key
 * (game/items/keys.ts): locked, it opens to whoever carries the key, and to
 * staff.
 *
 * The two halves of a double door (`link`, each the other's serial: a town's,
 * hung with the decoration, or one built into a house's design) swing
 * together.
 *
 * Offered to the rest of the game as "doors": `swing(door)`, which swings a
 * door as using it does, with its shutting again after a while.
 */
const SHUTS_AFTER_SECONDS = 20;

export interface Doors {
  /** Swings a door; one that is now open shuts itself after a while, unless it is swung again first. False if it is no door. */
  swing(door: Thing): boolean;
  /** The other half of a double door, where it has one that still stands. */
  partner(door: Thing): Thing | undefined;
}

const [first = 0x675, ...rest] = client.doors;

const door = item('door', {
  graphic: first,
  alsoGraphics: rest,
  everyOne: true,
  onUse(door, by) {
    const { engine } = by;
    const house = engine.houseOf(door);
    const rules = engine.service<{
      doorProblem(door: Thing, by: Being): string | number | undefined;
    }>('houses');
    if (house && rules) {
      const problem = rules.doorProblem(door, by);
      if (typeof problem === 'number') return by.tellCliloc(problem);
      if (problem !== undefined) return by.tell(problem);
    } else if (house && house.owner !== by.serial && !by.isStaff)
      return by.tell('This door is locked.');
    // A door locked, by a system (the Gauntlet's, while its room is fought) or with its own key: to staff, and to whoever carries its key.
    if (door.data['locked'] === true && !by.isStaff) {
      const value = Number(door.data['keyValue'] ?? 0);
      if (!value || !hasKeyFor(by, value)) return by.tellCliloc(502503); // That is locked.
      by.tellCliloc(501282); // You quickly unlock, open, and relock the door.
    }
    const doors = engine.service<Doors>('doors');
    const swing = (one: Thing): boolean =>
      doors ? doors.swing(one) : engine.swingDoor(one) !== undefined;
    // The other half of a double door swings with it: one built into a house's design (house-design.ts), or a town's.
    const linked = door.data['link'];
    const link =
      typeof linked !== 'number'
        ? undefined
        : house
          ? engine.fittingsOf(house.serial).find((one) => one.serial === linked)
          : doors?.partner(door);
    if (link && engine.doorIsOpen(link) === engine.doorIsOpen(door)) swing(link);
    swing(door);
  },
});

const doors = system(
  'doors',
  ({ engine, shard, store, provide, after }) => {
    /** How many times each door has been swung, by its serial: a door shuts itself only if it has not been swung since it was opened. */
    const swings = new Map<number, number>();
    const openKey = (serial: number): string => `open ${serial}`;

    /** Shuts a door after a while, unless it has been swung meanwhile. */
    function shutLater(door: Thing, swung: number): void {
      after(SHUTS_AFTER_SECONDS, () => {
        if (swings.get(door.serial) !== swung) return;
        swings.delete(door.serial);
        store.delete(openKey(door.serial));
        if (door.exists && engine.doorIsOpen(door)) engine.swingDoor(door);
      });
    }

    function swing(door: Thing): boolean {
      if (engine.swingDoor(door) === undefined) return false;
      const swung = (swings.get(door.serial) ?? 0) + 1;
      swings.set(door.serial, swung);
      if (!engine.doorIsOpen(door)) {
        store.delete(openKey(door.serial));
        return true;
      }
      store.set(openKey(door.serial), true);
      shutLater(door, swung);
      return true;
    }

    // Started again: every door left open, by what was kept and by the houses' own, shuts itself in its time.
    const open = new Map<number, Thing>();
    for (const key of store.keys()) {
      if (!key.startsWith('open ')) continue;
      const serial = Number(key.slice(5));
      const found = shard.thing(serial);
      const isOpen = found?.exists ? engine.doorIsOpen(found) : false;
      if (found && isOpen) open.set(serial, found);
      // Forgotten once it is gone or shut; kept while doors cannot yet be told of (no houses' rules yet).
      else if (isOpen === false) store.delete(key);
    }
    for (const house of engine.allHouses())
      for (const fitting of engine.fittingsOf(house.serial))
        if (engine.doorIsOpen(fitting)) open.set(fitting.serial, fitting);
    for (const [serial, found] of open) {
      const swung = (swings.get(serial) ?? 0) + 1;
      swings.set(serial, swung);
      store.set(openKey(serial), true);
      shutLater(found, swung);
    }

    function partner(door: Thing): Thing | undefined {
      const linked = door.data['link'];
      if (typeof linked !== 'number') return undefined;
      const other = shard.thing(linked);
      return other?.exists && client.doors.includes(other.graphic) ? other : undefined;
    }

    provide('doors', { swing, partner } satisfies Doors);
  },
  {
    about:
      'Doors shut themselves twenty seconds after they were opened, and those left open when the shard stopped shut themselves after it starts again.',
  },
);

export default [door, doors];
