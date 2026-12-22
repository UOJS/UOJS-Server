import { system, type Being, type Spot, type Thing } from '@uojs/server/scripting';
import { Sheet, previews } from '../_ui/index.ts';
import { statuetteOf } from './statuettes-items.ts';
import type { Houses } from '../housing/houses.ts';

/**
 * What a monster statuette does:
 *
 * - Used by the owner of the house it is in (lying there, or carried there),
 *   it asks whether to turn it on or off (1011034 / 1011035), and turns it;
 *   turned on while not locked down, its owner is reminded that it works only
 *   so (502693). Anyone else is told they must be the owner (502691).
 * - Turned on and locked down, it cries out in its beast's voice, one of its
 *   sounds at random, whenever someone comes within two paces of it who was
 *   not within two before: a player, a creature, anyone but staff hidden from
 *   sight. The Community Collections' statuettes and books of quotes say one
 *   of their lines over themselves as they do.
 * - Its tooltip says whether it is turned on.
 *
 * Which statuettes there are is game/items/statuettes-items.ts. Offered as
 * "statuettes".
 */

const RANGE = 2;
/** How far off someone is watched, to know where they were when they come near one. */
const WATCH = 18;

export interface Statuettes {
  use(statuette: Thing, by: Being): void;
}

/**
 * The window that turns something of a house on or off, as the game sends
 * it: "Activate this item" (1011034) or "Deactivate this item" (1011035),
 * OKAY standing for true and CANCEL for false. A statuette's, and Samurai
 * Empire's wind chimes' (se-decoration.ts).
 */
export function switchSheet(on: boolean): Sheet<boolean> {
  return new Sheet<boolean>({ width: 300, height: 150, frame: 0xa28, at: [150, 200] })
    .cliloc(45, 20, 300, 35, on ? 1011035 : 1011034) // [De]Activate this item
    .button(40, 53, true, [0xfa5, 0xfa7])
    .cliloc(80, 55, 65, 35, 1011036) // OKAY
    .button(150, 53, false, [0xfa5, 0xfa7])
    .cliloc(190, 55, 100, 35, 1011012); // CANCEL
}

previews(
  'activate this item',
  { 'turned off': () => switchSheet(false), 'turned on': () => switchSheet(true) },
  {
    description:
      "A monster statuette's or wind chimes' switch, used by the owner of the house they are in.",
    file: import.meta.url,
  },
);

export default system(
  'statuettes',
  ({ engine, shard, store, provide, use, onArrive }) => {
    /** Where a thing is in the world: where it lies, or where whoever carries it stands. */
    const worldSpot = (thing: Thing): Required<Spot> | undefined => {
      if (thing.spot && thing.map !== undefined)
        return { map: thing.map, x: thing.spot.x, y: thing.spot.y, z: thing.spot.z ?? 0 };
      const holder = thing.holder;
      return holder ? { map: holder.map, x: holder.x, y: holder.y, z: holder.z } : undefined;
    };
    const lockedDown = (thing: Thing): boolean =>
      thing.data['lockedDown'] !== undefined && thing.spot !== undefined;

    /** The serials of those turned on, which may be heard. */
    const turnedOn = (): number[] => store.get<number[]>('on') ?? [];
    const setOn = (thing: Thing, on: boolean): void => {
      thing.set('turnedOn', on ? true : undefined);
      const rest = turnedOn().filter(
        (serial) => serial !== thing.serial && shard.thing(serial)?.exists,
      );
      store.set('on', on ? [...rest, thing.serial] : rest);
    };

    function useStatuette(statuette: Thing, by: Being): void {
      if (!statuetteOf(statuette)) return;
      const at = worldSpot(statuette);
      const house = at ? engine.houseAt(at) : undefined;
      if (!house || !(use<Houses>('houses')?.owns(by, house.serial) ?? false))
        return by.tellCliloc(502691); // You must be the owner to use this.
      const on = statuette.data['turnedOn'] === true;
      switchSheet(on).showThen(by, (answer) => {
        if (answer?.pressed !== true) return by.tellCliloc(502694); // Cancelled action.
        if (!statuette.exists) return;
        const now = statuette.data['turnedOn'] !== true;
        setOn(statuette, now);
        if (now && !lockedDown(statuette)) by.tellCliloc(502693); // Remember, this only works when locked down.
      });
    }

    /** Where each one near a statuette that is turned on last stood, by serial. */
    const lastAt = new Map<number, Required<Spot>>();
    const within = (
      a: { x: number; y: number },
      b: { x: number; y: number },
      range: number,
    ): boolean => Math.abs(a.x - b.x) <= range && Math.abs(a.y - b.y) <= range;

    onArrive((who) => {
      const now = { map: who.map, x: who.x, y: who.y, z: who.z };
      const before = lastAt.get(who.serial);
      const near = turnedOn()
        .map((serial) => shard.thing(serial))
        .filter(
          (thing): thing is Thing =>
            thing !== undefined &&
            thing.exists &&
            thing.map === now.map &&
            thing.spot !== undefined &&
            within(thing.spot, now, WATCH),
        );
      if (near.length === 0) {
        lastAt.delete(who.serial);
        return;
      }
      lastAt.set(who.serial, now);
      if (who.hidden && who.isStaff) return;
      for (const statuette of near) {
        const spot = statuette.spot!;
        if (statuette.data['turnedOn'] !== true || !lockedDown(statuette)) continue;
        if (
          !within(spot, now, RANGE) ||
          (before &&
            before.map === now.map &&
            // A step's: one who left by magic and came back on foot comes by anew.
            within(before, now, 1) &&
            within(spot, before, RANGE))
        )
          continue;
        const type = statuetteOf(statuette);
        // One that speaks says one of its lines over itself first.
        const says = type?.says ?? [];
        const line = says[Math.floor(Math.random() * says.length)];
        if (line !== undefined) statuette.sayCliloc(line, undefined, 0x3b2);
        const sounds = type?.sounds ?? [];
        const sound = sounds[Math.floor(Math.random() * sounds.length)];
        if (sound !== undefined)
          engine.soundAt({ map: now.map, x: spot.x, y: spot.y, z: spot.z ?? 0 }, sound);
      }
    });

    provide('statuettes', { use: useStatuette } satisfies Statuettes);
  },
  'Monster statuettes: turned on by the owner of the house they are in, and, locked down, crying out as someone passes.',
);
