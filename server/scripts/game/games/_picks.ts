import type { Being } from '@uojs/server/scripting';
import {
  button,
  column,
  grid,
  item,
  previews,
  row,
  spacer,
  text,
  window,
  windowKind,
  type Answer,
  type Sheet,
  type ThemeRef,
  type ToneName,
} from '../_ui/index.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * Picks: one of a few things to choose, on a run. A level's gift, an arcana, a defence to build:
 * the choices are drawn from a pool (by rarity, those unlocked, none twice), shown in a window,
 * and the one taken handed back to the game. Time to choose is short; once it is up, or if the
 * window is closed, the first is taken. Each person has one offer at a time: more wait their turn
 * and come one after another. While anyone on a run is choosing, the game may hold its field still.
 *
 * An offer may also let them draw again, banish one of the choices from the run, or pass it over,
 * each so many times by the game's own count: the window is drawn again in place, the time to
 * choose running on from when it was first shown.
 *
 * The window is the library's own look (`picksWindow`) unless the game gives its own, for the
 * part or for one offer.
 */

// ---- drawing choices ----------------------------------------------------------------------------

/** How rare a choice is: the rarer, the less often drawn. */
export type Rarity = 'common' | 'uncommon' | 'rare' | 'legendary';

/** Each rarity's weight in a draw (a common one is drawn ten times as often as a rare one), its name, and the tone it is named in. */
export const RARITY: Readonly<Record<Rarity, { weight: number; name: string; tone: ToneName }>> = {
  common: { weight: 60, name: 'Common', tone: 'muted' },
  uncommon: { weight: 25, name: 'Uncommon', tone: 'good' },
  rare: { weight: 6, name: 'Rare', tone: 'link' },
  legendary: { weight: 1, name: 'Legendary', tone: 'gold' },
};

/** A thing that may be chosen. A game's own carries more (what it does, its level). */
export interface Pick {
  key: string;
  name: string;
  /** What it does, in a line or two. */
  about?: string;
  /** The item art it is shown by, and its hue. */
  graphic?: number;
  hue?: number;
  /** Common if not said. */
  rarity?: Rarity;
  /** What must be unlocked for it to be drawn at all: open to all if not said. */
  unlock?: string;
}

export interface DrawOptions<C extends Pick> {
  /** What is unlocked: a choice with an `unlock` not in it is never drawn. Every one is if not said. */
  unlocked?: ReadonlySet<string> | readonly string[] | ((unlock: string) => boolean);
  /** Keys never drawn: those held already, those banished. */
  except?: ReadonlySet<string> | readonly string[];
  /** A choice's weight, in place of its rarity's: 0 is never drawn. */
  weight?(choice: C): number;
  /** The dice: Math.random if not said. */
  random?(): number;
}

const has = (
  among: ReadonlySet<string> | readonly string[] | ((key: string) => boolean),
  key: string,
): boolean =>
  typeof among === 'function'
    ? among(key)
    : Array.isArray(among)
      ? among.includes(key)
      : (among as ReadonlySet<string>).has(key);

/**
 * So many choices drawn from a pool, none twice, each by its weight (its rarity's, unless said):
 * fewer if the pool has fewer. Where every weight is the same, every set of choices is as likely
 * as every other, and so is their order.
 */
export function draw<C extends Pick>(
  pool: readonly C[],
  count: number,
  options: DrawOptions<C> = {},
): C[] {
  const random = options.random ?? Math.random;
  const left = pool
    .filter(
      (c) =>
        (options.unlocked === undefined ||
          c.unlock === undefined ||
          has(options.unlocked, c.unlock)) &&
        (options.except === undefined || !has(options.except, c.key)),
    )
    .map((c) => ({ c, weight: options.weight?.(c) ?? RARITY[c.rarity ?? 'common'].weight }))
    .filter((one) => one.weight > 0);
  const drawn: C[] = [];
  while (drawn.length < count && left.length > 0) {
    const total = left.reduce((sum, one) => sum + one.weight, 0);
    let roll = random() * total;
    let at = left.findIndex((one) => (roll -= one.weight) < 0);
    if (at < 0) at = left.length - 1;
    drawn.push(left[at]!.c);
    left.splice(at, 1);
  }
  return drawn;
}

// ---- the window ---------------------------------------------------------------------------------

const OWNER = import.meta.url;
/** The library's window of choices: one open at a time, whatever the game. */
export const KIND_PICK = windowKind(0x7ed0, OWNER, 'Games: a choice');

/** What a window of choices shows. */
export interface PicksView<C extends Pick = Pick> {
  title: string;
  /** A line above the choices: what they are for. */
  words?: string;
  choices: readonly C[];
  /** How long they have, from when it is shown: the first is taken after. */
  seconds: number;
  theme?: ThemeRef;
  kind?: number;
  /** Draws again left to them: only where the offer may be drawn again. */
  rerolls?: number;
  /** Banishes left to them: only where the offer allows banishing. */
  banishes?: number;
  /** Which of the choices may be banished, in their order: with `banishes`. */
  banishable?: readonly boolean[];
  /** Passes left to them: only where the offer may be passed over. */
  skips?: number;
}

/** What a window of choices answers: the place of the one taken. */
export type PickPress = { choose: number };

/** All a window of choices may answer: one taken, one banished, drawing again, or passing it over. */
export type PickAnswer = PickPress | { banish: number } | 'reroll' | 'skip';

const showsBanish = (view: PicksView, i: number): boolean =>
  (view.banishes ?? 0) > 0 && view.banishable?.[i] === true;

/**
 * The library's own window of choices: a card for each, with its picture, rarity, what it does and
 * Take; Banish under those that may be, and Draw again and Pass beneath, where the offer has them.
 */
export const picksWindow = (view: PicksView) =>
  window<PickAnswer>(
    {
      title: view.title,
      width: Math.max(320, 40 + view.choices.length * 160),
      gap: 'm',
      kind: view.kind ?? KIND_PICK,
      ...(view.theme !== undefined ? { theme: view.theme } : {}),
      closable: false,
    },
    view.words !== undefined && text(view.words, { wrap: true, tone: 'muted' }),
    grid(
      {
        columns: view.choices.map(() => ({ share: 1 })),
        gaps: ['m', 'm'],
        width: 'grow',
      },
      view.choices.map((one, i) =>
        column(
          { gap: 's', align: 'center', pad: 's', surface: 'inset', width: 'grow', height: 'grow' },
          one.graphic !== undefined &&
            item(one.graphic, {
              box: [50, 50],
              ...(one.hue !== undefined ? { hue: one.hue } : {}),
            }),
          text(one.name, { tone: 'heading', crop: true, width: 'grow' }),
          one.rarity !== undefined &&
            one.rarity !== 'common' &&
            text(RARITY[one.rarity].name, { tone: RARITY[one.rarity].tone, size: 'small' }),
          one.about !== undefined &&
            text(one.about, { wrap: true, size: 'small', tone: 'muted', width: 'grow' }),
          spacer({ height: 'grow' }),
          button<PickAnswer>({ choose: i }, { look: 'okay', label: 'Take' }),
          showsBanish(view, i) &&
            button<PickAnswer>(
              { banish: i },
              { look: 'small', label: 'Banish', labelTone: 'muted' },
            ),
        ),
      ),
    ),
    ((view.rerolls ?? 0) > 0 || (view.skips ?? 0) > 0) &&
      row(
        { justify: 'end', width: 'grow', align: 'center', gap: 'm' },
        (view.rerolls ?? 0) > 0 &&
          button<PickAnswer>('reroll', { look: 'small', label: `Draw again (${view.rerolls})` }),
        (view.skips ?? 0) > 0 &&
          button<PickAnswer>('skip', { look: 'small', label: `Pass (${view.skips})` }),
      ),
    (view.banishes ?? 0) > 0 &&
      view.choices.some((_c, i) => showsBanish(view, i)) &&
      text(`Banish takes one out of this run for good (${view.banishes} left).`, {
        tone: 'muted',
        size: 'small',
      }),
    text(`The first is taken in ${view.seconds}s.`, { tone: 'muted', size: 'small' }),
  );

// ---- the part -----------------------------------------------------------------------------------

/**
 * How an offer was settled: `chosen` by them; `lapsed`, the first taken as time ran out or the
 * window was closed; `unseen`, the first taken for one not in the world to be shown it; `none`,
 * nothing to choose from; `skipped`, passed over by them (no choice handed back for these two).
 */
export type Picked = 'chosen' | 'lapsed' | 'unseen' | 'none' | 'skipped';

/** So many uses of something an offer allows, by the game's own count (kept for the run, say). */
export interface PickUses {
  /** How many are left: none, and pressing it does nothing (the window is drawn again as it was). */
  left(): number;
  /** One used: taken off the game's count, before what it does. */
  spend(): void;
}

/** Drawing again: the choices shown put back and others drawn. */
export interface PickReroll<C extends Pick> extends PickUses {
  /** The choices drawn in place of those shown. None, and the offer is settled with nothing (`none`). */
  draw(shown: readonly C[]): readonly C[];
}

/** Banishing: one of the choices taken out of the run, and another drawn in its place. */
export interface PickBanish<C extends Pick> extends PickUses {
  /** Whether this one may be banished at all: every one, if not said. */
  may?(choice: C): boolean;
  /**
   * One banished: the game keeps it out of the run and says so. The choices shown after: usually
   * `rest` (the others, in their order) and one drawn in its place. None, and the offer is settled
   * with nothing (`none`).
   */
  banish(choice: C, rest: readonly C[]): readonly C[];
}

/** Passing an offer over: nothing taken. */
export interface PickSkip extends PickUses {
  /** Passed over: the game's reward and words, before the offer is handed back as `skipped`. */
  passed?(): void;
}

/** One offer to someone on a run. */
export interface PickOffer<R, H, C extends Pick> {
  /** The choices, or how to draw them as the offer is shown (an offer that waits its turn draws them then). */
  choices: readonly C[] | ((run: R, holder: H) => readonly C[]);
  /**
   * The choice taken, and how. Not called for one who has left, nor once the run has ended: their
   * offers are let go. `choice` is undefined only for `none`.
   */
  then(choice: C | undefined, how: Picked): void;
  /** Its title and words, in place of the part's. */
  title?: string;
  words?: string;
  /** This offer's own window, in place of the part's: drawn again with the view as it changes. */
  window?(view: PicksView<C>, run: R, holder: H): Sheet<PickAnswer>;
  /** They may draw again, so many times by the game's count: not if not said. */
  reroll?: PickReroll<C>;
  /** They may banish one of the choices, so many times by the game's count: not if not said. */
  banish?: PickBanish<C>;
  /** They may pass it over, so many times by the game's count: not if not said. */
  skip?: PickSkip;
}

export interface PicksSpec<R, H> {
  /** How long to choose: the first is taken after. */
  seconds: number | (() => number);
  /** The window's title: "Choose one" if not said. */
  title?: string;
  /** A line above the choices. */
  words?: string;
  /** The game's own window of choices, in place of `picksWindow`. */
  window?(view: PicksView, run: R, holder: H): Sheet<PickAnswer>;
  /** The look of the library's window: the game's if not said. */
  theme?: ThemeRef;
  /** The kind of the library's window: its own if not said. */
  kind?: number;
  /** Someone's window is up, and they are choosing (the game's own count of who is busy). */
  shown?(run: R, holder: H): void;
  /** The run has someone choosing now (true), or no one any more (false): the game holds its field still meanwhile. */
  pausing?(run: R, choosing: boolean): void;
}

export interface Picks<R, H> {
  /** An offer to someone: shown now, or once those before it are settled. */
  offer<C extends Pick>(run: R, holder: H, offer: PickOffer<R, H, C>): void;
  /** Those on a run with a window of choices up now. */
  choosing(run: R): H[];
  /** How many offers someone has to settle: the one up now, and those waiting. */
  waiting(run: R, holder: H): number;
  /** Lets go of someone's offers (or everyone's on the run), the window up taken away; none is handed back. */
  clear(run: R, holder?: H): void;
}

interface Up {
  close: () => void;
  cancel: () => void;
  settled: boolean;
}
interface Queue<R, H> {
  holder: H;
  up?: Up;
  waiting: PickOffer<R, H, Pick>[];
}

/** Takes up picks for a game's runs. */
export function picks<R extends GameRun<H>, H extends GameHolder, O extends string = string>(
  g: Game<R, H, O>,
  spec: PicksSpec<R, H>,
): Picks<R, H> {
  const { engine, shard, after } = g.tools;
  const queues = new WeakMap<R, Map<number, Queue<R, H>>>();
  /** Runs with someone choosing, as the game was last told. */
  const paused = new WeakSet<R>();

  const of = (run: R): Map<number, Queue<R, H>> => {
    let map = queues.get(run);
    if (!map) queues.set(run, (map = new Map()));
    return map;
  };
  const choosing = (run: R): H[] =>
    [...(queues.get(run)?.values() ?? [])].filter((q) => q.up !== undefined).map((q) => q.holder);
  const seconds = (): number =>
    typeof spec.seconds === 'function' ? spec.seconds() : spec.seconds;
  const gone = (run: R, holder: H): boolean =>
    run.ending || holder.left !== undefined || !g.runs.has(run.id);

  /** Tells the game whether its field should hold still, when that changes. */
  function pause(run: R): void {
    const now = choosing(run).length > 0;
    if (now === paused.has(run)) return;
    if (now) paused.add(run);
    else paused.delete(run);
    if (spec.pausing)
      engine.attempt(`${g.spec.system} picks pausing`, () => spec.pausing!(run, now));
  }

  /** Shows someone their next offer, if they have one and none is up. */
  function next(run: R, queue: Queue<R, H>): void {
    while (!queue.up && queue.waiting.length > 0) {
      if (gone(run, queue.holder)) return drop(run, queue);
      show(run, queue, queue.waiting.shift()!);
    }
    if (!queue.up && queue.waiting.length === 0) of(run).delete(queue.holder.serial);
  }

  function show<C extends Pick>(run: R, queue: Queue<R, H>, offer: PickOffer<R, H, C>): void {
    const { holder } = queue;
    let choices = typeof offer.choices === 'function' ? offer.choices(run, holder) : offer.choices;
    const hand = (choice: C | undefined, how: Picked): void => {
      engine.attempt(`${g.spec.system} picks`, () => offer.then(choice, how));
    };
    if (choices.length === 0) return hand(undefined, 'none');
    const who: Being | undefined = shard.being(holder.serial);
    if (!who || who.gone) return hand(choices[0], 'unseen');
    const call = <T>(what: string, fn: () => T): T | undefined =>
      engine.attempt(`${g.spec.system} picks ${what}`, fn);
    const left = (uses: PickUses): number => call('left', () => uses.left()) ?? 0;
    const theme = spec.theme ?? g.spec.theme;
    const words = offer.words ?? spec.words;
    const lasts = seconds();
    /** What the window shows now: the choices as they are, and what is left of each use. */
    const viewOf = (): PicksView<C> => ({
      title: offer.title ?? spec.title ?? 'Choose one',
      ...(words !== undefined ? { words } : {}),
      choices,
      seconds: lasts,
      ...(theme !== undefined ? { theme } : {}),
      ...(spec.kind !== undefined ? { kind: spec.kind } : {}),
      ...(offer.reroll ? { rerolls: left(offer.reroll) } : {}),
      ...(offer.banish
        ? {
            banishes: left(offer.banish),
            banishable: choices.map(
              (c) => !offer.banish!.may || call('may', () => offer.banish!.may!(c)) === true,
            ),
          }
        : {}),
      ...(offer.skip ? { skips: left(offer.skip) } : {}),
    });
    const up: Up = { close: () => undefined, cancel: () => undefined, settled: false };
    /** Settled: the window's time called off, and what was taken handed back. */
    const settle = (choice: C | undefined, how: Picked): void => {
      if (up.settled) return;
      up.settled = true;
      up.cancel();
      if (queue.up === up) delete queue.up;
      pause(run);
      if (gone(run, holder)) return drop(run, queue);
      hand(choice, how);
      next(run, queue);
    };
    const lapse = (): void => settle(choices[0], 'lapsed');
    /** What they pressed: the offer settled, or the window drawn again (as it was, where nothing came of it). */
    const answered = (pressed: PickAnswer): void => {
      if (gone(run, holder)) return settle(undefined, 'lapsed');
      if (pressed === 'reroll') {
        const reroll = offer.reroll;
        if (reroll && left(reroll) > 0) {
          call('reroll', () => reroll.spend());
          const fresh = call('reroll', () => reroll.draw(choices)) ?? choices;
          if (fresh.length === 0) return settle(undefined, 'none');
          choices = fresh;
        }
        return present();
      }
      if (pressed === 'skip') {
        const skip = offer.skip;
        if (!skip || left(skip) <= 0) return present();
        call('skip', () => skip.spend());
        if (skip.passed) call('skip', () => skip.passed!());
        return settle(undefined, 'skipped');
      }
      if ('banish' in pressed) {
        const banish = offer.banish;
        const one = choices[pressed.banish];
        if (
          banish &&
          one &&
          left(banish) > 0 &&
          (!banish.may || call('may', () => banish.may!(one)) === true)
        ) {
          call('banish', () => banish.spend());
          const rest = choices.filter((c) => c !== one);
          const kept = call('banish', () => banish.banish(one, rest)) ?? rest;
          if (kept.length === 0) return settle(undefined, 'none');
          choices = kept;
        }
        return present();
      }
      const chosen = choices[pressed.choose];
      settle(chosen ?? choices[0], chosen ? 'chosen' : 'lapsed');
    };
    /** Each drawing's number: an answer to one drawn over is not this offer's any more. */
    let drawn = 0;
    /** Draws the window from the view now, in place of the one before (one of a kind is open at a time). */
    function present(): void {
      const view = viewOf();
      const sheet = offer.window
        ? offer.window(view, run, holder)
        : spec.window
          ? spec.window(view, run, holder)
          : picksWindow(view);
      const mine = ++drawn;
      const take = sheet.showThen(who!, (answer: Answer<PickAnswer> | undefined) => {
        if (mine !== drawn || up.settled) return;
        if (!answer) return lapse();
        answered(answer.pressed);
      });
      if (mine === drawn) up.close = take;
    }
    queue.up = up;
    pause(run);
    if (spec.shown) engine.attempt(`${g.spec.system} picks shown`, () => spec.shown!(run, holder));
    present();
    // Answered at once (one who cannot be shown windows): settled already.
    if (up.settled) return;
    // From when it is first shown, however often it is drawn again.
    up.cancel = after(lasts, () => {
      up.close();
      lapse();
    });
  }

  /** Lets go of someone's offers: the window up taken away, unanswered. */
  function drop(run: R, queue: Queue<R, H>): void {
    queue.waiting.length = 0;
    const up = queue.up;
    delete queue.up;
    of(run).delete(queue.holder.serial);
    if (up && !up.settled) {
      up.settled = true;
      up.cancel();
      up.close();
    }
    pause(run);
  }

  const clear = (run: R, holder?: H): void => {
    const map = queues.get(run);
    if (!map) return;
    for (const queue of [...map.values()])
      if (!holder || queue.holder.serial === holder.serial) drop(run, queue);
  };

  g.part({
    name: 'picks',
    line: (run) => {
      const n = choosing(run).length;
      return n > 0 ? `${n} choosing` : null;
    },
    view: (run) => {
      const map = queues.get(run);
      if (!map || map.size === 0) return null;
      return {
        choosing: choosing(run).map((h) => h.name),
        waiting: [...map.values()].reduce((sum, q) => sum + q.waiting.length, 0),
      };
    },
    left: (run, holder) => clear(run, holder),
    ended: (run) => {
      clear(run);
      queues.delete(run);
      paused.delete(run);
    },
  });

  return {
    offer(run, holder, offer) {
      if (gone(run, holder)) return;
      const map = of(run);
      let queue = map.get(holder.serial);
      if (!queue) map.set(holder.serial, (queue = { holder, waiting: [] }));
      queue.waiting.push(offer);
      next(run, queue);
    },
    choosing,
    waiting: (run, holder) => {
      const queue = queues.get(run)?.get(holder.serial);
      return queue ? queue.waiting.length + (queue.up ? 1 : 0) : 0;
    },
    clear,
  };
}

// ---- the panel's previews -----------------------------------------------------------------------

const SAMPLE: readonly Pick[] = [
  {
    key: 'flame',
    name: 'Flamestrike',
    about: 'A pillar of fire on the nearest foe every four seconds.',
    graphic: 0x1f5f,
    rarity: 'uncommon',
  },
  {
    key: 'swift',
    name: 'Swift Boots',
    about: 'You move a fifth faster.',
    graphic: 0x170b,
  },
  {
    key: 'ankh',
    name: 'Ankh of Rebirth',
    about: 'Once a run, rise again where you fall, with half your health.',
    graphic: 0x1e5c,
    hue: 0x0501,
    rarity: 'legendary',
  },
];
previews(
  'games choice',
  {
    'three to choose': () =>
      picksWindow({
        title: 'Choose a gift',
        words: 'The party has risen a level.',
        choices: SAMPLE,
        seconds: 30,
      }),
    'two, plain': () => picksWindow({ title: 'Choose one', choices: SAMPLE.slice(1), seconds: 20 }),
    'four, a rare one': () =>
      picksWindow({
        title: 'Choose a defence',
        choices: [
          ...SAMPLE,
          {
            key: 'wall',
            name: 'A Stone Wall Stretching Far Along the Keep',
            about:
              'Blocks the way for as long as it stands, and stands a long while against all but the giants and their great clubs.',
            graphic: 0x0080,
            rarity: 'rare',
          },
        ],
        seconds: 15,
      }),
    'draw again, banish and pass': () =>
      picksWindow({
        title: 'Choose a gift',
        words: 'The party has risen a level.',
        choices: SAMPLE,
        seconds: 30,
        rerolls: 2,
        banishes: 1,
        banishable: [true, true, false],
        skips: 3,
      }),
  },
  {
    description:
      "The games library's window of choices: a card for each, with its picture, rarity, what it does and Take (Banish under those that may be, Draw again and Pass beneath, where the offer has them); the first taken when time is up.",
    file: OWNER,
  },
);
