import type { ApiAction, ApiAnswer } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';
import type { Pick, Picked, Picks } from './_picks.ts';
import { plural } from './_words.ts';

/**
 * Levels: experience and levels within one run, gone as it ends. The party gathers experience
 * together (gems the horde drops), rising a level each time it has as much as the game's curve asks
 * of the level it is at, the experience over carried on; or levels are given outright (a boss's
 * strength, staff). Each level risen is something for everyone on the run to choose: counted for
 * each as waiting, told to the game (a sound, a mending), and then offered, one after another,
 * by the game's own window or the library's picks.
 *
 * Or one's own levels, for a game where each rises alone (`per: 'holder'`).
 *
 * Nothing is counted on a clock: it changes only as the game gives experience or levels.
 */

export interface LevelsSpec<R, H, C extends Pick = Pick> {
  /** The party's levels together (`run`, if not said), or each holder's own. */
  per?: 'run' | 'holder';
  /** The experience it takes to rise from a level to the next: at least 1 is taken. */
  curve(level: number): number;
  /** The level a run (or holder) begins at: 1 if not said. */
  start?: number;
  /** Those who rise with the party: those on the run (`g.present`) if not said. */
  who?(run: R): readonly H[];
  /** Someone has risen so many levels, counted to choose: told for each before any is offered (a sound, a mending). */
  rose?(run: R, holder: H, levels: number): void;
  /**
   * The game's own offering, told for each who rose once all have been told `rose`: it shows them
   * what to choose while they have levels waiting (`pending`) and takes one as each is chosen
   * (`take`). Without it, and without `picks`, the levels only wait.
   */
  offer?(run: R, holder: H): void;
  /** Or the library's picks: one offer for each level risen, the level taken as it is settled. */
  picks?: {
    picks: Picks<R, H>;
    /** The choices for a level, drawn as its offer is shown. */
    choices(run: R, holder: H): readonly C[];
    /** One chosen (or taken as time ran out, or for one not here): after the level is taken. */
    then(run: R, holder: H, choice: C | undefined, how: Picked): void;
    title?: string;
    words?: string;
  };
  /** An event as levels are risen, and what it says for the API's list: its payload is `field`, the `level` now and the `levels` risen (and `serial`, `name` for levels per holder). None if not said. */
  event?: { name: string; summary: string };
  /** Staff's say: giving levels on the panel, to someone on a run (the party's, for levels per run). */
  staff?: {
    /** Said where the one named is on no run: "There is no run they are on." if not said. */
    none?: string;
    /** What giving says: "The party on field 1 rises 2 levels, to level 7." if not said. */
    said?(run: R, holder: H | undefined, levels: number, level: number): string;
    /** The API action that gives them: offered on the In game page (`person`). */
    action?: { label: string; summary: string; max?: number; access?: 'gm' | 'admin' };
  };
  /** Shown as a part on the panel's Games page and in the `game` read: true if not said. */
  part?: boolean;
}

export interface Levels<R, H> {
  /** The level now: the run's, or the holder's for levels per holder. */
  level(run: R, holder?: H): number;
  /** The experience gathered toward the next. */
  experience(run: R, holder?: H): number;
  /** The experience the next level takes, all told (the curve at the level now). */
  need(run: R, holder?: H): number;
  /** Experience gathered: risen as often as it reaches the curve, the rest carried on. How many levels were risen. */
  gain(run: R, amount: number, holder?: H): number;
  /** Levels given outright, the experience gathered kept. */
  give(run: R, levels: number, holder?: H): void;
  /** How many levels someone has waiting to choose for. */
  pending(run: R, holder: H): number;
  /** One level chosen for: taken from those waiting. Whether there was one. */
  take(run: R, holder: H): boolean;
  /** Staff give levels to the run someone is on (theirs, for levels per holder). The words said, or why not. */
  staffGive(serial: number, levels: number): ApiAnswer;
  /** The event, for the game's API events: none if the spec has none. */
  readonly events: Record<string, string>;
  /** The staff action, for the game's API actions, if the spec asks for one. */
  readonly action: ApiAction | undefined;
}

interface Climb {
  level: number;
  experience: number;
}
interface Held {
  /** The party's, for levels per run. */
  run: Climb;
  /** Each holder's own, for levels per holder. */
  own: Map<number, Climb>;
  /** Levels each has waiting to choose for, by serial. */
  pending: Map<number, number>;
}

/** Takes up levels for a game's runs. */
export function levels<
  R extends GameRun<H>,
  H extends GameHolder,
  O extends string,
  C extends Pick = Pick,
>(g: Game<R, H, O>, spec: LevelsSpec<R, H, C>): Levels<R, H> {
  const { engine, shard } = g.tools;
  const perHolder = spec.per === 'holder';
  const first = spec.start ?? 1;
  const ofRun = new WeakMap<R, Held>();

  const heldOf = (run: R): Held => {
    let held = ofRun.get(run);
    if (!held)
      ofRun.set(
        run,
        (held = { run: { level: first, experience: 0 }, own: new Map(), pending: new Map() }),
      );
    return held;
  };
  /** The climb a holder is on: the party's, or their own. */
  function climbOf(run: R, holder: H | undefined): Climb {
    const held = heldOf(run);
    if (!perHolder || !holder) return held.run;
    let climb = held.own.get(holder.serial);
    if (!climb) held.own.set(holder.serial, (climb = { level: first, experience: 0 }));
    return climb;
  }
  const needAt = (level: number): number => Math.max(1, spec.curve(level));
  const call = (what: string, fn: () => void): void =>
    void engine.attempt(`${g.spec.system} levels ${what}`, fn);

  /** So many levels risen: each who rose counted and told, then each offered. */
  function risen(run: R, rose: number, holder: H | undefined): void {
    if (rose <= 0) return;
    const held = heldOf(run);
    const who = perHolder ? (holder ? [holder] : []) : [...(spec.who?.(run) ?? g.present(run))];
    for (const one of who) {
      held.pending.set(one.serial, (held.pending.get(one.serial) ?? 0) + rose);
      if (spec.rose) call('rose', () => spec.rose!(run, one, rose));
    }
    if (spec.event) {
      const climb = climbOf(run, holder);
      shard.emit(spec.event.name, {
        field: run.field.number,
        ...(perHolder && holder ? { serial: holder.serial, name: holder.name } : {}),
        level: climb.level,
        levels: rose,
      });
    }
    for (const one of who) {
      if (spec.offer) call('offer', () => spec.offer!(run, one));
      else if (spec.picks) for (let i = 0; i < rose; i++) offerPick(run, one);
    }
  }

  function offerPick(run: R, holder: H): void {
    const p = spec.picks!;
    p.picks.offer<C>(run, holder, {
      choices: (r, h) => p.choices(r, h),
      ...(p.title !== undefined ? { title: p.title } : {}),
      ...(p.words !== undefined ? { words: p.words } : {}),
      then: (choice, how) => {
        take(run, holder);
        p.then(run, holder, choice, how);
      },
    });
  }

  function gain(run: R, amount: number, holder?: H): number {
    const climb = climbOf(run, holder);
    climb.experience += amount;
    let rose = 0;
    while (climb.experience >= needAt(climb.level)) {
      climb.experience -= needAt(climb.level);
      climb.level++;
      rose++;
    }
    risen(run, rose, holder);
    return rose;
  }

  function give(run: R, levels: number, holder?: H): void {
    climbOf(run, holder).level += levels;
    risen(run, levels, holder);
  }

  function take(run: R, holder: H): boolean {
    const held = ofRun.get(run);
    const has = held?.pending.get(holder.serial) ?? 0;
    if (has <= 0) return false;
    if (has === 1) held!.pending.delete(holder.serial);
    else held!.pending.set(holder.serial, has - 1);
    return true;
  }

  function staffGive(serial: number, count: number): ApiAnswer {
    const on = g.holderOf(serial);
    if (!on) return { error: spec.staff?.none ?? 'There is no run they are on.', status: 404 };
    if (!Number.isFinite(count) || Math.floor(count) < 1)
      return { error: 'Say how many levels: one or more.', status: 400 };
    const n = Math.floor(count);
    const { run, holder } = on;
    const mine = perHolder ? holder : undefined;
    give(run, n, mine);
    const level = climbOf(run, mine).level;
    return spec.staff?.said
      ? spec.staff.said(run, mine, n, level)
      : `${mine ? mine.name : `The party on field ${run.field.number}`} rises ${plural(n, 'level', 'levels')}, to level ${level}.`;
  }

  if (spec.part !== false)
    g.part({
      name: 'levels',
      line: (run) => {
        if (!perHolder) return `level ${climbOf(run, undefined).level}`;
        const present = g.present(run);
        return present.length > 0
          ? present.map((one) => `${one.name} level ${climbOf(run, one).level}`).join(', ')
          : null;
      },
      view: (run) => {
        const held = heldOf(run);
        const waiting = [...held.pending.values()].reduce((sum, n) => sum + n, 0);
        if (!perHolder) {
          const climb = held.run;
          return {
            level: climb.level,
            experience: climb.experience,
            need: needAt(climb.level),
            waiting,
          };
        }
        return {
          holders: g.present(run).map((one) => {
            const climb = climbOf(run, one);
            return {
              serial: one.serial,
              name: one.name,
              level: climb.level,
              experience: climb.experience,
              need: needAt(climb.level),
              waiting: held.pending.get(one.serial) ?? 0,
            };
          }),
        };
      },
      left: (run, holder) => void ofRun.get(run)?.pending.delete(holder.serial),
      ended: (run) => void ofRun.delete(run),
    });
  else
    g.part({
      name: 'levels',
      left: (run, holder) => void ofRun.get(run)?.pending.delete(holder.serial),
      ended: (run) => void ofRun.delete(run),
    });

  const action: ApiAction | undefined = spec.staff?.action
    ? {
        label: spec.staff.action.label,
        summary: spec.staff.action.summary,
        person: true,
        access: spec.staff.action.access ?? 'gm',
        params: {
          levels: { label: 'Levels', type: 'number', min: 1, max: spec.staff.action.max ?? 50 },
        },
        run: (values) => {
          const answer = staffGive(Number(values['serial']), Number(values['levels']));
          return typeof answer === 'string'
            ? answer
            : { error: answer.error, status: answer.status ?? 409 };
        },
      }
    : undefined;

  return {
    level: (run, holder) => climbOf(run, holder).level,
    experience: (run, holder) => climbOf(run, holder).experience,
    need: (run, holder) => needAt(climbOf(run, holder).level),
    gain,
    give,
    pending: (run, holder) => ofRun.get(run)?.pending.get(holder.serial) ?? 0,
    take,
    staffGive,
    events: spec.event ? { [spec.event.name]: spec.event.summary } : {},
    action,
  };
}
