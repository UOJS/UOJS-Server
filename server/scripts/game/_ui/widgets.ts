import {
  blank,
  button,
  column,
  divider,
  entry,
  grid,
  item,
  list,
  lookImage,
  pages,
  row,
  text,
  turn,
  type Align,
  type BoxProps,
  type Child,
  type ListProps,
  type Node,
  type Pager,
  type SharedTracks,
  type StackProps,
  type Track,
  type Words,
} from './layout.ts';
import type { LookName, Named, Space, Surface, SurfaceName, ToneName } from './theme.ts';

/**
 * Boxes made of boxes, for laid-out windows, each in its window's theme: a
 * menu (the choice in force lit), tabs (pages the client turns), a tree
 * (branches opened and closed), and a table (columns as tracks, a header,
 * stripes, a row lit, over pages).
 */

// ---- a button labelled by a picture -----------------------------------------------------------

export interface PictureButtonProps {
  /** The item whose picture says what it does. */
  item: number;
  hue?: number;
  /** The box the picture is centred in: as big as the picture if not said. */
  box?: readonly [number, number];
  /** The button's look (`small` if neither this nor `art` is said), or its pictures. */
  look?: Named<LookName>;
  art?: readonly [number, number];
  /** The number the client is told it by, for players' macros. */
  id?: number;
  tooltip?: number;
  /** Between the picture and the button: `s` if not said. */
  gap?: Space;
  name?: string;
}

/**
 * A button labelled by a picture: an item's picture (a colour of cylinder,
 * a pet) with the button centred under it, standing for a value. The
 * checker takes the picture for what the button does, as it takes words
 * beside one.
 */
export function pictureButton<T>(value: T, props: PictureButtonProps): Node<T> {
  return column<T>(
    { gap: props.gap ?? 's', align: 'center', name: props.name ?? 'picture button' },
    item(props.item, {
      ...(props.hue !== undefined ? { hue: props.hue } : {}),
      ...(props.box !== undefined ? { box: props.box } : {}),
    }),
    button<T>(value, {
      ...(props.art !== undefined ? { art: props.art } : { look: props.look ?? 'small' }),
      ...(props.id !== undefined ? { id: props.id } : {}),
      ...(props.tooltip !== undefined ? { tooltip: props.tooltip } : {}),
    }),
  );
}

// ---- a menu -----------------------------------------------------------------------------------

/** One choice of a menu: what it stands for, its words, and (for players' macros, or a tip) its number and tooltip. */
export interface MenuItem<V> {
  value: V;
  label: Words;
  id?: number;
  tooltip?: number;
  /** For the client's words: how wide they are (they cannot be measured); 160 if not said. */
  width?: number;
}

/**
 * Whether two values a window's buttons stand for are the same: the same
 * value, or alike in what they hold (`{ page: 2 }` and another `{ page: 2 }`),
 * as a view made afresh each time it is drawn has them.
 */
export function sameValue(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}

/**
 * Choices down a column, each a button with its words: the one in force
 * (`now`, the same value or one alike: `sameValue`) in the theme's `lit` look
 * and tone, the others `pick` and `label`. With `wrap`, words of the
 * script's longer than the room wrap beside their button, which is centred
 * on them; the menu is as wide as the room it is given. The answer says the
 * value of the one pressed.
 */
export function menu<V>(
  props: StackProps & { items: readonly MenuItem<V>[]; now?: V; wrap?: boolean },
): Node<V> {
  const { items, now, wrap, ...stack } = props;
  return column<V>(
    { gap: 's', name: 'menu', ...(wrap ? { width: 'grow' as const } : {}), ...stack },
    items.map((one) => {
      const lit = now !== undefined && sameValue(one.value, now);
      const tone = lit ? 'lit' : 'label';
      const wrapped = wrap === true && typeof one.label === 'string';
      return button(one.value, {
        look: lit ? 'lit' : 'pick',
        labelTone: tone,
        label: wrapped ? text(one.label, { tone, wrap: true, width: 'grow' }) : one.label,
        ...(wrapped ? { width: 'grow' as const } : {}),
        ...(typeof one.label !== 'string' ? { width: one.width ?? 160 } : {}),
        ...(one.id !== undefined ? { id: one.id } : {}),
        ...(one.tooltip !== undefined ? { tooltip: one.tooltip } : {}),
      });
    }),
  );
}

// ---- tabs -------------------------------------------------------------------------------------

/** A tab: its title, and what is on its page. */
export interface Tab<T> {
  title: Words;
  body: Child<T>;
  /** For a title of the client's words: how wide (they cannot be measured); 100 if not said. */
  width?: number;
}

/**
 * Tabs, each over a page of its own the client turns to without asking the
 * server: along the top (or down the left, `side: 'left'`), the open one's
 * picture in the theme's `lit` look and its title in the `lit` tone, the
 * others buttons in `look` (`pick`) that turn to theirs. What is outside the
 * tabs is on every page; the window opens on the first.
 */
export function tabs<T>(
  props: StackProps & { tabs: readonly Tab<T>[]; look?: Named<LookName>; side?: 'top' | 'left' },
): Node<T> {
  const { tabs: all, look = 'pick', side = 'top', gap = 'm', ...stack } = props;
  const bar = (open: number): Node<T> => {
    const each = all.map((tab, j) => {
      const width = typeof tab.title !== 'string' ? { width: tab.width ?? 100 } : {};
      const words = text(tab.title, { tone: j === open ? 'lit' : 'label', ...width });
      return j === open
        ? row<T>({ gap: 5, align: 'center', name: 'tab' }, lookImage('lit'), words)
        : turn<T>(j + 1, { look, label: tab.title, name: 'tab', ...width });
    });
    return side === 'left'
      ? column<T>({ gap: 's', name: 'tabs' }, each)
      : row<T>({ gap: 'l', name: 'tabs' }, each);
  };
  return pages<T>(
    { name: 'tabbed', ...stack },
    all.map((tab, i) =>
      side === 'left'
        ? row<T>({ gap, align: 'start' }, bar(i), column<T>({ grow: 1 }, tab.body))
        : column<T>({ gap }, bar(i), tab.body),
    ),
  );
}

// ---- a tree -----------------------------------------------------------------------------------

/** A branch or leaf of a tree: its key, its words, what grows from it, and the picture of an item beside it. */
export interface TreeNode<K> {
  key: K;
  label: Words;
  children?: readonly TreeNode<K>[];
  item?: number;
  hue?: number;
}

export interface TreeProps<K, T> extends BoxProps {
  nodes: readonly TreeNode<K>[];
  /** Whether a branch is open, its children shown below it. */
  open: (key: K) => boolean;
  /** What opening or closing a branch stands for (the window drawn again with it changed). */
  toggle: (key: K) => T;
  /** What choosing one stands for: with none, they are words to read. */
  pick?: (key: K) => T;
  /** The one chosen, lit. */
  selected?: K;
  /** How far in each level is, in pixels: 16 if not said. */
  indent?: number;
  page?: number;
  perPage?: number | 'fit';
  pager?: Pager<T>;
  rowHeight?: number;
  gap?: Space;
  /** For the client's words: how wide they are; 160 if not said. */
  labelWidth?: number;
}

/** The nodes of a tree shown, in order, each with how deep it is: a branch's children only where it is open. */
export function shownNodes<K>(
  nodes: readonly TreeNode<K>[],
  open: (key: K) => boolean,
  depth = 0,
): { node: TreeNode<K>; depth: number }[] {
  return nodes.flatMap((one) => [
    { node: one, depth },
    ...(one.children?.length && open(one.key) ? shownNodes(one.children, open, depth + 1) : []),
  ]);
}

/**
 * A tree over pages: each node shown a row, in by its depth, a branch with
 * the theme's `expand` (closed) or `collapse` (open) button before it, and
 * its words to choose (`pick`, the chosen one lit) or to read. The window is
 * drawn again from what its buttons stand for, as `live` does.
 */
export function tree<K, T>(props: TreeProps<K, T>): Node<T> {
  const { nodes, open, toggle, pick, selected, indent = 16, labelWidth = 160, ...rest } = props;
  const { page, perPage, pager, rowHeight, gap, ...box } = rest;
  const shown = shownNodes(nodes, open);
  const listProps: ListProps<{ node: TreeNode<K>; depth: number }, T> = {
    name: 'tree',
    ...box,
    items: shown,
    gap: gap ?? 'xs',
    row: ({ node: one, depth }) => {
      const lit = selected !== undefined && one.key === selected;
      const width = typeof one.label !== 'string' ? { width: labelWidth } : {};
      return row<T>(
        { gap: 's', align: 'center', pad: { left: depth * indent } },
        one.children?.length
          ? button(toggle(one.key), { look: open(one.key) ? 'collapse' : 'expand' })
          : blank('expand'),
        one.item !== undefined &&
          item(one.item, { box: [24, 20], ...(one.hue !== undefined ? { hue: one.hue } : {}) }),
        pick
          ? button(pick(one.key), {
              look: lit ? 'lit' : 'pick',
              labelTone: lit ? 'lit' : 'label',
              label: one.label,
              ...width,
            })
          : text(one.label, { tone: lit ? 'lit' : 'body', ...width }),
      );
    },
    ...(page !== undefined ? { page } : {}),
    ...(perPage !== undefined ? { perPage } : {}),
    ...(pager !== undefined ? { pager } : {}),
    ...(rowHeight !== undefined ? { rowHeight } : {}),
  };
  return list(listProps);
}

// ---- a table ----------------------------------------------------------------------------------

/** A column of a table: its title, its width as a track (a share of the room, 1, if not said), and where its cells sit across it. */
export interface TableColumn {
  title?: Words;
  width?: Track;
  align?: Exclude<Align, 'stretch'>;
  /** Where the table sorts: whether its title may be pressed to sort by it (true if not said). */
  sortable?: boolean;
}

export interface DataTableProps<R, T> extends BoxProps {
  columns: readonly TableColumn[];
  rows: readonly R[];
  /** A row's cells, a box (or nothing) for each column. */
  cells: (row: R, index: number) => readonly Child<T>[];
  /** Every other row on the theme's `stripe` (or this surface). */
  stripes?: boolean | Named<SurfaceName> | Surface;
  /** A row to light, on the theme's `selected`. */
  selected?: (row: R, index: number) => boolean;
  /** The tone of the titles: `heading` if not said. */
  headerTone?: Named<ToneName>;
  page?: number;
  perPage?: number | 'fit';
  pager?: Pager<T>;
  rowHeight?: number;
  /** Between rows, and between columns. */
  gap?: Space;
  gapAcross?: Space;
  empty?: Child<T>;
  /**
   * Titles to sort by: each sortable column's title is words to press,
   * standing for `press(column)`, and the column sorted by has the theme's
   * `up` (ascending) or `down` arrow beside it. The rows are given sorted
   * (`tableRows`).
   */
  sort?: { by: number; ascending: boolean; press: (column: number) => T };
  /**
   * A box to type in above the titles, and a button beside it standing for
   * `press`: what was typed is the answer's `typed(name)`. The rows are given
   * filtered (`tableRows`).
   */
  filter?: { name: string; value?: string; press: T; label?: Words };
}

/**
 * A table over pages: its columns' titles across the top, a line, then a row
 * of cells for each of `rows`, as many as fit (or `perPage`), with a pager
 * at its foot. Columns are tracks shared by every row and the titles: so
 * many pixels, a share of the room, `'fit'` (as wide as the widest cell of
 * any row, on any page), or a share of the table.
 */
export function dataTable<R, T>(props: DataTableProps<R, T>): Node<T> {
  const {
    columns,
    rows,
    cells,
    stripes,
    selected,
    headerTone = 'heading',
    page,
    perPage,
    pager,
    rowHeight,
    gap = 'xs',
    gapAcross = 'm',
    empty,
    sort,
    filter,
    ...box
  } = props;
  const shared: SharedTracks = { widest: [] };
  const tracks = columns.map((one) => one.width ?? { share: 1 });
  const stripe: Named<SurfaceName> | Surface | undefined =
    stripes === true ? 'stripe' : stripes === false ? undefined : stripes;
  // Each cell as tall as its row, what is in it centred up and down: words beside a picture, or in a row of a set height.
  const cell = (child: Child<T>, c: number): Node<T> => {
    const align = columns[c]?.align;
    return row<T>(
      {
        align: 'center',
        justify: align === 'end' ? 'end' : align === 'center' ? 'center' : 'start',
        height: 'grow',
      },
      child,
    );
  };
  const line = (children: readonly Child<T>[], more: StackProps): Node<T> =>
    grid<T>(
      {
        columns: tracks,
        shared,
        gaps: [gapAcross, 0],
        width: 'grow',
        pad: { x: 's' },
        ...(more.height !== undefined && typeof more.height === 'number'
          ? { rowHeight: more.height }
          : {}),
        ...more,
      },
      columns.map((_c, c) => cell(children[c], c)),
    );
  const title = (one: TableColumn, c: number): Child<T> => {
    if (one.title === undefined) return undefined;
    if (!sort || one.sortable === false) return text(one.title, { tone: headerTone });
    // The client's words cannot be measured: as wide as a title of theirs is given beside its arrow.
    const words = typeof one.title !== 'string' ? { width: 100 } : {};
    const sorted = sort.by === c;
    return row<T>(
      { gap: 'xs', align: 'center', name: 'sort' },
      button(sort.press(c), {
        look: 'link',
        labelTone: headerTone,
        label:
          typeof one.title === 'string'
            ? one.title
            : text(one.title, { tone: headerTone, ...words }),
      }),
      sorted && lookImage(sort.ascending ? 'up' : 'down'),
    );
  };
  const header = columns.some((one) => one.title !== undefined)
    ? line(
        columns.map((one, c) => title(one, c)),
        { name: 'header' },
      )
    : undefined;
  const filtering =
    filter &&
    row<T>(
      { gap: 'm', align: 'center', width: 'grow', name: 'filter' },
      entry(filter.name, filter.value !== undefined ? { value: filter.value } : {}),
      button(filter.press, {
        look: 'okay',
        ...(filter.label !== undefined ? { label: filter.label } : {}),
      }),
    );
  const body: ListProps<R, T> = {
    name: 'rows',
    height: 'grow',
    items: rows,
    gap,
    row: (one, i) => {
      const lit = selected?.(one, i) === true;
      const surface = lit ? 'selected' : stripe !== undefined && i % 2 === 1 ? stripe : undefined;
      return line(cells(one, i), {
        ...(surface !== undefined ? { surface } : {}),
        ...(rowHeight !== undefined ? { height: rowHeight } : {}),
      });
    },
    ...(page !== undefined ? { page } : {}),
    ...(perPage !== undefined ? { perPage } : {}),
    ...(pager !== undefined ? { pager } : {}),
    ...(rowHeight !== undefined ? { rowHeight } : {}),
    ...(empty !== undefined ? { empty } : {}),
  };
  // As big as the room it is given, so its rows fill it and go on over pages.
  return column<T>(
    { gap: 's', name: 'table', width: 'grow', height: 'grow', ...box },
    filtering,
    header,
    header && divider(),
    list(body),
  );
}

/** How a table is shown: the column sorted by and which way, what it is filtered by, and the page. */
export interface TableView {
  sort: number;
  ascending: boolean;
  filter: string;
  page: number;
}

/** What a table's titles, filter and pager stand for (`tableTurn` makes the next view of one). */
export type TablePress = { sort: number } | { filter: true } | { page: number };

/**
 * A table's rows as a view shows them: those the filter matches (all, if it
 * is empty or there is no `matches`), sorted by the column's `compare` (kept
 * in their order where it has none), reversed where descending.
 */
export function tableRows<R>(
  rows: readonly R[],
  view: Pick<TableView, 'sort' | 'ascending' | 'filter'>,
  options: {
    compare?: readonly (((a: R, b: R) => number) | undefined)[];
    matches?: (row: R, filter: string) => boolean;
  } = {},
): R[] {
  const filter = view.filter.trim();
  const kept =
    filter && options.matches ? rows.filter((one) => options.matches!(one, filter)) : [...rows];
  const compare = options.compare?.[view.sort];
  if (compare) kept.sort(compare);
  return view.ascending ? kept : kept.reverse();
}

/**
 * The view after a press of a table's: a title sorts by its column (again,
 * the other way), the filter takes what was typed, a page turns to it.
 * Sorting or filtering goes back to the first page. Another column is sorted
 * ascending, or the way the table was sorted with `keepDirection` (the
 * guild window's lists, as the game's).
 */
export function tableTurn(
  view: TableView,
  pressed: TablePress,
  typed = view.filter,
  options: { keepDirection?: boolean } = {},
): TableView {
  if ('sort' in pressed)
    return {
      ...view,
      sort: pressed.sort,
      ascending:
        pressed.sort === view.sort
          ? !view.ascending
          : options.keepDirection
            ? view.ascending
            : true,
      page: 0,
    };
  if ('filter' in pressed) return { ...view, filter: typed.trim(), page: 0 };
  return { ...view, page: pressed.page };
}
