import { item, system, type Being, type EraKey, type Thing } from '@uojs/server/scripting';
import type { Locks } from '../items/locks.ts';
import {
  fillTreasure,
  isTreasureKind,
  lockTreasure,
  TREASURE_LEVELS,
  type TreasureKind,
} from './_treasure-chests.ts';

/**
 * The treasure chests of the dungeons, in every era: crates, chests, and at
 * the second level kegs and barrels, of four levels, where the spawn files
 * have them (about five hundred points, in the dungeons of Felucca, Trammel
 * and Ilshenar, and a few in the wilds), raised with the world's spawns
 * (game/creatures/world-spawns.ts) and each in the eras its point is of.
 *
 * Each is locked and trapped by magic, and filled by its level
 * (game/world/_treasure-chests.ts). Its lock is picked with a lockpick
 * (Lockpicking from the level's own: 52, 72, 84 or 92, at which it always
 * gives way) or opened by Unlock (four fifths of the caster's Magery, less
 * four, as much); its trap is taken off with Remove Trap (checked from its
 * harm to ten above it) or the Remove Trap spell, or goes off in the face of
 * whoever opens it, within a pace. It cannot be lifted.
 *
 * Once it is unlocked it is "a treasure chest", and two to six minutes later
 * it is gone, with whatever is left in it; its point makes another as it
 * waits (five to ten minutes in the spawn files). A point keeps as many of
 * each level as it says, each at a spot of its own within its range. When
 * the chests go is kept by the world's clock, so a restart changes nothing.
 *
 * Deliberately left out: a chest gone a second or two after it is opened a
 * second time, which would take it from under its looter; here it keeps its
 * two to six minutes.
 *
 * Offered as "treasure-chests"; its points are seen by staff as spawners
 * (`spawners()`, as `itemSpawners` on the world's read), and one is taken
 * away with its chests by `removeSpawn(id)`.
 */

/** One level a point keeps: how many, the chests standing, and when it may make more (the world's clock, seconds since 1970). */
interface Slot {
  max: number;
  out: number[];
  next: number;
}
/** A spawn point that keeps treasure chests. */
interface Kept {
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  minDelay: number;
  maxDelay: number;
  since?: EraKey;
  until?: EraKey;
  slots: Partial<Record<TreasureKind, Slot>>;
}

/** A spawn point as the world's spawns hand it on. */
interface PointIn {
  id: string;
  map: number;
  x: number;
  y: number;
  z: number;
  range: number;
  minDelay: number;
  maxDelay: number;
  since?: EraKey;
  until?: EraKey;
  entries: readonly { kind: string; max: number }[];
}

/** One level of one point, as staff see it beside the spawners. */
export interface ChestSpawner {
  id: string;
  kind: TreasureKind;
  count: number;
  standing: number;
  opened: number;
  map: number;
  x: number;
  y: number;
  range: number;
  respawnSeconds: number;
}

export interface TreasureChests {
  /** The spawn files' names for the chests. */
  kinds(): string[];
  /** Keeps chests at a spawn point. False if it names none, or is already kept. */
  keep(point: PointIn): boolean;
  /** Takes every point's chests away. How many points there were. */
  clear(): number;
  /** Each point's levels, as spawners. */
  spawners(): ChestSpawner[];
  /** Takes away one point's chests of a level (a spawner's `id`), or all of the point's. True if there was such a one. */
  removeSpawn(id: string): boolean;
  /** How many points keep chests, how many chests stand, and how many of those are open and going. */
  status(): { points: number; standing: number; opened: number };
  /** Someone has opened a chest, or tried to: unlocked, it is a treasure chest, and begins to go. */
  opened(chest: Thing, by: Being): void;
}

/** The chests' graphics, of every level. */
const GRAPHICS = [...new Set(Object.values(TREASURE_LEVELS).flatMap((one) => one.graphics))];
const between = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));
const keyOf = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');

const treasureChests = system(
  'treasure-chests',
  ({ engine, shard, store, provide, use, every }) => {
    const points = (): Record<string, Kept> => store.get<Record<string, Kept>>('points') ?? {};
    const inEra = (kept: Kept): boolean =>
      (kept.since === undefined || engine.era.atLeast(kept.since)) &&
      (kept.until === undefined || !engine.era.atLeast(kept.until));
    const wait = (kept: Kept): number =>
      kept.minDelay + Math.random() * Math.max(0, kept.maxDelay - kept.minDelay);

    /** Makes a chest of a level at a spot of its own within the point's range: filled, locked and trapped. */
    function place(kept: Kept, kind: TreasureKind, taken: Set<string>): Thing | undefined {
      const range = Math.max(0, kept.range);
      for (let tries = 0; tries < 10; tries++) {
        const x = kept.x + between(-range, range);
        const y = kept.y + between(-range, range);
        if (taken.has(`${x},${y}`)) continue;
        const z =
          engine.standableZ({ map: kept.map, x, y }) ??
          (engine.groundAt({ map: kept.map, x, y }) ? undefined : kept.z);
        if (z === undefined) continue;
        const chest = shard.create('dungeon treasure chest', { map: kept.map, x, y, z });
        if (!chest) return undefined;
        const level = TREASURE_LEVELS[kind];
        engine.setGraphic(
          chest,
          level.graphics[Math.floor(Math.random() * level.graphics.length)] ?? chest.graphic,
        );
        chest.setFixed(true);
        // A keg or a barrel is a chest for its lock and trap too.
        chest.set('lockable', true);
        chest.set('treasureLevel', kind);
        fillTreasure(engine, chest, kind);
        const locks = use<Locks>('locks');
        if (locks) lockTreasure(locks, chest, kind);
        taken.add(`${x},${y}`);
        return chest;
      }
      return undefined;
    }

    /** Takes a point's chests away. */
    function empty(kept: Kept, only?: TreasureKind): void {
      for (const [kind, slot] of Object.entries(kept.slots))
        if (!only || kind === only)
          for (const serial of slot?.out ?? []) shard.thing(serial)?.remove();
    }

    function keep(point: PointIn): boolean {
      const wanted = point.entries.filter((entry) => isTreasureKind(keyOf(entry.kind)));
      if (wanted.length === 0 || points()[point.id]) return false;
      const slots: Kept['slots'] = {};
      for (const entry of wanted) {
        const kind = keyOf(entry.kind) as TreasureKind;
        slots[kind] = { max: (slots[kind]?.max ?? 0) + Math.max(1, entry.max), out: [], next: 0 };
      }
      const kept: Kept = {
        map: point.map,
        x: point.x,
        y: point.y,
        z: point.z,
        range: point.range,
        minDelay: point.minDelay,
        maxDelay: point.maxDelay,
        ...(point.since ? { since: point.since } : {}),
        ...(point.until ? { until: point.until } : {}),
        slots,
      };
      // Its chests at once, as a spawner's creatures are when it is first raised.
      tendPoint(kept, engine.wallClock(), use<Locks>('locks'));
      store.set('points', { ...points(), [point.id]: kept });
      return true;
    }

    function clear(): number {
      const all = points();
      for (const kept of Object.values(all)) empty(kept);
      store.set('points', {});
      return Object.keys(all).length;
    }

    /** A chest unlocked begins to go: two to six minutes on. */
    function startGoing(chest: Thing, now: number): void {
      if (typeof chest.data['goAt'] !== 'number') chest.set('goAt', now + between(2, 6) * 60);
    }

    /** One point: an opened chest goes in its time, and what has gone is made again as the point waits. True if it changed. */
    function tendPoint(kept: Kept, now: number, locks: Locks | undefined): boolean {
      let changed = false;
      const taken = new Set<string>();
      for (const slot of Object.values(kept.slots)) {
        if (!slot) continue;
        const before = slot.out.length;
        slot.out = slot.out.filter((serial) => {
          const chest = shard.thing(serial);
          if (!chest?.exists) return false;
          if (locks && !locks.isLocked(chest)) startGoing(chest, now);
          const goAt = chest.data['goAt'];
          if (typeof goAt === 'number' && now >= goAt) {
            chest.remove();
            return false;
          }
          const spot = chest.spot;
          if (spot) taken.add(`${spot.x},${spot.y}`);
          return true;
        });
        if (slot.out.length < before) {
          slot.next = now + wait(kept);
          changed = true;
        }
      }
      for (const [kind, slot] of Object.entries(kept.slots) as [TreasureKind, Slot][]) {
        if (slot.out.length >= slot.max || now < slot.next) continue;
        while (slot.out.length < slot.max) {
          const chest = place(kept, kind, taken);
          if (!chest) break;
          slot.out.push(chest.serial);
        }
        slot.next = now + wait(kept);
        changed = true;
      }
      return changed;
    }

    every(5, () => {
      const all = { ...points() };
      if (Object.keys(all).length === 0) return;
      const now = engine.wallClock();
      const locks = use<Locks>('locks');
      let changed = false;
      for (const [id, kept] of Object.entries(all)) {
        // A point whose era has gone goes, with its chests.
        if (!inEra(kept)) {
          empty(kept);
          delete all[id];
          changed = true;
        } else if (tendPoint(kept, now, locks)) changed = true;
      }
      if (changed) store.set('points', all);
    });

    function opened(chest: Thing, by: Being): void {
      const locks = use<Locks>('locks');
      if (!locks || locks.isLocked(chest)) return;
      if (chest.data['openedBy'] === undefined) {
        chest.set('openedBy', by.serial);
        const spot = chest.spot;
        engine.announce('treasure-chest.opened', {
          serial: chest.serial,
          kind: chest.data['treasureLevel'] ?? null,
          level: TREASURE_LEVELS[chest.data['treasureLevel'] as TreasureKind]?.level ?? null,
          map: chest.map ?? null,
          x: spot?.x ?? null,
          y: spot?.y ?? null,
          by: by.serial,
          name: by.name,
        });
      }
      if (chest.givenName !== 'a treasure chest') chest.rename('a treasure chest');
      startGoing(chest, engine.wallClock());
    }

    function spawners(): ChestSpawner[] {
      const locks = use<Locks>('locks');
      return Object.entries(points()).flatMap(([id, kept]) =>
        (Object.entries(kept.slots) as [TreasureKind, Slot][]).map(([kind, slot]) => {
          const standing = slot.out.filter((serial) => shard.thing(serial)?.exists);
          return {
            id: `chests:${id}:${kind}`,
            kind,
            count: slot.max,
            standing: standing.length,
            opened: standing.filter((serial) => {
              const chest = shard.thing(serial);
              return chest !== undefined && locks?.isLocked(chest) === false;
            }).length,
            map: kept.map,
            x: kept.x,
            y: kept.y,
            range: kept.range,
            respawnSeconds: Math.round((kept.minDelay + kept.maxDelay) / 2),
          };
        }),
      );
    }

    function removeSpawn(spawnerId: string): boolean {
      const match = /^chests:(.+?)(?::(treasurelevel[0-9h]+))?$/.exec(spawnerId);
      if (!match) return false;
      const all = { ...points() };
      const kept = all[match[1]!];
      const only = match[2] as TreasureKind | undefined;
      if (!kept || (only && !kept.slots[only])) return false;
      empty(kept, only);
      if (only) delete kept.slots[only];
      if (!only || Object.keys(kept.slots).length === 0) delete all[match[1]!];
      store.set('points', all);
      return true;
    }

    const status = (): ReturnType<TreasureChests['status']> => {
      const all = spawners();
      return {
        points: Object.keys(points()).length,
        standing: all.reduce((sum, one) => sum + one.standing, 0),
        opened: all.reduce((sum, one) => sum + one.opened, 0),
      };
    };

    provide('treasure-chests', {
      kinds: () => Object.keys(TREASURE_LEVELS),
      keep,
      clear,
      spawners,
      removeSpawn,
      status,
      opened,
    } satisfies TreasureChests);
  },
  "The dungeons' treasure chests, of four levels, locked and trapped, where the spawn files have them: filled by level, gone a while after they are opened, and made again.",
);

/** A dungeon's treasure chest: it opens as any chest does, unless locked, setting off its trap; opened, it is a treasure chest and begins to go. */
const chest = item('dungeon treasure chest', {
  graphic: GRAPHICS[0]!,
  onUse(thing, by) {
    const locks = by.engine.service<Locks>('locks');
    if (locks) locks.open(thing, by);
    else by.lookIn(thing);
    by.engine.service<TreasureChests>('treasure-chests')?.opened(thing, by);
  },
  onLook: (thing) =>
    thing.engine.service<Locks>('locks')?.isLocked(thing) ? `${thing.name} (locked)` : undefined,
});

export default [treasureChests, chest];
