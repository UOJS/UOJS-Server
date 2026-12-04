import type { ApiAction, ApiAnswer } from '@uojs/server/scripting';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * A purse: money for one run, to spend on the field and gone as the run ends. A siege's gold, the
 * party's together, earned by kills and waves held, spent on defences and given back in part as one
 * is sold. Or one purse for each on the run, where each earns and spends their own.
 *
 * It holds the amount for the run (or each holder), says why something cannot be paid for in the
 * game's words, tells the game when it changes (to draw its windows again), lets staff set it (an
 * answer, an event and an API action), and shows it on the panel's Games page.
 *
 * Nothing is counted on a clock: it changes only as the game adds, spends or sets.
 */

export interface PurseSpec<R, H> {
  /** Its name in the `game` read, the panel's line and the staff event's payload: "gold". */
  key: string;
  /** What the money is called in words: "gold" ("That costs 40 gold"). The key if not said. */
  name?: string;
  /** One purse for the run, together (`run`, if not said), or one for each holder. */
  per?: 'run' | 'holder';
  /** What a purse holds as it is first asked of: 0 if not said. `holder` is given for a purse per holder. */
  start?(run: R, holder: H | undefined): number;
  /** Who pays and holds, in the words of the short answer: "the party has" for a run's purse, "you have" for one's own, if not said. */
  payer?: string;
  /** Why something cannot be paid for: "That costs 40 gold: the party has 12." if not said. */
  short?(cost: number, has: number, run: R, holder: H | undefined): string;
  /** The purse changed (not for a change made `quiet`): to show it again. `by` is how much, less for spent. */
  changed?(run: R, holder: H | undefined, now: number, by: number): void;
  /** Staff's say over it: setting it outright on the panel, by someone on the run. */
  staff?: {
    /** Said where the one named is on no run: "There is no siege they are in." */
    none: string;
    /** What setting it says: "The party's purse on field 1 is 500 gold." if not said. */
    said?(run: R, holder: H | undefined, amount: number): string;
    /** The event emitted as staff set it, and what it says for the API's list: its payload is `field` and the key (and `serial`, `name` for a purse per holder). None if not said. */
    event?: { name: string; summary: string };
    /** The API action that sets it: offered on the In game page (`person`), for admins. */
    action?: { label: string; summary: string; max?: number; access?: 'gm' | 'admin' };
  };
  /** Shown as a part on the panel's Games page and in the `game` read: true if not said. */
  part?: boolean;
}

export interface PurseOptions<H> {
  /** Whose purse, for a purse per holder. Adding to a purse per holder with none adds to each on the run. */
  holder?: H;
  /** The game shows it again itself: `changed` is not told. */
  quiet?: boolean;
}

export interface Purse<R, H> {
  /** What a purse holds now: the run's, or the holder's (for a purse per holder without a holder, all of them together). */
  of(run: R, holder?: H): number;
  /** Whether it holds as much as that. */
  can(run: R, cost: number, holder?: H): boolean;
  /** Takes so much from it: why not, in the game's words, if it does not hold that much (nothing taken). */
  spend(run: R, cost: number, options?: PurseOptions<H>): string | undefined;
  /** Puts so much into it (a bounty, a refund): what it holds now. */
  add(run: R, amount: number, options?: PurseOptions<H>): number;
  /** Sets it outright, never below 0: what it holds now. */
  set(run: R, amount: number, options?: PurseOptions<H>): number;
  /** Staff set the purse of the run someone is on (theirs, for a purse per holder): rounded, never below 0; the event emitted. The words said, or why not. */
  staffSet(serial: number, amount: number): ApiAnswer;
  /** An amount in words, as a window shows it: "1,250 gold". */
  words(amount: number): string;
  /** The staff event, for the game's API events: none if the spec has none. */
  readonly events: Record<string, string>;
  /** The staff action, for the game's API actions, if the spec asks for one. */
  readonly action: ApiAction | undefined;
}

/** What is held for one run: the run's purse, or each holder's by serial. */
interface Held {
  run?: number;
  holders: Map<number, number>;
}

/** Takes up a purse for a game's runs. */
export function purse<R extends GameRun<H>, H extends GameHolder, O extends string>(
  g: Game<R, H, O>,
  spec: PurseSpec<R, H>,
): Purse<R, H> {
  const { engine, shard } = g.tools;
  const name = spec.name ?? spec.key;
  const perHolder = spec.per === 'holder';
  const ofRun = new WeakMap<R, Held>();

  const heldOf = (run: R): Held => {
    let held = ofRun.get(run);
    if (!held) ofRun.set(run, (held = { holders: new Map() }));
    return held;
  };
  const startOf = (run: R, holder: H | undefined): number =>
    spec.start
      ? Math.max(
          0,
          engine.attempt(`${g.spec.system} purse start`, () => spec.start!(run, holder)) ?? 0,
        )
      : 0;

  /** What one purse holds: made from `start` as first asked. */
  function get(run: R, holder: H | undefined): number {
    const held = heldOf(run);
    if (!perHolder) return (held.run ??= startOf(run, undefined));
    if (!holder) return 0;
    let has = held.holders.get(holder.serial);
    if (has === undefined) held.holders.set(holder.serial, (has = startOf(run, holder)));
    return has;
  }
  function put(run: R, holder: H | undefined, now: number, quiet: boolean | undefined): number {
    const held = heldOf(run);
    const was = get(run, holder);
    if (!perHolder) held.run = now;
    else if (holder) held.holders.set(holder.serial, now);
    else return 0;
    if (!quiet && spec.changed && now !== was)
      engine.attempt(`${g.spec.system} purse changed`, () =>
        spec.changed!(run, holder, now, now - was),
      );
    return now;
  }

  const of = (run: R, holder?: H): number => {
    if (perHolder && !holder) return g.present(run).reduce((sum, one) => sum + get(run, one), 0);
    return get(run, holder);
  };

  const short = (cost: number, has: number, run: R, holder: H | undefined): string =>
    spec.short
      ? spec.short(cost, has, run, holder)
      : `That costs ${cost} ${name}: ${spec.payer ?? (perHolder ? 'you have' : 'the party has')} ${has}.`;

  function spend(run: R, cost: number, options: PurseOptions<H> = {}): string | undefined {
    const holder = options.holder;
    const has = perHolder && !holder ? 0 : get(run, holder);
    if (has < cost || (perHolder && !holder)) return short(cost, has, run, holder);
    put(run, holder, has - cost, options.quiet);
    return undefined;
  }

  function add(run: R, amount: number, options: PurseOptions<H> = {}): number {
    if (perHolder && !options.holder) {
      let total = 0;
      for (const one of g.present(run))
        total += put(run, one, get(run, one) + amount, options.quiet);
      return total;
    }
    return put(run, options.holder, get(run, options.holder) + amount, options.quiet);
  }

  const set = (run: R, amount: number, options: PurseOptions<H> = {}): number =>
    put(run, options.holder, Math.max(0, amount), options.quiet);

  function staffSet(serial: number, amount: number): ApiAnswer {
    const staff = spec.staff;
    const on = g.holderOf(serial);
    if (!on) return { error: staff?.none ?? 'There is no run they are on.', status: 404 };
    if (!Number.isFinite(amount)) return { error: `Say how much ${name}.`, status: 400 };
    const { run, holder } = on;
    const mine = perHolder ? holder : undefined;
    const now = set(run, Math.round(amount), mine ? { holder: mine } : {});
    if (staff?.event)
      shard.emit(staff.event.name, {
        field: run.field.number,
        ...(mine ? { serial: mine.serial, name: mine.name } : {}),
        [spec.key]: now,
      });
    return staff?.said
      ? staff.said(run, mine, now)
      : mine
        ? `${mine.name}'s purse on field ${run.field.number} is ${now} ${name}.`
        : `The party's purse on field ${run.field.number} is ${now} ${name}.`;
  }

  const words = (amount: number): string => `${amount.toLocaleString('en-US')} ${name}`;

  if (spec.part !== false)
    g.part({
      name: spec.key,
      line: (run) => {
        if (!perHolder) return words(get(run, undefined));
        const present = g.present(run);
        return present.length > 0
          ? present.map((one) => `${one.name} ${words(get(run, one))}`).join(', ')
          : null;
      },
      view: (run) =>
        perHolder
          ? {
              holders: g.present(run).map((one) => ({
                serial: one.serial,
                name: one.name,
                [spec.key]: get(run, one),
              })),
            }
          : { [spec.key]: get(run, undefined) },
      ended: (run) => void ofRun.delete(run),
    });
  else
    g.part({
      name: spec.key,
      ended: (run) => void ofRun.delete(run),
    });

  const action: ApiAction | undefined = spec.staff?.action
    ? {
        label: spec.staff.action.label,
        summary: spec.staff.action.summary,
        person: true,
        access: spec.staff.action.access ?? 'admin',
        params: {
          [spec.key]: {
            label: name.charAt(0).toUpperCase() + name.slice(1),
            type: 'number',
            min: 0,
            max: spec.staff.action.max ?? 1_000_000,
          },
        },
        run: (values) => {
          const answer = staffSet(Number(values['serial']), Number(values[spec.key]));
          return typeof answer === 'string'
            ? answer
            : { error: answer.error, status: answer.status ?? 409 };
        },
      }
    : undefined;

  return {
    of,
    can: (run, cost, holder) => (perHolder && !holder ? false : get(run, holder) >= cost),
    spend,
    add,
    set,
    staffSet,
    words,
    events: spec.staff?.event ? { [spec.staff.event.name]: spec.staff.event.summary } : {},
    action,
  };
}
