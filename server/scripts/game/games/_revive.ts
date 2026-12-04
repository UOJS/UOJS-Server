import type { Being } from '@uojs/server/scripting';
import { healingCircle, play, type Fx } from '../_fx/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';
import { apart } from './_area.ts';

/**
 * Falling and reviving: one whose health runs out on a run does not die but
 * falls, a ghost held fast where they fell, out of the fight. A companion who
 * stands beside them for three seconds raises them again; stepping away
 * before then, the raising begins again from nothing. When every one on the
 * run has fallen, the run is lost, a moment after the last falls.
 *
 * The game keeps its own health: it says when someone falls (`fall`) and
 * hears when they rise (`rose`), to give them back what health it would. A
 * second wind, or anything else that saves one from falling, is the game's
 * to decide before it calls `fall`. Raising goes on by itself each quarter
 * of a second, unless the game would tick it from its own round
 * (`pace: false`, then `tick`).
 */

export interface ReviveSpec<R, H, O extends string> {
  /** How the run ends when every one on it has fallen. */
  lost: O;
  /** Seconds a companion stands beside one fallen to raise them: 3 if not said. */
  seconds?: number;
  /** How near the companion must stand, in tiles: 1 (beside them) if not said. */
  range?: number;
  /** Whether the fallen are shown as ghosts: true if not said. */
  ghost?: boolean;
  /**
   * Whether the fallen are held fast where they fell, and let go as they rise: true if not said.
   * A game that holds its field still at times of its own says false, and holds them itself in
   * `fell` and `rose` (by `down`).
   */
  freeze?: boolean;
  /** Seconds between the last falling and the run's end: 1.5 if not said. */
  pause?: number;
  /** Seconds between raising's own ticks: 0.25 if not said. False: the game calls `tick` itself. */
  pace?: number | false;
  /** Whether the field holds still now (someone choosing): no raising goes on while it does. */
  still?(run: R): boolean;
  /** What is shown on one as they rise: a little circle of healing if not said; false for nothing. */
  look?: Fx | false;
  /** Someone has fallen: their state already says so (`down`). The game's own health, windows... */
  fell?(run: R, holder: H, who: Being | undefined): void;
  /** Someone has risen, raised by a companion (`why` "raised") or by the game (its own `why`). */
  rose?(run: R, holder: H, who: Being | undefined, why: string): void;
  /** The words said, or false for none. */
  words?: {
    /** To one fallen with companions on the run. */
    fallen?: string | false;
    /** To one fallen alone on the run. */
    fallenAlone?: string | false;
    /** To one who rises. */
    raised?: string | false;
  };
}

export interface Revive<R, H> {
  /** Someone falls: a ghost, held fast, raised by a companion; the run lost if every one has fallen. */
  fall(run: R, holder: H): void;
  /** Someone fallen rises (`why` is told to `rose`: "raised" if not said). */
  rise(run: R, holder: H, why?: string): void;
  /** Whether someone on a run has fallen. */
  down(run: R, serial: number): boolean;
  /** Those on a run who have fallen. */
  fallen(run: R): H[];
  /** Those on a run who stand: not fallen, and in the world. */
  standing(run: R): H[];
  /** How far through being raised someone is, from 0 to 1. */
  raising(run: R, serial: number): number;
  /** Raising goes on for so many seconds: for a game that ticks it itself (`pace: false`). */
  tick(run: R, seconds: number): void;
}

const NUMBERS = [
  'no',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];
const inWords = (n: number): string => NUMBERS[n] ?? String(n);

/** Takes up falling and reviving for a game's runs. */
export function revive<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: ReviveSpec<R, H, O>,
): Revive<R, H> {
  const { engine, shard, every, after } = g.tools;
  const seconds = spec.seconds ?? 3;
  const range = spec.range ?? 1;
  const ghost = spec.ghost ?? true;
  const freeze = spec.freeze ?? true;
  const pause = spec.pause ?? 1.5;
  const look = spec.look === undefined ? healingCircle({ range: 1 }) : spec.look;
  const fallenWords =
    spec.words?.fallen ??
    `You have fallen. A companion standing ${range <= 1 ? 'beside you' : `within ${inWords(range)} tiles of you`} for ${inWords(seconds)} second${seconds === 1 ? '' : 's'} raises you.`;
  const aloneWords = spec.words?.fallenAlone ?? 'You have fallen.';
  const raisedWords = spec.words?.raised ?? 'You are raised, and fight on!';

  /** Those fallen on each run, by serial, and how long each has been raised for; and the run's last tick. */
  interface Held {
    down: Map<number, { raising: number }>;
    last: number;
  }
  const ofRun = new WeakMap<R, Held>();
  const held = (run: R): Held => {
    let one = ofRun.get(run);
    if (!one) ofRun.set(run, (one = { down: new Map(), last: engine.now() }));
    return one;
  };
  const being = (serial: number): Being | undefined => {
    const one = shard.being(serial);
    return one && !one.gone ? one : undefined;
  };

  const down = (run: R, serial: number): boolean => ofRun.get(run)?.down.has(serial) ?? false;
  const fallen = (run: R): H[] => g.present(run).filter((h) => down(run, h.serial));
  const standing = (run: R): H[] =>
    g.present(run).filter((h) => !down(run, h.serial) && being(h.serial) !== undefined);

  /** Every one on a run fallen, and it not ending already: it is lost, a moment after. */
  function lostIfAllFallen(run: R): void {
    if (run.ending || g.present(run).length === 0 || standing(run).length > 0) return;
    run.ending = true;
    after(pause, () => g.end(run, spec.lost));
  }

  /** Puts back what falling did to someone's body: as they rise, leave or the run ends. */
  function restore(who: Being | undefined): void {
    if (!who) return;
    if (ghost) who.setBody();
    if (freeze) who.setFrozen(false);
  }

  function fall(run: R, holder: H): void {
    if (holder.left || down(run, holder.serial)) return;
    held(run).down.set(holder.serial, { raising: 0 });
    const who = being(holder.serial);
    if (who) {
      if (ghost) who.setBody(who.ghostBody);
      const words = g.present(run).length > 1 ? fallenWords : aloneWords;
      if (words) who.tell(words);
      if (freeze) who.setFrozen(true);
    }
    spec.fell?.(run, holder, who);
    lostIfAllFallen(run);
  }

  function rise(run: R, holder: H, why = 'raised'): void {
    if (!ofRun.get(run)?.down.delete(holder.serial)) return;
    const who = being(holder.serial);
    if (who) {
      if (ghost) who.setBody();
      if (look) play(engine, look, who, { most: 300 });
      if (raisedWords) who.tell(raisedWords);
      if (freeze) who.setFrozen(false);
    }
    spec.rose?.(run, holder, who, why);
  }

  function tick(run: R, dt: number): void {
    const state = ofRun.get(run);
    if (!state || state.down.size === 0 || run.ending) return;
    const up = standing(run).flatMap((h) => being(h.serial) ?? []);
    for (const holder of g.present(run)) {
      const fallenOne = state.down.get(holder.serial);
      const who = fallenOne ? being(holder.serial) : undefined;
      if (!fallenOne || !who) continue;
      if (up.some((other) => other.map === who.map && apart(other, who) <= range)) {
        fallenOne.raising += dt;
        if (fallenOne.raising >= seconds) rise(run, holder);
      } else fallenOne.raising = 0;
    }
  }

  if (spec.pace !== false)
    every(spec.pace ?? 0.25, () => {
      const now = engine.now();
      for (const run of [...g.runs.values()]) {
        const state = ofRun.get(run);
        if (!state) continue;
        const dt = Math.min(1, Math.max(0, now - state.last));
        state.last = now;
        if (run.ending || state.down.size === 0 || spec.still?.(run)) continue;
        engine.attempt(`${g.spec.system} revive, field ${run.field.number}`, () => tick(run, dt));
      }
    });

  g.part({
    name: 'revive',
    line: (run) => {
      const n = fallen(run).length;
      return n > 0 ? `${n} fallen` : null;
    },
    view: (run) => ({
      fallen: fallen(run).map((h) => ({
        serial: h.serial,
        name: h.name,
        raising: Math.min(1, (ofRun.get(run)?.down.get(h.serial)?.raising ?? 0) / seconds),
      })),
    }),
    left: (run, holder) => {
      if (ofRun.get(run)?.down.delete(holder.serial)) restore(being(holder.serial));
      lostIfAllFallen(run);
    },
    ended: (run) => {
      for (const serial of ofRun.get(run)?.down.keys() ?? []) restore(being(serial));
      ofRun.delete(run);
    },
  });

  return {
    fall,
    rise,
    down,
    fallen,
    standing,
    raising: (run, serial) =>
      Math.min(1, (ofRun.get(run)?.down.get(serial)?.raising ?? 0) / seconds),
    tick,
  };
}
