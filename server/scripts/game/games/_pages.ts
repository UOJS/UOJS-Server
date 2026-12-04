import { art, type Being } from '@uojs/server/scripting';
import {
  button,
  column,
  divider,
  grid,
  item,
  itemBox,
  list,
  previews,
  progress,
  row,
  sameValue,
  spacer,
  text,
  window,
  type Child,
  type GridProps,
  type Laid,
  type LookName,
  type Named,
  type Node,
  type Space,
  type StackProps,
  type Surface,
  type SurfaceName,
  type TextProps,
  type ThemeRef,
  type ToneName,
  type Track,
} from '../_ui/index.ts';
import type { Achievements, GoalRow, TitleStanding } from './_achievements.ts';
import type { HallEntry } from './_api.ts';
import { phaseBar, type PhaseHud } from './_phases.ts';
import type { Progression, UpgradeRow, WareRow } from './_progression.ts';
import { ordinal, type Seasons } from './_seasons.ts';
import { clock, plural } from './_words.ts';

/**
 * Pages: ready-made parts of a game's own windows, fed by the library's blocks. A game lays them
 * into its windows as it would its own boxes: the shop (upgrades with their ranks and costs, wares
 * and how often bought, rewards to take and take again, a refund), the goals (how far along each,
 * the titles to wear), the Halls and the season's standings, the run's window (its frame, the
 * stage's bar) and the reckoning after it (its frame, the figures, what was earned).
 *
 * Every page draws what is the same in every game, and takes the game's look in options: the
 * theme its window is in gives the colours; the options give the words, the pictures, which tone
 * stands out, and what each button stands for, so a game's windows look and answer as they did.
 * `pageAnswers` answers the buttons the pages draw through the blocks (buy, take, wear, refund),
 * with the game's own words where it has them.
 *
 * These are UOJS's own windows, not the client's: drawn from the layout toolkit in `_ui`.
 */

const OWNER = import.meta.url;

type Tone = Named<ToneName>;
type Look = Named<LookName>;
type Fill = Named<SurfaceName> | Surface;
type Box = readonly [width: number, height: number];

const hueOf = (hue: number | undefined): { hue?: number } => (hue !== undefined ? { hue } : {});

// ---- pictures -----------------------------------------------------------------------------------

/** How a page draws an item's picture: in a box of a size, in a hue if it has one. */
export type Picture = (graphic: number, box: Box, hue?: number) => Node<never>;

/** The picture alone, in its box. */
export const plainPicture: Picture = (graphic, box, hue) => item(graphic, { box, ...hueOf(hue) });

/**
 * The picture on a plate of its own, so much bigger than its box all round (`room`, 8 if not said):
 * on a dark window a dark or small picture is otherwise lost. Every plate of a set the same size.
 */
export function platePicture(surface: Fill, room = 8): Picture {
  return (graphic, box, hue) =>
    column(
      {
        width: box[0] + room,
        height: box[1] + room,
        align: 'center',
        justify: 'center',
        surface,
      },
      item(graphic, { box, ...hueOf(hue) }),
    );
}

/**
 * The picture on a plate fitted close about it as the client draws it (a little more all round,
 * no smaller than 26), centred in the room its box says and 10 more: the client draws a picture at
 * its own size, so a plate close about a small one is what makes it plain.
 */
export function fittedPicture(surface: Fill): Picture {
  return (graphic, box, hue) => {
    const [width, height] = box;
    const drawn = art.itemBounds(graphic)?.drawn;
    const fit = (side: number | undefined, most: number): number =>
      Math.min(most + 10, Math.max(26, (side ?? most) + 12));
    return column(
      { width: width + 10, height: height + 10, align: 'center', justify: 'center' },
      column(
        {
          width: fit(drawn?.width, width),
          height: fit(drawn?.height, height),
          align: 'center',
          justify: 'center',
          surface,
        },
        item(graphic, {
          box: [drawn?.width ?? width, drawn?.height ?? height],
          ...hueOf(hue),
        }),
      ),
    );
  };
}

// ---- what the buttons stand for -----------------------------------------------------------------

/** What the pages' buttons stand for, unless the game says otherwise (`Presses`). */
export type PagePress =
  | { buy: string }
  | { unlock: string }
  | { take: string }
  | { wear: string }
  | 'refund'
  | { page: number };

/**
 * What each of the pages' buttons stands for: a game keeps its own (Survivors' wares are
 * `{ ware }`, its titles `{ title }`) so that its window answers as before.
 */
export interface Presses<T> {
  /** An upgrade's next rank. */
  buy(key: string): T;
  /** A ware, bought again. */
  ware(key: string): T;
  /** An unlock (or a goal) bought outright. */
  unlock(key: string): T;
  /** A reward taken, or taken again. */
  take(key: string): T;
  /** A title worn, or none (null). */
  wear(key: string | null): T;
  /** Every upgrade given back. */
  refund: T;
  /** A page of a list turned to (from 0). */
  turn(page: number): T;
}

/** The pages' own: `{ buy }` for upgrades and wares alike, `{ wear: 'none' }` for no title. */
export const PRESSES: Presses<PagePress> = {
  buy: (key) => ({ buy: key }),
  ware: (key) => ({ buy: key }),
  unlock: (key) => ({ unlock: key }),
  take: (key) => ({ take: key }),
  wear: (key) => ({ wear: key ?? 'none' }),
  refund: 'refund',
  turn: (page) => ({ page }),
};

const pressesOf = <T>(given: Partial<Presses<T>> | undefined): Presses<T> => ({
  ...(PRESSES as unknown as Presses<T>),
  ...given,
});

// ---- choices ------------------------------------------------------------------------------------

/** One of a set of buttons of which one is chosen: a page, a Hall's tab, a title. */
export interface Choice<T> {
  value: T;
  label: string;
  chosen: boolean;
  /** Its words' tone while not chosen: `body` if not said. */
  tone?: Tone;
}

/** How a set of choices is laid: down a column, across a row, or in a grid. */
export type ChoicesLayout =
  | { column: StackProps }
  | { row: StackProps }
  | { grid: Omit<GridProps, 'columns'> & { columns: readonly Track[] } };

/**
 * Buttons of which one is chosen: the chosen in the theme's `lit` look and tone, the others `pick`
 * (in `body`, or their own tone). The rail of a gate's pages, a Hall's tabs, the titles to wear.
 */
export function choices<T>(items: readonly Choice<T>[], layout: ChoicesLayout): Node<T> {
  const buttons = items.map((one) =>
    button<T>(one.value, {
      look: one.chosen ? 'lit' : 'pick',
      label: one.label,
      labelTone: one.chosen ? 'lit' : (one.tone ?? 'body'),
    }),
  );
  if ('grid' in layout) return grid<T>(layout.grid, buttons);
  if ('row' in layout) return row<T>(layout.row, buttons);
  return column<T>(layout.column, buttons);
}

// ---- costs --------------------------------------------------------------------------------------

/** How a price is pressed: the button's look and words, and its words' tone as it can or cannot be paid. */
export interface CostLook {
  /** The button's words: the cost alone if not said ("120 dust", "Buy, 120"). */
  label?(cost: number): string;
  /** The button's look: the theme's plain one if not said. */
  look?: Look;
  /** The words' tone as it can be paid, and as it cannot (`lit` and `muted` if not said); null for the label's own tone either way. */
  tones?: readonly [can: Tone, cannot: Tone] | null;
  /** What is shown in place of the button where it cannot be paid: the button still, if not said. */
  short?(cost: number): Node<never>;
}

function costButton<T>(value: T, cost: number, balance: number, look: CostLook): Node<T> {
  const can = cost <= balance;
  if (!can && look.short) return look.short(cost);
  const tones = look.tones === undefined ? (['lit', 'muted'] as const) : look.tones;
  return button<T>(value, {
    ...(look.look !== undefined ? { look: look.look } : {}),
    label: look.label ? look.label(cost) : `${cost}`,
    ...(tones ? { labelTone: can ? tones[0] : tones[1] } : {}),
  });
}

// ---- the shop -----------------------------------------------------------------------------------

/** A list turned over pages by the server: the page shown, and every row's height. */
export interface Paging {
  page: number;
  rowHeight: number;
}

export interface UpgradesOptions<T> {
  /**
   * How they are laid: `rows` one under another, each with its picture, its rank's bar (where it
   * has more than one) and its cost; `list` the same over pages, the bar always shown; `table` a
   * grid of name, words, rank and cost, without pictures.
   */
  look?: 'rows' | 'list' | 'table';
  /** What is held to spend: which costs can be paid. */
  balance: number;
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  cost?: CostLook;
  /** The tone of what stands out (a rank had, a name lit): `lit` if not said. */
  lit?: Tone;
  /** In place of the cost once at its highest: "Every rank" (or "Bought", for one of a single rank) in the lit tone if not said. */
  top?(one: UpgradeRow): Node<never>;
  /** The bar of ranks: its fill. */
  fill?: Fill;
  /** For `list`: the page, and each row's height. */
  paging?: Paging;
  /** For `table`: its columns (name, words, rank, cost). */
  columns?: readonly Track[];
}

/** The upgrades a game sells: bought a rank at a time, kept for every run after. */
export function upgradesPiece<T = PagePress>(
  rows: readonly UpgradeRow[],
  options: UpgradesOptions<T>,
): Node<T> {
  const presses = pressesOf(options.presses);
  const picture = options.picture ?? plainPicture;
  const lit = options.lit ?? 'lit';
  const cost = options.cost ?? {};
  const top =
    options.top ??
    ((one: UpgradeRow) => text(one.most > 1 ? 'Every rank' : 'Bought', { tone: lit }));
  const price = (one: UpgradeRow): Node<T> =>
    one.cost === null
      ? top(one)
      : costButton(presses.buy(one.key), one.cost, options.balance, cost);
  const bar = (one: UpgradeRow) =>
    progress(one.rank, one.most, {
      width: 60,
      ...(options.fill !== undefined ? { fill: options.fill } : {}),
      label: 'count',
    });
  if (options.look === 'table')
    return grid<T>(
      {
        columns: options.columns ?? [96, { share: 1 }, 44, 'fit'],
        gaps: ['m', 'xs'],
        width: 'grow',
      },
      rows.flatMap((one) => [
        text(one.name, { tone: one.rank > 0 ? 'heading' : 'body', size: 'small' }),
        text(one.about, { tone: 'muted', size: 'small', crop: true, width: 'grow' }),
        text(`${one.rank}/${one.most}`, { tone: one.rank > 0 ? lit : 'muted', size: 'small' }),
        price(one),
      ]),
    );
  if (options.look === 'list') {
    const paging = options.paging ?? { page: 0, rowHeight: 52 };
    return list<UpgradeRow, T>({
      items: rows,
      page: paging.page,
      rowHeight: paging.rowHeight,
      height: 'grow',
      pager: { turn: (to) => presses.turn(to) },
      row: (one) => [
        one.graphic !== undefined && picture(one.graphic, [40, 40], one.hue),
        column(
          { gap: 'xs', grow: 1 },
          row({ gap: 's', align: 'center' }, text(one.name, { tone: 'heading' }), bar(one)),
          text(one.about, { tone: 'muted', crop: true, width: 'grow' }),
        ),
        price(one),
      ],
    });
  }
  return column<T>(
    { gap: 's', width: 'grow' },
    rows.map((one) =>
      row<T>(
        { gap: 'm', align: 'center', width: 'grow' },
        one.graphic !== undefined && picture(one.graphic, [40, 40], one.hue),
        column(
          { gap: 'xs', grow: 1 },
          row(
            { gap: 's', align: 'center' },
            text(one.name, { tone: 'heading' }),
            one.most > 1 && bar(one),
          ),
          text(one.about, { tone: 'muted', size: 'small', wrap: true, width: 'grow' }),
        ),
        price(one),
      ),
    ),
  );
}

export interface WaresOptions<T> {
  /** `rows` one under another, with what it is and how often bought; `cards` in a grid, each its picture, name and price. */
  look?: 'rows' | 'cards';
  balance: number;
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  cost?: CostLook;
  /** How often one was bought, in words: "Bought 2 times." if not said. */
  bought?(count: number): string;
  /** For `cards`: how many across (3 if not said), and the least and most its pictures' box may be (44 and 80). */
  across?: number;
  box?: { least: number; most: number };
}

/** The wares a game sells: for their looks alone, bought as often as one likes. */
export function waresPiece<T = PagePress>(
  rows: readonly WareRow[],
  options: WaresOptions<T>,
): Node<T> {
  const presses = pressesOf(options.presses);
  const picture = options.picture ?? plainPicture;
  const cost = options.cost ?? {};
  const bought = options.bought ?? ((count: number) => `Bought ${plural(count, 'time')}.`);
  const price = (one: WareRow) =>
    costButton(presses.ware(one.key), one.price, options.balance, cost);
  if (options.look === 'cards') {
    const box = itemBox(
      rows.flatMap((one) => (one.graphic !== undefined ? [one.graphic] : [])),
      options.box ?? { least: 44, most: 80 },
    );
    return grid<T>(
      {
        columns: Array.from({ length: options.across ?? 3 }, () => ({ share: 1 })),
        gaps: ['m', 'm'],
        width: 'grow',
      },
      rows.map((one) =>
        column<T>(
          { gap: 's', align: 'center', pad: 's', surface: 'inset', width: 'grow' },
          one.graphic !== undefined && picture(one.graphic, box, one.hue),
          text(one.name, { crop: true, width: 'grow', tone: 'heading' }),
          price(one),
        ),
      ),
    );
  }
  return column<T>(
    { gap: 's', width: 'grow' },
    rows.map((one) =>
      row<T>(
        { gap: 'm', align: 'center', width: 'grow' },
        one.graphic !== undefined && picture(one.graphic, [40, 40], one.hue),
        column(
          { gap: 'xs', grow: 1 },
          text(one.name, { tone: 'heading' }),
          text([one.describe, one.count > 0 && bought(one.count)].filter(Boolean).join(' '), {
            tone: 'muted',
            size: 'small',
            wrap: true,
            width: 'grow',
          }),
        ),
        price(one),
      ),
    ),
  );
}

export interface RefundOptions<T> {
  presses?: Partial<Presses<T>>;
  /** What is said of it: "Give back every upgrade, and have the 1,200 back." if not said. */
  words?(spent: number): string;
  /** The button's words: "Refund" if not said. */
  label?: string;
}

/** Every upgrade given back, and what was spent on them: nothing while nothing was spent. */
export function refundPiece<T = PagePress>(
  spent: number,
  options: RefundOptions<T> = {},
): Node<T> | false {
  if (spent <= 0) return false;
  const presses = pressesOf(options.presses);
  return row<T>(
    { gap: 'm', align: 'center', width: 'grow', pad: 's', surface: 'stripe' },
    text(
      options.words
        ? options.words(spent)
        : `Give back every upgrade, and have the ${spent.toLocaleString('en-US')} back.`,
      { wrap: true, tone: 'muted', grow: 1 },
    ),
    button<T>(presses.refund, { look: 'danger', label: options.label ?? 'Refund' }),
  );
}

/** A reward as the pages show it: what it asks, how far along, and whether it is taken. */
export interface RewardCard {
  key: string;
  name: string;
  needs: string;
  graphic: number;
  hue?: number;
  /** How far along, and how far it must go (for `progress`). */
  done?: number;
  of?: number;
  /** Earned (its goal met). */
  earned: boolean;
  /** Handed over before. */
  taken?: boolean;
  /** Handed over and away from them (gone, in a house, with another): one they may take again. */
  again?: boolean;
  /** The title it brings, if any. */
  title?: string;
}

export interface RewardsOptions<T> {
  /**
   * `side` all across one row, each with Take again where it is away; `cards` two across, each its
   * picture, what it asks and what it brings, Take again where away; `progress` two across over
   * pages, each its bar, Take once met and Reclaim once taken.
   */
  look?: 'side' | 'cards' | 'progress';
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  /** The pictures' box: [40, 40] if not said; or as the pictures shown need (`itemBox`). */
  box?: Box | ((graphics: readonly number[]) => Box);
  lit?: Tone;
  /** For `cards`: the words under each where there is nothing to take: what it brings if not said. */
  status?(one: RewardCard): string;
  /** For `progress`: the page, how many to a page (6), each card's height (104), and its surface, ready to take or not (the theme's inset, both, if not said); the bar's fill and track. */
  page?: number;
  perPage?: number;
  height?: number;
  surfaces?: { card: Fill; ready: Fill };
  fill?: Fill;
  track?: Fill;
}

/** The rewards: what each asks, and Take (or Take again, Reclaim) where there is one to take. */
export function rewardsPiece<T = PagePress>(
  rows: readonly RewardCard[],
  options: RewardsOptions<T> = {},
): Child<T> {
  const presses = pressesOf(options.presses);
  const picture = options.picture ?? plainPicture;
  const boxOf = (shown: readonly RewardCard[]): Box =>
    typeof options.box === 'function'
      ? options.box(shown.map((one) => one.graphic))
      : (options.box ?? [40, 40]);
  const box = boxOf(rows);
  const lit = options.lit ?? 'lit';
  if (options.look === 'cards')
    return grid<T>(
      { columns: [{ share: 1 }, { share: 1 }], gaps: ['s', 's'], width: 'grow' },
      rows.map((one) =>
        row<T>(
          { gap: 's', align: 'center', width: 'grow', surface: 'inset', pad: 's' },
          picture(one.graphic, box, one.hue),
          column(
            { gap: 'xs', grow: 1 },
            text(one.name, {
              tone: one.earned ? 'heading' : 'body',
              size: 'small',
              crop: true,
              width: 'grow',
            }),
            text(one.needs, { tone: 'muted', size: 'small', wrap: true, width: 'grow' }),
            one.again
              ? button<T>(presses.take(one.key), { look: 'small', label: 'Take again' })
              : text(
                  options.status
                    ? options.status(one)
                    : one.earned
                      ? `Earned · ${one.title ?? ''}`
                      : `Title: ${one.title ?? ''}`,
                  { tone: one.earned ? lit : 'muted', size: 'small', crop: true, width: 'grow' },
                ),
          ),
        ),
      ),
    );
  if (options.look === 'progress') {
    const per = options.perPage ?? 6;
    const pages = Math.max(1, Math.ceil(rows.length / per));
    const page = Math.min(Math.max(0, options.page ?? 0), pages - 1);
    const shown = rows.slice(page * per, (page + 1) * per);
    const box = boxOf(shown);
    const surfaces = options.surfaces ?? { card: 'inset', ready: 'inset' };
    return [
      grid<T>(
        { columns: [{ share: 1 }, { share: 1 }], gaps: ['s', 's'], width: 'grow' },
        shown.map((one) => {
          const done = one.done ?? (one.earned ? 1 : 0);
          const of = one.of ?? 1;
          const ready = done >= of && !one.taken;
          return row<T>(
            {
              gap: 's',
              align: 'center',
              pad: 's',
              width: 'grow',
              height: options.height ?? 104,
              surface: ready ? surfaces.ready : surfaces.card,
            },
            picture(one.graphic, box, one.hue),
            column(
              { gap: 'xs', grow: 1, height: 'grow', justify: 'between' },
              text(one.name, { tone: ready ? lit : 'heading', wrap: true, width: 'grow' }),
              text(one.needs, { tone: 'muted', size: 'small', wrap: true, width: 'grow' }),
              row(
                { gap: 's', width: 'grow', align: 'center' },
                progress(done, of, {
                  label: 'count',
                  width: 'grow',
                  ...(options.fill !== undefined ? { fill: options.fill } : {}),
                  ...(options.track !== undefined ? { track: options.track } : {}),
                }),
                one.taken
                  ? button<T>(presses.take(one.key), {
                      look: 'small',
                      label: 'Reclaim',
                      labelTone: 'muted',
                    })
                  : ready && button<T>(presses.take(one.key), { look: 'okay', label: 'Take' }),
              ),
            ),
          );
        }),
      ),
      spacer({ height: 'grow' }),
      pages > 1 && pageTurns(page, pages, presses),
    ];
  }
  return row<T>(
    { gap: 'l', width: 'grow', align: 'start' },
    rows.map((one) =>
      row<T>(
        { gap: 's', align: 'center', width: 'grow' },
        picture(one.graphic, box, one.hue),
        column(
          { grow: 1 },
          text(one.name, { crop: true, width: 'grow' }),
          one.again
            ? button<T>(presses.take(one.key), { look: 'small', label: 'Take again' })
            : text(one.earned ? 'Earned.' : one.needs, {
                tone: 'muted',
                size: 'small',
                wrap: true,
                width: 'grow',
              }),
        ),
      ),
    ),
  );
}

/**
 * Back and More across the foot of a list over pages, with "Page 2 of 3" between; room kept where
 * either is not.
 */
export function pageTurns<T>(
  page: number,
  pages: number,
  presses: Pick<Presses<T>, 'turn'>,
  options: { look?: 'arrows' | 'small'; words?(page: number, pages: number): string } = {},
): Node<T> {
  const small = options.look === 'small';
  return row<T>(
    { justify: 'between', width: 'grow', align: 'center' },
    page > 0
      ? button<T>(presses.turn(page - 1), { look: small ? 'small' : 'back', label: 'Back' })
      : spacer({ width: small ? 40 : 60 }),
    text(options.words ? options.words(page + 1, pages) : `Page ${page + 1} of ${pages}`, {
      tone: 'muted',
      size: 'small',
    }),
    page < pages - 1
      ? button<T>(presses.turn(page + 1), { look: small ? 'small' : 'next', label: 'More' })
      : spacer({ width: small ? 40 : 60 }),
  );
}

/** What the shop page shows: what is held, and the shop's rows (`progression.rows`). */
export interface ShopView {
  balance: number;
  upgrades: readonly UpgradeRow[];
  wares: readonly WareRow[];
}

export interface ShopPageOptions<T> {
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  cost?: CostLook;
  lit?: Tone;
  /** The words over it all, and under each heading. */
  words: { intro: string; upgrades: string; wares: string };
  /** The headings: "Upgrades" and "Wares" if not said. */
  headings?: { upgrades?: string; wares?: string };
}

/** The shop as one page: the words, then the upgrades and the wares, each under its heading. */
export function shopPage<T = PagePress>(view: ShopView, options: ShopPageOptions<T>): Node<T> {
  const shared = {
    balance: view.balance,
    ...(options.presses !== undefined ? { presses: options.presses } : {}),
    ...(options.picture !== undefined ? { picture: options.picture } : {}),
    ...(options.cost !== undefined ? { cost: options.cost } : {}),
  };
  return column<T>(
    { gap: 'm', width: 'grow' },
    text(options.words.intro, { wrap: true }),
    text(options.headings?.upgrades ?? 'Upgrades', { tone: 'heading' }),
    text(options.words.upgrades, { tone: 'muted', size: 'small', wrap: true }),
    upgradesPiece<T>(view.upgrades, {
      ...shared,
      ...(options.lit !== undefined ? { lit: options.lit } : {}),
    }),
    text(options.headings?.wares ?? 'Wares', { tone: 'heading' }),
    text(options.words.wares, { tone: 'muted', size: 'small', wrap: true }),
    waresPiece<T>(view.wares, shared),
  );
}

// ---- goals and titles ---------------------------------------------------------------------------

/** A goal (or an unlock) as the pages show it: `GoalRow`, and what it opens in words, if said. */
export type GoalCard = GoalRow & { about?: string };

export interface GoalsOptions<T> {
  /**
   * `rows` one under another, each its picture, name, what it asks and bar; `list` the same over
   * pages, with what it opens and a price to buy it outright; `plain` its name and words on an inset
   * row, Open once open, else its price.
   */
  look?: 'rows' | 'list' | 'plain';
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  lit?: Tone;
  /** What is held to spend, for a goal for sale. */
  balance?: number;
  cost?: CostLook;
  /** For `list` and `plain`: the words once open ("Unlocked", "Open") and their tone, and where it must be earned ("Earn it"). */
  open?: { words: string; tone?: Tone; size?: 'small' };
  earn?: string;
  /** For `list`: the page and row height, and the bar's fill, open and not. */
  paging?: Paging;
  fills?: { open: Fill; not: Fill };
  /** For `rows`: "Met." if not said. */
  met?: string;
}

/** The goals: how far along each is, over every run; for sale outright, where they are. */
export function goalsPiece<T = PagePress>(
  rows: readonly GoalCard[],
  options: GoalsOptions<T> = {},
): Child<T> {
  const presses = pressesOf(options.presses);
  const picture = options.picture ?? plainPicture;
  const lit = options.lit ?? 'lit';
  const opened = options.open ?? { words: 'Open', tone: lit };
  const end = (one: GoalCard): Node<T> =>
    one.open
      ? text(opened.words, {
          tone: opened.tone ?? lit,
          ...(opened.size ? { size: opened.size } : {}),
        })
      : one.price !== undefined
        ? costButton(presses.unlock(one.key), one.price, options.balance ?? 0, options.cost ?? {})
        : text(options.earn ?? 'Earn it', { tone: 'muted' });
  // Each a row of the page itself, spaced as the page is.
  if (options.look === 'plain')
    return rows.map((one) =>
      row<T>(
        { gap: 'm', align: 'center', width: 'grow', surface: 'inset', pad: 'xs' },
        column(
          { gap: 'xs', grow: 1 },
          text(one.name, { tone: one.open ? 'heading' : 'body' }),
          text(one.needs, { tone: 'muted', size: 'small', crop: true, width: 'grow' }),
        ),
        end(one),
      ),
    );
  if (options.look === 'list') {
    const paging = options.paging ?? { page: 0, rowHeight: 64 };
    return list<GoalCard, T>({
      items: rows,
      page: paging.page,
      rowHeight: paging.rowHeight,
      height: 'grow',
      pager: { turn: (to) => presses.turn(to) },
      row: (one) => [
        one.graphic !== undefined && picture(one.graphic, [40, 40], one.hue),
        column(
          { gap: 'xs', grow: 1 },
          row(
            { gap: 's' },
            text(one.name, { tone: one.open ? lit : 'heading' }),
            text(one.about ?? '', { tone: 'muted', crop: true, width: 'grow' }),
          ),
          text(one.needs, { tone: 'muted', crop: true, width: 'grow' }),
          progress(one.done, one.of, {
            width: 'grow',
            ...(options.fills ? { fill: one.open ? options.fills.open : options.fills.not } : {}),
            label: 'count',
          }),
        ),
        end(one),
      ],
    });
  }
  return column<T>(
    { gap: 's', width: 'grow' },
    rows.map((one) =>
      row<T>(
        { gap: 'm', align: 'center', width: 'grow' },
        one.graphic !== undefined && picture(one.graphic, [40, 40], one.hue),
        column(
          { gap: 'xs', grow: 1 },
          row(
            { gap: 's', align: 'center', width: 'grow' },
            text(one.name, { tone: one.open ? lit : 'heading' }),
            text(one.open ? (options.met ?? 'Met.') : one.needs, {
              tone: 'muted',
              size: 'small',
              crop: true,
              width: 'grow',
            }),
          ),
          progress(Math.min(one.done, one.of), one.of, { label: 'count', width: 'grow' }),
        ),
      ),
    ),
  );
}

export interface TitlesOptions<T> {
  /**
   * `rows` every title one under another, what it asks, and Wear or Take off for those earned;
   * `choices` the titles earned as buttons in a grid, the one worn lit, with one for none.
   */
  look?: 'rows' | 'choices';
  presses?: Partial<Presses<T>>;
  /** For `choices`: how many across (3), the gaps, the most shown, and the button for none: its words, first or last, and its tone while another is worn. */
  across?: number;
  gaps?: readonly [Space, Space];
  most?: number;
  none?: { label: string; at: 'first' | 'last'; tone?: Tone };
  /** For `rows`: each title's width (110). */
  width?: number;
}

/** The titles: those earned to wear after the name, and the one worn. */
export function titlesPiece<T = PagePress>(
  titles: readonly TitleStanding[],
  wearing: string | null,
  options: TitlesOptions<T> = {},
): Node<T> {
  const presses = pressesOf(options.presses);
  if (options.look === 'choices') {
    const earned = titles.filter((one) => one.earned);
    const none = options.none ?? { label: 'None', at: 'last' };
    const worn = earned.some((one) => one.key === wearing);
    const noneChoice: Choice<T> = {
      value: presses.wear(null),
      label: none.label,
      chosen: !worn,
      ...(none.tone !== undefined ? { tone: none.tone } : {}),
    };
    const shown = earned.slice(0, options.most ?? earned.length).map((one): Choice<T> => ({
      value: presses.wear(one.key),
      label: one.title,
      chosen: one.key === wearing,
    }));
    return choices<T>(none.at === 'first' ? [noneChoice, ...shown] : [...shown, noneChoice], {
      grid: {
        columns: Array.from({ length: options.across ?? 3 }, () => ({ share: 1 })),
        gaps: options.gaps ?? ['s', 's'],
        width: 'grow',
      },
    });
  }
  return column<T>(
    { gap: 'xs', width: 'grow' },
    titles.map((one) =>
      row<T>(
        { gap: 's', align: 'center', width: 'grow' },
        text(one.title, { tone: one.earned ? 'heading' : 'muted', width: options.width ?? 110 }),
        text(one.earned ? 'Earned.' : one.needs, {
          tone: 'muted',
          size: 'small',
          crop: true,
          width: 'grow',
        }),
        one.earned &&
          (wearing === one.key
            ? button<T>(presses.wear(null), { look: 'small', label: 'Take off' })
            : button<T>(presses.wear(one.key), { look: 'small', label: 'Wear' })),
      ),
    ),
  );
}

/** What the goals page shows: each goal (`achievements.progress`), every title (`titlesOf`) and the one worn (`wornKey`). */
export interface GoalsView {
  goals: readonly GoalCard[];
  titles: readonly TitleStanding[];
  wearing: string | null;
}

export interface GoalsPageOptions<T> {
  presses?: Partial<Presses<T>>;
  picture?: Picture;
  lit?: Tone;
  /** The words under the goals' heading. */
  words: { goals: string };
  headings?: { goals?: string; titles?: string };
  /** What is said of the title worn: "You wear the title X after your name." or "You wear no title." if not said. */
  wearing?(title: string | undefined): string;
}

/** The goals as one page: each goal's bar, then the titles, with the one worn said. */
export function goalsPage<T = PagePress>(view: GoalsView, options: GoalsPageOptions<T>): Node<T> {
  const worn = view.wearing
    ? (view.titles.find((one) => one.key === view.wearing)?.title ?? '')
    : undefined;
  return column<T>(
    { gap: 'm', width: 'grow' },
    text(options.headings?.goals ?? 'Goals', { tone: 'heading' }),
    text(options.words.goals, { tone: 'muted', size: 'small' }),
    goalsPiece<T>(view.goals, {
      ...(options.presses !== undefined ? { presses: options.presses } : {}),
      ...(options.picture !== undefined ? { picture: options.picture } : {}),
      ...(options.lit !== undefined ? { lit: options.lit } : {}),
    }),
    text(options.headings?.titles ?? 'Titles', { tone: 'heading' }),
    text(
      options.wearing
        ? options.wearing(worn)
        : worn !== undefined
          ? `You wear the title ${worn} after your name.`
          : 'You wear no title.',
      { tone: 'muted', size: 'small', wrap: true },
    ),
    titlesPiece<T>(view.titles, view.wearing, {
      ...(options.presses !== undefined ? { presses: options.presses } : {}),
    }),
  );
}

// ---- the Halls and the season -------------------------------------------------------------------

/** One column of a table of standings: its width, its heading, and each row's cell. */
export interface RankColumn<R, T> {
  track: Track;
  /** Its heading: words in the table's heading look, or a box of the game's. */
  head: string | Node<T>;
  cell(one: R, index: number): Node<T>;
}

export interface RankTableOptions<R, T> {
  columns: readonly RankColumn<R, T>[];
  gaps?: readonly [Space, Space];
  /** How the headings are said: muted if not said. */
  head?: TextProps;
  /** Shown where there is nobody: "Nobody yet." muted if not said. */
  empty?: Node<T>;
}

/** A Hall, or a season's standings, as a table: a row of headings, then a row for each. */
export function rankTable<R, T = never>(
  rows: readonly R[],
  options: RankTableOptions<R, T>,
): Node<T> {
  if (rows.length === 0) return options.empty ?? text('Nobody yet.', { tone: 'muted' });
  const head = options.head ?? { tone: 'muted' };
  return grid<T>(
    {
      columns: options.columns.map((one) => one.track),
      gaps: options.gaps ?? ['m', 'xs'],
      width: 'grow',
    },
    options.columns.map((one) => (typeof one.head === 'string' ? text(one.head, head) : one.head)),
    rows.flatMap((one, i) => options.columns.map((col) => col.cell(one, i))),
  );
}

/** A Hall's best, a line each, under a heading: "1. Iolo, Shamino: 147". */
export function hallLines<E>(
  title: string,
  entries: readonly E[],
  line: (entry: E) => string,
  options: { empty?: string } = {},
): Node<never> {
  return column<never>(
    { gap: 'xs', width: 'grow' },
    text(title, { tone: 'heading' }),
    entries.length === 0
      ? text(options.empty ?? 'Nobody yet.', { tone: 'muted', size: 'small' })
      : entries.map((entry) => text(line(entry), { size: 'small', crop: true, width: 'grow' })),
  );
}

/** A Hall's first so many, each with its place from 1. */
export function hallRows<E extends object = HallEntry>(
  g: { hallOf<F extends object>(key: string): F[] },
  key: string,
  top: number,
): (E & { place: number })[] {
  return g
    .hallOf<E>(key)
    .slice(0, top)
    .map((entry, i) => ({ ...entry, place: i + 1 }));
}

/** The season as a gate shows it. */
export interface SeasonStanding {
  /** "December 2026". */
  name: string;
  /** Seconds before it is settled, and the days (at least 1). */
  left: number;
  days: number;
  /** Its first so many by points, each with its place; the viewer's marked. */
  top: readonly {
    place: number;
    name: string;
    points: number;
    runs: number;
    mine: boolean;
    /** The game's bests counted with it ("heat"). */
    bests: Readonly<Record<string, number | string>>;
  }[];
  /** The viewer's own place, where it is below the first so many. */
  mine?: { place: number; points: number; runs: number };
  /** The last season settled: its name and champions. */
  last?: { name: string; champions: readonly { place: number; name: string; points: number }[] };
}

/**
 * The season now as an account sees it, from the game's seasons: its first `top` (only those with
 * points, if `scored`), where they stand if below them, and the last season's champions.
 */
export function seasonStanding(
  seasons: Seasons,
  owner: string,
  options: {
    top: number;
    at: number;
    scored?: boolean;
    /**
     * Where the viewer's own place is found: among those listed (`scored` leaves out those with no
     * points), or among all counted this season, so one who played and scored nothing still sees
     * their place. Among those listed if not said.
     */
    mineAmong?: 'listed' | 'all';
    name(season: ReturnType<Seasons['now']>): string;
  },
): SeasonStanding {
  const season = seasons.now(options.at);
  const all = seasons.ranked(season);
  const list = options.scored ? all.filter((one) => one.points > 0) : all;
  const among = options.mineAmong === 'all' ? all : list;
  const at = among.findIndex((one) => one.owner === owner);
  const left = Math.max(0, seasons.endsAt(options.at) - options.at);
  const last = seasons.settled().at(-1);
  return {
    name: options.name(season),
    left,
    days: Math.max(1, Math.ceil(left / 86400)),
    top: list.slice(0, options.top).map((one, i) => {
      const { serial: _s, name, points, runs, owner: who, ...bests } = one;
      return { place: i + 1, name, points, runs, mine: who === owner, bests };
    }),
    ...(at >= options.top
      ? { mine: { place: at + 1, points: among[at]!.points, runs: among[at]!.runs } }
      : {}),
    ...(last
      ? {
          last: {
            name: last.name,
            champions: last.top.map((one) => ({
              place: one.place,
              name: one.name,
              points: one.points,
            })),
          },
        }
      : {}),
  };
}

/** The season's name and how long is left, across a row. */
export function seasonHead(
  view: Pick<SeasonStanding, 'name' | 'days' | 'left'>,
  options: {
    gap?: Space;
    left?(view: Pick<SeasonStanding, 'days' | 'left'>): string;
    crop?: boolean;
  } = {},
): Node<never> {
  return row<never>(
    { gap: options.gap ?? 'm', align: 'center', width: 'grow' },
    text(
      `The season of ${view.name}`,
      options.crop ? { tone: 'heading', grow: 1, crop: true } : { tone: 'heading', width: 'grow' },
    ),
    text(options.left ? options.left(view) : `${plural(view.days, 'day')} left`, {
      tone: 'muted',
      size: 'small',
    }),
  );
}

/**
 * The season in a few lines of words: its first few, where the viewer stands below them, the days
 * left and the last season's champions.
 */
export function seasonWords(
  view: SeasonStanding,
  options: { empty?: string; number?(n: number): string } = {},
): Node<never> {
  const number = options.number ?? ((n: number) => String(n));
  return text(
    [
      view.top.length === 0
        ? (options.empty ?? 'Nobody has earned anything yet.')
        : `${view.top.map((one) => `${one.place}. ${one.name} ${number(one.points)}`).join(', ')}.`,
      view.mine && `You are ${ordinal(view.mine.place)}, with ${number(view.mine.points)}.`,
      `${plural(view.days, 'day')} left.`,
      view.last &&
        `Champions of ${view.last.name}: ${view.last.champions.map((one) => one.name).join(', ')}.`,
    ]
      .filter(Boolean)
      .join(' '),
    { size: 'small', wrap: true },
  );
}

/** The last season's champions, in a line: "Champions of November 2026: Iolo, Dupre." Nothing if none. */
export function championsLine(view: SeasonStanding): Node<never> | false {
  return (
    view.last !== undefined &&
    text(
      `Champions of ${view.last.name}: ${view.last.champions.map((one) => one.name).join(', ')}.`,
      { tone: 'muted', size: 'small', wrap: true },
    )
  );
}

/** Where the viewer stands, below those shown: "You are number 12, with 58." Nothing if among them. */
export function standingLine(
  view: Pick<SeasonStanding, 'mine'>,
  options: { tone?: Tone; number?(n: number): string } = {},
): Node<never> | false {
  const number = options.number ?? ((n: number) => n.toLocaleString('en-US'));
  return (
    view.mine !== undefined &&
    text(`You are ${ordinal(view.mine.place)}, with ${number(view.mine.points)}.`, {
      tone: options.tone ?? 'lit',
      size: 'small',
    })
  );
}

// ---- the gate's frame ---------------------------------------------------------------------------

/** A page of a gate: what its button stands for, its words, and whether it is the one shown. */
export type GatePage<T> = Choice<T>;

export interface GateFrameOptions<T> {
  title: string;
  width: number;
  height?: number;
  gap?: Space;
  kind?: number;
  theme?: ThemeRef;
  /** On the band across the top (the balance, the name). */
  header?: Child<T>;
  /** Across the foot, on the frame. */
  footer?: Child<T>;
  /**
   * The pages: down a `rail` at the left, so wide (each a choice, the one shown lit); or at the
   * `foot` of what is shown, after a divider (none on the first page), a button for each other
   * page after what `lead` gives (the balance).
   */
  pages:
    | { at: 'rail'; width: number; items: readonly GatePage<T>[] }
    | { at: 'foot'; items: readonly GatePage<T>[]; lead?: Child<T> };
}

/** A game's gate window: its pages down a rail or across the foot, and the page shown. */
export function gateFrame<T>(options: GateFrameOptions<T>, ...content: Child<T>[]): Laid<T> {
  const pages = options.pages;
  const props = {
    title: options.title,
    width: options.width,
    ...(options.height !== undefined ? { height: options.height } : {}),
    gap: options.gap ?? 'm',
    ...(options.kind !== undefined ? { kind: options.kind } : {}),
    ...(options.theme !== undefined ? { theme: options.theme } : {}),
    ...(options.header !== undefined ? { header: options.header } : {}),
    ...(pages.at === 'rail'
      ? { rail: choices<T>(pages.items, { column: { gap: 's', width: pages.width } }) }
      : {}),
    ...(options.footer !== undefined ? { footer: options.footer } : {}),
  };
  if (pages.at === 'rail') return window<T>(props, ...content);
  const first = pages.items[0]?.chosen === true;
  return window<T>(
    props,
    ...content,
    !first && divider(),
    row<T>(
      { gap: 's', align: 'center', width: 'grow' },
      pages.lead,
      pages.items
        .filter((one) => !one.chosen)
        .map((one) => button<T>(one.value, { look: 'small', label: one.label })),
    ),
  );
}

/** What the line's buttons stand for: into it, and out of it. */
export type LinePress = 'line' | 'leave line';

/**
 * The line on a gate (`g.lineView`): one waiting sees their place and Leave the line; one who may
 * wait, Wait in line. Nothing where there is no line to show.
 */
export function linePiece<T = LinePress>(
  line: { place?: number } | undefined,
  options: {
    /** Their place in words: "first" (`ordinal`) if not said. */
    place?(n: number): string;
  } = {},
): Node<T> | undefined {
  if (!line) return undefined;
  const place = options.place ?? ordinal;
  return row<T>(
    { gap: 's', align: 'center', width: 'grow' },
    text(
      line.place !== undefined
        ? `You are ${place(line.place)} in line, and will be told when a field is free.`
        : 'You may wait in line, and be told when a field is free.',
      { tone: 'muted', size: 'small', wrap: true, width: 'grow' },
    ),
    line.place !== undefined
      ? button<T>('leave line' as T, { look: 'small', label: 'Leave the line' })
      : button<T>('line' as T, { look: 'small', label: 'Wait in line' }),
  );
}

// ---- the run's window ---------------------------------------------------------------------------

export interface HudFrameOptions<T> {
  width: number;
  gap?: Space;
  kind?: number;
  theme?: ThemeRef;
  /** Where it opens: [20, 60] if not said. */
  at?: readonly [number, number];
  /** Big, across the band's left: the clock, the wave, the game's name. */
  title: string;
  /** Across the band's right: the level, the gold, what was found. */
  right?: Child<T>;
  /** Across the foot's left (the field, the keep); the button to give up at its right. */
  foot?: Child<T>;
  /** What the button to give up stands for; false for none. */
  giveUp: T | false;
  /** The stage the run is in (`phases.hud`): its line and bar, first. */
  phase?: PhaseHud;
}

/**
 * The run's own window, open while it runs and not to be closed: big words and the game's own
 * across the band, the stage's bar first, the game's rows, and Give up across the foot.
 */
export function hudFrame<T>(options: HudFrameOptions<T>, ...rows: Child<T>[]): Laid<T> {
  const giveUp =
    options.giveUp !== false &&
    button<T>(options.giveUp, { look: 'small', label: 'Give up', labelTone: 'muted' });
  return window<T>(
    {
      width: options.width,
      gap: options.gap ?? 's',
      ...(options.kind !== undefined ? { kind: options.kind } : {}),
      ...(options.theme !== undefined ? { theme: options.theme } : {}),
      at: options.at ?? [20, 60],
      closable: false,
      header: row<T>(
        { justify: 'between', width: 'grow', align: 'center' },
        text(options.title, { tone: 'heading', size: 'big' }),
        options.right,
      ),
      footer:
        options.foot === undefined
          ? row<T>({ width: 'grow' }, spacer({ width: 'grow' }), giveUp)
          : row<T>({ justify: 'between', width: 'grow', align: 'center' }, options.foot, giveUp),
    },
    phaseBar(options.phase),
    ...rows,
  );
}

// ---- the reckoning ------------------------------------------------------------------------------

export interface ResultFrameOptions<T> {
  title?: string;
  width: number;
  gap?: Space;
  kind?: number;
  theme?: ThemeRef;
  /** How it ended, big: in the window (`body`, the default) or on the band across its top (`header`). */
  headline: string;
  headlineTone?: Tone;
  /** Wrapped to the window's width, where it may be long. */
  wrap?: boolean;
  at?: 'body' | 'header';
  /** Under the headline, on the band (`header` only): a word more. */
  more?: Child<T>;
  /** What the button to close stands for, and its words (the look's own if not said). */
  done: T;
  doneLabel?: string;
  /**
   * Where Done goes: at the end of a row of its own at the foot (`end`), after room that grows
   * (`spacer`, the default), or across the frame's foot after `earned` words (`footer`).
   */
  doneAt?: 'spacer' | 'end' | 'footer';
  /** For `footer`: words at the foot's left (what was earned). */
  earned?: Child<T>;
}

/** The reckoning after a run: how it ended, the game's figures, and Done. */
export function resultFrame<T>(options: ResultFrameOptions<T>, ...rows: Child<T>[]): Laid<T> {
  const headline = text(options.headline, {
    ...(options.wrap ? { wrap: true, width: 'grow' as const } : {}),
    tone: options.headlineTone ?? 'heading',
    size: 'big',
  });
  const done = button<T>(options.done, {
    look: 'okay',
    ...(options.doneLabel !== undefined ? { label: options.doneLabel } : {}),
  });
  const header = options.at === 'header';
  const doneAt = options.doneAt ?? 'spacer';
  return window<T>(
    {
      ...(options.title !== undefined ? { title: options.title } : {}),
      width: options.width,
      gap: options.gap ?? 'm',
      ...(options.kind !== undefined ? { kind: options.kind } : {}),
      ...(options.theme !== undefined ? { theme: options.theme } : {}),
      ...(header
        ? { header: column<T>({ gap: 'xs', width: 'grow' }, headline, options.more) }
        : {}),
      ...(doneAt === 'footer'
        ? {
            footer: row<T>(
              { gap: 'm', width: 'grow', align: 'center' },
              options.earned ?? spacer({ width: 'grow' }),
              done,
            ),
          }
        : {}),
    },
    !header && headline,
    ...rows,
    doneAt === 'end' && row<T>({ justify: 'end', width: 'grow' }, done),
    doneAt === 'spacer' && row<T>({ width: 'grow' }, spacer({ width: 'grow' }), done),
  );
}

/** One figure of a run: its words and its value, each as said. */
export interface Figure {
  label: string;
  value: string;
  labelProps?: TextProps;
  valueProps?: TextProps;
}

/**
 * A run's figures in a table: each its words and its value, one pair to a line (or two, `pairs`),
 * the words as `label` says (plain if not said).
 */
export function figuresTable(
  figures: readonly (Figure | false | undefined)[],
  options: { pairs?: 1 | 2; label?: TextProps; gaps?: readonly [Space, Space] } = {},
): Node<never> {
  const columns: Track[] =
    options.pairs === 2 ? [{ share: 1 }, 'fit', { share: 1 }, 'fit'] : [{ share: 1 }, 'fit'];
  return grid<never>(
    { columns, gaps: options.gaps ?? ['m', 'xs'], width: 'grow' },
    figures.flatMap((one) =>
      one
        ? [
            text(one.label, one.labelProps ?? options.label ?? {}),
            text(one.value, one.valueProps ?? {}),
          ]
        : [],
    ),
  );
}

/** The goals a run met and the titles it earned, a line each: "Goal met: Keeper of the Shrine." */
export function goalsMet(
  goals: readonly string[],
  titles: readonly string[],
  options: { tone?: Tone } = {},
): Node<never>[] {
  const tone = options.tone ?? 'lit';
  return [
    ...goals.map((name) => text(`Goal met: ${name}.`, { tone, wrap: true })),
    ...titles.map((title) => text(`Title earned: ${title}.`, { tone, wrap: true })),
  ];
}

/** A reward a run earned, as the reckoning shows it. */
export interface EarnedReward {
  name: string;
  graphic: number;
  hue?: number;
  /** The words beside it: "Earned: X. It is in your pack." if not said. */
  words?: string;
}

/**
 * The rewards a run earned: `line` each its picture and a line of words; `card` on an inset row,
 * its name and a word under it.
 */
export function rewardsEarned(
  rows: readonly EarnedReward[],
  options: { look?: 'line' | 'card'; picture?: Picture; box?: Box } = {},
): Node<never>[] {
  const picture = options.picture ?? plainPicture;
  const box = options.box ?? [40, 40];
  return rows.map((one) =>
    options.look === 'card'
      ? row<never>(
          { gap: 'm', align: 'center', width: 'grow', surface: 'inset', pad: 's' },
          picture(one.graphic, box, one.hue),
          column(
            { gap: 'xs', grow: 1 },
            text(one.name, { tone: 'heading', crop: true, width: 'grow' }),
            text(one.words ?? 'Yours, in your pack.', { tone: 'muted', size: 'small', wrap: true }),
          ),
        )
      : row<never>(
          { gap: 'm', align: 'center' },
          picture(one.graphic, box, one.hue),
          text(one.words ?? `Earned: ${one.name}. It is in your pack.`, {
            wrap: true,
            width: 'grow',
          }),
        ),
  );
}

// ---- answering the pages' buttons ---------------------------------------------------------------

/** What a press on a page came to: words to tell them, or a page of a list to turn to. */
export interface PageAnswer {
  said?: string;
  turn?: number;
}

export interface PageAnswersSpec<T> {
  progression?: Progression;
  achievements?: Achievements<object>;
  presses?: Partial<Presses<T>>;
  /** The game's own doing of any of them, in place of the library's: what is said. */
  on?: {
    buy?(who: Being, key: string): string | undefined;
    ware?(who: Being, key: string): string | undefined;
    unlock?(who: Being, key: string): string | undefined;
    take?(who: Being, key: string): string | undefined;
    wear?(who: Being, key: string | null): string | undefined;
    refund?(who: Being): string | undefined;
  };
  /** The game's own words for what the library does. */
  words?: {
    /** An upgrade or ware bought: "Bought: Long Arms." if not said. */
    bought?(name: string, key: string): string;
    /** An unlock or goal bought: "Unlocked: X." if not said. */
    unlocked?(name: string, key: string): string;
    /** Every upgrade given back: "Every upgrade is given back: 120 are yours again." if not said. */
    refunded?(amount: number): string;
    /** Nothing to give back: "You have no upgrades to give back." if not said. */
    noRefund?: string;
    /** A title worn (nothing said if not said). */
    worn?(title: string | null): string | undefined;
  };
}

export interface PageAnswers<T> {
  /**
   * A press on one of the pages answered through the blocks: what came of it; nothing where the
   * press is none of the pages' (the game's own).
   */
  answer(who: Being, pressed: T): PageAnswer | undefined;
}

/** What `pageAnswers` asks of the game: any game made with `game()` has it. */
export interface PagesGame {
  ownerOf(who: Being): string;
  takeAgain(who: Being, key: string): string;
  readonly spec: { readonly rewards?: { readonly all: readonly { key: string }[] } };
}

/** Answers the buttons the pages draw: buy, buy outright, take, wear, refund and turn a page. */
export function pageAnswers<T = PagePress>(
  g: PagesGame,
  spec: PageAnswersSpec<T> = {},
): PageAnswers<T> {
  const presses = pressesOf(spec.presses);
  const shop = spec.progression;
  const deeds = spec.achievements;
  const on = spec.on ?? {};
  const words = spec.words ?? {};
  const bought = words.bought ?? ((name: string) => `Bought: ${name}.`);
  const unlocked = words.unlocked ?? ((name: string) => `Unlocked: ${name}.`);
  const find = <K>(keys: readonly K[], make: (key: K) => T, pressed: T): K | undefined =>
    keys.find((key) => sameValue(make(key), pressed));
  return {
    answer(who, pressed) {
      const owner = g.ownerOf(who);
      if (sameValue(presses.refund, pressed)) {
        if (on.refund) return { said: on.refund(who) ?? '' };
        if (!shop) return undefined;
        const back = shop.refund(who);
        if (typeof back === 'string') return { said: back };
        return {
          said:
            back <= 0
              ? (words.noRefund ?? 'You have no upgrades to give back.')
              : words.refunded
                ? words.refunded(back)
                : `Every upgrade is given back: ${back} are yours again.`,
        };
      }
      const rows = shop?.rows(owner);
      const upgrade = rows && find(rows.upgrades, (one) => presses.buy(one.key), pressed);
      if (upgrade) {
        const why = on.buy ? on.buy(who, upgrade.key) : shop!.buy(who, upgrade.key);
        return { said: on.buy ? (why ?? '') : (why ?? bought(upgrade.name, upgrade.key)) };
      }
      const ware = rows && find(rows.wares, (one) => presses.ware(one.key), pressed);
      if (ware) {
        const why = on.ware ? on.ware(who, ware.key) : shop!.buy(who, ware.key);
        return { said: on.ware ? (why ?? '') : (why ?? bought(ware.name, ware.key)) };
      }
      const unlocks = [
        ...(rows?.unlocks ?? []).map((one) => ({ ...one, set: 'shop' as const })),
        ...(deeds?.progress(owner) ?? []).map((one) => ({ ...one, set: 'goals' as const })),
      ];
      const unlock = find(unlocks, (one) => presses.unlock(one.key), pressed);
      if (unlock) {
        if (on.unlock) return { said: on.unlock(who, unlock.key) ?? '' };
        const why =
          unlock.set === 'shop' ? shop!.unlock(who, unlock.key) : deeds!.buy(who, unlock.key);
        return { said: why ?? unlocked(unlock.name, unlock.key) };
      }
      const takes = [
        ...(rows?.rewards ?? []).map((one) => ({ key: one.key, set: 'shop' as const })),
        ...(g.spec.rewards?.all ?? []).map((one) => ({ key: one.key, set: 'game' as const })),
      ];
      const take = find(takes, (one) => presses.take(one.key), pressed);
      if (take) {
        if (on.take) return { said: on.take(who, take.key) ?? '' };
        return {
          said:
            take.set === 'shop'
              ? (shop!.takeReward(who, take.key) ?? '')
              : g.takeAgain(who, take.key),
        };
      }
      const titles: (string | null)[] = [
        null,
        ...(deeds?.titlesOf(owner, who) ?? []).map((one) => one.key),
      ];
      const title = titles.find((key) => sameValue(presses.wear(key), pressed));
      if (title !== undefined) {
        if (on.wear) return { said: on.wear(who, title) ?? '' };
        if (!deeds) return undefined;
        const why = deeds.wear(who, title);
        return { said: why ?? (words.worn ? (words.worn(title) ?? '') : '') };
      }
      // A page turned: the game keeps which, and draws it.
      if (typeof pressed === 'object' && pressed !== null) {
        const page = Object.values(pressed as Record<string, unknown>)[0];
        if (
          typeof page === 'number' &&
          Number.isInteger(page) &&
          page >= 0 &&
          sameValue(presses.turn(page), pressed)
        )
          return { turn: page };
      }
      return undefined;
    },
  };
}

// ---- the panel's previews -----------------------------------------------------------------------

const SAMPLE_UPGRADES: UpgradeRow[] = [
  {
    key: 'haste',
    name: 'Fleet Foot',
    about: 'Walk a little quicker on the field.',
    graphic: 0x170b,
    rank: 1,
    most: 3,
    cost: 240,
  },
  {
    key: 'reach',
    name: 'Long Arms',
    about: 'Take up what lies a step further away.',
    graphic: 0x13c6,
    rank: 0,
    most: 1,
    cost: 600,
  },
  {
    key: 'fortune',
    name: 'Fortune',
    about: 'A little more of everything a run brings.',
    graphic: 0x0eed,
    hue: 0x0501,
    rank: 2,
    most: 2,
    cost: null,
  },
];
const SAMPLE_WARES: WareRow[] = [
  {
    key: 'cloak',
    name: 'A Wanderer’s Cloak',
    describe: 'Worn for its looks.',
    graphic: 0x1515,
    hue: 0x0482,
    price: 300,
    count: 1,
  },
  {
    key: 'lantern',
    name: 'A Brass Lantern',
    describe: 'Carried for its light.',
    graphic: 0x0a25,
    price: 120,
    count: 0,
  },
];
const SAMPLE_GOALS: GoalCard[] = [
  {
    key: 'runs',
    name: 'Old Hand',
    needs: 'Run 25 times.',
    graphic: 0x0e75,
    done: 12,
    of: 25,
    open: false,
  },
  {
    key: 'best',
    name: 'Keen Eye',
    needs: 'Score 60 in one run.',
    graphic: 0x0f26,
    hue: 0x0489,
    done: 60,
    of: 60,
    open: true,
  },
  {
    key: 'all',
    name: 'Every Field',
    needs: 'See the end of every field.',
    done: 2,
    of: 5,
    open: false,
    price: 400,
  },
];
const SAMPLE_TITLES: TitleStanding[] = [
  { key: 'hand', title: 'the Old Hand', needs: 'Run 25 times.', earned: true },
  { key: 'eye', title: 'the Keen-Eyed', needs: 'Score 60 in one run.', earned: true },
  { key: 'all', title: 'the Wayfarer', needs: 'See the end of every field.', earned: false },
];
const SAMPLE_REWARDS: RewardCard[] = [
  {
    key: 'pouch',
    name: "The Prospector's Pouch",
    needs: 'Score 50 in one run.',
    graphic: 0x0e76,
    hue: 0x0489,
    done: 50,
    of: 50,
    earned: true,
    taken: true,
    title: 'the Prospector',
  },
  {
    key: 'cutter',
    name: "The Gemcutter's Tools",
    needs: 'Score 90 in one run.',
    graphic: 0x1eb8,
    hue: 0x0482,
    done: 63,
    of: 90,
    earned: false,
    title: 'the Gemcutter',
  },
  {
    key: 'crown',
    name: 'A Crown of Glass',
    needs: 'Win ten versus runs.',
    graphic: 0x1bd7,
    done: 10,
    of: 10,
    earned: true,
    again: true,
    title: 'the Crowned',
  },
];
const SAMPLE_SEASON: SeasonStanding = {
  name: 'December 2026',
  left: 12 * 86400 + 3600,
  days: 13,
  top: [
    { place: 1, name: 'Dupre', points: 412, runs: 14, mine: false, bests: {} },
    { place: 2, name: 'Iolo', points: 380, runs: 11, mine: true, bests: {} },
    { place: 3, name: 'Katrina', points: 216, runs: 9, mine: false, bests: {} },
  ],
  last: {
    name: 'November 2026',
    champions: [
      { place: 1, name: 'Shamino', points: 520 },
      { place: 2, name: 'Iolo', points: 470 },
      { place: 3, name: 'Dupre', points: 300 },
    ],
  },
};
const SAMPLE_HALL = [
  { place: 1, names: ['Iolo', 'Shamino'], score: 147, seconds: 312 },
  { place: 2, names: ['Dupre'], score: 71, seconds: 288 },
  { place: 3, names: ['Katrina', 'Gwenno', 'Mariah'], score: 63, seconds: 401 },
];
const SAMPLE_PAGES = (shown: number): GatePage<PagePress>[] =>
  ['The shop', 'Goals', 'The Hall'].map((label, i) => ({
    value: { page: 100 + i },
    label,
    chosen: i === shown,
  }));
const sampleGate = (shown: number, ...content: Child<PagePress>[]) =>
  gateFrame<PagePress>(
    {
      title: 'A game',
      width: 560,
      gap: 'm',
      pages: {
        at: 'foot',
        items: SAMPLE_PAGES(shown),
        lead: text('Dust: 640', { tone: 'lit', width: 'grow' }),
      },
    },
    ...content,
  );
const sampleRail = (shown: number, ...content: Child<PagePress>[]) =>
  gateFrame<PagePress>(
    {
      title: 'A game',
      width: 640,
      height: 520,
      // In layers, on inset cards: as a game's own window is, in its own dark theme.
      theme: 'dark',
      header: row(
        { gap: 's', align: 'center', width: 'grow' },
        text('Dust', { tone: 'muted' }),
        text('640', { tone: 'lit', size: 'big' }),
      ),
      pages: { at: 'rail', width: 130, items: SAMPLE_PAGES(shown) },
    },
    ...content,
  );

previews(
  'games pages',
  {
    'the shop, one page': () =>
      sampleGate(
        0,
        shopPage(
          { balance: 640, upgrades: SAMPLE_UPGRADES, wares: SAMPLE_WARES },
          {
            words: {
              intro: 'Every run brings dust. Spend it here.',
              upgrades: 'Bought a rank at a time, and kept for every run after.',
              wares: 'Worn or carried for their looks alone.',
            },
            cost: { label: (cost) => `${cost} dust`, look: 'small' },
          },
        ),
      ),
    'the shop, upgrades over pages, a refund': () =>
      sampleRail(
        0,
        upgradesPiece(SAMPLE_UPGRADES, {
          look: 'list',
          balance: 640,
          picture: platePicture('inset', 10),
          paging: { page: 0, rowHeight: 52 },
        }),
        refundPiece(840),
      ),
    'the shop, a table and wares as cards': () =>
      sampleRail(
        0,
        upgradesPiece(SAMPLE_UPGRADES, {
          look: 'table',
          balance: 300,
          cost: {
            look: 'small',
            label: (cost) => `Buy, ${cost}`,
            tones: null,
            short: (cost) => text(`${cost} dust`, { tone: 'muted', size: 'small' }),
          },
        }),
        divider(),
        waresPiece(SAMPLE_WARES, { look: 'cards', balance: 200 }),
      ),
    'goals and titles, one page': () =>
      sampleGate(
        1,
        goalsPage(
          { goals: SAMPLE_GOALS, titles: SAMPLE_TITLES, wearing: 'eye' },
          { words: { goals: 'Met over every run, not in one.' } },
        ),
      ),
    'goals over pages, titles to choose': () =>
      sampleRail(
        1,
        goalsPiece(
          SAMPLE_GOALS.map((one) => ({ ...one, about: 'Opens a field.' })),
          {
            look: 'list',
            balance: 640,
            open: { words: 'Unlocked', tone: 'good' },
            paging: { page: 0, rowHeight: 64 },
          },
        ),
        titlesPiece(SAMPLE_TITLES, null, {
          look: 'choices',
          none: { label: 'No title', at: 'first' },
        }),
      ),
    'rewards, side by side': () => sampleGate(0, rewardsPiece(SAMPLE_REWARDS.slice(0, 2))),
    'rewards as cards': () => sampleRail(0, rewardsPiece(SAMPLE_REWARDS, { look: 'cards' })),
    'rewards over pages': () =>
      sampleRail(
        0,
        rewardsPiece([...SAMPLE_REWARDS, ...SAMPLE_REWARDS, ...SAMPLE_REWARDS], {
          look: 'progress',
          page: 1,
          box: [44, 44],
        }),
      ),
    'a Hall and the season': () =>
      sampleRail(
        2,
        choices<PagePress>(
          ['This week', 'Every week'].map((label, i) => ({
            value: { page: 200 + i },
            label,
            chosen: i === 0,
          })),
          { row: { gap: 'm' } },
        ),
        rankTable(SAMPLE_HALL, {
          columns: [
            {
              track: 28,
              head: '',
              cell: (one) => text(`${one.place}.`, { tone: one.place <= 3 ? 'lit' : 'muted' }),
            },
            {
              track: { share: 1 },
              head: 'Party',
              cell: (one) => text(one.names.join(', '), { crop: true, width: 'grow' }),
            },
            { track: 'fit', head: 'Score', cell: (one) => text(String(one.score)) },
            {
              track: 'fit',
              head: 'Time',
              cell: (one) => text(clock(one.seconds), { tone: 'muted' }),
            },
          ],
        }),
        seasonHead(SAMPLE_SEASON),
        rankTable(SAMPLE_SEASON.top, {
          columns: [
            {
              track: 28,
              head: '',
              cell: (one) => text(`${one.place}`, { tone: 'lit', size: 'small' }),
            },
            {
              track: { share: 1 },
              head: 'Name',
              cell: (one) =>
                text(one.mine ? `${one.name} (you)` : one.name, { crop: true, size: 'small' }),
            },
            {
              track: 70,
              head: 'Points',
              cell: (one) => text(one.points.toLocaleString('en-US'), { size: 'small' }),
            },
          ],
          head: { tone: 'heading', size: 'small' },
        }),
        standingLine({ ...SAMPLE_SEASON, mine: { place: 14, points: 58, runs: 3 } }),
        championsLine(SAMPLE_SEASON),
      ),
    'the Hall and season in lines': () =>
      sampleGate(
        2,
        row(
          { gap: 'l', width: 'grow', align: 'start' },
          hallLines(
            'The Hall',
            SAMPLE_HALL,
            (one) => `${one.place}. ${one.names.join(', ')}: ${one.score}`,
          ),
          hallLines('This week', [], () => ''),
        ),
        text(`The season of ${SAMPLE_SEASON.name}`, { tone: 'heading' }),
        seasonWords(SAMPLE_SEASON),
      ),
  },
  {
    description:
      "The games library's pages, as a game lays them into its own windows: the shop, goals and titles, rewards, the Halls and the season.",
    file: OWNER,
  },
);
previews(
  'games pages run',
  {
    'the run, with its stage': () =>
      hudFrame<'give up'>(
        {
          // In layers, as a game's own run window is, in its own dark theme.
          theme: 'dark',
          width: 260,
          title: 'A game',
          right: text('23 found', { tone: 'lit' }),
          giveUp: 'give up',
          phase: { line: 'Find all you can: 1:27', bar: { value: 87, max: 120 } },
        },
        text('Walk over a gem to pick it up.', { tone: 'muted', size: 'small', wrap: true }),
      ),
    'the run, its field at the foot': () =>
      hudFrame<'give up'>(
        {
          // In layers, as a game's own run window is, in its own dark theme.
          theme: 'dark',
          width: 300,
          title: 'Wave 4 of 12',
          right: text('640 gold', { tone: 'lit' }),
          foot: text('The Crossroads', { tone: 'muted', size: 'small', crop: true, width: 'grow' }),
          giveUp: 'give up',
        },
        progress(14, 20, { label: '14 lives left', width: 'grow' }),
        text('The next wave comes in 0:12', { tone: 'heading' }),
      ),
    'the reckoning': () =>
      resultFrame<'okay'>(
        { title: 'A game', width: 320, headline: 'Time is up.', done: 'okay' },
        text('You found gems worth 38.', { wrap: true }),
        goalsMet(['Keeper of the Shrine'], ['the Shrinekeeper']),
        rewardsEarned([{ name: "The Prospector's Pouch", graphic: 0x0e76, hue: 0x0489 }]),
      ),
    'the reckoning, its figures': () =>
      resultFrame<'okay'>(
        {
          title: 'The reckoning',
          width: 380,
          gap: 's',
          theme: 'dark',
          headline: 'The keep is held!',
          at: 'header',
          more: text('The Crossroads: a siege', { tone: 'muted', size: 'small' }),
          done: 'okay',
          doneLabel: 'Okay',
          doneAt: 'end',
        },
        figuresTable([
          { label: 'Waves held', value: '12', valueProps: { tone: 'lit' } },
          { label: 'Lives left', value: '14' },
          { label: 'Of the horde slain', value: (1204).toLocaleString('en-US') },
          { label: 'Time', value: '18:02', valueProps: { tone: 'muted' } },
        ]),
        rewardsEarned(
          [
            {
              name: 'A Banner of the Keep',
              graphic: 0x1bd7,
              words: 'Yours, in your pack, with the title the Steadfast.',
            },
          ],
          { look: 'card' },
        ),
      ),
    'the reckoning, done at the foot': () =>
      resultFrame<'okay'>(
        {
          title: 'The reckoning: the Meadow',
          width: 520,
          theme: 'dark',
          headline: 'Dawn breaks over the field. You have survived!',
          headlineTone: 'lit',
          wrap: true,
          at: 'header',
          done: 'okay',
          doneLabel: 'Done',
          doneAt: 'footer',
          earned: text('Earned: the Survivor’s Sash. Take it at the gate.', {
            wrap: true,
            tone: 'lit',
            width: 'grow',
          }),
        },
        figuresTable(
          [
            { label: 'Survived', value: '20:00' },
            { label: 'Level', value: '31' },
            { label: 'Slain by you', value: '2,140' },
            { label: 'Slain by all', value: '5,602' },
          ],
          { pairs: 2, label: { tone: 'muted' } },
        ),
      ),
  },
  {
    description:
      "The games library's run window (the stage's bar, Give up) and reckoning (its figures, goals met, rewards earned), as a game lays its own into them.",
    file: OWNER,
  },
);
