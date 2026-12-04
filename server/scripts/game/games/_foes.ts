import type { Creature, Spot } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { apart } from './_area.ts';

/**
 * Foes: the creatures of a run that are the run's own (a horde, a boss, a treasure imp), each with
 * the game's own numbers beside what every such creature has. Made on the run's field, harmed and
 * slain by the game's rules, taken off the field as they are slain, get away or the run ends.
 *
 * A game takes it up once, as it begins (`foes(g, spec)`). A foe is the game's own record (its
 * name, its harm, its sound: whatever the game gives as `data`) with the block's fields laid over
 * it: so the game reads `foe.damage` as it always did, and `foe.creature`, `foe.boss` beside it.
 *
 * What one foe may carry beside the game's own:
 * - harm by kind, in the game's proportion (`takes`): armour halving blows, a ward halving magic,
 *   nothing at all for one out of reach; at least 1 whatever is taken, and slain at 0 hits;
 * - effects over time: poison (so much a second, until, credited to whoever laid it), slowed
 *   (by a share of its pace, until), held fast (until: it neither moves nor strikes), mending those
 *   about it (`heals`), and any of the game's own by a key, every so many seconds;
 * - getting away after so long (`escapes`, the game's `escaped` told), and a boss's phases at
 *   shares of its hits (the game's `phase` told once each).
 *
 * Effects over time, and getting away, are looked at every quarter second (`pace`), or as the
 * game's own round calls `tick` (`pace: false`). What it costs each look: one pass over the run's
 * foes, doing nothing for one with no effect on it.
 */

/** What every foe has, laid over the game's own record. Changed only through the block. */
export interface FoeCore<R> {
  readonly serial: number;
  readonly run: R;
  /** The kind it was made as: the game's own key. */
  readonly kind: string;
  readonly creature: Creature;
  readonly boss: boolean;
  /** When it came, by the game's clock. */
  readonly born: number;
  /** For one that gets away: when. */
  readonly escapesAt: number | undefined;
  /** Held fast until then: it neither moves nor strikes. */
  readonly heldUntil: number;
  /** How many of its phases it has gone into. */
  readonly phase: number;
  /** Poisoned: so much a second, until when, the next second's harm, and whose it was. */
  readonly poison:
    { readonly each: number; readonly until: number; readonly nextAt: number } | undefined;
  /** Slowed: by what share of its pace, until when. */
  readonly slow: { readonly share: number; readonly until: number } | undefined;
}

/** A foe: the game's own record `F`, with what every foe has. */
export type Foe<R, F> = FoeCore<R> & F;

/** What is done to one harmed, for the game's own counting and showing. */
export interface FoeHit<B> {
  /** The harm asked for, before its share. */
  amount: number;
  /** The harm done: the share of it it takes, at least 1. */
  harm: number;
  /** As much of it as it had hits for: the harm that counted. */
  dealt: number;
  kind: string;
  by: B | undefined;
  /** It is slain by it (told before it is slain), or not (told after its hits are set). */
  slain: boolean;
}

/** How a foe mends those about it, of its own accord. */
export interface Heals {
  /** Seconds between its mendings, the first so many after it comes. */
  every: number;
  /** How far about it (tiles, either way). Itself too. */
  reach: number;
  /** So much of each one's hits, rounded up. */
  share: number;
}

export interface FoeSpawn {
  /** Its hit points (rounded, at least 1). Left as its kind made it if not said. */
  hits?: number;
  boss?: boolean;
  /** It gets away after so many seconds. */
  escapes?: number;
  /** Shares of its hits (largest first) at which it goes into its next phase: [0.5] for one at half. */
  phases?: readonly number[];
  heals?: Heals;
  /**
   * Where the field is full: one already there (the game's `replaceable`) is taken off for it, if
   * this spot can be stood on. Else, full, it does not come.
   */
  room?: boolean;
}

export interface FoesSpec<R, F, B> {
  /** Makes the creature at a spot: the run's instance spawning its kind if not said. Nothing: it does not come. */
  make?(run: R, kind: string, at: Spot): Creature | undefined;
  /** The system that steers them, as the creatures system asks (`steeredBy`). Not set if not said. */
  steeredBy?: string;
  /** The most on a run's field at once. No limit if not said. */
  most?: number | ((run: R) => number);
  /** Which may be taken off for one coming with `room`: any but a boss or one that gets away, if not said. */
  replaceable?(foe: Foe<R, F>): boolean;
  /** Of those over the most (`trim`), which go first: before 0 for `a`. Bosses last, then the oldest first, if not said. */
  dropFirst?(a: Foe<R, F>, b: Foe<R, F>): number;
  /** Its share of harm of a kind: 1 if not said; 0 or less takes none at all. */
  takes?(foe: Foe<R, F>, kind: string): number;
  /** Where it was slain: the sparkle (0x3728 if not said), its dying cry (none if not said), and how often a cry may sound (0.15 s if not said; 0 for every one). */
  death?: { graphic?: number; cry?(foe: Foe<R, F>): number | undefined; gap?: number };
  /** The waves it may have come by: told as one is taken off. */
  waves?: { forget(run: R, serial: number): void };
  /** Seconds between looks at effects and getting away: 0.25 if not said. False: the game calls `tick` from its own round. */
  pace?: number | false;
  /** Whether the run holds still now: no effect works, and none gets away meanwhile. */
  still?(run: R): boolean;
  /** Whether `tick` sees those whose time is up away (true if not said). False: the game's steering (`flee`, `sweep`) does. */
  escapeOnTick?: boolean;
  /** One has come (after its record is made). */
  spawned?(run: R, foe: Foe<R, F>): void;
  /** One harmed: told before it is slain, or after its hits are set. */
  harmed?(run: R, foe: Foe<R, F>, hit: FoeHit<B>): void;
  /** One slain, by whom, where it stood: after it is taken off. */
  slain?(run: R, foe: Foe<R, F>, by: B | undefined, at: Spot): void;
  /** One gets away: told before it is taken off. */
  escaped?(run: R, foe: Foe<R, F>): void;
  /** One into its next phase (`phase`, from 1), at so much of its hits. */
  phase?(run: R, foe: Foe<R, F>, phase: number, share: number): void;
  /** One mended those about it (any at all). */
  healed?(run: R, foe: Foe<R, F>, mended: readonly Foe<R, F>[]): void;
  /** In words, for the panel: "12 on the field" and so on. Plain if not said. */
  name?: { one: string; many: string };
}

/** One of the game's own effects on a foe, by its key. */
export interface FoeEffect<R, F> {
  /** Seconds between its doings, the first so many from now. */
  every: number;
  /** Seconds it lasts: until taken off if not said. */
  lasts?: number;
  does(run: R, foe: Foe<R, F>): void;
}

/** Told of foes coming and going: for the library's other blocks (steering). */
export interface FoesListener<R, F> {
  spawned?(run: R, foe: Foe<R, F>): void;
  forgotten?(run: R, foe: Foe<R, F>): void;
}

export interface Foes<R, F, B = unknown> {
  /** One onto the field, the game's record with the block's laid over it. Nothing if it could not come. */
  spawn(
    run: R,
    kind: string,
    at: Spot,
    data: F | ((creature: Creature) => F),
    options?: FoeSpawn,
  ): Foe<R, F> | undefined;
  /** The run's foes, by serial, oldest first: live, not a copy. */
  of(run: R): ReadonlyMap<number, Foe<R, F>>;
  /** One by its serial, on whatever run. */
  get(serial: number): Foe<R, F> | undefined;
  has(serial: number): boolean;
  count(run: R): number;
  /** The most the field holds. */
  most(run: R): number;
  /** Whether the field holds as many as it may. */
  full(run: R): boolean;
  /** Takes off those over the most, by the game's order. */
  trim(run: R): void;
  /** Takes one off the field, with nothing left behind: no slaying, no credit. */
  forget(run: R, foe: Foe<R, F>): void;
  /** Harms one, by its share of a kind, at least 1: slain at 0 hits. */
  harm(run: R, foe: Foe<R, F>, amount: number, how?: { kind?: string; by?: B }): void;
  /** Slays one outright, credited. */
  slay(run: R, foe: Foe<R, F>, by?: B): void;
  /** How many have been slain on a run. */
  kills(run: R): number;

  /** Poison laid: the worse of it and any already working; its first harm a second after the first poisoning. */
  poison(run: R, foe: Foe<R, F>, poison: { each: number; lasts: number; by?: B }): void;
  /** Slowed by a share of its pace (the more of it and any still working), for so many seconds from now. */
  slow(foe: Foe<R, F>, share: number, lasts: number): void;
  /** The share it is slowed by now: 0 if it is not. */
  slowed(foe: Foe<R, F>): number;
  /** How many times longer its steps take now: 1 if not slowed. */
  slowness(foe: Foe<R, F>): number;
  /** Held fast for so many seconds from now (or longer, if held so already; `replace`: just so long). */
  hold(foe: Foe<R, F>, seconds: number, replace?: boolean): void;
  /** Whether it is held fast now. */
  held(foe: Foe<R, F>): boolean;
  /** One of the game's own effects, in place of any of the same key. */
  effect(run: R, foe: Foe<R, F>, key: string, effect: FoeEffect<R, F>): void;
  /** Takes off an effect of the game's: whether there was one. */
  endEffect(foe: Foe<R, F>, key: string): boolean;
  /** Whether it carries an effect of the game's. */
  hasEffect(foe: Foe<R, F>, key: string): boolean;

  /** Whether it is one that gets away. */
  escaping(foe: Foe<R, F>): boolean;
  /** Whether its time to get away has come. */
  escapeDue(foe: Foe<R, F>): boolean;
  /** It gets away now: the game's `escaped` told, then taken off. */
  escape(run: R, foe: Foe<R, F>): void;

  /** Those within so far of a spot (tiles, either way), nearest first. */
  near(run: R, at: { x: number; y: number }, range: number): Foe<R, F>[];
  /** Where they stand thickest within reach: so many, each with no other chosen within its area. */
  crowds(
    run: R,
    from: { x: number; y: number },
    range: number,
    area: number,
    count: number,
  ): Foe<R, F>[];

  /** Effects and getting away, now: for a game that ticks them itself (`pace: false`). */
  tick(run: R): void;
  /** Told of foes coming and going (the library's steering listens). */
  listen(listener: FoesListener<R, F>): void;
}

/** What the block keeps of a foe beside what it shows. */
interface Held<R, F> extends FoeCore<R> {
  heldUntil: number;
  phase: number;
  escapesAt: number | undefined;
  phases: readonly number[] | undefined;
  poison: { each: number; until: number; nextAt: number; by: unknown } | undefined;
  slow: { share: number; until: number } | undefined;
  heals: (Heals & { nextAt: number }) | undefined;
  effects:
    | Map<string, { every: number; nextAt: number; until?: number; does: FoeEffect<R, F>['does'] }>
    | undefined;
}

interface RunFoes<R, F> {
  foes: Map<number, Foe<R, F>>;
  kills: number;
  /** When one last cried out as it died. */
  lastCry: number;
}

/** Takes up foes for a game's runs. Call it once, as the game begins. */
export function foes<
  R extends GameRun<H>,
  H extends GameHolder,
  F extends object,
  B = unknown,
  O extends string = string,
>(g: Game<R, H, O>, spec: FoesSpec<R, F, B> = {}): Foes<R, F, B> {
  const { engine } = g.tools;
  const ofRun = new Map<R, RunFoes<R, F>>();
  const bySerial = new Map<number, Foe<R, F>>();
  const listeners: FoesListener<R, F>[] = [];
  const EMPTY: ReadonlyMap<number, Foe<R, F>> = new Map();
  const inner = (foe: Foe<R, F>): Held<R, F> => foe as unknown as Held<R, F>;

  const stateOf = (run: R): RunFoes<R, F> => {
    let state = ofRun.get(run);
    if (!state) ofRun.set(run, (state = { foes: new Map(), kills: 0, lastCry: -Infinity }));
    return state;
  };
  const most = (run: R): number =>
    typeof spec.most === 'function' ? spec.most(run) : (spec.most ?? Infinity);
  const count = (run: R): number => ofRun.get(run)?.foes.size ?? 0;
  const present = (run: R, foe: Foe<R, F>): boolean => ofRun.get(run)?.foes.get(foe.serial) === foe;
  const replaceable = (foe: Foe<R, F>): boolean =>
    spec.replaceable ? spec.replaceable(foe) : !foe.boss && foe.escapesAt === undefined;
  const call = (run: R, what: string, fn: () => void): void =>
    void engine.attempt(`${g.spec.system} foes, field ${run.field.number}, ${what}`, fn);

  function forget(run: R, foe: Foe<R, F>): void {
    const state = ofRun.get(run);
    if (!state || state.foes.get(foe.serial) !== foe) {
      if (!foe.creature.gone) foe.creature.remove();
      return;
    }
    state.foes.delete(foe.serial);
    if (bySerial.get(foe.serial) === foe) bySerial.delete(foe.serial);
    spec.waves?.forget(run, foe.serial);
    if (!foe.creature.gone) foe.creature.remove();
    for (const listener of listeners) listener.forgotten?.(run, foe);
  }

  function spawn(
    run: R,
    kind: string,
    at: Spot,
    data: F | ((creature: Creature) => F),
    options: FoeSpawn = {},
  ): Foe<R, F> | undefined {
    if (run.ending) return undefined;
    const state = stateOf(run);
    const full = state.foes.size >= most(run);
    const replaced =
      full && options.room ? [...state.foes.values()].find((foe) => replaceable(foe)) : undefined;
    if (full && !replaced) return undefined;
    // Room made first, so that one coming does not take the field past its most.
    if (replaced) {
      if (engine.standableZ(at) === undefined) return undefined;
      forget(run, replaced);
    }
    const creature = spec.make ? spec.make(run, kind, at) : run.instance.spawn(kind, at)[0];
    if (!creature) return undefined;
    if (options.hits !== undefined) {
      const hits = Math.max(1, Math.round(options.hits));
      creature.setHitsMax(hits);
      creature.setHits(hits);
    }
    if (spec.steeredBy !== undefined) creature.data['steeredBy'] = spec.steeredBy;
    const record = typeof data === 'function' ? (data as (c: Creature) => F)(creature) : data;
    const now = engine.now();
    const core: Held<R, F> = {
      serial: creature.serial,
      run,
      kind,
      creature,
      boss: options.boss === true,
      born: now,
      heldUntil: 0,
      phase: 0,
      // Every field there from the first, so that every foe has the same shape.
      escapesAt: options.escapes !== undefined ? now + options.escapes : undefined,
      phases: options.phases && options.phases.length > 0 ? options.phases : undefined,
      poison: undefined,
      slow: undefined,
      heals: options.heals ? { ...options.heals, nextAt: now + options.heals.every } : undefined,
      effects: undefined,
    };
    const foe = Object.assign(record as object, core) as unknown as Foe<R, F>;
    state.foes.set(creature.serial, foe);
    bySerial.set(creature.serial, foe);
    for (const listener of listeners) listener.spawned?.(run, foe);
    if (spec.spawned) call(run, 'spawned', () => spec.spawned!(run, foe));
    return foe;
  }

  function trim(run: R): void {
    const state = ofRun.get(run);
    if (!state) return;
    const over = state.foes.size - most(run);
    if (over <= 0) return;
    const order =
      spec.dropFirst ?? ((a: Foe<R, F>, b: Foe<R, F>) => Number(a.boss) - Number(b.boss));
    const list = [...state.foes.values()].sort(order);
    for (const foe of list.slice(0, over)) forget(run, foe);
  }

  function slay(run: R, foe: Foe<R, F>, by?: B): void {
    const state = ofRun.get(run);
    if (!state || state.foes.get(foe.serial) !== foe) return;
    const c = foe.creature;
    const at: Spot = { map: c.map, x: c.x, y: c.y, z: c.z };
    const now = engine.now();
    // A puff where it stood, and its dying cry: not a dozen cries at once, when a blast takes a crowd.
    const gap = spec.death?.gap ?? 0.15;
    const cry = gap <= 0 || now - state.lastCry >= gap;
    if (cry) state.lastCry = now;
    const sound = cry ? (spec.death?.cry?.(foe) ?? 0) : 0;
    engine.sparkle(at, spec.death?.graphic ?? 0x3728, sound);
    forget(run, foe);
    state.kills++;
    if (spec.slain) call(run, 'slain', () => spec.slain!(run, foe, by, at));
  }

  function harm(run: R, foe: Foe<R, F>, amount: number, how: { kind?: string; by?: B } = {}): void {
    if (!present(run, foe)) return;
    const c = foe.creature;
    if (c.gone) return forget(run, foe);
    const kind = how.kind ?? 'physical';
    const share = spec.takes ? spec.takes(foe, kind) : 1;
    if (share <= 0) return;
    const harmed = Math.max(1, Math.round(amount * share));
    const left = c.hits - harmed;
    const hit: FoeHit<B> = {
      amount,
      harm: harmed,
      dealt: Math.min(harmed, c.hits),
      kind,
      by: how.by,
      slain: left <= 0,
    };
    if (left <= 0) {
      if (spec.harmed) call(run, 'harmed', () => spec.harmed!(run, foe, hit));
      if (present(run, foe)) slay(run, foe, how.by);
      return;
    }
    c.setHits(left);
    if (spec.harmed) call(run, 'harmed', () => spec.harmed!(run, foe, hit));
    const held = inner(foe);
    // Into its next phase as its hits fall past each share of them.
    while (held.phases && held.phase < held.phases.length && present(run, foe) && !c.gone) {
      const share_ = held.phases[held.phase]!;
      if (c.hits > c.hitsMax * share_) break;
      held.phase++;
      const phase = held.phase;
      if (spec.phase) call(run, 'phase', () => spec.phase!(run, foe, phase, share_));
    }
  }

  function escape(run: R, foe: Foe<R, F>): void {
    if (!present(run, foe)) return;
    if (spec.escaped) call(run, 'escaped', () => spec.escaped!(run, foe));
    forget(run, foe);
  }

  function heal(run: R, foe: Foe<R, F>, now: number): void {
    const held = inner(foe);
    const heals = held.heals;
    if (!heals || now < heals.nextAt) return;
    heals.nextAt = now + heals.every;
    const state = ofRun.get(run)!;
    const mended: Foe<R, F>[] = [];
    for (const other of state.foes.values()) {
      const c = other.creature;
      if (c.gone || c.hits >= c.hitsMax || apart(c, foe.creature) > heals.reach) continue;
      c.setHits(Math.min(c.hitsMax, c.hits + Math.ceil(c.hitsMax * heals.share)));
      mended.push(other);
    }
    if (mended.length > 0 && spec.healed) call(run, 'healed', () => spec.healed!(run, foe, mended));
  }

  /** One foe's effects, as of now: poison first, then its mending, then the game's own. */
  function afflict(run: R, foe: Foe<R, F>, now: number): void {
    const held = inner(foe);
    const poison = held.poison;
    if (poison && now >= poison.nextAt) {
      if (now > poison.until) held.poison = undefined;
      else {
        poison.nextAt = now + 1;
        harm(run, foe, poison.each, { kind: 'poison', by: poison.by as B });
      }
    }
    if (held.heals && present(run, foe)) heal(run, foe, now);
    if (held.effects && held.effects.size > 0) {
      for (const [key, effect] of [...held.effects]) {
        if (!present(run, foe)) return;
        if (held.effects.get(key) !== effect || now < effect.nextAt) continue;
        if (effect.until !== undefined && now > effect.until) {
          held.effects.delete(key);
          continue;
        }
        effect.nextAt = now + effect.every;
        call(run, `effect ${key}`, () => effect.does(run, foe));
      }
    }
  }

  function tick(run: R): void {
    const state = ofRun.get(run);
    if (!state || run.ending || state.foes.size === 0) return;
    if (spec.still?.(run)) return;
    const now = engine.now();
    const escapes = spec.escapeOnTick !== false;
    for (const foe of [...state.foes.values()]) {
      if (run.ending) return;
      if (state.foes.get(foe.serial) !== foe) continue;
      const held = inner(foe);
      if (escapes && held.escapesAt !== undefined && now >= held.escapesAt) {
        escape(run, foe);
        continue;
      }
      if (held.poison || held.heals || held.effects) afflict(run, foe, now);
    }
  }

  if (spec.pace !== false)
    g.tools.every(spec.pace ?? 0.25, () => {
      for (const run of [...ofRun.keys()]) call(run, 'tick', () => tick(run));
    });

  function near(run: R, at: { x: number; y: number }, range: number): Foe<R, F>[] {
    const found: { foe: Foe<R, F>; far: number }[] = [];
    for (const foe of ofRun.get(run)?.foes.values() ?? []) {
      if (foe.creature.gone) continue;
      const far = apart(foe.creature, at);
      if (far <= range) found.push({ foe, far });
    }
    return found.sort((a, b) => a.far - b.far).map((one) => one.foe);
  }

  function crowds(
    run: R,
    from: { x: number; y: number },
    range: number,
    area: number,
    count_: number,
  ): Foe<R, F>[] {
    const close = near(run, from, range);
    const byDensity = close
      .map((foe) => ({
        foe,
        size: close.reduce(
          (size, other) => size + Number(apart(other.creature, foe.creature) <= area),
          0,
        ),
      }))
      .sort((a, b) => b.size - a.size);
    const used = new Set<number>();
    const found: Foe<R, F>[] = [];
    for (const { foe: best } of byDensity) {
      if (found.length >= count_) break;
      if (used.has(best.serial)) continue;
      found.push(best);
      for (const other of close)
        if (apart(other.creature, best.creature) <= area) used.add(other.serial);
    }
    return found;
  }

  const slowed = (foe: Foe<R, F>): number => {
    const slow = inner(foe).slow;
    return slow && engine.now() < slow.until ? slow.share : 0;
  };

  const name = spec.name ?? { one: 'foe', many: 'foes' };
  g.part({
    name: 'foes',
    line: (run) => {
      const state = ofRun.get(run);
      if (!state) return null;
      const all = [...state.foes.values()];
      const now = engine.now();
      const n = all.length;
      const words = [`${n} ${n === 1 ? name.one : name.many} on the field`];
      const bosses = all.filter((foe) => foe.boss).length;
      if (bosses > 0) words.push(`${bosses} ${bosses === 1 ? 'boss' : 'bosses'}`);
      const poisoned = all.filter((foe) => inner(foe).poison && now <= foe.poison!.until).length;
      if (poisoned > 0) words.push(`${poisoned} poisoned`);
      const slowedNow = all.filter((foe) => foe.slow && now < foe.slow.until).length;
      if (slowedNow > 0) words.push(`${slowedNow} slowed`);
      const heldNow = all.filter((foe) => now < foe.heldUntil).length;
      if (heldNow > 0) words.push(`${heldNow} held`);
      const escaping = all.filter((foe) => foe.escapesAt !== undefined).length;
      if (escaping > 0) words.push(`${escaping} getting away`);
      words.push(`${state.kills} slain`);
      return words.join(', ');
    },
    view: (run) => {
      const state = ofRun.get(run);
      if (!state) return null;
      const all = [...state.foes.values()];
      const now = engine.now();
      return {
        onField: all.length,
        most: Number.isFinite(most(run)) ? most(run) : null,
        bosses: all.filter((foe) => foe.boss).length,
        poisoned: all.filter((foe) => foe.poison && now <= foe.poison.until).length,
        slowed: all.filter((foe) => foe.slow && now < foe.slow.until).length,
        held: all.filter((foe) => now < foe.heldUntil).length,
        escaping: all.filter((foe) => foe.escapesAt !== undefined).length,
        kills: state.kills,
      };
    },
    // Every one of the run's taken off the field, and what was held of it let go.
    ended: (run) => {
      const state = ofRun.get(run);
      if (!state) return;
      for (const foe of [...state.foes.values()]) forget(run, foe);
      ofRun.delete(run);
    },
  });

  return {
    spawn,
    of: (run) => ofRun.get(run)?.foes ?? EMPTY,
    get: (serial) => bySerial.get(serial),
    has: (serial) => bySerial.has(serial),
    count,
    most,
    full: (run) => count(run) >= most(run),
    trim,
    forget,
    harm,
    slay: (run, foe, by) => slay(run, foe, by),
    kills: (run) => ofRun.get(run)?.kills ?? 0,

    poison(run, foe, { each, lasts, by }) {
      if (!present(run, foe)) return;
      const held = inner(foe);
      const now = engine.now();
      const before = held.poison;
      const working = before !== undefined && now <= before.until;
      held.poison = {
        each: Math.max(each, working ? before.each : 0),
        until: now + lasts,
        nextAt: working ? before.nextAt : now + 1,
        by,
      };
    },
    slow(foe, share, lasts) {
      const held = inner(foe);
      const now = engine.now();
      const still = held.slow !== undefined && now < held.slow.until;
      held.slow = { share: Math.max(share, still ? held.slow!.share : 0), until: now + lasts };
    },
    slowed,
    slowness: (foe) => {
      const share = slowed(foe);
      return share > 0 ? 1 / (1 - share) : 1;
    },
    hold(foe, seconds, replace = false) {
      const held = inner(foe);
      const until = engine.now() + seconds;
      held.heldUntil = replace ? until : Math.max(held.heldUntil, until);
    },
    held: (foe) => engine.now() < foe.heldUntil,
    effect(run, foe, key, effect) {
      if (!present(run, foe)) return;
      const held = inner(foe);
      const now = engine.now();
      (held.effects ??= new Map()).set(key, {
        every: Math.max(0.05, effect.every),
        nextAt: now + Math.max(0.05, effect.every),
        ...(effect.lasts !== undefined ? { until: now + effect.lasts } : {}),
        does: effect.does,
      });
    },
    endEffect: (foe, key) => inner(foe).effects?.delete(key) ?? false,
    hasEffect: (foe, key) => inner(foe).effects?.has(key) ?? false,

    escaping: (foe) => foe.escapesAt !== undefined,
    escapeDue: (foe) => foe.escapesAt !== undefined && engine.now() >= foe.escapesAt,
    escape,

    near,
    crowds,
    tick,
    listen: (listener) => void listeners.push(listener),
  };
}
