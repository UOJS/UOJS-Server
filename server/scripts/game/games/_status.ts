import type { ApiAnswer, ApiRead } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun, HallEntry } from './_api.ts';
import { seasonName } from './_seasons.ts';

/**
 * Status: what staff are told of a game, as the `status` read, the `status` words of its command
 * and its staff's orders. Every game says the same things (where the gate stands, the fields and how
 * many are free, each run under way and who is on it, the Halls and the totals) and each says
 * more of its own (a siege's wave and gold, a survivor's weapons). This block makes the read from
 * the game's parts, in the shape and words the game gives, so that a game moving onto it changes
 * nothing anyone reading it would see.
 *
 * - `status()`: the read. Each run is made by the game's `run`, handed what every run has (its
 *   field, instance, seconds, who is on it, how many watch, each part's line and numbers), and the
 *   whole by the game's `shape` from the pieces (gate, map, fields, free, runs, Halls, week,
 *   season, totals). Without a `shape`, the library's own: gate, map, fields, free, runs, halls,
 *   season, totals.
 * - `describe()`: the same in a few words, for the command's `status`: each run in the game's
 *   words, laid out as most games do ("The gate stands at 1, 2. 3 of 5 fields free. Field 1: ...")
 *   or as fields in use ("Gate at 1, 2. 2 of 5 fields in use: field 1 (...); field 2 (...).").
 * - `staff(order)`: staff's orders by `act`: place and remove the gate, end the run on a field,
 *   empty the Halls (the library's), and the game's own, which may stand in for the library's.
 * - `said(answer)`: an answer for an API action: an error is a 404 if it says "There is no", or
 *   else a 409, unless it says its own.
 *
 * Nothing is held for a run: everything is asked of the game and its parts as the read is made.
 */

/** Where the gate stands, as the library gives it. */
export interface GateAt {
  serial: number;
  map: number;
  x: number;
  y: number;
}

/** Where the gate stands with its height, in the order some games have always given it. */
export interface GateSpot {
  map: number;
  x: number;
  y: number;
  z: number;
  serial: number;
}

/** What a part taken up says of a run: its line of words and its numbers. */
export interface PartSaid {
  line: string | null;
  view: Record<string, unknown> | null;
}

/** What every run has, for the game's own view of it. Each is worked out only when asked for. */
export interface RunCommon<H extends GameHolder> {
  readonly id: number;
  /** Its field's number, from 1. */
  readonly field: number;
  /** Its instance, as the World page knows it. */
  readonly instance: number;
  /** Whole seconds since it began, by the game's clock. */
  readonly seconds: number;
  /** Seconds it has left: its field's own end, or the time its stage has (the phases part); nothing if neither says. */
  readonly left: number | null;
  /** Those on it now (not gone from it). */
  readonly present: H[];
  /** The same, as each one's serial and name. */
  readonly holders: { serial: number; name: string }[];
  /** How many watch it. */
  readonly watchers: number;
  /** What each part taken up says of it, by name: as the `game` read gives it. */
  readonly parts: Record<string, PartSaid>;
}

/** The season as the `game` read gives it: its name, end, top three and what its points are. */
export interface SeasonSaid {
  name: string;
  endsAt: number;
  top: { place: number; name: string; points: number }[];
  points: string;
}

/** The pieces a status is made of, for the game's `shape`. */
export interface StatusPieces<V> {
  /** Where the gate stands (the library's shape), or null. */
  gate(): GateAt | null;
  /** Where it stands with its height (map, x, y, z, serial), or null. */
  gateSpot(): GateSpot | null;
  /** The map the gate and fields are on now, by number. */
  map(): number;
  /** And by name. */
  mapName(): string;
  /** How many fields there are. */
  fields(): number;
  /** How many are free now. */
  free(): number;
  /** Each run under way, as the game's `run` says it, in the order they began. */
  runs(): V[];
  /** One Hall's first so many. */
  hall<E extends object = HallEntry>(key: string, top: number): E[];
  /** Each Hall's first so many, by key. */
  halls<E extends object = HallEntry>(top: number): Record<string, E[]>;
  /** This week's Hall's first so many. */
  week<E extends object = HallEntry>(top: number): E[];
  /** The season now, as the `game` read gives it, or null for a game without seasons. */
  season(): SeasonSaid | null;
  /** The totals of every run. */
  totals<T extends Record<string, number> = Record<string, number>>(): T;
}

/** A staff order: what to do (`act`), and what with. */
export interface StaffOrder {
  act: string;
}

/** The library's own staff orders. */
export type LibraryOrder =
  { act: 'place' } | { act: 'remove' } | { act: 'end'; field?: number } | { act: 'reset-hall' };

/** What staff are answered: the words, or why not (and the API's status for it, if the game says). */
export type StaffAnswer = ApiAnswer;

/** The game's own orders, by act: one named as the library's stands in for it. */
export type StaffActs<O extends StaffOrder> = {
  [K in O['act']]?: (order: Extract<O, { act: K }>) => StaffAnswer;
};

export interface StatusDescribe<R, V> {
  /** How the runs are laid out: `free` ("The gate stands at x, y. 3 of 5 fields free. <run> <run>") if not said, or `in use` ("Gate at x, y. 2 of 5 fields in use: <run>; <run>."). */
  style?: 'free' | 'in use';
  /** A run in the game's words, from its view: "Field 1: The Crossroads, wave 4 (Ann)." */
  run(view: V, run: R): string;
}

export interface StatusSpec<
  R extends GameRun<H>,
  H extends GameHolder,
  V,
  S,
  O extends StaffOrder,
> {
  /** What the `status` read says it gives, for the API. */
  summary: string;
  /** A run under way, as the read gives it: from what every run has, and the game's own. */
  run(run: R, common: RunCommon<H>): V;
  /** The read's whole shape, from the pieces, in the order its keys are to come: the library's if not said. */
  shape?(pieces: StatusPieces<V>): S;
  /** The read in a few words: laid out by the library with the game's words for each run, or the game's own from the read. */
  describe?: StatusDescribe<R, V> | ((status: S) => string);
  /** The game's own staff orders, by act: any of the library's (place, remove, end, reset-hall) it names stand in for them. */
  acts?: StaffActs<O>;
  /** Which runs the read lists: every one the game holds (one ending too) if not said. */
  listed?(run: R): boolean;
}

/** The library's own status shape, for a game that gives none. */
export interface LibraryStatus<V> {
  gate: GateAt | null;
  map: string;
  fields: number;
  free: number;
  runs: V[];
  halls: Record<string, HallEntry[]>;
  season: SeasonSaid | null;
  totals: Record<string, number>;
}

export interface Status<V, S, O extends StaffOrder> {
  /** The `status` read's answer. */
  status(): S;
  /** The pieces, for anything more the game says beside the read. */
  readonly pieces: StatusPieces<V>;
  /** The read in a few words: the command's `status`. */
  describe(): string;
  /** A staff order carried out: the words said, or why not. */
  staff(order: O | LibraryOrder): StaffAnswer;
  /** An answer as an API action gives it: an error a 404 if it says "There is no", else a 409, unless it says its own. */
  said(answer: StaffAnswer): StaffAnswer;
  /** The `status` read, for the game's API. */
  readonly read: ApiRead;
}

/** The answer for an order no one knows. */
const UNKNOWN = (act: string): StaffAnswer => ({
  error: `There is no staff order called ${act}.`,
  status: 400,
});

/** Takes up a status for a game: its read, its words and its staff's orders. */
export function status<
  R extends GameRun<H>,
  H extends GameHolder,
  G extends string,
  V,
  S = LibraryStatus<V>,
  O extends StaffOrder = LibraryOrder,
>(g: Game<R, H, G>, spec: StatusSpec<R, H, V, S, O>): Status<V, S, O> {
  const { engine } = g.tools;

  /** What every run has, each worked out as it is first asked for. */
  function commonOf(run: R): RunCommon<H> {
    let present: H[] | undefined;
    const presentOf = (): H[] => (present ??= g.present(run));
    return {
      id: run.id,
      field: run.field.number,
      instance: run.instance.id,
      get seconds() {
        return Math.round(engine.now() - run.began);
      },
      get left() {
        return g.timeLeftOf(run);
      },
      get present() {
        return presentOf();
      },
      get holders() {
        return presentOf().map((h) => ({ serial: h.serial, name: h.name }));
      },
      get watchers() {
        return g.watchers(run).length;
      },
      get parts() {
        return g.partsOf(run);
      },
    };
  }

  const listed = (): R[] => [...g.runs.values()].filter((run) => spec.listed?.(run) ?? true);
  const runViews = (): V[] => listed().map((run) => spec.run(run, commonOf(run)));

  const gateSpot = (): GateSpot | null => {
    const gate = g.gateThing();
    const spot = gate?.spot;
    return gate && spot
      ? { map: gate.map ?? 0, x: spot.x, y: spot.y, z: spot.z ?? 0, serial: gate.serial }
      : null;
  };

  const season = (): SeasonSaid | null => {
    if (!g.spec.seasons) return null;
    const now = g.seasons.now();
    return {
      name: seasonName(now),
      endsAt: g.seasons.endsAt(),
      top: g.seasons
        .ranked(now)
        .filter((entry) => entry.points > 0)
        .slice(0, 3)
        .map((entry, i) => ({ place: i + 1, name: entry.name, points: entry.points })),
      points: g.spec.seasons.points,
    };
  };

  const pieces: StatusPieces<V> = {
    gate: () => g.gateAt(),
    gateSpot,
    map: () => g.spec.map(),
    mapName: () => engine.mapName(g.spec.map()),
    fields: () => g.spec.fields.rooms.length,
    free: () => g.freeFields().length,
    runs: runViews,
    hall: <E extends object = HallEntry>(key: string, top: number) =>
      g.hallOf<E>(key).slice(0, top),
    halls: <E extends object = HallEntry>(top: number) => g.halls<E>(top),
    week: <E extends object = HallEntry>(top: number) => g.hallOf<E>(g.weeks.hall()).slice(0, top),
    season,
    totals: <T extends Record<string, number>>() => g.totals() as T,
  };

  const libraryShape = (p: StatusPieces<V>): LibraryStatus<V> => ({
    gate: p.gate(),
    map: p.mapName(),
    fields: p.fields(),
    free: p.free(),
    runs: p.runs(),
    halls: p.halls(10),
    season: p.season(),
    totals: p.totals(),
  });

  const read = (): S => (spec.shape ? spec.shape(pieces) : (libraryShape(pieces) as S));

  function describe(): string {
    const how = spec.describe;
    if (typeof how === 'function') return how(read());
    const runs = listed();
    const lines = runs.map((run) => {
      const view = spec.run(run, commonOf(run));
      return how ? how.run(view, run) : `Field ${run.field.number}.`;
    });
    const gate = g.gateAt();
    const fields = pieces.fields();
    if (how?.style === 'in use')
      return `Gate ${gate ? `at ${gate.x}, ${gate.y}` : 'not placed'}. ${runs.length} of ${fields} fields in use${
        lines.length > 0 ? `: ${lines.join('; ')}` : ''
      }.`;
    return [
      gate ? `The gate stands at ${gate.x}, ${gate.y}.` : 'The gate is not placed.',
      `${pieces.free()} of ${fields} fields free.`,
      ...lines,
    ].join(' ');
  }

  /** The library's own orders. */
  function library(order: LibraryOrder): StaffAnswer {
    switch (order.act) {
      case 'place':
        return g.placeGate();
      case 'remove':
        return g.removeGate();
      case 'end':
        return g.endField(order.field ?? NaN);
      case 'reset-hall':
        return g.resetHalls();
    }
  }

  const LIBRARY = new Set(['place', 'remove', 'end', 'reset-hall']);
  function staff(order: O | LibraryOrder): StaffAnswer {
    const own = (spec.acts as Record<string, ((order: unknown) => StaffAnswer) | undefined>)?.[
      order.act
    ];
    if (own) return own(order);
    if (LIBRARY.has(order.act)) return library(order as LibraryOrder);
    return UNKNOWN(order.act);
  }

  const said = (answer: StaffAnswer): StaffAnswer =>
    typeof answer === 'string'
      ? answer
      : {
          error: answer.error,
          status: answer.status ?? (answer.error.startsWith('There is no') ? 404 : 409),
        };

  return {
    status: read,
    pieces,
    describe,
    staff,
    said,
    read: { summary: spec.summary, read: () => read() },
  };
}
