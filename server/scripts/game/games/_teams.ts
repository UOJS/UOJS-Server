import type { Being } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Teams: two sides (or more) on one run, for games played against each other rather than
 * together: capture the flag, king of the hill, a duel. Those on the run are split into sides,
 * each with its name and its hue; each side scores, the side ahead leads, and at the end the
 * match is settled: a win, a loss or a draw kept for each account, and the match entered in the
 * game's Hall of matches.
 *
 * A side is shown on those in it: their skin takes the side's hue for the run (as a form or a
 * dye would, never saved), and the side's name is shown above their own, as a guild's is. Both
 * go as they leave the run or it ends.
 *
 * Harm on the field is forbidden by the field's rules; a game of sides lets foes harm each other
 * by handing the rules `mayHarm` (`rules: { harm: (by, target) => sides.mayHarm(by, target) }`).
 * Teammates may not harm each other unless the game says so (`friendlyHarm`).
 */

/** A side: its key, its name ("Red"), and the hue it is shown in. */
export interface Side {
  key: string;
  name: string;
  hue: number;
}

/** A match in a Hall of matches: each side, who was on it and its score, and the winner (null for a draw). */
export interface TeamHallEntry {
  readonly sides: readonly {
    readonly key: string;
    readonly name: string;
    readonly names: readonly string[];
    readonly owners: readonly string[];
    readonly score: number;
  }[];
  readonly winner: string | null;
  /** When it ended, by the wall clock (seconds). */
  readonly at: number;
}

/** An account's matches: won, lost and drawn. */
export interface TeamRecord {
  wins: number;
  losses: number;
  draws: number;
}

/** What is kept for an account of its matches, beside the game's own. */
export interface TeamsKept {
  teams?: TeamRecord;
}

export interface TeamsSpec {
  /** The sides, two or more. */
  sides: readonly Side[];
  /**
   * The Hall of matches: its key (listed by the game's `halls.keys` to be shown and emptied with
   * the others) and how many it keeps, 10 if not said. A match with a winner enters it, ranked by
   * the winner's score, then by how far ahead it was, then the earlier first.
   */
  hall?: { key: string; size?: number; better?(a: TeamHallEntry, b: TeamHallEntry): number };
  /** Teammates may harm each other too: false unless said. */
  friendlyHarm?: boolean;
  /** Their skin in their side's hue while on the run: true unless said. */
  hue?: boolean;
  /** Their side's name shown above their own: true unless said. */
  label?: boolean;
}

export interface Teams<R extends GameRun<H>, H extends GameHolder> {
  readonly sides: readonly Side[];
  /** Those on the run (all present if not said) put on sides, evenly, in the order they came; any on a side already stay on it. */
  split(run: R, holders?: readonly H[]): void;
  /** Someone's side on a run. */
  sideOf(run: R, serial: number): Side | undefined;
  /** Someone put on a side (and shown on it). */
  set(run: R, serial: number, key: string): void;
  /** Those on a side, still on the run. */
  members(run: R, key: string): H[];
  /** Adds to a side's score: its score now. */
  score(run: R, key: string, n?: number): number;
  scores(run: R): Record<string, number>;
  /** The side ahead: nothing on a tie for the lead. */
  leading(run: R): Side | undefined;
  /** Whether two on a run are on the same side. */
  allies(run: R, a: number, b: number): boolean;
  /** Whether one on a field may harm another there: foes on the same run (teammates too, with `friendlyHarm`). For the field's `rules.harm`. */
  mayHarm(by: Being, target: Being): boolean;
  /** Their side's hue shown on someone on the run. */
  hued(run: R, who: Being): void;
  /** Their own hue again. */
  unhued(who: Being): void;
  /**
   * The match settled, once: the side ahead wins (a draw on a tie), each of those given (those
   * still on at the end, as the game's `onEnd` is told) has a win, a loss or a draw kept, and a
   * match with a winner enters the Hall. The winner, or nothing for a draw, and the Hall place.
   */
  settle(run: R, counted: readonly H[]): { winner: Side | undefined; place: number | undefined };
  /** The match entered in the Hall (`settle` does this): its place, if it has one. */
  enterHall(run: R): number | undefined;
  /** The Hall of matches, best first. */
  hall(): TeamHallEntry[];
  /** An account's matches. */
  record(owner: string): TeamRecord;
}

interface RunSides<H extends GameHolder> {
  /** Each one's side, by serial: kept as they leave, for the Hall's names. */
  of: Map<number, string>;
  /** The holders, by serial, as they were put on a side. */
  holders: Map<number, H>;
  scores: Map<string, number>;
  settled: boolean;
}

const NO_RECORD: TeamRecord = { wins: 0, losses: 0, draws: 0 };

/** Teams for a game's runs: call once, as the game is built. */
export function teams<R extends GameRun<H>, H extends GameHolder>(
  g: Game<R, H, any>,
  spec: TeamsSpec,
): Teams<R, H> {
  const { engine, shard, store, nameAs } = g.tools;
  if (spec.sides.length < 2) throw new Error('Teams need two sides at least.');
  const keys = new Set(spec.sides.map((side) => side.key));
  if (keys.size !== spec.sides.length) throw new Error('Each side needs a key of its own.');
  const sideByKey = new Map(spec.sides.map((side) => [side.key, side]));
  const showHue = spec.hue !== false;
  const hallSize = spec.hall?.size ?? 10;

  const byRun = new WeakMap<R, RunSides<H>>();
  /** Everyone on a side now, on whichever run: for naming them, and for harm between them. */
  const onSide = new Map<number, { run: R; key: string }>();
  /** Those whose skin shows their side now. */
  const huedNow = new Set<number>();

  const of = (run: R): RunSides<H> => {
    let sides = byRun.get(run);
    if (!sides) {
      sides = {
        of: new Map(),
        holders: new Map(),
        scores: new Map(spec.sides.map((side) => [side.key, 0])),
        settled: false,
      };
      byRun.set(run, sides);
    }
    return sides;
  };
  const present = (run: R, serial: number): H | undefined =>
    run.holders.find((h) => h.serial === serial && !h.left);

  function hued(run: R, who: Being): void {
    const key = onSide.get(who.serial);
    const side = key && key.run === run ? sideByKey.get(key.key) : undefined;
    if (!side) return;
    who.setHue(side.hue);
    huedNow.add(who.serial);
    who.redraw();
  }
  function unhued(who: Being): void {
    if (!huedNow.delete(who.serial)) return;
    if (who.gone) return;
    who.setHue();
    who.redraw();
  }
  /** Off their side as they leave the run, or as it ends: their own look again. */
  function letGo(serial: number): void {
    onSide.delete(serial);
    const who = shard.being(serial);
    if (who) {
      if (huedNow.has(serial)) unhued(who);
      else if (spec.label !== false && !who.gone) who.redraw();
    }
    huedNow.delete(serial);
  }

  function set(run: R, serial: number, key: string): void {
    if (!sideByKey.has(key)) throw new Error(`There is no side "${key}".`);
    const holder = present(run, serial);
    if (!holder) return;
    const sides = of(run);
    sides.of.set(serial, key);
    sides.holders.set(serial, holder);
    onSide.set(serial, { run, key });
    const who = shard.being(serial);
    if (!who) return;
    if (showHue) hued(run, who);
    else if (spec.label !== false) who.redraw();
  }

  const members = (run: R, key: string): H[] => {
    const sides = of(run);
    return run.holders.filter((h) => !h.left && sides.of.get(h.serial) === key);
  };

  function split(run: R, holders: readonly H[] = run.holders.filter((h) => !h.left)): void {
    const sides = of(run);
    for (const holder of holders) {
      if (holder.left || sides.of.has(holder.serial)) continue;
      // The side with fewest on it now, the first of them on a tie.
      let fewest = spec.sides[0]!;
      let count = Infinity;
      for (const side of spec.sides) {
        const on = members(run, side.key).length;
        if (on < count) {
          fewest = side;
          count = on;
        }
      }
      set(run, holder.serial, fewest.key);
    }
  }

  const sideOf = (run: R, serial: number): Side | undefined => {
    const key = byRun.get(run)?.of.get(serial);
    return key === undefined ? undefined : sideByKey.get(key);
  };

  function score(run: R, key: string, n = 1): number {
    if (!sideByKey.has(key)) throw new Error(`There is no side "${key}".`);
    const scores = of(run).scores;
    const now = (scores.get(key) ?? 0) + n;
    scores.set(key, now);
    return now;
  }
  const scores = (run: R): Record<string, number> =>
    Object.fromEntries(spec.sides.map((side) => [side.key, of(run).scores.get(side.key) ?? 0]));

  function leading(run: R): Side | undefined {
    const now = scores(run);
    const best = Math.max(...spec.sides.map((side) => now[side.key]!));
    const ahead = spec.sides.filter((side) => now[side.key] === best);
    return ahead.length === 1 ? ahead[0] : undefined;
  }

  const allies = (run: R, a: number, b: number): boolean => {
    const sides = byRun.get(run);
    const one = sides?.of.get(a);
    return one !== undefined && one === sides?.of.get(b);
  };

  function mayHarm(by: Being, target: Being): boolean {
    const one = onSide.get(by.serial);
    const other = onSide.get(target.serial);
    if (!one || !other || one.run !== other.run || one.run.ending) return false;
    if (!present(one.run, by.serial) || !present(one.run, target.serial)) return false;
    return one.key !== other.key || spec.friendlyHarm === true;
  }

  // ---- the Hall and the record ----------------------------------------------------------------

  const hallStore = (key: string): string => g.spec.halls?.store?.(key) ?? `hall:${key}`;
  const margin = (entry: TeamHallEntry): number => {
    const ranked = entry.sides.map((side) => side.score).sort((a, b) => b - a);
    return (ranked[0] ?? 0) - (ranked[1] ?? 0);
  };
  const winningScore = (entry: TeamHallEntry): number =>
    entry.sides.find((side) => side.key === entry.winner)?.score ?? 0;
  const better =
    spec.hall?.better ??
    ((a: TeamHallEntry, b: TeamHallEntry): number =>
      winningScore(b) - winningScore(a) || margin(b) - margin(a) || a.at - b.at);

  const hall = (): TeamHallEntry[] =>
    spec.hall ? (store.get<TeamHallEntry[]>(hallStore(spec.hall.key)) ?? []) : [];

  /** The match as the Hall keeps it. */
  function entryOf(run: R): TeamHallEntry {
    const sides = of(run);
    const now = scores(run);
    const winner = leading(run);
    return {
      sides: spec.sides.map((side) => {
        const on = [...sides.holders.values()].filter((h) => sides.of.get(h.serial) === side.key);
        return {
          key: side.key,
          name: side.name,
          names: on.map((h) => h.name),
          owners: on.map((h) => h.owner),
          score: now[side.key] ?? 0,
        };
      }),
      winner: winner?.key ?? null,
      at: Math.round(engine.wallClock()),
    };
  }

  function enterHall(run: R): number | undefined {
    if (!spec.hall) return undefined;
    const entry = entryOf(run);
    if (entry.winner === null) return undefined;
    const next = [...hall(), entry].sort(better).slice(0, hallSize);
    store.set(hallStore(spec.hall.key), next);
    const at = next.indexOf(entry);
    return at >= 0 ? at + 1 : undefined;
  }

  const record = (owner: string): TeamRecord => ({
    ...NO_RECORD,
    ...g.kept<TeamsKept>(owner).teams,
  });

  function settle(
    run: R,
    counted: readonly H[],
  ): { winner: Side | undefined; place: number | undefined } {
    const sides = of(run);
    const winner = leading(run);
    if (sides.settled) return { winner, place: undefined };
    sides.settled = true;
    // Each account once, however many of its characters played.
    const done = new Set<string>();
    for (const holder of counted) {
      const key = sides.of.get(holder.serial);
      if (key === undefined || done.has(holder.owner)) continue;
      done.add(holder.owner);
      const before = record(holder.owner);
      g.keep<TeamsKept>(holder.owner, {
        teams: !winner
          ? { ...before, draws: before.draws + 1 }
          : winner.key === key
            ? { ...before, wins: before.wins + 1 }
            : { ...before, losses: before.losses + 1 },
      });
    }
    return { winner, place: enterHall(run) };
  }

  // ---- shown on the panel, and let go ---------------------------------------------------------

  if (spec.label !== false)
    nameAs((who) => {
      const on = onSide.get(who.serial);
      const side = on ? sideByKey.get(on.key) : undefined;
      return side ? { above: `[${side.name}]` } : undefined;
    });

  g.part({
    name: 'teams',
    // A run of no sides (a game that has sides only in some runs) says nothing.
    line: (run) => {
      if (!byRun.has(run)) return null;
      const now = scores(run);
      return spec.sides.map((side) => `${side.name} ${now[side.key]}`).join(' – ');
    },
    view: (run) =>
      byRun.has(run)
        ? {
            sides: spec.sides.map((side) => ({
              key: side.key,
              name: side.name,
              score: scores(run)[side.key],
              members: members(run, side.key).map((h) => ({ serial: h.serial, name: h.name })),
            })),
            leading: leading(run)?.key ?? null,
          }
        : null,
    left: (run, holder) => {
      if (onSide.get(holder.serial)?.run === run) letGo(holder.serial);
    },
    ended: (run) => {
      for (const [serial, on] of [...onSide]) if (on.run === run) letGo(serial);
    },
  });

  return {
    sides: spec.sides,
    split,
    sideOf,
    set,
    members,
    score,
    scores,
    leading,
    allies,
    mayHarm,
    hued,
    unhued,
    settle,
    enterHall,
    hall,
    record,
  };
}
