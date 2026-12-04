import { item, system, type Being, type ItemKind, type Thing } from '@uojs/server/scripting';
import type { Doors } from '../items/door.ts';

/**
 * The house-only doors a mason or a tinker makes, from Time of Legends
 * (Publish 90, 8 October 2015: "Walls, steps, and doors can only be placed
 * within a house and have the 'House Only' item property"; "'House Only'
 * doors can only be placed in non-customizable housing"; its later patch:
 * "Additional opening directions of stone and metal doors have been added
 * to Masonry and Tinkering"). The recipes are the content's (Masonry's four
 * stone doors, of ten granite at 60 to 110; Tinkering's eight metal doors,
 * of fifty iron ingots at 85 to 135), each a door by the way it opens: S or
 * E, in or out, and the metal ones left or right. What is made takes the
 * colour of the granite or the metal it is made of (crafting.ts).
 *
 * - Each says "House Only" (1153494), and goes with its house when the house
 *   falls (house-collapse.ts).
 * - Set down, it stays only in a house its owner or a co-owner sets it in,
 *   before Endless Journey a house not of its owner's design; anywhere else
 *   it goes back to the pack (and is gone if the pack will not take it). It
 *   goes into no container that may itself be carried, nor a pack animal's
 *   pack.
 * - Locked down in a house, it is a door of the house's: it opens to those
 *   the house lets in ("You are not allowed to access this", 1061637, to the
 *   rest; a friend's use refreshes the house), and shuts itself after a
 *   while as any door does (game/items/door.ts).
 * - From Endless Journey (Publish 107, 3 December 2019: "Crafted doors can
 *   now be used in any house and will not open/close outside of the home")
 *   it may be set in a house of its owner's design too, and it opens only
 *   locked down in a house. Before, one set down and not locked down opens
 *   as it stands, to anyone outside a house and by the house's rules within
 *   one.
 *
 * The walls, steps and floors of Publish 90 are not here.
 */

/** Each door: its recipe's name, the client's name for it, its look shut, and whether it is the stone's. */
const DOORS: readonly (readonly [label: string, cliloc: number, shut: number])[] = [
  // Stone: the stone door's family (0x324), by the way it opens.
  ['stone door s in', 1156078, 0x324 + 2 * 3], // east, clockwise
  ['stone door s out', 1156348, 0x324 + 2 * 0], // west, clockwise
  ['stone door e in', 1156349, 0x324 + 2 * 7], // north, clockwise
  ['stone door e out', 1156079, 0x324 + 2 * 4], // south, clockwise
  // Metal: the metal door's family (0x675).
  ['left metal door s in', 1156080, 0x675 + 2 * 2], // west, counter-clockwise
  ['right metal door s in', 1156081, 0x675 + 2 * 3], // east, clockwise
  ['left metal door e in', 1156352, 0x675 + 2 * 6], // south, counter-clockwise
  ['right metal door e in', 1156353, 0x675 + 2 * 7], // north, clockwise
  ['left metal door s out', 1156350, 0x675 + 2 * 0], // west, clockwise
  ['right metal door s out', 1156351, 0x675 + 2 * 1], // east, counter-clockwise
  ['left metal door e out', 1156082, 0x675 + 2 * 4], // south, clockwise
  ['right metal door e out', 1156083, 0x675 + 2 * 5], // north, counter-clockwise
];
export const CRAFTED_DOORS: readonly string[] = DOORS.map(([label]) => label);
const IS_CRAFTED_DOOR = new Set(CRAFTED_DOORS);
export const isCraftedDoor = (thing: Thing): boolean =>
  thing.kind !== undefined && IS_CRAFTED_DOOR.has(thing.kind);

export interface CraftedDoors {
  use(door: Thing, by: Being): void;
  /** A door set down: whether it may stay where it is (and, if not, it has gone back). */
  placed(door: Thing, by: Being): boolean;
}

const service = (thing: Thing): CraftedDoors | undefined =>
  thing.engine.service<CraftedDoors>('crafted-doors');

const kinds: ItemKind[] = DOORS.map(([label, cliloc, shut]) =>
  item(label, {
    graphic: shut,
    alsoGraphics: [shut + 1],
    since: 'tol',
    onCreate(door) {
      door.set('cliloc', cliloc);
      door.set('houseOnly', true);
    },
    onUse: (door, by) => service(door)?.use(door, by),
    onDrop: (door, by) => void service(door)?.placed(door, by),
    tooltip: () => [{ cliloc: 1153494 }], // House Only
  }),
);

const craftedDoors = system(
  'crafted-doors',
  ({ engine, provide, use, forbid }) => {
    const ej = (): boolean => engine.era.atLeast('ej');
    const houseUnder = (door: Thing) =>
      door.spot && door.map !== undefined && !door.holder && !door.container
        ? engine.houseAt({ map: door.map, ...door.spot })
        : undefined;
    const coOwns = (by: Being, house: number): boolean =>
      use<{ coOwns(by: Being, house: number): boolean }>('houses')?.coOwns(by, house) === true;
    const designed = (house: number): boolean =>
      use<{ isDesigned(house: number): boolean }>('house-design')?.isDesigned(house) === true;

    /** Whether a door may stand where it was set down, by whom. */
    function mayStand(door: Thing, by: Being): boolean {
      const house = houseUnder(door);
      if (!house) return false;
      if (!coOwns(by, house.serial)) return false;
      // Before Publish 107, "only ... in non-customizable housing".
      return ej() || !designed(house.serial);
    }

    function placed(door: Thing, by: Being): boolean {
      if (by.isStaff || mayStand(door, by)) {
        engine.announce('crafted-door.placed', {
          ...engine.describe(by),
          door: door.serial,
          kind: door.kind,
          house: houseUnder(door)?.serial,
        });
        return true;
      }
      if (!by.pack || !door.putIn(by.pack)) door.remove();
      return false;
    }

    function useDoor(door: Thing, by: Being): void {
      if (door.holder || door.container || !door.spot) return;
      const house = houseUnder(door);
      const locked = door.data['lockedDown'] !== undefined && house !== undefined;
      // From Publish 107 it opens only locked down in a house.
      if (ej() && !locked) return;
      if (house) {
        const rules = engine.service<{
          doorProblem(door: Thing, by: Being): string | number | undefined;
          hasAccess(by: Being, house: number): boolean;
        }>('houses');
        const problem = locked
          ? rules?.doorProblem(door, by)
          : by.isStaff || rules?.hasAccess(by, house.serial) !== false
            ? undefined
            : 1061637;
        if (typeof problem === 'number') return by.tellCliloc(problem); // You are not allowed to access this.
        if (problem !== undefined) return by.tell(problem);
      }
      const doors = engine.service<Doors>('doors');
      if (doors) doors.swing(door);
      else engine.swingDoor(door);
    }

    // Into no container that may itself be carried, nor onto a creature's pack.
    forbid('put', (_by, { thing, into }) => {
      if (!isCraftedDoor(thing) || !('graphic' in into)) return undefined;
      const box = into.isContainer ? into : into.container;
      if (!box) return undefined;
      // A player's own pack or bank box, or a container fixed in place, takes it.
      const own = box.holder?.isPlayer === true && box.container === undefined;
      return own || !box.movable ? undefined : ' ';
    });

    provide('crafted-doors', { use: useDoor, placed } satisfies CraftedDoors);
  },
  {
    since: 'tol',
    about:
      "Time of Legends' house-only stone and metal doors, made by masons and tinkers: set only in a house its owner or a co-owner sets them in (before Endless Journey not one of its owner's design), and doors of the house once locked down there.",
  },
);

export default [...kinds, craftedDoors];
