import type { Being, Spot, Thing } from '@uojs/server/scripting';
import { explosion, look, missile, play, type Fx } from '../_fx/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { apart, wayTowards } from './_area.ts';

/**
 * Attacks: things on a run's field that strike on their own, each as often as its pace lets it. A
 * survivor's weapons, a tower or a hired archer built by the keep, a creature fighting for the
 * party. Each attacker is of a kind the game describes: how often it strikes, how far it reaches
 * (and how near it may not), whom it aims at first and how many, and what a strike does. The strike
 * itself is the game's own (its looks, its sounds, the order it harms in), put together from the
 * ways the block gives: the nearest so many, those about a spot, those along a line, a bolt leaping
 * from one to the next, blades going round, a patch of fire burning a while, fire falling from the
 * sky. Harm and lasting effects (poison, a chill, held fast) go through the game's own hooks, so the
 * run's creatures (`foes`) take them by their own rules.
 *
 * What it strikes at is the game's own list (`targets`: usually its foes on the run). A game's
 * powers (fire called down on a spot, a staff's strike) use the same ways at once, and the party's
 * powers each wait their own while (`rest`).
 *
 * Striking goes on by itself each quarter of a second (or as the game's own round calls `tick`,
 * `pace: false`, which is what a game does that must strike in a set order with its other doings).
 * An attacker strikes when its time has come; one whose kind `idle: 'wait'`s stays ready until
 * something comes within its reach. What it costs each tick: nothing for one not ready; for one
 * that is, one pass over the targets for each choice it makes.
 */

type At = { x: number; y: number };

/** Whom an attacker strikes first. */
export type Aim<R, T, A> =
  /** The nearest to where it strikes from. */
  | 'nearest'
  /** The farthest within its reach. */
  | 'farthest'
  /** The most hit points (ties by `ties`). */
  | 'strongest'
  /** The fewest hit points (ties by `ties`). */
  | 'weakest'
  /** Furthest along its way (least `progress` left), as a keep's defence would. */
  | 'first'
  /** Least far along its way. */
  | 'last'
  /** Any, by chance, from those in reach. */
  | 'random'
  /** The game's own: given those in reach, nearest first. */
  | ((run: R, near: readonly T[], attacker: Attacker<A>) => T[]);

/** Something lasting laid on a target: poison eating at it, a chill slowing it, held fast. The game's own kinds too. */
export interface Effect {
  /** `poison` (`amount` a second), `slow` (`amount` a share of its pace), `hold`, or the game's own. */
  kind: string;
  amount?: number;
  /** Seconds it lasts. */
  lasts: number;
}

/** Who harmed, for the game's hooks: the attacker (none for a power), the weapon's name for a tally, the kind of harm. */
export interface Harming<A> {
  by: Attacker<A> | undefined;
  /** What did it: the attacker's kind, a patch's key, a power's. */
  source: string;
  /** The kind of harm, for resistances (`physical`, `magic`, `poison`...): the attack kind's, if it says. */
  kind: string | undefined;
  now: number;
}

/** A patch's or a blade's own memory, given by the game where it keeps it itself. */
export interface OrbitState {
  /** Where the first blade is, in radians. */
  angle: number;
  /** When each target (by serial) may be cut again. */
  cut: Map<number, number>;
}

/** One that strikes. Change it through `arm` and `set`. */
export interface Attacker<A> {
  /** The game's own name for it on the run: a weapon's `<serial>:<key>`, a built thing's serial. */
  readonly id: string | number;
  /** Its kind's key. */
  readonly key: string;
  /** Whose it is (a holder's serial), if anyone's. */
  readonly owner: number | undefined;
  /** Its level or rank, from 1. */
  readonly level: number;
  /** The game's own record of it (a built defence). */
  readonly data: A;
  /** When it may strike again, by the game's clock. */
  readonly readyAt: number;
  /** Whom it aims at, in place of its kind's (a defence set to the strongest). */
  readonly aim: Aim<unknown, unknown, A> | undefined;
  /** Strikes that reached something. */
  readonly struck: number;
  /** Harm it has done, as the game's `harm` told it. */
  readonly dealt: number;
  /** Its blades' memory, for one that goes round (`orbit`). */
  readonly orbit: OrbitState;
}

/** How far a kind reaches: at most, and (a bombard's) at least. */
export interface Reach {
  most: number;
  least?: number;
}

/** A kind of attacker: how often, how far, at whom, and what a strike does. */
export interface AttackKind<R, T, A> {
  key: string;
  /** Seconds between strikes, before haste: 1 if not said. */
  every?: number | ((run: R, attacker: Attacker<A>, now: number) => number);
  /** Whether the game's `haste` quickens it: yes if not said. */
  hasted?: boolean;
  /** How far it reaches, in tiles (`pick`'s if not said there): unbounded if not said. */
  reach?: number | Reach | ((run: R, attacker: Attacker<A>) => number | Reach);
  /**
   * How far is measured: `square` (tiles, as a step goes, the diagonal as far as the straight) or
   * `round` (straight-line, a half tile allowed for the tile's own width). Square if not said.
   */
  measure?: 'square' | 'round';
  /** Whom it aims at: nearest if not said. The attacker's own (`set`) in place of it. */
  aim?: Aim<R, T, A>;
  /** Whom, among those alike for strongest and weakest: the nearest (if not said) or the first along its way. */
  ties?: 'nearest' | 'first';
  /** How many it picks: all in reach if not said. */
  count?: number | ((run: R, attacker: Attacker<A>) => number);
  /** Those it may strike at all (not those that fly, for a blade). */
  filter?(run: R, target: T, attacker: Attacker<A>): boolean;
  /** The kind of harm it does, as the game's `harm` is told: none if not said. */
  harm?: string;
  /**
   * With nothing to strike: `spend` (if not said) uses its turn all the same, its time set before it
   * strikes; `wait` stays ready, its time set only as the strike calls `spend`.
   */
  idle?: 'spend' | 'wait';
  /** Strikes every tick, with no time between (blades going round): `every` is not read. */
  continuous?: boolean;
  /** The strike: what it aims at, what is seen and heard, whom it harms and in what order. */
  strike(strike: Striking<R, T, A>): void;
}

/** One strike, as its kind's `strike` is given it. */
export interface Striking<R, T, A> {
  readonly run: R;
  readonly attacker: Attacker<A>;
  /** The game's clock as the tick began. */
  readonly now: number;
  /** Seconds a tick stands for (a blade's turning). */
  readonly dt: number;
  /** Where it strikes from. */
  readonly at: Spot | Being;
  /** Who is seen to strike, if anyone (a hired archer, the survivor): the game's `self`. */
  readonly self: Being | undefined;
  /** Seconds until it is ready again, haste and all. */
  readonly every: number;
  /** Its turn used: ready again `every` from now (once, however often called). */
  spend(): void;
  /** Those it aims at, in order, within its reach: its kind's choices, or as said here. */
  pick(options?: PickOptions<R, T, A>): T[];
  /** Harms one, as this attacker (its kind's harm, or as said). What the game said it came to. */
  harm(target: T, amount: number, kind?: string): number;
  /** Lays an effect on one, as this attacker. */
  afflict(target: T, effect: Effect): void;
  /** The block's other ways, for the strike to use. */
  readonly attacks: Attacks<R, T, A>;
}

export interface PickOptions<R, T, A> {
  /** Where from: where it strikes from if not said. */
  from?: At;
  most?: number;
  least?: number;
  measure?: 'square' | 'round';
  aim?: Aim<R, T, A>;
  ties?: 'nearest' | 'first';
  count?: number;
  filter?(target: T): boolean;
}

/** A patch of fire or poison on the ground: it harms what stands on it, so often, until it goes out. */
export interface Patch<A> {
  readonly key: string;
  readonly tiles: readonly At[];
  readonly things: readonly Thing[];
  readonly until: number;
  readonly amount: number;
  readonly by: Attacker<A> | undefined;
}

export interface AttacksSpec<R, T, A> {
  kinds: readonly AttackKind<R, T, A>[];
  /** What may be struck on a run, in the game's own order (usually its foes). Asked at each choice. */
  targets(run: R): Iterable<T>;
  /** The creature a target is: where it stands, its hits, whether it is gone. */
  creature(target: T): Being;
  /** Harm done to one: the game's (usually `foes.harm`). What it came to, if it can say, for the tally. */
  harm(run: R, target: T, amount: number, how: Harming<A>): number | void;
  /** An effect laid on one: the game's (usually `foes`' effects). Nothing is laid if not given. */
  afflict?(run: R, target: T, effect: Effect, how: Harming<A>): void;
  /** Where an attacker strikes from: its owner's being if not said. Nothing: it does not strike now. */
  at?(run: R, attacker: Attacker<A>): Spot | Being | undefined;
  /** Who is seen to strike: its owner's being if not said. */
  self?(run: R, attacker: Attacker<A>): Being | undefined;
  /** How far a target has still to go (for `first` and `last`): less is nearer its goal. */
  progress?(run: R, target: T): number;
  /** The seconds between an attacker's strikes are multiplied by this (less is quicker): 1 if not said. */
  haste?(run: R, attacker: Attacker<A>, now: number): number;
  /** Whether an attacker may strike now (its owner fallen may not): yes if not said. */
  can?(run: R, attacker: Attacker<A>): boolean;
  /** Seconds between ticks: 0.25 if not said. False: the game calls `tick` from its own round. */
  pace?: number | false;
  /** Whether the field holds still now (someone choosing): nothing strikes while it does. */
  still?(run: R): boolean;
  /** Someone leaving a run: their attackers taken away (`remove`, if not said) or kept (`keep`) for the game to read. */
  leave?: 'remove' | 'keep';
  /** The most effects one look shows at once (`play`, `lob`): 200 if not said. */
  most?: number;
  /** The chance for `random` aims: Math.random if not said. */
  random?: () => number;
}

export interface Attacks<R, T, A> {
  // ---- attackers
  /**
   * One that strikes, put on a run (or one already there changed, in its place): of a kind, whose,
   * at what level, ready when. A new one is ready at once if not said; one changed keeps its time.
   */
  arm(
    run: R,
    id: string | number,
    key: string,
    options?: {
      owner?: number;
      level?: number;
      data?: A;
      /** When it is ready, by the game's clock. */
      readyAt?: number;
      /** Ready so many seconds from now, in place of `readyAt`. */
      readyIn?: number;
      aim?: Aim<R, T, A>;
      /** Its blades' memory, carried over from one it grew from. */
      orbit?: OrbitState;
    },
  ): Attacker<A> | undefined;
  /** One changed: its level, its aim, its time, its record. Nothing for no such one. */
  set(
    run: R,
    id: string | number,
    change: { level?: number; aim?: Aim<R, T, A> | undefined; readyAt?: number; data?: A },
  ): Attacker<A> | undefined;
  /** One taken away: what it was. */
  disarm(run: R, id: string | number): Attacker<A> | undefined;
  get(run: R, id: string | number): Attacker<A> | undefined;
  /** A run's attackers in order (whose, if said). */
  of(run: R, owner?: number): Attacker<A>[];
  /** Whether one is ready to strike now. */
  ready(run: R, id: string | number, now?: number): boolean;

  // ---- striking
  /**
   * Those ready strike, in the order put on the run (only one owner's, if said), then the patches
   * burn (unless one owner's, or `patches: false`). Stops as the run ends.
   */
  tick(run: R, options?: { now?: number; dt?: number; owner?: number; patches?: boolean }): void;
  /** One strikes now, ready or not (a staff's strike). Whether it uses its turn: yes if not said. */
  strikeNow(run: R, id: string | number, options?: { now?: number; spend?: boolean }): boolean;
  /** Harm done as an attacker (a familiar's bite), or as a power (no attacker, `source` its name). */
  harm(
    run: R,
    by: Attacker<A> | undefined,
    target: T,
    amount: number,
    options?: { kind?: string; source?: string; now?: number },
  ): number;
  /** An effect laid as an attacker, or as a power. */
  afflict(
    run: R,
    by: Attacker<A> | undefined,
    target: T,
    effect: Effect,
    options?: { source?: string; now?: number },
  ): void;

  // ---- whom
  /** Those within so far of a spot (square), nearest first; alike, in the game's order. */
  near(run: R, at: At, range: number, filter?: (target: T) => boolean): T[];
  /**
   * Those within so far of a spot (square): nearest first, or in the game's own order (`listed`),
   * as a burst harms them.
   */
  around(
    run: R,
    at: At,
    area: number,
    options?: { order?: 'nearest' | 'listed'; filter?: (target: T) => boolean },
  ): T[];
  /** Those standing on any of some tiles, in the game's order (a field of flames). */
  on(run: R, tiles: readonly At[], filter?: (target: T) => boolean): T[];
  /** Where they stand thickest within reach: so many, each with none of the others within its area. */
  crowds(run: R, from: At, range: number, area: number, count: number): T[];
  /**
   * Those on a line from a spot towards one of them, out to so far, nearest first (an energy bolt
   * through every one on it), and the farthest of them along it (where its look flies to).
   */
  line(run: R, from: At, towards: T, range: number, width?: number): { along: T[]; last: T };
  /**
   * A bolt leaping from one to the next nearest not yet struck within `leap`, so many in all. Each
   * struck as it is reached (the next sought from where the last stood), or every one chosen first
   * (`chooseFirst`) and then struck.
   */
  chain(
    run: R,
    first: T,
    options: { count: number; leap: number; chooseFirst?: boolean },
    each: (target: T, index: number) => void,
  ): T[];
  /** Blades going round where it strikes from, cutting what they pass (each not again until `cooldown`). */
  orbit(
    strike: Striking<R, T, A>,
    options: {
      count: number;
      radius: number;
      /** Seconds for a whole turn. */
      period: number;
      cooldown: number;
      /** Seen at each blade (a sparkle). */
      look?(at: Spot): void;
      /** Each one cut: harmed by `amount` if not said. */
      cut?(target: T): void;
      amount?: number;
      /** The game's own memory, in place of the attacker's. */
      state?: OrbitState;
    },
  ): void;

  // ---- lasting
  /** A patch laid on tiles of the field: things made there, harming what stands on it. */
  lay(
    run: R,
    by: Attacker<A> | undefined,
    patch: {
      key: string;
      tiles: readonly At[];
      graphic: number;
      z: number;
      amount: number;
      lasts: number;
      /** Seconds between its harms: 0.5 if not said; the first at once. */
      every?: number;
      now?: number;
    },
  ): Patch<A>;
  /** The patches on a run's field. */
  patches(run: R): readonly Patch<A>[];
  /** The patches burn what stands on them, and those whose time is up go out. */
  burn(run: R, now?: number): void;

  // ---- powers
  /** A power of someone's used: ready again so many seconds from now. */
  rest(run: R, owner: number, key: string, seconds: number, now?: number): void;
  /** When someone's power is ready again, by the game's clock: 0 if it never waited. */
  readyAgain(run: R, owner: number, key: string): number;

  // ---- looks
  /** An effect played as the block plays them (no more than the spec's `most` at once). */
  play(fx: Fx, at: Spot | Being, options?: { target?: Being; most?: number }): void;
  /** Something falling or flung onto a spot, from so far off, bursting into fire if said. */
  lob(
    at: Spot,
    options: {
      graphic: number;
      speed?: number;
      duration?: number;
      sound?: number;
      hue?: number;
      from: { dx: number; dy: number; dz: number };
      /** Bursts into fire so far about where it lands. */
      burst?: number;
      /** What follows its landing, in place of a burst. */
      then?: Fx;
    },
  ): void;
}

export { apart, wayTowards };
/** Straight-line distance. */
export const distance = (a: At, b: At): number => Math.hypot(a.x - b.x, a.y - b.y);
/** Whether a way is within so many turns either side of another (a cleave in front). */
export const within = (facing: number, way: number, turns = 1): boolean =>
  ((way - facing + 8) & 7) <= turns || ((facing - way + 8) & 7) <= turns;
/** Ways fanned out about a facing: straight on, then either side in turn (thrown stars). */
export const fan = (facing: number, count: number): number[] =>
  [0, 1, 7, 2, 6, 3, 5, 4].slice(0, Math.max(0, count)).map((turn) => (facing + turn) & 7);
/** The tiles about a spot: a diamond, or a square. */
export function patchTiles(at: At, area: number, square: boolean): At[] {
  const tiles: At[] = [];
  for (let dx = -area; dx <= area; dx++)
    for (let dy = -area; dy <= area; dy++)
      if (square || Math.abs(dx) + Math.abs(dy) <= area) tiles.push({ x: at.x + dx, y: at.y + dy });
  return tiles;
}

/** Strikes struck within this many seconds count for the panel's rate. */
const RATE_WINDOW = 5;

interface Armed<A> {
  id: string | number;
  key: string;
  owner: number | undefined;
  level: number;
  data: A;
  readyAt: number;
  aim: Aim<unknown, unknown, A> | undefined;
  struck: number;
  dealt: number;
  orbit: OrbitState;
}

interface Laid<A> {
  key: string;
  tiles: At[];
  things: Thing[];
  until: number;
  nextAt: number;
  every: number;
  amount: number;
  by: Attacker<A> | undefined;
}

interface Held<A> {
  attackers: Map<string | number, Armed<A>>;
  patches: Laid<A>[];
  /** When each strike that reached something was, for the rate (the last few seconds' only). */
  strikes: number[];
  /** Powers' times: `<owner>:<key>`. */
  powers: Map<string, number>;
}

/** Takes up attackers for a game's runs. */
export function attacks<
  R extends GameRun<H>,
  H extends GameHolder,
  O extends string,
  T,
  A = undefined,
>(g: Game<R, H, O>, spec: AttacksSpec<R, T, A>): Attacks<R, T, A> {
  const { engine, shard, every } = g.tools;
  const kinds = new Map(spec.kinds.map((kind) => [kind.key, kind]));
  const ofRun = new Map<R, Held<A>>();
  const random = spec.random ?? Math.random;

  const heldOf = (run: R): Held<A> | undefined => {
    if (run.ending) return undefined;
    let held = ofRun.get(run);
    if (!held)
      ofRun.set(
        run,
        (held = { attackers: new Map(), patches: [], strikes: [], powers: new Map() }),
      );
    return held;
  };

  const ownerBeing = (a: Attacker<A>): Being | undefined =>
    a.owner === undefined ? undefined : shard.being(a.owner);
  const atOf = (run: R, a: Attacker<A>): Spot | Being | undefined =>
    spec.at ? spec.at(run, a) : ownerBeing(a);
  const selfOf = (run: R, a: Attacker<A>): Being | undefined =>
    spec.self ? spec.self(run, a) : ownerBeing(a);

  /** Those that may be struck: in the game's order, the gone left out. */
  function* live(run: R): Generator<T> {
    for (const t of spec.targets(run)) if (!spec.creature(t).gone) yield t;
  }

  function near(run: R, at: At, range: number, filter?: (target: T) => boolean): T[] {
    const found: { t: T; far: number }[] = [];
    for (const t of live(run)) {
      if (filter && !filter(t)) continue;
      const far = apart(spec.creature(t), at);
      if (far <= range) found.push({ t, far });
    }
    return found.sort((a, b) => a.far - b.far).map((f) => f.t);
  }

  function shuffle(list: T[]): T[] {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j]!, list[i]!];
    }
    return list;
  }

  const reachOf = (run: R, kind: AttackKind<R, T, A>, a: Attacker<A>): Reach => {
    const r = typeof kind.reach === 'function' ? kind.reach(run, a) : kind.reach;
    return r === undefined ? { most: Infinity } : typeof r === 'number' ? { most: r } : r;
  };

  function pick(
    run: R,
    a: Attacker<A>,
    kind: AttackKind<R, T, A>,
    from: At,
    options: PickOptions<R, T, A> = {},
  ): T[] {
    const reach = reachOf(run, kind, a);
    const most = options.most ?? reach.most;
    const least = options.least ?? reach.least ?? 0;
    const round = (options.measure ?? kind.measure ?? 'square') === 'round';
    const aim = (options.aim ??
      (a.aim as Aim<R, T, A> | undefined) ??
      kind.aim ??
      'nearest') as Aim<R, T, A>;
    const ties = options.ties ?? kind.ties ?? 'nearest';
    const count =
      options.count ??
      (typeof kind.count === 'function' ? kind.count(run, a) : kind.count) ??
      Infinity;
    const at = options.from ?? from;
    const found: { t: T; far: number; left: number }[] = [];
    const needLeft = aim === 'first' || aim === 'last' || ties === 'first';
    for (const t of live(run)) {
      if (kind.filter && !kind.filter(run, t, a)) continue;
      if (options.filter && !options.filter(t)) continue;
      const c = spec.creature(t);
      const far = round ? distance(at, c) : apart(at, c);
      if (far > most + (round ? 0.5 : 0) || far < least) continue;
      found.push({ t, far, left: needLeft ? (spec.progress?.(run, t) ?? 0) : 0 });
    }
    const hits = (f: { t: T }): number => spec.creature(f.t).hits;
    const tie = (x: (typeof found)[number], y: (typeof found)[number]): number =>
      ties === 'first' ? x.left - y.left : x.far - y.far;
    let chosen: T[];
    if (typeof aim === 'function')
      chosen = aim(
        run,
        found.sort((x, y) => x.far - y.far).map((f) => f.t),
        a,
      );
    else if (aim === 'random')
      chosen = shuffle(found.sort((x, y) => x.far - y.far).map((f) => f.t));
    else
      chosen = found
        .sort((x, y) => {
          switch (aim) {
            case 'farthest':
              return y.far - x.far;
            case 'strongest':
              return hits(y) - hits(x) || tie(x, y);
            case 'weakest':
              return hits(x) - hits(y) || tie(x, y);
            case 'first':
              return x.left - y.left;
            case 'last':
              return y.left - x.left;
            default:
              return x.far - y.far;
          }
        })
        .map((f) => f.t);
    return count === Infinity ? chosen : chosen.slice(0, count);
  }

  function harmAs(
    run: R,
    by: Attacker<A> | undefined,
    target: T,
    amount: number,
    how: { kind?: string; source?: string; now?: number } = {},
  ): number {
    const kind = how.kind ?? (by ? kinds.get(by.key)?.harm : undefined);
    const done = spec.harm(run, target, amount, {
      by,
      source: how.source ?? by?.key ?? 'power',
      kind,
      now: how.now ?? engine.now(),
    });
    const came = typeof done === 'number' ? done : 0;
    if (by && came > 0) (by as Armed<A>).dealt += came;
    return came;
  }

  function afflictAs(
    run: R,
    by: Attacker<A> | undefined,
    target: T,
    effect: Effect,
    how: { source?: string; now?: number } = {},
  ): void {
    spec.afflict?.(run, target, effect, {
      by,
      source: how.source ?? by?.key ?? 'power',
      kind: by ? kinds.get(by.key)?.harm : undefined,
      now: how.now ?? engine.now(),
    });
  }

  const everyOf = (run: R, kind: AttackKind<R, T, A>, a: Armed<A>, now: number): number => {
    const base = typeof kind.every === 'function' ? kind.every(run, a, now) : (kind.every ?? 1);
    return kind.hasted === false || !spec.haste ? base : base * spec.haste(run, a, now);
  };

  /** One strikes: its turn used first, or as its strike says (`idle: 'wait'`). Whether it reached anything. */
  function fire(
    run: R,
    held: Held<A>,
    a: Armed<A>,
    kind: AttackKind<R, T, A>,
    now: number,
    dt: number,
    spends = true,
  ): boolean {
    const at = atOf(run, a);
    if (!at) return false;
    const seconds = kind.continuous ? 0 : everyOf(run, kind, a, now);
    let spent = false;
    const spend = (): void => {
      if (spent || !spends || kind.continuous) return;
      spent = true;
      a.readyAt = now + seconds;
    };
    if ((kind.idle ?? 'spend') === 'spend') spend();
    let reached = false;
    const strike: Striking<R, T, A> = {
      run,
      attacker: a,
      now,
      dt,
      at,
      self: selfOf(run, a),
      every: seconds,
      spend,
      pick: (options) => pick(run, a, kind, at, options),
      harm: (target, amount, harmKind) => {
        reached = true;
        return harmAs(run, a, target, amount, {
          ...(harmKind !== undefined ? { kind: harmKind } : {}),
          now,
        });
      },
      afflict: (target, effect) => {
        reached = true;
        afflictAs(run, a, target, effect, { now });
      },
      attacks: api,
    };
    kind.strike(strike);
    if (reached) {
      a.struck++;
      held.strikes.push(now);
      while (held.strikes.length > 0 && held.strikes[0]! <= now - RATE_WINDOW) held.strikes.shift();
    }
    return reached;
  }

  function tick(
    run: R,
    options: { now?: number; dt?: number; owner?: number; patches?: boolean } = {},
  ): void {
    const held = ofRun.get(run);
    if (!held || run.ending) return;
    const now = options.now ?? engine.now();
    const dt = options.dt ?? (spec.pace === false ? 0.25 : (spec.pace ?? 0.25));
    for (const a of [...held.attackers.values()]) {
      if (options.owner !== undefined && a.owner !== options.owner) continue;
      if (held.attackers.get(a.id) !== a) continue;
      const kind = kinds.get(a.key);
      if (!kind) continue;
      if (!kind.continuous && now < a.readyAt) continue;
      if (spec.can && !spec.can(run, a)) continue;
      fire(run, held, a, kind, now, dt);
      if (run.ending || ofRun.get(run) !== held) return;
    }
    if (options.patches ?? options.owner === undefined) burn(run, now);
  }

  function burn(run: R, now = engine.now()): void {
    const held = ofRun.get(run);
    if (!held) return;
    const kept: Laid<A>[] = [];
    for (const patch of held.patches) {
      if (now >= patch.until) {
        for (const thing of patch.things) if (thing.exists) thing.remove();
        continue;
      }
      kept.push(patch);
    }
    held.patches = kept;
    for (const patch of kept) {
      if (run.ending || ofRun.get(run) !== held) return;
      if (now < patch.nextAt) continue;
      patch.nextAt = now + patch.every;
      for (const t of [...spec.targets(run)]) {
        const c = spec.creature(t);
        if (patch.tiles.some((tile) => tile.x === c.x && tile.y === c.y))
          harmAs(run, patch.by, t, patch.amount, { source: patch.key, now });
      }
    }
  }

  function crowds(run: R, from: At, range: number, area: number, count: number): T[] {
    const all = near(run, from, range);
    const byDensity = all
      .map((t) => ({
        t,
        size: all.reduce(
          (size, other) => size + Number(apart(spec.creature(other), spec.creature(t)) <= area),
          0,
        ),
      }))
      .sort((a, b) => b.size - a.size);
    const used = new Set<number>();
    const found: T[] = [];
    for (const { t: best } of byDensity) {
      if (found.length >= count) break;
      if (used.has(spec.creature(best).serial)) continue;
      found.push(best);
      for (const other of all)
        if (apart(spec.creature(other), spec.creature(best)) <= area)
          used.add(spec.creature(other).serial);
    }
    return found;
  }

  function line(run: R, from: At, towards: T, range: number, width = 0.8): { along: T[]; last: T } {
    const aim = spec.creature(towards);
    const dx = aim.x - from.x;
    const dy = aim.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const [ux, uy] = [dx / length, dy / length];
    let last = towards;
    const along: T[] = [];
    for (const t of near(run, from, range)) {
      const c = spec.creature(t);
      const fx = c.x - from.x;
      const fy = c.y - from.y;
      const ahead = fx * ux + fy * uy;
      if (ahead < 0 || ahead > range) continue;
      if (Math.abs(fx * uy - fy * ux) > width) continue;
      if (ahead > apart(spec.creature(last), from)) last = t;
      along.push(t);
    }
    return { along, last };
  }

  function chain(
    run: R,
    first: T,
    options: { count: number; leap: number; chooseFirst?: boolean },
    each: (target: T, index: number) => void,
  ): T[] {
    const serial = (t: T): number => spec.creature(t).serial;
    if (options.chooseFirst) {
      const struck: T[] = [first];
      const hit = new Set([serial(first)]);
      while (struck.length < options.count) {
        const last = spec.creature(struck[struck.length - 1]!);
        const next = near(run, last, options.leap).find((t) => !hit.has(serial(t)));
        if (next === undefined) break;
        struck.push(next);
        hit.add(serial(next));
      }
      struck.forEach(each);
      return struck;
    }
    const struck: T[] = [];
    const hit = new Set<number>();
    let at: T | undefined = first;
    for (let jump = 0; jump < options.count && at !== undefined; jump++) {
      hit.add(serial(at));
      struck.push(at);
      const c = spec.creature(at);
      const from = { x: c.x, y: c.y };
      each(at, jump);
      at = near(run, from, options.leap).find((t) => !hit.has(serial(t)));
    }
    return struck;
  }

  const showMost = spec.most ?? 200;
  const api: Attacks<R, T, A> = {
    arm(run, id, key, options = {}) {
      const held = heldOf(run);
      if (!held || !kinds.has(key)) return undefined;
      const now = engine.now();
      const readyAt =
        options.readyIn !== undefined ? now + options.readyIn : (options.readyAt ?? undefined);
      const was = held.attackers.get(id);
      if (was) {
        was.key = key;
        if ('owner' in options) was.owner = options.owner;
        if (options.level !== undefined) was.level = options.level;
        if ('data' in options) was.data = options.data as A;
        if (readyAt !== undefined) was.readyAt = readyAt;
        if ('aim' in options) was.aim = options.aim as Aim<unknown, unknown, A> | undefined;
        if (options.orbit) was.orbit = options.orbit;
        return was;
      }
      const one: Armed<A> = {
        id,
        key,
        owner: options.owner,
        level: options.level ?? 1,
        data: options.data as A,
        readyAt: readyAt ?? now,
        aim: options.aim as Aim<unknown, unknown, A> | undefined,
        struck: 0,
        dealt: 0,
        orbit: options.orbit ?? { angle: 0, cut: new Map() },
      };
      held.attackers.set(id, one);
      return one;
    },
    set(run, id, change) {
      const one = ofRun.get(run)?.attackers.get(id);
      if (!one) return undefined;
      if (change.level !== undefined) one.level = change.level;
      if ('aim' in change) one.aim = change.aim as Aim<unknown, unknown, A> | undefined;
      if (change.readyAt !== undefined) one.readyAt = change.readyAt;
      if ('data' in change) one.data = change.data as A;
      return one;
    },
    disarm(run, id) {
      const held = ofRun.get(run);
      const one = held?.attackers.get(id);
      if (one) held!.attackers.delete(id);
      return one;
    },
    get: (run, id) => ofRun.get(run)?.attackers.get(id),
    of: (run, owner) =>
      [...(ofRun.get(run)?.attackers.values() ?? [])].filter(
        (a) => owner === undefined || a.owner === owner,
      ),
    ready(run, id, now = engine.now()) {
      const one = ofRun.get(run)?.attackers.get(id);
      if (!one) return false;
      return kinds.get(one.key)?.continuous === true || now >= one.readyAt;
    },
    tick,
    strikeNow(run, id, options = {}) {
      const held = ofRun.get(run);
      const one = held?.attackers.get(id);
      const kind = one && kinds.get(one.key);
      if (!held || !one || !kind || run.ending) return false;
      const now = options.now ?? engine.now();
      return fire(run, held, one, kind, now, 0, options.spend ?? true);
    },
    harm: (run, by, target, amount, options = {}) => harmAs(run, by, target, amount, options),
    afflict: (run, by, target, effect, options = {}) => afflictAs(run, by, target, effect, options),
    near,
    around(run, at, area, options = {}) {
      if ((options.order ?? 'nearest') === 'nearest') return near(run, at, area, options.filter);
      const found: T[] = [];
      for (const t of live(run))
        if ((!options.filter || options.filter(t)) && apart(spec.creature(t), at) <= area)
          found.push(t);
      return found;
    },
    on(run, tiles, filter) {
      const found: T[] = [];
      for (const t of spec.targets(run)) {
        const c = spec.creature(t);
        if (filter && !filter(t)) continue;
        if (tiles.some((tile) => tile.x === c.x && tile.y === c.y)) found.push(t);
      }
      return found;
    },
    crowds,
    line,
    chain,
    orbit(strike, options) {
      const state = options.state ?? strike.attacker.orbit;
      const { run, at, now } = strike;
      const map = run.instance.room.map;
      state.angle = (state.angle + (Math.PI * 2 * strike.dt) / options.period) % (Math.PI * 2);
      for (let i = 0; i < options.count; i++) {
        const angle = state.angle + (Math.PI * 2 * i) / options.count;
        const spot = {
          map,
          x: at.x + Math.round(Math.cos(angle) * options.radius),
          y: at.y + Math.round(Math.sin(angle) * options.radius),
          z: at.z ?? 0,
        };
        options.look?.(spot);
        for (const t of near(run, spot, 1)) {
          const serial = spec.creature(t).serial;
          if ((state.cut.get(serial) ?? 0) > now) continue;
          state.cut.set(serial, now + options.cooldown);
          if (options.cut) options.cut(t);
          else strike.harm(t, options.amount ?? 0);
        }
      }
      if (state.cut.size > 400)
        for (const [serial, until] of state.cut) if (until <= now) state.cut.delete(serial);
    },
    lay(run, by, patch) {
      const now = patch.now ?? engine.now();
      const map = run.instance.room.map;
      const things: Thing[] = [];
      for (const tile of patch.tiles) {
        const thing = shard.create(patch.graphic, { map, ...tile, z: patch.z }, 1, {
          passing: true,
        });
        if (thing) {
          thing.setFixed(true);
          things.push(thing);
        }
      }
      const laid: Laid<A> = {
        key: patch.key,
        tiles: [...patch.tiles],
        things,
        until: now + patch.lasts,
        nextAt: now,
        every: patch.every ?? 0.5,
        amount: patch.amount,
        by,
      };
      const held = heldOf(run);
      if (held) held.patches.push(laid);
      else for (const thing of things) thing.remove();
      return laid;
    },
    patches: (run) => ofRun.get(run)?.patches ?? [],
    burn,
    rest(run, owner, key, seconds, now = engine.now()) {
      heldOf(run)?.powers.set(`${owner}:${key}`, now + seconds);
    },
    readyAgain: (run, owner, key) => ofRun.get(run)?.powers.get(`${owner}:${key}`) ?? 0,
    play(fx, at, options = {}) {
      void play(engine, fx, at, {
        most: options.most ?? showMost,
        ...(options.target ? { target: options.target } : {}),
      });
    },
    lob(at, options) {
      const flying = look(options.graphic, {
        ...(options.speed !== undefined ? { speed: options.speed } : {}),
        ...(options.duration !== undefined ? { duration: options.duration } : {}),
        ...(options.sound !== undefined ? { sound: options.sound } : {}),
        ...(options.hue !== undefined ? { hue: options.hue } : {}),
      });
      const then =
        options.then ??
        (options.burst !== undefined ? explosion('fire', { range: options.burst }) : undefined);
      void play(
        engine,
        missile(flying, { from: options.from, to: { dx: 0, dy: 0 }, ...(then ? { then } : {}) }),
        at,
        { most: showMost },
      );
    },
  };

  if (spec.pace !== false) {
    const pace = spec.pace ?? 0.25;
    every(pace, () => {
      for (const run of [...ofRun.keys()]) {
        if (run.ending || spec.still?.(run)) continue;
        engine.attempt(`${g.spec.system} attacks, field ${run.field.number}`, () =>
          tick(run, { dt: pace }),
        );
      }
    });
  }

  const clear = (run: R): void => {
    const held = ofRun.get(run);
    if (!held) return;
    for (const patch of held.patches)
      for (const thing of patch.things) if (thing.exists) thing.remove();
    ofRun.delete(run);
  };

  const rate = (held: Held<A>): number => {
    const now = engine.now();
    const recent = held.strikes.filter((at) => at > now - RATE_WINDOW).length;
    return Math.round((recent / RATE_WINDOW) * 10) / 10;
  };

  g.part({
    name: 'attacks',
    line: (run) => {
      const held = ofRun.get(run);
      if (!held || (held.attackers.size === 0 && held.patches.length === 0)) return null;
      const words = [`${held.attackers.size} striking`];
      const r = rate(held);
      if (r > 0) words.push(`${r} ${r === 1 ? 'strike' : 'strikes'} a second`);
      if (held.patches.length > 0)
        words.push(`${held.patches.length} ${held.patches.length === 1 ? 'patch' : 'patches'}`);
      return words.join(', ');
    },
    view: (run) => {
      const held = ofRun.get(run);
      if (!held) return null;
      const kindsCount: Record<string, number> = {};
      for (const a of held.attackers.values()) kindsCount[a.key] = (kindsCount[a.key] ?? 0) + 1;
      return {
        attackers: held.attackers.size,
        kinds: kindsCount,
        strikesASecond: rate(held),
        patches: held.patches.length,
      };
    },
    left: (run, holder) => {
      if ((spec.leave ?? 'remove') !== 'remove') return;
      const held = ofRun.get(run);
      if (!held) return;
      for (const [id, a] of [...held.attackers])
        if (a.owner === holder.serial) held.attackers.delete(id);
    },
    ended: clear,
  });

  return api;
}
