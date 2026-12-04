import type { Creature, Spot } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Waves: a horde that comes in waves. Each wave is groups of one kind of creature, so many of them
 * a little apart, each group after the one before; they come onto the field as their time comes,
 * while the field has room for them, and the wave is held once every one of it has come and none
 * is left. Between waves the party rests, for so long or until the game calls the next on.
 *
 * A game takes it up once, as it begins (`waves(g, spec)`), and says what each wave is. Who is of
 * the wave and how many are left may be the game's own (`spawn`, `alive`): a game that splits a
 * slime in two, or counts every creature on the field, says so; else the waves keep their own count
 * of those they brought.
 */

/** Where the horde comes onto the field from. */
export type SpawnFrom<R> =
  /** Round the field's edge, within the tiles never stood on (`fields.edge`): a spot at random. */
  | 'edge'
  /** Anywhere on the field, within its edge: a spot at random. */
  | 'anywhere'
  /** These spots, one after another through the wave. */
  | readonly Spot[]
  /** The game's own spot for the wave's so-manyth to come (from 0): nothing for none yet. */
  | ((run: R, index: number) => Spot | undefined);

/** A group of a wave: so many of one kind, a little apart. */
export interface WaveGroup<R = unknown> {
  /** The creature kind (or the game's own key for one, where the game spawns them itself). */
  kind: string;
  count: number;
  /** Seconds between one of the group and the next: 1 if not said. */
  gap?: number;
  /** Seconds the next group waits after this one's last gap runs out: 2 if not said. */
  after?: number;
  /** A great one: the game may say so as the wave begins. */
  boss?: boolean;
  /** Where this group comes from, if not where the rest do. */
  from?: SpawnFrom<R>;
}

/** What the waves tell the game of one coming onto the field, for its own spawn. */
export interface WaveSpawn {
  wave: number;
  boss: boolean;
  /** How much tougher than its own numbers: the wave's toughness, times the party's. */
  toughness: number;
  /** Its place among those of the wave, from 0. */
  index: number;
}

export interface WavesSpec<R> {
  /** The groups of wave `wave` (from 1). None: there is no such wave, and none begins. */
  waves(wave: number, run: R): readonly WaveGroup<R>[];
  /** Where the horde comes from: round the field's edge if not said. */
  from?: SpawnFrom<R>;
  /** The most of the horde on the field at once: the rest wait until there is room. No limit if not said. */
  most?: number | ((run: R) => number);
  /**
   * For each in the party past the first: so much more of each group (`count`, 0 if not said),
   * and so much tougher (`hits`, 0.5 if not said). The party counted as each wave begins, and as
   * each one comes.
   */
  party?: { count?: number; hits?: number };
  /** How much tougher the horde of a wave is than its own numbers, before the party's: 1 if not said. */
  toughness?(run: R, wave: number): number;
  /**
   * One of the horde onto the field: the creature, or nothing if it could not come (it is tried
   * again a little later, a few times). Spawned in the run's instance, its hit points times its
   * toughness, if not said.
   */
  spawn?(run: R, kind: string, at: Spot, how: WaveSpawn): Creature | undefined;
  /** One has come (by the waves' own spawn or the game's). */
  spawned?(run: R, creature: Creature, how: WaveSpawn): void;
  /** How many of the horde are still about: those the waves brought, not gone, if not said. */
  alive?(run: R): number;
  /** Seconds before the first of a wave comes, as it begins: 1 if not said. */
  lead?: number;
  /** Seconds between the waves' own ticks: 0.25 if not said. `false`: the game calls `tick` itself, from its own. */
  pace?: number | false;
  /** Seconds of rest after a wave is held, before the next begins by itself. The game begins each if not said. */
  rest?: number | ((run: R, held: number) => number);
  /** A kind, so many of it, in words: "12 giant rats". The kind and the count if not said. */
  name?(kind: string, count: number): string;
  /** A wave has begun. */
  started?(run: R, wave: number, groups: readonly WaveGroup<R>[]): void;
  /** A wave is held: every one of it has come, and none is left. */
  cleared?(run: R, wave: number): void;
}

export interface Waves<R> {
  /** The next wave begins now (or wave `wave`): whether there is one. Any of the last still to come come too. */
  start(run: R, wave?: number): boolean;
  /** The next wave begins by itself in so many seconds (the first, as a run begins). */
  wait(run: R, seconds: number): void;
  /** Seconds until the next wave begins by itself, or nothing if none is waited for. */
  restLeft(run: R): number | null;
  /** The wave on now, or the last held: 0 before the first. */
  wave(run: R): number;
  /** Sets the wave last held, between waves: the next is the one after. Whether it could be. */
  set(run: R, wave: number): boolean;
  /** How many of the wave are still to come. */
  coming(run: R): number;
  /** How many of the horde are on the field. */
  onField(run: R): number;
  /** No wave is on: before the first, or between two. */
  between(run: R): boolean;
  /** A wave's groups in words: "12 giant rats, 8 orcs". */
  words(groups: readonly WaveGroup<R>[]): string;
  /** The groups of a wave, as the game says them. */
  groups(run: R, wave: number): readonly WaveGroup<R>[];
  /** One the game took away itself: no longer counted as of the wave. */
  forget(run: R, serial: number): void;
  /** No more of the wave comes, and no wave begins by itself. */
  stop(run: R): void;
  /** The waves' work for a run, now: for a game that ticks them itself (`pace: false`). */
  tick(run: R): void;
}

/** One of a wave waiting to come. */
interface Queued<R> {
  kind: string;
  at: number;
  boss: boolean;
  index: number;
  from: SpawnFrom<R> | undefined;
  tries: number;
}

interface WaveState<R> {
  wave: number;
  on: boolean;
  queue: Queued<R>[];
  /** Those the waves brought, by serial. */
  brought: Map<number, Creature>;
  /** When the next wave begins by itself. */
  nextAt?: number;
}

/** How many times one that could not come is tried again, half a second apart, before it is let go. */
const TRIES = 4;

/** Takes up waves for a game's runs. Call it once, as the game begins. */
export function waves<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: WavesSpec<R>,
): Waves<R> {
  const { engine } = g.tools;
  const states = new WeakMap<R, WaveState<R>>();
  const stateOf = (run: R): WaveState<R> => {
    let state = states.get(run);
    if (!state) states.set(run, (state = { wave: 0, on: false, queue: [], brought: new Map() }));
    return state;
  };
  const partyOf = (run: R): number => Math.max(1, g.present(run).length);
  const most = (run: R): number =>
    typeof spec.most === 'function' ? spec.most(run) : (spec.most ?? Infinity);
  const alive = (run: R): number => {
    if (spec.alive) return spec.alive(run);
    const { brought } = stateOf(run);
    for (const [serial, creature] of brought) if (creature.gone) brought.delete(serial);
    return brought.size;
  };
  const groups = (run: R, wave: number): readonly WaveGroup<R>[] =>
    wave >= 1 ? spec.waves(wave, run) : [];

  function start(run: R, wave?: number): boolean {
    if (run.ending) return false;
    const state = stateOf(run);
    const number = wave ?? state.wave + 1;
    const list = groups(run, number);
    if (list.length === 0) return false;
    state.wave = number;
    state.on = true;
    delete state.nextAt;
    const more = 1 + (spec.party?.count ?? 0) * (partyOf(run) - 1);
    let at = engine.now() + (spec.lead ?? 1);
    let index = state.queue.length;
    for (const group of list) {
      const gap = group.gap ?? 1;
      const count = Math.max(0, Math.round(group.count * more));
      for (let i = 0; i < count; i++)
        state.queue.push({
          kind: group.kind,
          at: at + i * gap,
          boss: group.boss === true,
          index: index++,
          from: group.from ?? spec.from,
          tries: 0,
        });
      at += count * gap + (group.after ?? 2);
    }
    state.queue.sort((a, b) => a.at - b.at);
    spec.started?.(run, number, list);
    return true;
  }

  /** A spot at random within the field's edge: round its rim, or anywhere on it. */
  function randomSpot(run: R, rim: boolean): Spot | undefined {
    const room = run.instance.room;
    const edge = g.spec.fields.edge ?? 0;
    const x0 = room.x + edge;
    const y0 = room.y + edge;
    const width = room.width - 2 * edge;
    const height = room.height - 2 * edge;
    if (width <= 0 || height <= 0) return undefined;
    for (let tries = 0; tries < 8; tries++) {
      let x = x0 + Math.floor(Math.random() * width);
      let y = y0 + Math.floor(Math.random() * height);
      if (rim) {
        const side = Math.floor(Math.random() * 4);
        if (side === 0) y = y0;
        else if (side === 1) y = y0 + height - 1;
        else if (side === 2) x = x0;
        else x = x0 + width - 1;
      }
      const z = engine.standableZ({ map: room.map, x, y });
      if (z !== undefined) return { map: room.map, x, y, z };
    }
    return undefined;
  }
  function spotFor(run: R, one: Queued<R>): Spot | undefined {
    const from = one.from ?? 'edge';
    if (from === 'edge' || from === 'anywhere') return randomSpot(run, from === 'edge');
    if (typeof from === 'function') return from(run, one.index);
    return from.length > 0 ? from[one.index % from.length] : undefined;
  }

  function bring(run: R, state: WaveState<R>, one: Queued<R>): boolean {
    const at = spotFor(run, one);
    if (!at) return false;
    const party = partyOf(run);
    const how: WaveSpawn = {
      wave: state.wave,
      boss: one.boss,
      toughness:
        (spec.toughness?.(run, state.wave) ?? 1) * (1 + (spec.party?.hits ?? 0.5) * (party - 1)),
      index: one.index,
    };
    let creature: Creature | undefined;
    if (spec.spawn) creature = spec.spawn(run, one.kind, at, how);
    else {
      creature = run.instance.spawn(one.kind, at)[0];
      if (creature && how.toughness !== 1) {
        const hits = Math.max(1, Math.round(creature.hitsMax * how.toughness));
        creature.setHitsMax(hits);
        creature.setHits(hits);
      }
    }
    if (!creature) return false;
    state.brought.set(creature.serial, creature);
    spec.spawned?.(run, creature, how);
    return true;
  }

  function tick(run: R): void {
    if (run.ending) return;
    const state = stateOf(run);
    const now = engine.now();
    if (!state.on) {
      if (state.nextAt === undefined || now < state.nextAt) return;
      if (!start(run)) {
        delete state.nextAt;
        return;
      }
    }
    // The horde still to come, as each one's time comes, while there is room on the field.
    while (state.queue.length > 0 && state.queue[0]!.at <= now) {
      if (run.ending) return;
      if (alive(run) >= most(run)) break;
      const next = state.queue.shift()!;
      if (bring(run, state, next)) continue;
      // Could not come: tried again a little later, a few times, then let go.
      if (++next.tries < TRIES) {
        next.at = now + 0.5;
        state.queue.push(next);
        state.queue.sort((a, b) => a.at - b.at);
        break;
      }
    }
    if (run.ending || !state.on) return;
    if (state.queue.length === 0 && alive(run) === 0) held(run, state);
  }

  function held(run: R, state: WaveState<R>): void {
    state.on = false;
    const wave = state.wave;
    spec.cleared?.(run, wave);
    // Rest, unless the run ended or the game began the next itself.
    if (run.ending || state.on || state.wave !== wave || spec.rest === undefined) return;
    const seconds = typeof spec.rest === 'function' ? spec.rest(run, wave) : spec.rest;
    state.nextAt = engine.now() + seconds;
  }

  if (spec.pace !== false)
    g.tools.every(spec.pace ?? 0.25, () => {
      for (const run of [...g.runs.values()])
        engine.attempt(`${g.spec.system} waves, field ${run.field.number}`, () => tick(run));
    });

  const words = (list: readonly WaveGroup<R>[]): string =>
    list
      .filter((group) => group.count > 0)
      .map(({ kind, count }) => spec.name?.(kind, count) ?? `${count} ${kind}`)
      .join(', ');

  const restLeft = (run: R): number | null => {
    const at = states.get(run)?.nextAt;
    return at === undefined ? null : Math.max(0, at - engine.now());
  };

  g.part({
    name: 'waves',
    line: (run) => {
      const state = states.get(run);
      if (!state) return null;
      const left = restLeft(run);
      const next = left === null ? '' : `, the next in ${Math.ceil(left)}s`;
      if (state.on)
        return `Wave ${state.wave}: ${state.queue.length} to come, ${alive(run)} on the field`;
      return state.wave === 0
        ? `Before the first wave${next}`
        : `Between waves (wave ${state.wave} held${next})`;
    },
    view: (run) => {
      const state = states.get(run);
      if (!state) return null;
      const left = restLeft(run);
      return {
        wave: state.wave,
        between: !state.on,
        coming: state.queue.length,
        onField: alive(run),
        nextIn: left === null ? null : Math.ceil(left),
      };
    },
    ended: (run) => void states.delete(run),
  });

  return {
    start,
    wait: (run, seconds) => {
      if (run.ending) return;
      stateOf(run).nextAt = engine.now() + seconds;
    },
    restLeft,
    wave: (run) => states.get(run)?.wave ?? 0,
    set: (run, wave) => {
      const state = stateOf(run);
      if (state.on) return false;
      state.wave = Math.max(0, Math.round(wave));
      return true;
    },
    coming: (run) => states.get(run)?.queue.length ?? 0,
    onField: (run) => alive(run),
    between: (run) => !(states.get(run)?.on ?? false),
    words,
    groups,
    forget: (run, serial) => void states.get(run)?.brought.delete(serial),
    stop: (run) => {
      const state = states.get(run);
      if (!state) return;
      state.queue.length = 0;
      state.on = false;
      delete state.nextAt;
    },
    tick,
  };
}
