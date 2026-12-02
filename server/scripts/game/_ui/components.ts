import type { Being, CanvasPart, Thing } from '@uojs/server/scripting';
import {
  CLASSIC,
  button,
  column,
  entry,
  escapeMarkup,
  html,
  image,
  item,
  layer,
  layOut,
  place,
  radio,
  raw,
  row,
  spacer,
  text,
  tiled,
  turn,
  window,
  type Laid,
  type Node,
  type PlaceAt,
  type Surface,
  type Words,
} from './layout.ts';
import { confirmDialog, numberDialog } from './dialogs.ts';
import { live, type LiveWindow } from './live.ts';
import type { Answer, Art, Sheet, SheetOptions } from './sheet.ts';
import type { ThemeRef } from './theme.ts';

/**
 * The windows that recur, for scripts: pages of a list, a table, a
 * confirmation, a list of choices, the Set Access window, a number picker
 * and tabs. Each is laid out on the layout engine (layout.ts) and sent part
 * for part as the window it was written as by hand before; the window goldens
 * (server/test/goldens/windows) hold them to it.
 *
 * These are the classic looks: each the game's window (or UOJS's first) as
 * it was, in the standard theme whatever the shard's (`CLASSIC`), with the
 * art it was written with. A confirmation and a number picker given a
 * `theme` are drawn in it instead (dialogs.ts).
 */

// ---- pages of a list ----------------------------------------------------------------------

/** One place on a page: what is there (nothing past the list's end), its index in the list, and its place on the page. */
export interface Slot<I> {
  item: I | undefined;
  index: number;
  slot: number;
}

/** A page of a list. */
export interface Paged<I> {
  /** From 0. */
  page: number;
  pages: number;
  /** The index of the page's first. */
  first: number;
  /** Every place on the page, as many as a page holds, filled or not. */
  slots: Slot<I>[];
  /** The places that are filled. */
  rows: (Slot<I> & { item: I })[];
  hasPrevious: boolean;
  hasNext: boolean;
}

/**
 * A page of a list, so many to a page: the page asked for, kept within the
 * pages there are (at least one). `capacity` counts the pages by the most
 * the list may hold, where every page is offered whether or not it is filled
 * (a book's).
 */
export function paged<I>(
  list: readonly I[],
  perPage: number,
  page: number,
  options: { capacity?: number } = {},
): Paged<I> {
  const size = Math.max(1, Math.trunc(perPage));
  const pages = Math.max(1, Math.ceil((options.capacity ?? list.length) / size));
  const at = Math.min(pages - 1, Math.max(0, Math.trunc(page)));
  const first = at * size;
  const slots: Slot<I>[] = [];
  for (let slot = 0; slot < size; slot++)
    slots.push({ item: list[first + slot], index: first + slot, slot });
  return {
    page: at,
    pages,
    first,
    slots,
    rows: slots.filter((one): one is Slot<I> & { item: I } => first + one.slot < list.length),
    hasPrevious: at > 0,
    hasNext: at < pages - 1,
  };
}

/**
 * Where each place of a page goes, from the first's: `down` to a column and
 * then the next column `dx` across (a book's two columns), or `across` to a
 * row and then the next row `dy` down; one column if neither is said.
 */
export function pageGrid(options: {
  x?: number;
  y?: number;
  dx?: number;
  dy?: number;
  down?: number;
  across?: number;
}): (slot: number) => [x: number, y: number] {
  const { x = 0, y = 0, dx = 0, dy = 0, down, across } = options;
  return (slot) => {
    if (across !== undefined) return [x + (slot % across) * dx, y + Math.floor(slot / across) * dy];
    const per = down ?? Number.POSITIVE_INFINITY;
    return [x + Math.floor(slot / per) * dx, y + (slot % per) * dy];
  };
}

/** A page-turning button: where, its pictures, and the words beside it, placed where they go. */
export interface PageButton {
  x: number;
  y: number;
  art?: Art;
  label?: CanvasPart;
}

/**
 * The buttons that turn a list's pages by showing the window again: a
 * previous where there is a page before, a next where there is one after,
 * each standing for the page it goes to (`turnTo`). The previous first,
 * unless `nextFirst`.
 */
export function pageButtons<T>(
  sheet: Sheet<T>,
  view: Pick<Paged<unknown>, 'page' | 'hasPrevious' | 'hasNext'>,
  buttons: { previous?: PageButton; next?: PageButton; nextFirst?: boolean },
  turnTo: (page: number) => T,
): Sheet<T> {
  const put = (button: PageButton | undefined, page: number): void => {
    if (!button) return;
    sheet.button(button.x, button.y, turnTo(page), button.art);
    if (button.label) sheet.add(button.label);
  };
  const previous = (): void => {
    if (view.hasPrevious) put(buttons.previous, view.page - 1);
  };
  const next = (): void => {
    if (view.hasNext) put(buttons.next, view.page + 1);
  };
  if (buttons.nextFirst) {
    next();
    previous();
  } else {
    previous();
    next();
  }
  return sheet;
}

/**
 * A list over pages the client turns itself, without asking the server:
 * every page laid out at once, each after its `{ page }` mark, with turn
 * buttons to the page before and after. What is drawn before this is on
 * every page.
 */
export function clientPages<T, I>(
  sheet: Sheet<T>,
  list: readonly I[],
  perPage: number,
  draw: (sheet: Sheet<T>, view: Paged<I>) => void,
  buttons: { previous?: PageButton; next?: PageButton },
): Sheet<T> {
  const pages = Math.max(1, Math.ceil(list.length / Math.max(1, perPage)));
  for (let page = 0; page < pages; page++) {
    const view = paged(list, perPage, page);
    sheet.page(page + 1);
    draw(sheet, view);
    const turn = (button: PageButton | undefined, to: number): void => {
      if (!button) return;
      sheet.turn(button.x, button.y, to + 1, button.art);
      if (button.label) sheet.add(button.label);
    };
    if (view.hasPrevious) turn(buttons.previous, page - 1);
    if (view.hasNext) turn(buttons.next, page + 1);
  }
  return sheet;
}

// ---- a table -------------------------------------------------------------------------------

/** What goes in a table's cell, at the column's x and the row's y and so far on (`dx`, `dy`). */
export type Cell<T> =
  | undefined
  | null
  | false
  | string
  | readonly Cell<T>[]
  | ({ dx?: number; dy?: number } & (
      | { text: string; hue?: number }
      /** The client's words, as wide as the column and as tall as the row unless said. */
      | {
          cliloc: number;
          args?: string;
          color?: number;
          width?: number;
          height?: number;
          back?: boolean;
          scroll?: boolean;
        }
      | { html: string; width?: number; height?: number; back?: boolean; scroll?: boolean }
      | { item: number; hue?: number; properties?: Thing | number }
      | { picture: number; hue?: number }
      | { button: T; art?: Art; id?: number; tooltip?: number }
    ));

export interface Column<T> {
  x: number;
  width: number;
  /** What heads it, at the titles' y. */
  title?: Cell<T>;
}

/** A cell as boxes laid over its place: each of its parts at its `dx` and `dy`. */
function cellNodes<T>(cell: Cell<T>, column: Column<T>, rowHeight: number): Node<T>[] {
  if (cell === undefined || cell === null || cell === false) return [];
  if (typeof cell === 'string') return [text(cell)];
  if (Array.isArray(cell))
    return (cell as readonly Cell<T>[]).flatMap((one) => cellNodes(one, column, rowHeight));
  const one = cell as Exclude<Cell<T>, readonly Cell<T>[] | string | null | undefined | false>;
  const at = { x: one.dx ?? 0, y: one.dy ?? 0 };
  const put = (child: Node<T>): Node<T>[] => [place(at, child)];
  if ('text' in one) return put(text(one.text, one.hue !== undefined ? { hue: one.hue } : {}));
  if ('cliloc' in one)
    return put(
      text(
        { cliloc: one.cliloc, ...(one.args !== undefined ? { args: one.args } : {}) },
        {
          width: one.width ?? column.width,
          height: one.height ?? rowHeight,
          ...(one.color !== undefined ? { color: one.color } : {}),
          ...(one.back !== undefined ? { back: one.back } : {}),
          ...(one.scroll !== undefined ? { scroll: one.scroll } : {}),
        },
      ),
    );
  if ('html' in one)
    return put(
      html(one.html, {
        width: one.width ?? column.width,
        height: one.height ?? rowHeight,
        ...(one.back !== undefined ? { back: one.back } : {}),
        ...(one.scroll !== undefined ? { scroll: one.scroll } : {}),
      }),
    );
  if ('item' in one)
    return put(
      item(one.item, {
        ...(one.hue !== undefined ? { hue: one.hue } : {}),
        ...(one.properties ? { properties: one.properties } : {}),
      }),
    );
  if ('picture' in one)
    return put(image(one.picture, one.hue !== undefined ? { hue: one.hue } : {}));
  return put(
    button(one.button, {
      ...(one.art ? { art: one.art } : {}),
      ...(one.id !== undefined ? { id: one.id } : {}),
      ...(one.tooltip !== undefined ? { tooltip: one.tooltip } : {}),
    }),
  );
}

/** A line of a table's cells, each laid over its column's place. */
const tableLine = <T>(
  columns: readonly Column<T>[],
  cells: readonly Cell<T>[],
  rowHeight: number,
): Node<T> =>
  layer(
    { height: rowHeight },
    columns.map((column, c) =>
      place({ x: column.x }, layer({}, cellNodes(cells[c], column, rowHeight))),
    ),
  );

/**
 * Rows in columns: the columns' titles at `titleY`, then a row of cells for
 * each of `rows` from `y`, `rowHeight` apart. A cell of words is as wide as
 * its column; each row's cells are drawn column by column.
 */
export function table<T, R>(
  sheet: Sheet<T>,
  options: {
    y: number;
    rowHeight: number;
    columns: readonly Column<T>[];
    titleY?: number;
    rows: readonly R[];
    cells: (row: R, index: number) => readonly Cell<T>[];
  },
): Sheet<T> {
  const { columns, rowHeight } = options;
  const width = Math.max(0, ...columns.map((column) => column.x + column.width));
  if (options.titleY !== undefined)
    layOut(
      sheet,
      { x: 0, y: options.titleY, width, height: rowHeight, theme: CLASSIC },
      tableLine(
        columns,
        columns.map((column) => column.title),
        rowHeight,
      ),
    );
  layOut(
    sheet,
    { x: 0, y: options.y, width, height: options.rows.length * rowHeight, theme: CLASSIC },
    column(
      {},
      options.rows.map((one, i) => tableLine(columns, options.cells(one, i), rowHeight)),
    ),
  );
  return sheet;
}

// ---- frames --------------------------------------------------------------------------------

/** The dark see-through panel's surface: 2624 tiled, under a see-through patch. */
export const DARK: Surface = { tiled: 2624, alpha: true };

/** The dark see-through panel (2624 tiled, under a see-through patch) so many windows are made of. */
export function darkPanel<T>(
  sheet: Sheet<T>,
  x: number,
  y: number,
  width: number,
  height: number,
): Sheet<T> {
  layOut(
    sheet,
    { x, y, width, height, theme: CLASSIC },
    layer({ surface: DARK, width: 'grow', height: 'grow' }),
  );
  return sheet;
}

/** A title across a window's top, 20 tall: the script's words centred (made safe for the client's markup), or the client's in white. */
const titleOf = (title: string | number): Node<never> =>
  typeof title === 'number'
    ? text({ cliloc: title }, { height: 20, color: 0x7fff })
    : html(`<CENTER>${escapeMarkup(title)}</CENTER>`, { width: 'grow', height: 20 });

/** A window on the standard frame (5054) with a title across its top: the plain look for a new window, drawn on by hand after. */
export function framed<T>(options: SheetOptions & { title?: string | number }): Laid<T> {
  const { title, width, height, frame, kind, at, closable } = options;
  return window<T>(
    {
      theme: CLASSIC,
      width,
      height,
      ...(frame !== undefined ? { frame } : {}),
      ...(kind !== undefined ? { kind } : {}),
      ...(at !== undefined ? { at } : {}),
      ...(closable !== undefined ? { closable } : {}),
      pad: { top: 15, x: 20 },
    },
    title !== undefined && titleOf(title),
  );
}

// ---- a confirmation ------------------------------------------------------------------------

export interface ConfirmOptions {
  /** What is asked. */
  text: Words;
  title?: Words;
  /** The picture of what it is about. */
  item?: { graphic: number; hue?: number };
  kind?: number;
  at?: readonly [x: number, y: number];
  /** Taken away after so many seconds if not answered first, as if they had closed it (not agreed): an offer that lapses. */
  closeAfter?: number;
  /**
   * How it looks: `plain` (the default) the standard frame (5054) with OKAY and CANCEL;
   * `accept`, High Seas' dark window with CANCEL and ACCEPT below the words
   * (the vendor and auction maps' fare); `reward`, the reward collections'
   * Confirm Selection with Yes and No to choose between and an OK button.
   */
  look?: 'plain' | 'accept' | 'reward';
  /** For `accept`: the colours of its words, CANCEL's and ACCEPT's, as 15-bit ones. */
  colors?: { text?: number; cancel?: number; accept?: number };
  /** For `reward`: the collections' border of the client's art about it. */
  bordered?: boolean;
  /**
   * Drawn in a theme (dialogs.ts's confirmation: sized to its words, OKAY
   * and CANCEL in the theme's looks) in place of a classic `look`.
   */
  theme?: ThemeRef;
  /** In a theme: the words of its yes and its no, the client's OKAY and CANCEL if not said. */
  yes?: Words;
  no?: Words;
  /** In a theme: how wide, 320 if not said (for a yes and a no of many words). */
  width?: number;
  /** In a theme: the yes above the no, in place of side by side (for a yes and a no too long to share a line). */
  stack?: boolean;
}

/** Words in a box of a size: the script's as markup, or the client's in a colour. */
/**
 * Words in a box: the client's in a colour; the script's in it too where `dark`
 * (the dark windows, where words with no colour are the client's near black
 * and cannot be read), as they are where the window is kept as the game sent it.
 */
const words = (
  said: Words,
  width: number,
  height: number,
  color: number,
  dark = false,
): Node<never> =>
  typeof said === 'string'
    ? html(said, { width, height, ...(dark ? { color } : {}) })
    : text(said, { width, height, color });

/** The collections' border about a reward window, as the client's pictures. */
const REWARD_BORDER: readonly CanvasPart[] = [
  { x: 0, y: 15, picture: 0x27a8 },
  { x: 0, y: 30, tiled: 0x27a7, width: 17, height: 200 },
  { x: 0, y: 230, picture: 0x27aa },
  { x: 15, y: 230, picture: 0x280c },
  { x: 30, y: 0, tiled: 0x280a, width: 300, height: 17 },
  { x: 315, y: 0, picture: 0x280e },
  { x: 15, y: 244, picture: 0x280c },
  { x: 30, y: 244, tiled: 0x280a, width: 300, height: 17 },
  { x: 315, y: 244, picture: 0x280e },
  { x: 330, y: 15, picture: 0x27a8 },
  { x: 330, y: 30, tiled: 0x27a7, width: 17, height: 200 },
  { x: 330, y: 230, picture: 0x27aa },
  { x: 333, y: 2, picture: 0x2716 },
  { x: 315, y: 248, picture: 0x2716 },
  { x: 2, y: 248, picture: 0x2716 },
  { x: 2, y: 2, picture: 0x2716 },
];

/** A button and its words over a box of a width: the words so far right and down of the button. */
const buttonWith = <T>(
  value: T,
  pictures: Art,
  label: Node<never>,
  at: PlaceAt,
  width: number,
): Node<T> => layer<T>({ width }, button(value, { art: pictures }), place(at, label));

/**
 * A question to agree to or not, as a sheet whose buttons stand for true
 * and false (and for `reward`, true only with Yes chosen: `agreed`).
 */
export function confirmSheet(options: ConfirmOptions): Laid<boolean> {
  if (options.theme !== undefined && options.look === undefined)
    return confirmDialog({ ...options, theme: options.theme });
  const look = options.look ?? 'plain';
  const kind = {
    ...(options.kind !== undefined ? { kind: options.kind } : {}),
    ...(options.closeAfter !== undefined ? { closeAfter: options.closeAfter } : {}),
  };
  if (look === 'accept') {
    const colors = options.colors ?? {};
    // High Seas' dark window is its frame; the words below its title, CANCEL and ACCEPT at its foot.
    return window<boolean>(
      {
        theme: CLASSIC,
        width: 414,
        height: 214,
        frame: 0x7752,
        at: options.at ?? [10, 10],
        ...kind,
        pad: { top: 47 },
        gap: 40,
      },
      row({ pad: { x: 27 } }, words(options.text, 380, 80, colors.text ?? 0xffff, true)),
      row<boolean>(
        { pad: { x: 7 }, justify: 'between', width: 'grow' },
        buttonWith(
          false,
          [0x7747, 0x7747],
          text({ cliloc: 1150300 }, { width: 100, height: 40, color: colors.cancel ?? 0xffff }), // CANCEL
          { x: 40 },
          140,
        ),
        layer<boolean>(
          { width: 140 },
          place({ x: 110 }, button(true, { art: [0x7746, 0x7746] })),
          text(
            { cliloc: 1114514, args: '#1150299' },
            { width: 100, height: 40, color: colors.accept ?? 0xffff },
          ), // ACCEPT
        ),
      ),
    );
  }
  if (look === 'reward') {
    return window<boolean>(
      {
        theme: CLASSIC,
        width: 350,
        height: 265,
        frame: 0,
        at: options.at ?? [120, 50],
        closable: false,
        ...kind,
        pad: 0,
      },
      layer<boolean>(
        { surface: { tiled: 0xa8e, alpha: true }, width: 348, height: 262 },
        options.bordered && raw(REWARD_BORDER),
        column<boolean>(
          { pad: { top: 25, left: 25 } },
          layer(
            { height: 30 },
            words(options.title ?? { cliloc: 1074974 }, 200, 20, 0x7d00, true), // Confirm Selection
            options.bordered && place({ y: 15 }, image(0xbbf)),
          ),
          words(options.text, 300, 120, 0x7fff, true),
          layer<boolean>(
            { name: 'choice' },
            column(
              {},
              row({ height: 35 }, radio('yes', { on: true, art: [0x25f8, 0x25fb] })),
              radio('no', { art: [0x25f8, 0x25fb] }),
            ),
            place(
              { x: 35, y: 5 },
              text({ cliloc: 1074976 }, { width: 280, height: 20, color: 0x7fff }),
            ), // Yes, I want to do this.
            place(
              { x: 35, y: 40 },
              text({ cliloc: 1074977 }, { width: 280, height: 20, color: 0x7fff }),
            ), // No, I do not want to do this.
            place({ x: 240, y: 45 }, button(true, { art: [0xf7, 0xf8], id: 2 })),
          ),
        ),
      ),
      options.item &&
        place({ x: 150, y: 100 }, item(options.item.graphic, { hue: options.item.hue ?? 0 })),
    );
  }
  // Plain: the standard frame, the title, the words with what it is about beside them, and OKAY and CANCEL.
  const top = options.title !== undefined ? 15 : 20;
  const height = options.item ? 140 : 90;
  const about = options.item;
  return window<boolean>(
    {
      theme: CLASSIC,
      width: 320,
      height: (options.title !== undefined ? 45 : 20) + height + 50,
      ...kind,
      ...(options.at !== undefined ? { at: options.at } : {}),
      pad: { top, x: 20 },
      gap: 10,
    },
    options.title !== undefined && words(options.title, 280, 20, 0x7fff),
    row(
      { height, name: 'question' },
      about && spacer({ width: 70 }),
      words(options.text, about ? 210 : 280, height, 0),
      about &&
        place(
          { x: 5, y: 10 },
          item(about.graphic, about.hue !== undefined ? { hue: about.hue } : {}),
        ),
    ),
    row<boolean>(
      {},
      buttonWith(
        true,
        [4023, 4025],
        text({ cliloc: 1011036 }, { width: 100, height: 20 }),
        { x: 35, y: 2 },
        160,
      ), // OKAY
      buttonWith(
        false,
        [4017, 4019],
        text({ cliloc: 1011012 }, { width: 100, height: 20 }),
        { x: 35, y: 2 },
        100,
      ), // CANCEL
    ),
  );
}

/** Whether an answer to a confirmation agreed: its yes pressed (and Yes chosen, where there is a choice). */
export function agreed(
  answer: Pick<Answer<boolean>, 'pressed' | 'on'> | undefined,
  options: ConfirmOptions,
): boolean {
  if (answer?.pressed !== true) return false;
  return options.look !== 'reward' || answer.on('yes');
}

/** Asks them to agree, and waits: true if they did. */
export function confirm(who: Being, options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => confirmThen(who, options, resolve));
}

/** Asks them to agree, called back in the same step as the answer. Returns a way to take it away (not agreed). */
export function confirmThen(
  who: Being,
  options: ConfirmOptions,
  then: (yes: boolean) => void,
): () => void {
  return confirmSheet(options).showThen(who, (answer) => then(agreed(answer, options)));
}

// ---- a list of choices, the one in force lit -----------------------------------------------

/** One choice: what it stands for, the client's words for it, and where (if not in its turn). */
export type Choice<V> = readonly [value: V, cliloc: number, y?: number];

interface ChoicesOptions<V> {
  step: number;
  choices: readonly Choice<V>[];
  now: V;
  /** How far right of its button its words are, and how wide. */
  labelX?: number;
  labelWidth?: number;
  colors?: { lit: number; plain: number };
  /** The buttons' pictures: up, up for the one in force, and pressed (4005, 4006 and 4007 if not said). */
  art?: readonly [up: number, lit: number, pressed: number];
}

/**
 * A column of choices as a box: each a button with the client's words
 * beside it, `step` apart (or at its own y), the one in force lit (its
 * button pressed in, its words in another colour).
 */
export function choiceList<V>(options: ChoicesOptions<V>): Node<V> {
  const { lit, plain } = options.colors ?? { lit: 0x7f18, plain: 0x7fff };
  const [up, upLit, pressed] = options.art ?? [4005, 4006, 4007];
  return layer<V>(
    { name: 'choices' },
    options.choices.map(([value, cliloc, at], i) => {
      const on = value === options.now;
      return place(
        { y: at ?? i * options.step },
        buttonWith(
          value,
          [on ? upLit : up, pressed],
          text(
            { cliloc },
            { width: options.labelWidth ?? 150, height: 20, color: on ? lit : plain },
          ),
          { x: options.labelX ?? 35 },
          (options.labelX ?? 35) + (options.labelWidth ?? 150),
        ),
      );
    }),
  );
}

/** Choices whose own y is from a window's top, made to be from a list's that starts at `y`. */
const from = <V>(list: readonly Choice<V>[], y: number): Choice<V>[] =>
  list.map(([value, cliloc, at]) => (at === undefined ? [value, cliloc] : [value, cliloc, at - y]));

/**
 * A column of choices drawn on a sheet from `x` and `y` (a choice's own y
 * is from the sheet's top): each a button with the client's words beside
 * it, the one in force lit.
 */
export function choices<V>(
  sheet: Sheet<V>,
  options: ChoicesOptions<V> & { x: number; y: number },
): Sheet<V> {
  layOut(
    sheet,
    { x: options.x, y: options.y, width: 0, height: 0, theme: CLASSIC },
    choiceList({ ...options, choices: from(options.choices, options.y) }),
  );
  return sheet;
}

/**
 * The Set Access window of what is secured in a house: `house`, the dark
 * bands with the house's owner named (a bulk order book's, a bulletin
 * board's), `extra` pixels taller where Guild Members is offered; `simple`,
 * the levels on the standard frame (the seed box's, the reward add-ons'); or
 * `plain`, the levels alone, untitled, each beside a round button, the one
 * in force in gold (the hitching posts' and the store items').
 *
 * The house look keeps the game's 20 pixels between its arrows, which are 22
 * tall: the checker finds them over each other (`overlap`), as the game's own
 * window has them.
 */
export function accessWindow<V>(options: {
  look: 'house' | 'simple' | 'plain';
  kind?: number;
  choices: readonly Choice<V>[];
  now: V;
  owner?: string;
  extra?: number;
  /** Where it opens: 50, 50 (100, 100 for `plain`) if not said. */
  at?: readonly [x: number, y: number];
}): Laid<V> {
  const extra = options.extra ?? 0;
  const kind = options.kind !== undefined ? { kind: options.kind } : {};
  if (options.look === 'plain')
    return window<V>(
      {
        theme: CLASSIC,
        width: 260,
        height: 165,
        frame: 0,
        at: options.at ?? [100, 100],
        ...kind,
        pad: 0,
      },
      layer<V>(
        { surface: { resize: 5054 }, width: 'grow', height: 'grow', pad: 0 },
        place(
          { x: 15, y: 20 },
          choiceList({
            step: 25,
            choices: options.choices,
            now: options.now,
            labelWidth: 190,
            colors: { lit: 0x7fe0, plain: 0x7fff },
            art: [0xfa5, 0xfa5, 0xfa7],
          }),
        ),
      ),
    );
  const at = options.at ?? [50, 50];
  // SET ACCESS, in the 20 the game gives it: the line its </CENTER> ends with is empty, and nothing is cut.
  const title = text({ cliloc: 1061276 }, { height: 20, color: 0x7fff });
  if (options.look === 'simple')
    return window<V>(
      { theme: CLASSIC, width: 220, height: 180, at, ...kind, pad: 0 },
      layer<V>(
        { surface: { resize: 5054 }, width: 'grow', height: 'grow', pad: 10 },
        column<V>(
          { gap: 10, width: 'grow' },
          title,
          choiceList({ step: 25, choices: from(options.choices, 40), now: options.now }),
        ),
      ),
    );
  const band = (height: number): Node<never> => tiled(5124, { width: 200, height });
  return window<V>(
    { theme: CLASSIC, width: 220, height: 160 + extra, at, ...kind, pad: 10 },
    layer<V>(
      {},
      column({ gap: 10 }, band(20), band(20), band(80 + extra)),
      layer<V>(
        { surface: { alpha: true }, width: 200, height: 140 + extra },
        column<V>(
          { gap: 10, width: 'grow' },
          title,
          row(
            { height: 20 },
            text({ cliloc: 1041474 }, { width: 100, height: 20, color: 0x7fff }), // Owner:
            text(options.owner ?? '', { hue: 1152 }),
          ),
          choiceList({ step: 20, choices: from(options.choices, 70), now: options.now }),
        ),
      ),
    ),
  ).component('accessWindow house');
}

// ---- a number picker -----------------------------------------------------------------------

/** What a number picker's buttons do: to the least, a step less or more, to the most, or done. */
export type Step = 'least' | 'less' | 'more' | 'most' | 'done';

export interface NumberOptions {
  value: number;
  /** The least and most, or how to find them each time it is drawn (what is carried changes). */
  min: number | (() => number);
  max: number | (() => number);
  step?: number;
  /** A box to type the number in, by this name: what is typed is taken with any button. */
  entry?: string;
  title?: Words;
  kind?: number;
  at?: readonly [x: number, y: number];
  /** A look of the script's own: the window for the number now, within its least and most; nothing to show none. */
  draw?: (value: number, bounds: { min: number; max: number }) => Sheet<Step> | undefined;
  /** Drawn in a theme (dialogs.ts's number picker) in place of the plain look. */
  theme?: ThemeRef;
}

const STEPS: readonly [Step, string][] = [
  ['least', '<<'],
  ['less', '<'],
  ['more', '>'],
  ['most', '>>'],
];

/** A number picker's buttons as a box, << < > >> `gap` apart, their words over them. */
export function stepperRow(options: { gap?: number; art?: Art } = {}): Node<Step> {
  const gap = options.gap ?? 30;
  const pictures = options.art ?? [5220, 5220];
  return layer<Step>(
    { name: 'stepper' },
    row<Step>(
      {},
      STEPS.map(([step]) => layer({ width: gap }, button(step, { art: pictures }))),
    ),
    place(
      { x: 3, y: -2 },
      row(
        {},
        STEPS.map(([, said]) => layer({ width: gap }, text(said))),
      ),
    ),
  );
}

/** The parts a number picker's buttons are, in a row from `x`: << < > >> and their words, as a window of one's own may want them. */
export function stepper(
  sheet: Sheet<Step>,
  x: number,
  y: number,
  options: { gap?: number; art?: Art } = {},
): Sheet<Step> {
  layOut(
    sheet,
    { x, y, width: 4 * (options.gap ?? 30), height: 0, theme: CLASSIC },
    stepperRow(options),
  );
  return sheet;
}

const boundsOf = (options: NumberOptions): { min: number; max: number } => {
  const min = typeof options.min === 'function' ? options.min() : options.min;
  const max = typeof options.max === 'function' ? options.max() : options.max;
  return { min, max: Math.max(min, max) };
};

/**
 * The number picker as it is drawn for a number within its least and most:
 * the plain look (the number, the steps, a box to type it in if asked, and
 * OK), or in its `theme`. For a preview, or a window of one's own.
 */
export function numberSheet(
  options: NumberOptions,
  value: number,
  bounds: { min: number; max: number },
): Laid<Step> {
  if (options.theme !== undefined)
    return numberDialog({ ...options, theme: options.theme }, value, bounds);
  return plainPicker(options, value, bounds);
}

/** The plain number picker: the number, the steps, a box to type it in if asked, and OK. */
function plainPicker(
  options: NumberOptions,
  value: number,
  { min, max }: { min: number; max: number },
): Laid<Step> {
  return window<Step>(
    {
      theme: CLASSIC,
      width: 240,
      height: options.entry !== undefined ? 170 : 140,
      ...(options.kind !== undefined ? { kind: options.kind } : {}),
      ...(options.at !== undefined ? { at: options.at } : {}),
      pad: { top: 15, x: 20 },
    },
    layer({ height: 30 }, options.title !== undefined && words(options.title, 200, 20, 0x7fff)),
    row({ height: 30 }, text(`${value}`, { hue: 0x35, width: 100 }), text(`(${min} - ${max})`)),
    layer({ height: 30 }, stepperRow()),
    options.entry !== undefined &&
      layer({ height: 30 }, entry(options.entry, { width: 120, value: String(value) })),
    row({}, spacer({ width: 140 }), button('done', { art: [4023, 4025] })),
  );
}

/**
 * Asks for a number between a least and a most, a step at a time (or typed,
 * with `entry`), drawn again after each step: called back with the number
 * when they are done, or with nothing if they close it.
 */
export function pickNumberThen(
  who: Being,
  options: NumberOptions,
  then: (value: number | undefined) => void,
): LiveWindow<number> {
  const step = options.step ?? 1;
  const clamp = (n: number): number => {
    const { min, max } = boundsOf(options);
    return Math.min(max, Math.max(min, Math.trunc(n)));
  };
  /** The number as it was last shown, which is what Done gives (not one the least and most have moved since). */
  let shown = options.value;
  return live<number, Step>(who, {
    state: options.value,
    draw: (value) => {
      const bounds = boundsOf(options);
      shown = Math.min(bounds.max, Math.max(bounds.min, Math.trunc(value)));
      const sheet = options.draw
        ? options.draw(shown, bounds)
        : numberSheet(options, shown, bounds);
      if (!sheet) then(undefined);
      return sheet;
    },
    answer: (answer) => {
      const { min, max } = boundsOf(options);
      const typed = options.entry !== undefined ? answer.typed(options.entry).trim() : '';
      const now = /^[+-]?\d+$/.test(typed) ? clamp(Number(typed)) : shown;
      switch (answer.pressed) {
        case 'least':
          return min;
        case 'less':
          return clamp(now - step);
        case 'more':
          return clamp(now + step);
        case 'most':
          return max;
        case 'done':
          then(now);
          return undefined;
      }
    },
    closed: () => then(undefined),
  });
}

/** The same, waited for. */
export function pickNumber(who: Being, options: NumberOptions): Promise<number | undefined> {
  return new Promise((resolve) => void pickNumberThen(who, options, resolve));
}

// ---- tabs ----------------------------------------------------------------------------------

/**
 * Tabs along the top, each over a page of its own that the client turns to
 * without asking the server: the tab open shown lit, the others as buttons
 * that turn to theirs. What is drawn before is on every page.
 */
export function tabbed<T>(
  sheet: Sheet<T>,
  options: {
    x: number;
    y: number;
    /** How far apart the tabs are. */
    dx?: number;
    tabs: readonly { title: string; draw(sheet: Sheet<T>): void }[];
    art?: Art;
    hues?: { open: number; other: number };
  },
): Sheet<T> {
  const dx = options.dx ?? 100;
  const { open, other } = options.hues ?? { open: 0x35, other: 0 };
  const pictures = options.art;
  options.tabs.forEach((tab, i) => {
    sheet.page(i + 1);
    layOut(
      sheet,
      { x: options.x, y: options.y, width: dx * options.tabs.length, height: 0, theme: CLASSIC },
      row(
        { name: 'tabs' },
        options.tabs.map((one, j) =>
          layer<never>(
            { width: dx },
            j === i
              ? image((pictures ?? [4006, 4007])[0])
              : turn(j + 1, { art: pictures ?? [4005, 4007] }),
            place({ x: 35, y: 1 }, text(one.title, { hue: j === i ? open : other })),
          ),
        ),
      ),
    );
    tab.draw(sheet);
  });
  return sheet;
}
