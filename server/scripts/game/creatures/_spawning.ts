import type {
  Being,
  Creature,
  Engine,
  Shard,
  SpawnEntry,
  SpawnerSpec,
  Spot,
  Store,
  Thing,
} from '@uojs/server/scripting';
import { effectiveEntries } from '@uojs/server/scripting';
import { gameTime } from '../items/clocks.ts';
import { WATER_LAND, isWaterStatic } from '../world/_ships.ts';
import type { Schedule } from '../schedule/_api.ts';

/**
 * How spawners are kept: what each makes and when, where it places, what
 * keeps it waiting (its hours, its season, nobody near enough to set it off
 * or keep it awake), and its waves and stages. Not a system: the creatures
 * system (creatures.ts) runs it and offers it as part of its service.
 *
 * A spawner is looked at when it may be short (placed, changed, one of its
 * own gone, let go from a hold, woken, set off, its hours come) and every
 * spawner about once a minute besides, a share of them each second, so that a
 * full world of them costs little.
 */

/** The most creatures and items the spawners make in one tick: a world newly filled has tens of thousands to make. */
const MADE_A_TICK = 100;
/** How long a look at every spawner takes, besides those known to be short: a share of them each second, as a full world's six thousand in one tick held the server for half of it or more. */
const ALL_AGAIN_SECONDS = 60;
/** How far round a spawner its creatures may be placed with nowhere found: tries before it gives up for a while. */
const PLACE_TRIES = 12;
/** How far above or below the spawner a spot picked in its range may be: about a storey. */
const HEIGHT_REACH = 15;
/** How long a spawner that found nowhere to place waits before trying again. */
const UNPLACEABLE_WAIT_MS = 30_000;
/** The size of a stretch of map the spawners that wait for players are kept by. */
const SECTOR = 64;
/** How near a player keeps a sleeping spawner awake, said as `sleep: true`. */
const SLEEP_RANGE = 32;
/** How long a spawner nobody is near stays full before it sleeps. */
const SLEEP_AFTER_MS = 60_000;

/** What a spawner is doing now, for staff: its state in words and what it has out. */
export interface SpawnerStatus {
  id: number;
  state:
    | 'off'
    | 'held'
    | 'out of hours'
    | 'out of season'
    | 'asleep'
    | 'waiting to be set off'
    | 'cooling down'
    | 'full'
    | 'filling'
    | 'waiting'
    | 'unplaceable'
    | 'cannot make'
    | 'nothing to make';
  /** Creatures and items it has out now. */
  alive: number;
  creatures: number;
  items: number;
  /** Its creatures killed since the server started (not those tamed or taken away). */
  kills: number;
  /** Taken away or tamed, not killed. */
  left: number;
  /** For a spawner of stages: the stage it is on and the kills toward the next. */
  stage?: number;
  stageKills?: number;
  /** In how many seconds it next makes one, where it is waiting to. */
  nextIn?: number;
  /** In how many seconds its cooldown ends, and its duration takes what it made away. */
  coolsIn?: number;
  endsIn?: number;
  /** Why it makes nothing, where it says (an unknown kind, an empty group). */
  problem?: string;
}

interface Kept {
  /** What it has out, by serial: which of its entries each is. */
  out: Map<number, number>;
  items: Set<number>;
  nextAt: number;
  /**
   * Steady (and stages): when each one gone may be made again, earliest first. Each one gone has its own wait,
   * drawn afresh; what it is short beyond these (as it is first filled) it makes at once.
   */
  due: number[];
  kills: number;
  left: number;
  stage: number;
  stageKills: number;
  lastKillAt: number;
  /** Set off by someone coming near: it fills, then waits until all are gone and it has cooled down. */
  triggered: boolean;
  /** A wave (or what was set off) is being made: until it is all out, the spawner goes on making it. */
  filling: boolean;
  coolsAt: number;
  endsAt: number;
  asleep: boolean;
  /** Since when it has been full with nobody near: it sleeps after a while. */
  aloneSince: number;
  unplaceableUntil: number;
  /** Its last try found nowhere to place, and nothing has been placed since: it says so between tries too. */
  unplaced?: boolean;
  /** Whether its hours or season kept it waiting at its last look. */
  outOf: 'hours' | 'season' | undefined;
  problem?: string;
}

/** What the spawning is handed: the system's own tools. */
export interface SpawningTools {
  engine: Engine;
  shard: Shard;
  store: Store;
  after(seconds: number, run: () => void): () => void;
  every(seconds: number, run: () => void): void;
  on(type: string, handler: (data: Record<string, unknown>, type: string) => void): void;
  onPlaced(handler: (player: Being) => void): void;
  use<Api extends object>(name: string): Api | undefined;
}

type Record_ = NonNullable<ReturnType<Engine['spawner']>>;

const rand = (n: number): number => Math.floor(Math.random() * n);
/** A creature kind as the creature table keys it: "silver trader" is "silvertrader". */
const keyOf = (kind: string): string => kind.toLowerCase().replaceAll(' ', '');
const between = (least: number, most: number): number =>
  most <= least ? least : least + Math.random() * (most - least);

export function spawning(tools: SpawningTools) {
  const { engine, shard, store, after, every, on, onPlaced, use } = tools;
  /** The game loop's clock, in milliseconds. */
  const now = (): number => Math.round(engine.now() * 1000);
  const kept = new Map<number, Kept>();
  /** The spawners that may be short: the only ones a round looks at. */
  const needy = new Set<number>();
  /** The spawners that wait for players (a trigger, or sleeping while nobody is near), by stretch of map. */
  const waiting = new Map<string, Set<number>>();
  /** Where each waiting spawner is filed. */
  const filedAt = new Map<number, string>();
  /** The spawners with hours or a season: looked at each minute, as their time may have come or gone. */
  const timed = new Set<number>();
  /** The spawners with items out: looked at now and then, as what was left may have been taken. */
  const withItems = new Set<number>();

  const groups = (): { entriesOf(name: string): readonly SpawnEntry[] | undefined } | undefined =>
    use<{ entriesOf(name: string): readonly SpawnEntry[] | undefined }>('spawn-groups');
  const entriesOf = (spawner: Record_): SpawnEntry[] =>
    effectiveEntries(spawner, (name) => groups()?.entriesOf(name));

  /** A spawner of stages' stage, kills toward the next and last kill (by the game's clock), kept over a restart. */
  type Staged = { stage: number; stageKills: number; lastKillAt: number };
  const staged = (): Record<string, Staged> => store.get<Record<string, Staged>>('stages') ?? {};
  /** Keeps where a spawner of stages is, as it changes. */
  function keepStage(id: number, one: Kept): void {
    const all = { ...staged() };
    if (one.stage === 0 && one.stageKills === 0) delete all[id];
    else all[id] = { stage: one.stage, stageKills: one.stageKills, lastKillAt: one.lastKillAt };
    store.set('stages', all);
  }
  function forgetStage(id: number): void {
    if (!(id in staged())) return;
    const all = { ...staged() };
    delete all[id];
    store.set('stages', all);
  }

  /** What the spawners have left lying in this run of the server, by spawner: each thing's serial and its entry. */
  type Lying = { run: number; things: Record<string, [serial: number, entry: number][]> };
  /** Whether what is left lying has changed since it was last written down. */
  let lyingChanged = false;
  /**
   * Writes down what is left lying, for the scripts being read again: the things stay in the world
   * then, and are taken up again by `adoptLying`.
   */
  function keepLying(): void {
    if (!lyingChanged) return;
    lyingChanged = false;
    const things: Lying['things'] = {};
    for (const id of withItems) {
      const one = kept.get(id);
      if (one && one.items.size > 0)
        things[id] = [...one.items].map((serial) => [serial, one.out.get(serial) ?? 0]);
    }
    store.set('lying', { run: engine.run, things } satisfies Lying);
  }
  /**
   * What was left lying when the scripts were last read, its spawner's again. Only within a run of
   * the server: after a restart it is gone, not being saved, and is put out anew.
   */
  function adoptLying(): void {
    const was = store.get<Lying>('lying');
    if (was?.run !== engine.run) return;
    for (const [key, things] of Object.entries(was.things)) {
      const spawner = engine.spawner(Number(key));
      if (!spawner) continue;
      for (const [serial, index] of things) {
        const thing = shard.thing(serial);
        if (!thing?.exists || thing.holder || thing.container) continue;
        const one = keptOf(spawner.id);
        one.out.set(serial, index);
        one.items.add(serial);
        withItems.add(spawner.id);
        timeAfresh(spawner, one);
      }
    }
    // Written down afresh: what someone has taken since is never its spawner's again, wherever they leave it.
    lyingChanged = true;
    keepLying();
  }
  /** What a spawner makes for so long has its time afresh once it is taken up again. */
  function timeAfresh(spawner: Record_, one: Kept): void {
    const duration = spawner.spec?.duration;
    if (!duration || one.endsAt !== 0) return;
    one.endsAt = now() + duration * 1000;
    after(duration, () => void needy.add(spawner.id));
  }

  const keptOf = (id: number): Kept => {
    let one = kept.get(id);
    const was = one ? undefined : staged()[id];
    if (!one)
      kept.set(
        id,
        (one = {
          out: new Map(),
          items: new Set(),
          nextAt: 0,
          due: [],
          kills: 0,
          left: 0,
          stage: was?.stage ?? 0,
          stageKills: was?.stageKills ?? 0,
          lastKillAt: was?.lastKillAt ?? 0,
          triggered: false,
          filling: false,
          coolsAt: 0,
          endsAt: 0,
          asleep: false,
          aloneSince: 0,
          unplaceableUntil: 0,
          outOf: undefined,
        }),
      );
    return one;
  };

  const delayOf = (spawner: Record_): number => {
    const spec = spawner.spec ?? {};
    const least = spec.minDelay ?? spec.maxDelay ?? spawner.respawnSeconds;
    const most = spec.maxDelay ?? spec.minDelay ?? spawner.respawnSeconds;
    return between(least, most) * 1000;
  };

  // ---- filing the spawners that wait for players ---------------------------------------

  const sectorKey = (map: number, x: number, y: number): string =>
    `${map}:${Math.floor(x / SECTOR)}:${Math.floor(y / SECTOR)}`;
  function file(spawner: Record_): void {
    unfile(spawner.id);
    const spec = spawner.spec;
    if (spec?.hours || spec?.season) timed.add(spawner.id);
    else timed.delete(spawner.id);
    if (!spec?.trigger && !spec?.sleep) return;
    const key = sectorKey(spawner.map, spawner.x, spawner.y);
    let set = waiting.get(key);
    if (!set) waiting.set(key, (set = new Set()));
    set.add(spawner.id);
    filedAt.set(spawner.id, key);
  }
  function unfile(id: number): void {
    const key = filedAt.get(id);
    if (key === undefined) return;
    waiting.get(key)?.delete(id);
    filedAt.delete(id);
  }
  /** The waiting spawners whose stretch is within a stretch of a spot. */
  function waitingNear(at: { map: number; x: number; y: number }): number[] {
    const found: number[] = [];
    const sx = Math.floor(at.x / SECTOR);
    const sy = Math.floor(at.y / SECTOR);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        const set = waiting.get(`${at.map}:${sx + dx}:${sy + dy}`);
        if (set) found.push(...set);
      }
    return found;
  }

  // ---- what keeps one waiting ----------------------------------------------------------------

  const sleepRange = (spec: SpawnerSpec): number =>
    spec.sleep === true ? SLEEP_RANGE : typeof spec.sleep === 'number' ? spec.sleep : 0;

  /** Whether a spawner's hours and season let it spawn now: what keeps it waiting if not. */
  function outOf(spawner: Record_): 'hours' | 'season' | undefined {
    const spec = spawner.spec;
    if (!spec) return undefined;
    if (spec.season && !use<Schedule>('schedule')?.isOn(spec.season)) return 'season';
    if (spec.hours) {
      const { from, to, clock } = spec.hours;
      let minute: number;
      if (clock === 'game') {
        const time = gameTime(spawner.map, spawner.x);
        minute = time.hours * 60 + time.minutes;
      } else {
        const parts = use<Schedule>('schedule')?.parts();
        const at = new Date();
        minute = parts ? parts.hour * 60 + parts.minute : at.getHours() * 60 + at.getMinutes();
      }
      const inside = from <= to ? minute >= from && minute < to : minute >= from || minute < to;
      if (!inside) return 'hours';
    }
    return undefined;
  }

  // ---- held spawners ------------------------------------------------------------------------

  /** The stretches held, by whose they are: each a map and a rectangle (x, y, width, height). */
  type Hold = { map: number; x: number; y: number; width: number; height: number };
  const holds = (): Record<string, Hold[]> => store.get<Record<string, Hold[]>>('holds') ?? {};
  const heldBy = (spawner: { map: number; x: number; y: number }): string | undefined =>
    Object.entries(holds()).find(([, areas]) =>
      areas.some(
        (area) =>
          area.map === spawner.map &&
          spawner.x >= area.x &&
          spawner.y >= area.y &&
          spawner.x < area.x + area.width &&
          spawner.y < area.y + area.height,
      ),
    )?.[0];
  /** Holds the spawners standing in some stretches, for a system (by its name): they make nothing until let go. With `clear`, what they had is taken away. How many spawners are held. */
  function holdSpawners(
    owner: string,
    areas: readonly Hold[],
    options: { clear?: boolean } = {},
  ): number {
    store.set('holds', { ...holds(), [owner]: areas.map((area) => ({ ...area })) });
    const held = engine.spawners().filter((spawner) => heldBy(spawner) === owner);
    if (options.clear) for (const spawner of held) clearSpawner(spawner.id);
    return held.length;
  }
  /** Lets go a system's held spawners: they fill again at once. How many were held. */
  function releaseSpawners(owner: string): number {
    const was = holds();
    if (!was[owner]) return 0;
    const held = engine.spawners().filter((spawner) => heldBy(spawner) === owner);
    const { [owner]: _, ...rest } = was;
    store.set('holds', rest);
    for (const spawner of held) {
      const one = kept.get(spawner.id);
      if (one) one.nextAt = 0;
      needy.add(spawner.id);
    }
    return held.length;
  }
  const isHeld = (id: number): boolean => {
    const spawner = engine.spawner(id);
    return spawner !== undefined && heldBy(spawner) !== undefined;
  };

  // ---- placing --------------------------------------------------------------------------------

  /**
   * A place for something new (see placeAnywhere), never on an arena's floor: a spawn of the land about one
   * (Haven's, its area the arena's too) put creatures among the duellists. Tried again a few times; nothing
   * where every try is kept off.
   */
  function place(spawner: Record_, near?: Spot, within?: number): Spot | undefined {
    const arenas = use<{ keepsSpawnsOff(spot: Spot): boolean }>('arenas');
    for (let tries = 0; tries < 4; tries++) {
      const spot = placeAnywhere(spawner, near, within);
      if (!spot || !arenas?.keepsSpawnsOff({ ...spot, map: spot.map ?? spawner.map })) return spot;
    }
    return undefined;
  }

  /** A place for something new: within the spawner's rectangles, or near it, at a height it may stand at; nothing where none is found. */
  function placeAnywhere(spawner: Record_, near?: Spot, within?: number): Spot | undefined {
    const spec = spawner.spec ?? {};
    const water = spec.surface === 'water';
    const both = spec.surface === 'both';
    const fits = (z: number): boolean =>
      (spec.zMin === undefined || z >= spec.zMin) && (spec.zMax === undefined || z <= spec.zMax);
    // Water, as a ship asks: the sea's ground or its water tiles, with nothing else of the map's there. Where the
    // map's files are not there, any tile will do.
    const wet = (x: number, y: number): boolean => {
      const ground = engine.groundAt({ map: spawner.map, x, y });
      if (!ground) return true;
      return (
        (WATER_LAND.has(ground.land) || ground.fixtures.some(isWaterStatic)) &&
        ground.fixtures.every(isWaterStatic)
      );
    };
    // Near a pack's spot: a few tiles round it.
    if (near) {
      for (let tries = 0; tries < PLACE_TRIES; tries++) {
        const x = near.x + rand(within! * 2 + 1) - within!;
        const y = near.y + rand(within! * 2 + 1) - within!;
        const z = engine.standableZ({ map: spawner.map, x, y });
        if (z !== undefined && fits(z)) return { map: spawner.map, x, y, z };
      }
      return near;
    }
    const rects = spec.rects;
    // An area of the spawner's own tile alone (a shopkeeper's, inside the shop): there, at the spawner's own height,
    // where it keeps to the heights it says; otherwise as any area.
    if (
      rects?.length === 1 &&
      !water &&
      [rects[0]!.x1, rects[0]!.x2].every((x) => x === spawner.x) &&
      [rects[0]!.y1, rects[0]!.y2].every((y) => y === spawner.y) &&
      fits(spawner.z) &&
      engine.canFit({ map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z })
    )
      return { map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z };
    if (rects && rects.length > 0) {
      const sizes = rects.map((r) => (r.x2 - r.x1 + 1) * (r.y2 - r.y1 + 1));
      const total = sizes.reduce((a, b) => a + b, 0);
      for (let tries = 0; tries < PLACE_TRIES; tries++) {
        let pick = rand(total);
        let i = 0;
        while (pick >= sizes[i]!) pick -= sizes[i++]!;
        const r = rects[i]!;
        const x = r.x1 + rand(r.x2 - r.x1 + 1);
        const y = r.y1 + rand(r.y2 - r.y1 + 1);
        const found = engine.standableZ({ map: spawner.map, x, y });
        // The lowest floor, or else the height it keeps to where there is room there (an upper floor).
        const z =
          found !== undefined &&
          !fits(found) &&
          spec.zMin !== undefined &&
          engine.canFit({ map: spawner.map, x, y, z: spec.zMin })
            ? spec.zMin
            : found;
        if (z !== undefined && !water && fits(z)) return { map: spawner.map, x, y, z };
        if ((water || both) && z === undefined && wet(x, y))
          return { map: spawner.map, x, y, z: spawner.z };
      }
      // Where none is found so (a dungeon's passage, a room), and the spawner stands within its areas: a few steps out
      // from it, kept within them, as for a spawner without areas.
      const inAreas = (x: number, y: number): boolean =>
        rects.some((r) => x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2);
      return !water && inAreas(spawner.x, spawner.y) ? stepOut(inAreas) : undefined;
    }
    if (water) {
      // At sea: the water's own height, on water anywhere in the square of its range; never ashore.
      for (let tries = 0; tries < PLACE_TRIES; tries++) {
        const x = spawner.x + rand(spawner.range * 2 + 1) - spawner.range;
        const y = spawner.y + rand(spawner.range * 2 + 1) - spawner.range;
        if (wet(x, y)) return { map: spawner.map, x, y, z: spawner.z };
      }
      return undefined;
    }
    // Anywhere in the square of its range, picked evenly, where a creature may stand at about the spawner's own
    // height (not on a roof above it, nor a floor below), unless it says its own heights.
    const atHeight = (z: number): boolean =>
      spec.zMin !== undefined || spec.zMax !== undefined
        ? fits(z)
        : Math.abs(z - spawner.z) <= HEIGHT_REACH;
    for (let tries = 0; tries < PLACE_TRIES && spawner.range > 0; tries++) {
      const x = spawner.x + rand(spawner.range * 2 + 1) - spawner.range;
      const y = spawner.y + rand(spawner.range * 2 + 1) - spawner.range;
      const z = engine.standableZ({ map: spawner.map, x, y, z: spawner.z });
      // Never inside someone's house.
      if (z !== undefined && atHeight(z) && !engine.houseAt({ map: spawner.map, x, y, z }))
        return { map: spawner.map, x, y, z };
    }
    // Where none is found so (a cave, a building): a few random steps out from the spawner, within its range.
    return stepOut(
      (x, y) =>
        Math.abs(x - spawner.x) <= spawner.range && Math.abs(y - spawner.y) <= spawner.range,
    );

    /** A few random steps out from the spawner, always somewhere a creature could really have got to, at the right height, never inside a wall, and only where it may place. */
    function stepOut(may: (x: number, y: number) => boolean): Spot | undefined {
      let at: Spot = { map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z };
      for (let steps = rand(spawner.range + 1); steps > 0; steps--) {
        const next = engine.stepFrom(at, rand(8));
        if (next && may(next.x, next.y) && fits(next.z ?? 0)) at = next;
      }
      return fits(at.z ?? 0) ? at : undefined;
    }
  }

  // ---- making --------------------------------------------------------------------------------

  /** Makes one entry's thing at a spot, for a spawner: its serial, or nothing where it could not be made. */
  function make(spawner: Record_, entry: SpawnEntry, at: Spot): number | undefined {
    const spec = spawner.spec ?? {};
    if (entry.item) {
      const graphic = /^0x[0-9a-f]+$/i.test(entry.kind) ? Number(entry.kind) : undefined;
      // What a spawner leaves lying is not saved (until someone picks it up): it puts out its own again after a restart.
      const thing = shard.create(graphic ?? entry.kind, at, 1, { passing: true });
      if (!thing) return undefined;
      if (entry.hue !== undefined) thing.setHue(entry.hue);
      if (entry.name) thing.rename(entry.name);
      return thing.serial;
    }
    const creature = engine.makeCreature(
      keyOf(entry.kind),
      at,
      spec.wander ?? spawner.range,
      spawner.id,
    );
    if (!creature) return undefined;
    if (entry.hue !== undefined) creature.setHue(entry.hue);
    if (entry.name) creature.rename(entry.name);
    if (entry.title) creature.setTitle(entry.title);
    // Kept to the spawner, not to where it appeared.
    if (spec.wander !== undefined)
      creature.setHome({ map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z }, spec.wander);
    // What the entry names after its kind is handed to the creature's script, as its making's.
    if (entry.args && entry.args.length > 0) {
      creature.data['spawnArgs'] = [...entry.args];
      creature.order('spawn args');
    }
    return creature.serial;
  }

  /** The entries it may pick from now: on, of its stage, and short of their most. */
  function open(spawner: Record_, entries: readonly SpawnEntry[], one: Kept): number[] {
    const cap = spawner.count;
    const counts = new Map<number, number>();
    for (const index of one.out.values()) counts.set(index, (counts.get(index) ?? 0) + 1);
    const staged = spawner.spec?.mode === 'stages';
    return entries.flatMap((entry, i) =>
      entry.off ||
      (entry.weight ?? 1) <= 0 ||
      (staged && (entry.stage ?? 0) !== one.stage) ||
      (counts.get(i) ?? 0) >= (entry.max ?? cap)
        ? []
        : [i],
    );
  }

  /** One entry picked by weight from those open. */
  function pick(entries: readonly SpawnEntry[], indices: readonly number[]): number {
    const total = indices.reduce((sum, i) => sum + (entries[i]!.weight ?? 1), 0);
    let roll = Math.random() * total;
    for (const i of indices) {
      roll -= entries[i]!.weight ?? 1;
      if (roll < 0) return i;
    }
    return indices[indices.length - 1]!;
  }

  /** Makes up to so many for a spawner, a pack at a time where its entries say: how many were made. */
  function spawnSome(spawner: Record_, one: Kept, howMany: number): number {
    const entries = entriesOf(spawner);
    const spec = spawner.spec ?? {};
    let made = 0;
    let first: Being | Thing | undefined;
    while (made < howMany && one.out.size < spawner.count) {
      const indices = open(spawner, entries, one);
      if (indices.length === 0) break;
      const chosen = pick(entries, indices);
      const pack = entries[chosen]!.pack;
      // A pack comes together: every open entry of it, one each, round one spot.
      const members = pack ? indices.filter((i) => entries[i]!.pack === pack) : [chosen];
      const centre = place(spawner);
      if (!centre) {
        one.unplaceableUntil = now() + UNPLACEABLE_WAIT_MS;
        one.unplaced = true;
        break;
      }
      one.unplaced = false;
      const before = made;
      for (const [n, i] of members.entries()) {
        if (one.out.size >= spawner.count) break;
        const at = n === 0 ? centre : place(spawner, centre, spec.packRange ?? 2);
        const serial = at ? make(spawner, entries[i]!, at) : undefined;
        if (serial === undefined) {
          one.problem = `"${entries[i]!.kind}" could not be made.`;
          continue;
        }
        one.out.set(serial, i);
        if (entries[i]!.item) {
          one.items.add(serial);
          withItems.add(spawner.id);
          lyingChanged = true;
        }
        first ??= shard.being(serial) ?? shard.thing(serial);
        made++;
      }
      // Nothing of the pick could be made (a kind gone from the scripts): no more this time.
      if (made === before) break;
    }
    keepLying();
    if (made > 0 && spec.onSpawn) cue(spec.onSpawn, spawner, first);
    return made;
  }

  /** What a spawner says or shows as it spawns: words over the first it made, a sound and an effect at its spot. */
  function cue(
    said: NonNullable<SpawnerSpec['onSpawn']>,
    spawner: Record_,
    by?: Being | Thing,
  ): void {
    const at: Spot = { map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z };
    if (said.message && by) by.say(said.message);
    if (said.effect !== undefined) engine.sparkle(at, said.effect, said.sound ?? 0);
    else if (said.sound !== undefined) engine.soundAt(at, said.sound);
  }

  /** Takes away everything a spawner has out. */
  function clearOut(id: number): void {
    const one = kept.get(id);
    if (!one) return;
    // No longer its own before they go: what it takes away itself is not counted as gone of itself, nor waited for.
    const serials = [...one.out.keys()];
    one.out.clear();
    if (one.items.size > 0) lyingChanged = true;
    one.items.clear();
    one.due = [];
    withItems.delete(id);
    for (const serial of serials) {
      const being = shard.being(serial);
      if (being) engine.remove(being);
      else shard.thing(serial)?.remove();
    }
  }

  /** Removes a spawner's creatures and forgets it, as when the spawner itself is deleted. */
  function clearSpawner(id: number): void {
    clearOut(id);
    kept.delete(id);
    forgetStage(id);
  }

  /** Something a spawner made is no longer its to count: killed, tamed, taken away, or (an item) picked up. */
  function left(id: number, serial: number, killed: boolean): void {
    const one = kept.get(id);
    const spawner = engine.spawner(id);
    if (!one?.out.has(serial) || !spawner) return;
    one.out.delete(serial);
    if (one.items.delete(serial)) lyingChanged = true;
    if (one.items.size === 0) withItems.delete(id);
    const spec = spawner.spec ?? {};
    let advanced = false;
    if (killed) {
      one.kills++;
      one.lastKillAt = now();
      if (spec.mode === 'stages') {
        one.stageKills++;
        const stage = spec.stages?.[one.stage];
        if (stage && one.stageKills >= stage.kills) {
          advance(spawner, one);
          advanced = true;
        }
        keepStage(id, one);
      }
    } else one.left++;
    // Steady: a new one after its wait. A wave, or what was set off: only when all are gone.
    if (spec.mode === 'wave' || spec.trigger) {
      if (one.out.size === 0) {
        one.filling = false;
        one.nextAt = now() + delayOf(spawner);
        one.endsAt = 0;
        if (spec.trigger) {
          one.triggered = false;
          one.coolsAt = now() + (spec.trigger.cooldown ?? 0) * 1000;
        }
      }
    } else if (!advanced) {
      // Steady: this one is made again after a wait of its own, whatever else is gone or comes.
      one.due.push(now() + delayOf(spawner));
      one.due.sort((a, b) => a - b);
      one.nextAt = one.due[0]!;
    }
    needy.add(id);
  }

  /** A spawner of stages goes on to its next stage; past its last, back to its first. */
  function advance(spawner: Record_, one: Kept): void {
    const stages = spawner.spec?.stages ?? [];
    const from = one.stage;
    // What is left of the stage done is taken away, where the stage says so.
    if (stages[from]?.clear) {
      const entries = entriesOf(spawner);
      for (const [serial, index] of [...one.out]) {
        if ((entries[index]?.stage ?? 0) !== from) continue;
        // No longer its own before it goes: taken away by the stage's end, not counted as gone of itself.
        one.out.delete(serial);
        one.items.delete(serial);
        const being = shard.being(serial);
        if (being) engine.remove(being);
        else shard.thing(serial)?.remove();
      }
    }
    one.stage = from + 1 < stages.length ? from + 1 : 0;
    one.stageKills = 0;
    // The next stage comes at once.
    one.nextAt = 0;
    one.due = [];
    engine.announce('spawner.stage', { id: spawner.id, from, to: one.stage, reason: 'kills' });
  }

  /** A spawner of stages left unkilled too long falls back. */
  function fallBack(spawner: Record_, one: Kept): void {
    const stage = spawner.spec?.stages?.[one.stage];
    if (!stage?.resetMinutes || one.stage === 0) return;
    const since = Math.max(one.lastKillAt, 0);
    if (now() - since < stage.resetMinutes * 60_000) return;
    const from = one.stage;
    clearOut(spawner.id);
    one.stage = stage.resetTo ?? 0;
    one.stageKills = 0;
    one.lastKillAt = now();
    one.due = [];
    one.nextAt = 0;
    keepStage(spawner.id, one);
    engine.announce('spawner.stage', { id: spawner.id, from, to: one.stage, reason: 'reset' });
  }

  // ---- looking at a spawner ------------------------------------------------------------------

  /** Looks at one spawner: makes what it is due, takes away what its time is up for. How many it made. */
  function tend(spawner: Record_, room: number): number {
    const id = spawner.id;
    const spec = spawner.spec ?? {};
    const one = keptOf(id);
    const at = now();
    if (spec.off) {
      if (one.out.size > 0) clearOut(id);
      needy.delete(id);
      return 0;
    }
    // Its hours and season: out of them, what it made goes and it waits for them (looked at each minute).
    const out = outOf(spawner);
    if (out) {
      if (one.out.size > 0) clearOut(id);
      one.outOf = out;
      needy.delete(id);
      return 0;
    }
    one.outOf = undefined;
    // What it made for so long is taken away when the time is up.
    if (one.endsAt > 0 && at >= one.endsAt) {
      clearOut(id);
      one.endsAt = 0;
      one.triggered = false;
      one.nextAt = at + delayOf(spawner);
      // Steady, it waits that long before any comes again.
      if (spec.mode !== 'wave' && !spec.trigger)
        one.due = Array<number>(spawner.count).fill(one.nextAt);
      if (spec.trigger) one.coolsAt = at + (spec.trigger.cooldown ?? 0) * 1000;
    }
    if (one.asleep) {
      needy.delete(id);
      return 0;
    }
    if (spec.mode === 'stages') fallBack(spawner, one);
    // Set off by someone near: it waits until then.
    if (spec.trigger && !one.triggered) {
      needy.delete(id);
      return 0;
    }
    if (at < one.unplaceableUntil) return 0;
    // Anything of its own gone from the world by some way that did not say so is no longer counted.
    for (const serial of one.out.keys()) {
      const being = shard.being(serial);
      const thing = being ? undefined : shard.thing(serial);
      if ((being && !being.gone) || thing?.exists) continue;
      one.out.delete(serial);
      one.items.delete(serial);
      one.left++;
    }
    const cap = spawner.count;
    if (one.out.size >= cap) {
      needy.delete(id);
      return 0;
    }
    // A wave (and what is set off) comes all at once, and again only when the last of it is gone.
    const wave = spec.mode === 'wave' || spec.trigger !== undefined;
    // Steady: what it is short beyond those waiting their turn it makes now, and each of those once its wait is up.
    let free = 0;
    let ready = 0;
    if (!wave) {
      const missing = cap - one.out.size;
      if (one.due.length > missing) one.due.length = missing;
      free = missing - one.due.length;
      while (ready < one.due.length && one.due[ready]! <= at) ready++;
      one.nextAt = free > 0 || ready > 0 ? 0 : (one.due[0] ?? 0);
      if (free + ready === 0) return 0;
    } else if (at < one.nextAt) return 0;
    if (wave && !one.filling) {
      if (one.out.size > 0) {
        needy.delete(id);
        return 0;
      }
      one.filling = true;
    }
    const wasEmpty = one.out.size === 0;
    const want = wave ? cap - one.out.size : Math.min(spec.perSpawn ?? 1, free + ready);
    const made = spawnSome(spawner, one, Math.min(want, Math.max(1, room)));
    if (!wave) {
      // Those made fill what it was short first, and then the turns that were up.
      one.due.splice(0, Math.max(0, made - free));
      one.nextAt = one.due[0] !== undefined && one.due[0] > at ? one.due[0] : 0;
    }
    if (made > 0) one.problem = undefined;
    else if (entriesOf(spawner).length === 0) one.problem = 'It has nothing to make.';
    if (wasEmpty && made > 0 && spec.duration) {
      one.endsAt = at + spec.duration * 1000;
      // Full, it is not looked at again unasked: it asks to be when its time is up.
      after(spec.duration, () => void needy.add(id));
    }
    if (wave && (one.out.size >= cap || made === 0)) one.filling = false;
    if (one.out.size >= cap || made === 0) needy.delete(id);
    return made;
  }

  /** A round of the spawners that had more to make than one tick may: the ids of those it looks at, and the next. */
  let spawnRound: { ids: number[]; next: number } | undefined;
  /** The round of every spawner, short or not: those of it, and how far it has come. None yet as the scripts begin. */
  let everyId: number[] | undefined;
  let everyNext = 0;
  /** Asks for the next share of every spawner to be looked at: all of them at first, and a round of them in about a minute from then on. */
  function askForShare(): void {
    const first = everyId === undefined;
    if (!everyId || everyNext >= everyId.length) {
      everyId = engine.spawners().map((spawner) => spawner.id);
      everyNext = 0;
    }
    const share = first ? everyId.length : Math.ceil(everyId.length / ALL_AGAIN_SECONDS);
    for (const id of everyId.slice(everyNext, everyNext + share)) needy.add(id);
    everyNext += share;
  }

  function tendSpawners(): void {
    if (spawnRound) return;
    askForShare();
    if (needy.size === 0) return;
    spawnRound = { ids: [...needy], next: 0 };
    tendMore();
  }
  function tendMore(): void {
    try {
      tendOn();
    } catch (error) {
      spawnRound = undefined;
      throw error;
    }
  }
  function tendOn(): void {
    if (!spawnRound) return;
    const { ids } = spawnRound;
    const anyHeld = Object.keys(holds()).length > 0;
    let made = 0;
    while (spawnRound.next < ids.length) {
      const id = ids[spawnRound.next++]!;
      // Asked for as it is now: it may have been taken away since the round began.
      const spawner = engine.spawner(id);
      if (!spawner) {
        needy.delete(id);
        continue;
      }
      // A held one stays among those to look at, for when it is let go.
      if (anyHeld && heldBy(spawner) !== undefined) continue;
      made += tend(spawner, MADE_A_TICK - made);
      if (made >= MADE_A_TICK && spawnRound.next < ids.length)
        return void after(0, () => tendMore());
    }
    spawnRound = undefined;
  }

  // ---- players near: triggers and sleep ---------------------------------------------------------

  /** A player has come to be somewhere: a spawner they come within range of is set off, and one asleep near them wakes. */
  function playerAt(player: Being): void {
    if (waiting.size === 0 || player.dead) return;
    for (const id of waitingNear(player)) {
      const spawner = engine.spawner(id);
      const spec = spawner?.spec;
      if (!spawner || !spec || spec.off) continue;
      const one = keptOf(id);
      const dx = Math.abs(player.x - spawner.x);
      const dy = Math.abs(player.y - spawner.y);
      const sleep = sleepRange(spec);
      if (one.asleep && sleep > 0 && dx <= sleep && dy <= sleep) {
        one.asleep = false;
        one.nextAt = 0;
        one.aloneSince = 0;
        needy.add(id);
      }
      const trigger = spec.trigger;
      if (
        trigger &&
        !one.triggered &&
        one.out.size === 0 &&
        now() >= one.coolsAt &&
        dx <= trigger.range &&
        dy <= trigger.range &&
        // Players set it off; hidden staff pass by unseen, as they would with any creature.
        (trigger.anyone || !(player.isStaff && player.hidden)) &&
        !outOf(spawner)
      ) {
        one.triggered = true;
        one.nextAt = 0;
        needy.add(id);
        if (trigger.message) player.tell(trigger.message);
        if (trigger.sound !== undefined) engine.soundAt(player, trigger.sound);
        engine.announce('spawner.triggered', {
          id,
          by: engine.describe(player),
        });
      }
    }
  }

  /** Spawners that sleep while nobody is near: one full and alone for a while empties, and waits to be woken. */
  let sleepRound: number[] = [];
  function lookForSleepers(): void {
    if (sleepRound.length === 0) sleepRound = [...filedAt.keys()];
    // About a tenth of them each look, so that all are looked at every ten seconds or so.
    for (let n = Math.max(1, Math.ceil(filedAt.size / 10)); n > 0 && sleepRound.length > 0; n--) {
      const id = sleepRound.pop()!;
      const spawner = engine.spawner(id);
      const spec = spawner?.spec;
      const range = spec ? sleepRange(spec) : 0;
      const one = kept.get(id);
      if (!spawner || !spec || range === 0 || !one || one.asleep) continue;
      const centre = { map: spawner.map, x: spawner.x, y: spawner.y, z: spawner.z };
      const fighting = [...one.out.keys()].some((serial) => {
        const being = shard.being(serial);
        return being !== undefined && (being.fighting !== undefined || being.hits < being.hitsMax);
      });
      if (engine.playerNear(centre, range) || fighting) {
        one.aloneSince = 0;
        continue;
      }
      if (one.aloneSince === 0) one.aloneSince = now();
      else if (now() - one.aloneSince >= SLEEP_AFTER_MS) {
        clearOut(id);
        one.asleep = true;
        one.aloneSince = 0;
      }
    }
  }

  /** Items it left lying: one picked up, or gone, is no longer its own. */
  function lookAtItems(): void {
    for (const id of [...withItems]) {
      const one = kept.get(id);
      if (!one) {
        withItems.delete(id);
        continue;
      }
      for (const serial of [...one.items]) {
        const thing = shard.thing(serial);
        if (!thing?.exists || thing.holder || thing.container) left(id, serial, false);
      }
    }
  }

  /** Spawners kept to hours or a season: each minute, those whose time has come are looked at, and those whose time is gone empty. */
  function lookAtTimes(): void {
    for (const id of [...timed]) {
      const spawner = engine.spawner(id);
      if (!spawner) {
        timed.delete(id);
        continue;
      }
      const one = keptOf(id);
      const out = outOf(spawner);
      if (out !== one.outOf) needy.add(id);
    }
  }

  // ---- what a spawner is doing ------------------------------------------------------------------

  function status(id: number): SpawnerStatus | undefined {
    const spawner = engine.spawner(id);
    if (!spawner) return undefined;
    const spec = spawner.spec ?? {};
    const one = kept.get(id);
    const at = now();
    const outBy = outOf(spawner);
    const state: SpawnerStatus['state'] = spec.off
      ? 'off'
      : heldBy(spawner) !== undefined
        ? 'held'
        : outBy === 'hours'
          ? 'out of hours'
          : outBy === 'season'
            ? 'out of season'
            : one?.asleep
              ? 'asleep'
              : entriesOf(spawner).every((entry) => entry.off)
                ? 'nothing to make'
                : one && (at < one.unplaceableUntil || one.unplaced)
                  ? 'unplaceable'
                  : one?.problem && one.out.size === 0
                    ? 'cannot make'
                    : spec.trigger && !one?.triggered
                      ? one && at < one.coolsAt
                        ? 'cooling down'
                        : 'waiting to be set off'
                      : (one?.out.size ?? 0) >= spawner.count
                        ? 'full'
                        : one && at < one.nextAt
                          ? 'waiting'
                          : 'filling';
    const items = one?.items.size ?? 0;
    return {
      id,
      state,
      alive: one?.out.size ?? 0,
      creatures: (one?.out.size ?? 0) - items,
      items,
      kills: one?.kills ?? 0,
      left: one?.left ?? 0,
      ...(spec.mode === 'stages'
        ? { stage: one?.stage ?? 0, stageKills: one?.stageKills ?? 0 }
        : {}),
      ...(one && one.nextAt > at ? { nextIn: Math.ceil((one.nextAt - at) / 1000) } : {}),
      ...(one && one.coolsAt > at ? { coolsIn: Math.ceil((one.coolsAt - at) / 1000) } : {}),
      ...(one && one.endsAt > at ? { endsIn: Math.ceil((one.endsAt - at) / 1000) } : {}),
      ...(one?.problem ? { problem: one.problem } : {}),
    };
  }

  /** Empties a spawner and fills it again at once, its stages and cooldown begun afresh. */
  function respawn(id: number): boolean {
    const spawner = engine.spawner(id);
    if (!spawner) return false;
    clearOut(id);
    const one = keptOf(id);
    Object.assign(one, {
      nextAt: 0,
      due: [],
      stage: 0,
      stageKills: 0,
      triggered: false,
      filling: false,
      coolsAt: 0,
      endsAt: 0,
      asleep: false,
      aloneSince: 0,
      unplaceableUntil: 0,
      unplaced: false,
    });
    forgetStage(id);
    needy.add(id);
    return true;
  }

  /** What a spawner has out, by serial. */
  const outOfSpawner = (id: number): number[] => [...(kept.get(id)?.out.keys() ?? [])];

  // ---- wiring -------------------------------------------------------------------------------

  // What was lying when the scripts were read again, before anything is made.
  adoptLying();
  every(1, () => {
    tendSpawners();
    keepLying();
  });
  every(1, lookForSleepers);
  every(5, lookAtItems);
  every(60, lookAtTimes);
  onPlaced(playerAt);

  for (const spawner of engine.spawners()) file(spawner);

  on('spawner.added', (data) => {
    const id = data['id'];
    if (typeof id !== 'number') return;
    const spawner = engine.spawner(id);
    if (spawner) file(spawner);
    needy.add(id);
  });
  // One changed: a new kind, place, range or spec makes what it has again; fewer to keep takes the newest away;
  // and it is looked at again at once.
  on('spawner.changed', (data) => {
    const id = data['id'];
    const before = data['before'] as Record<string, unknown> | undefined;
    if (typeof id !== 'number' || !before) return;
    const spawner = engine.spawner(id);
    if (spawner) file(spawner);
    // What only names it (its file name, name, notes, tags, where it came from) makes nothing again.
    const making = (spec: unknown): string => {
      const { uid, name, notes, tags, source, ...rest } = (spec ?? {}) as SpawnerSpec;
      void [uid, name, notes, tags, source];
      return JSON.stringify(rest);
    };
    const remade =
      ['kind', 'map', 'x', 'y', 'z', 'range'].some((key) => data[key] !== before[key]) ||
      making(data['spec']) !== making(before['spec']);
    if (remade) respawn(id);
    else {
      const one = kept.get(id);
      const count = typeof data['count'] === 'number' ? data['count'] : 0;
      if (one) {
        for (const serial of [...one.out.keys()].slice(count)) {
          const being = shard.being(serial);
          if (being) engine.remove(being);
          else shard.thing(serial)?.remove();
          one.out.delete(serial);
          one.items.delete(serial);
        }
        one.nextAt = 0;
        one.due = [];
      }
    }
    needy.add(id);
  });
  on('spawner.removed', (data) => {
    const id = data['id'];
    if (typeof id !== 'number') return;
    needy.delete(id);
    unfile(id);
    timed.delete(id);
    clearSpawner(id);
  });
  // A creature of a spawner's killed: counted as a kill (taken away or tamed is counted as left, by `left`).
  on('mobile.death', (data) => {
    const victim = data['victim'] as { serial?: number } | undefined;
    const serial = victim?.serial;
    if (typeof serial !== 'number') return;
    const being = shard.being(serial);
    const id = (being as Creature | undefined)?.spawner;
    if (id !== undefined && kept.get(id)?.out.has(serial)) left(id, serial, true);
  });

  return {
    /** Something of a spawner's has left it, not killed (taken away, tamed): it may make another in a while. */
    leftSpawner(self: Creature): void {
      if (self.spawner !== undefined) left(self.spawner, self.serial, false);
    },
    /** A creature has become another: the new one takes the old one's place among its spawner's. */
    succeed(old: Creature, made: Creature): void {
      const id = old.spawner;
      if (id === undefined || made.spawner !== id) return;
      const one = kept.get(id);
      const index = one?.out.get(old.serial);
      if (one && index !== undefined) {
        one.out.delete(old.serial);
        one.out.set(made.serial, index);
      }
    },
    /** Whatever was alive when the scripts were last read: picked up here. */
    adopt(creature: Creature): void {
      const id = creature.spawner;
      if (id === undefined || creature.masterSerial !== undefined) return;
      const spawner = engine.spawner(id);
      if (!spawner) return;
      const entries = entriesOf(spawner);
      const one = keptOf(id);
      const ofKind = (entry: SpawnEntry): boolean =>
        !entry.item && keyOf(entry.kind) === creature.kind;
      // Of the stage it is on (kept over the restart), where one of its kind is; else the first of its kind.
      const onStage =
        spawner.spec?.mode === 'stages'
          ? entries.findIndex((entry) => ofKind(entry) && (entry.stage ?? 0) === one.stage)
          : -1;
      const index = onStage >= 0 ? onStage : Math.max(0, entries.findIndex(ofKind));
      one.out.set(creature.serial, index);
      timeAfresh(spawner, one);
    },
    clearSpawner,
    holdSpawners,
    releaseSpawners,
    isHeld,
    status,
    respawn,
    outOfSpawner,
  };
}

export type Spawning = ReturnType<typeof spawning>;
