import { art, fonts, type CanvasPart, type Thing } from '@uojs/server/scripting';
import { Sheet, type Art } from './sheet.ts';
import {
  color15,
  lookOf,
  rgbOf15,
  spaceOf,
  standard,
  surfaceOf,
  themeOf,
  toneOf,
  type ComposedFrame,
  type LookName,
  type Named,
  type Space,
  type SpaceName,
  type Surface,
  type SurfaceName,
  type TextSize,
  type Theme,
  type ThemeRef,
  type Tone,
  type ToneName,
} from './theme.ts';

export type { Surface } from './theme.ts';

/**
 * Windows laid out by the server: a window is boxes inside boxes. A box
 * stacks its children down (`column`) or across (`row`), with `gap` between
 * them and `pad` inside. Each box is as big as its content unless it is told
 * to `grow` (take the room left) or given a size. Nobody writes an x or a y
 * unless they want to (`place`, `raw`).
 *
 * Sizes go down from the window, sizes come up from what is in it, and the
 * box above says where each goes. Words are measured in the client's fonts
 * and pictures by the client's art (`fonts`, `art`), so a box fits its words
 * as the client will draw them.
 *
 * How it looks comes from its theme (theme.ts): the window's frame, the
 * surfaces, the tones of words, the looks of buttons and the room between,
 * each by name. A window names its theme, or is in the shard's.
 *
 * A window is laid out onto a Sheet, part by part in the order the tree is
 * written: a box's surface before what is in it, a button's words after the
 * button. Everything a Sheet does (its typed buttons, `live`, ids kept for
 * macros) a laid-out window does.
 *
 * ```ts
 * const sheet = window<'ok' | 'cancel'>({ title: 'Are you sure?', width: 260, theme: 'stone' },
 *   text('The house will be gone for good.', { wrap: true }),
 *   row({ justify: 'between', width: 'grow' }, button('ok', { look: 'okay', label: 'Yes' }), button('cancel', { look: 'cancel', label: 'No' })),
 * );
 * const answer = await sheet.show(player);
 * ```
 */

// ---- the words for sizes ----------------------------------------------------------------------

/**
 * How big a box is along one way: so many pixels; `fit`, as big as what is
 * in it (the default for most); `grow`, its share of the room left (by its
 * `grow` weight, 1 if not said); or a share of the box it is in, `'50%'`.
 */
export type Length = number | 'fit' | 'grow' | `${number}%`;

/** Where a box goes across the way its box stacks: at the start, the centre, the end, or stretched over it. */
export type Align = 'start' | 'center' | 'end' | 'stretch';

/** Where what is in a box goes along the way it stacks, when there is room over: `between` spreads it out. */
export type Justify = 'start' | 'center' | 'end' | 'between';

/**
 * The room inside a box's edges: the same all round, or each side (`x` and
 * `y` both sides of a way), in pixels or the theme's room by name (`'m'`);
 * `'frame'` is as much as its surface's frame art leaves (its corners'
 * sizes), and `{ frame: n }` that and n more.
 */
export type Pad =
  | Space
  | 'frame'
  | { frame: Space }
  | { top?: Space; right?: Space; bottom?: Space; left?: Space; x?: Space; y?: Space };

/** Words of the script's own, or the client's by number with what fills their blanks. */
export type Words = string | { cliloc: number; args?: string };

/** What every box may say of itself. */
export interface BoxProps {
  width?: Length;
  height?: Length;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
  /** Its weight among those that grow; said alone, it grows along the way its box stacks. */
  grow?: number;
  /** Where it goes across its box, in place of the box's `align`. */
  self?: Align;
  /** Drawn before (lower) or after (higher) the others in its box: for a window moved here that must be sent as before. 0 if not said. */
  order?: number;
  /** What the layout report calls it. */
  name?: string;
}

/** What a box of boxes may say. */
export interface StackProps extends BoxProps {
  gap?: Space;
  pad?: Pad;
  align?: Align;
  justify?: Justify;
  /** What it is drawn on: a surface of its theme by name (`'inset'`), or one of its own. */
  surface?: Named<SurfaceName> | Surface;
  /** What is in it in another theme than the window's. */
  theme?: ThemeRef;
}

// ---- the tree ---------------------------------------------------------------------------------

const SPEC = Symbol('ui node');

/** A box of a window, whose buttons stand for values of type T. Made by the functions here. */
export interface Node<T> {
  readonly [SPEC]: Spec;
  /** Never there: what the type of its buttons' values is. */
  readonly buttons?: T;
}

/** What may be given as a box's children: boxes, lists of them, and nothing (false, null, undefined), which is left out. */
export type Child<T> = Node<T> | false | null | undefined | readonly Child<T>[];

type Rect = { x: number; y: number; width: number; height: number };

interface Emit {
  sheet: Sheet<unknown>;
  /** Drawn after everything else: what is on pages of its own. */
  deferred: (() => void)[];
  boxes: LaidBox[];
  pages: number;
}

interface LeafSpec {
  type: 'leaf';
  kind: string;
  props: BoxProps;
  /** How wide it is with nothing to hold it in. */
  fit(theme: Theme): number;
  /** How tall it is at a width. */
  heightAt(width: number, theme: Theme): number;
  draw(out: Emit, at: Rect, theme: Theme): void;
}
interface StackSpec {
  type: 'stack';
  /** `pages`: each child on a page of its own the client turns to, one over the other. */
  kind: 'row' | 'column' | 'layer' | 'pages';
  props: StackProps;
  children: Spec[];
}
/** A column's width: so many pixels, its share of what is left, as wide as its widest cell, or a share of the grid. */
export type Track = number | 'fit' | `${number}%` | { share: number };
/** Grids that share it give their columns that fit one width: the widest cell of any of them. */
export interface SharedTracks {
  widest: number[];
}
export interface GridProps extends StackProps {
  columns: readonly Track[];
  /** Between columns and between rows; or each, as [across, down]. */
  gaps?: readonly [across: Space, down: Space];
  /** Every row this tall; as tall as its tallest cell if not said. */
  rowHeight?: number;
  /** Shared with other grids (the rows of a table): their columns that fit are as wide as the widest cell of any. */
  shared?: SharedTracks;
}
interface GridSpec {
  type: 'grid';
  props: GridProps;
  children: Spec[];
}
export interface PlaceAt {
  x?: number;
  y?: number;
  right?: number;
  bottom?: number;
}
interface PlaceSpec {
  type: 'place';
  at: PlaceAt;
  props: BoxProps;
  child: Spec;
}
interface ListSpec {
  type: 'list';
  props: ListProps<unknown, unknown>;
}
type Spec = LeafSpec | StackSpec | GridSpec | PlaceSpec | ListSpec;

const node = <T>(spec: Spec): Node<T> => ({ [SPEC]: spec });

const flatten = <T>(children: readonly Child<T>[]): Spec[] => {
  const out: Spec[] = [];
  const walk = (child: Child<T>): void => {
    if (child === false || child === null || child === undefined) return;
    if (Array.isArray(child)) for (const one of child as readonly Child<T>[]) walk(one);
    else out.push((child as Node<T>)[SPEC]);
  };
  for (const child of children) walk(child);
  return out;
};

// ---- containers -------------------------------------------------------------------------------

/** Boxes one below the other. */
export function column<T>(props: StackProps, ...children: Child<T>[]): Node<T> {
  return node({ type: 'stack', kind: 'column', props, children: flatten(children) });
}

/** Boxes one beside the other. */
export function row<T>(props: StackProps, ...children: Child<T>[]): Node<T> {
  return node({ type: 'stack', kind: 'row', props, children: flatten(children) });
}

/** Boxes one over the other, each at the box's top left (or where `align` across and `justify` down put it): later ones drawn over. */
export function layer<T>(props: StackProps, ...children: Child<T>[]): Node<T> {
  return node({ type: 'stack', kind: 'layer', props, children: flatten(children) });
}

/**
 * Boxes each on a page of its own, which the client turns to without asking
 * the server (with `turn` buttons): laid out one over the other as a layer
 * is, each drawn after its page mark once everything else is drawn, so what
 * is outside them is on every page. The window opens on the first. One box
 * of pages (or list the client pages) to a window.
 */
export function pages<T>(props: StackProps, ...children: Child<T>[]): Node<T> {
  return node({ type: 'stack', kind: 'pages', props, children: flatten(children) });
}

/** A column on a surface: `panel({ surface: 'inset' }, ...)`. Its frame's insets are its padding unless it says. */
export function panel<T>(
  props: StackProps & { surface: Named<SurfaceName> | Surface },
  ...children: Child<T>[]
): Node<T> {
  return column(props, ...children);
}

/**
 * The surfaces of a window in layers, each a column with room inside it
 * (its frame's insets and the theme's `s` more, unless it says): `band`
 * under a header or toolbar, `rail` under what runs down the side, `well`
 * under what the window holds. Each theme says what they are drawn as.
 */
const layered =
  (surface: 'band' | 'rail' | 'well') =>
  <T>(props: StackProps, ...children: Child<T>[]): Node<T> =>
    column({ pad: { frame: 's' }, name: surface, ...props, surface }, ...children);

/** A column on the theme's `band`: under a window's header or toolbar. */
export const band = layered('band');
/** A column on the theme's `rail`: under what runs down a window's side (groups, tabs, a list to choose from). */
export const rail = layered('rail');
/** A column on the theme's `well`: under what a window holds. */
export const well = layered('well');

/** Cells in columns, row after row: each column a `Track`. */
export function grid<T>(props: GridProps, ...children: Child<T>[]): Node<T> {
  return node({ type: 'grid', props, children: flatten(children) });
}

/** A box put at a place in the box it is in, from its top left (`x`, `y`) or its bottom right (`right`, `bottom`), taking no room from the others. */
export function place<T>(at: PlaceAt, child: Node<T>, props: BoxProps = {}): Node<T> {
  return node({ type: 'place', at, props, child: child[SPEC] });
}

// ---- what is drawn ----------------------------------------------------------------------------

const leaf = <T>(
  kind: string,
  props: BoxProps,
  fit: (theme: Theme) => number,
  heightAt: (width: number, theme: Theme) => number,
  draw: (out: Emit, at: Rect, theme: Theme) => void,
): Node<T> => node({ type: 'leaf', kind, props, fit, heightAt, draw });

/** Room and nothing in it: as big as said, or the room left along its box's way if nothing is said. */
export function spacer(props: BoxProps = {}): Node<never> {
  const said = props.width !== undefined || props.height !== undefined || props.grow !== undefined;
  return leaf(
    'spacer',
    said ? props : { ...props, grow: 1 },
    () => 0,
    () => 0,
    () => undefined,
  );
}

/** What a line of words is said with. */
export interface TextProps extends BoxProps {
  /** The theme's tone the words are in (`'muted'`, `'bad'`): its hue for a line, its colour for markup and the client's words. `body` if nothing is said. */
  tone?: Named<ToneName>;
  /** How big: `big`, `body` or `small` (the client's fonts 0, 1 and 2). Anything but `body` is drawn as markup. The tone's if not said. */
  size?: TextSize;
  /** A colour of the client's for a line of words (a hue), in place of the tone's. */
  hue?: number;
  /**
   * Wrapped into lines as wide as the box (the client's markup box): as wide
   * as the room it is given unless said, as tall as its lines.
   */
  wrap?: boolean;
  /** Wrapped, no more than so many lines tall: what runs on is not shown (or scrolls, with `scroll`). */
  maxLines?: number;
  /** A line too long for its box is cut short where it runs over, with "…" (or "..." where the font has no glyph for it). */
  crop?: boolean;
  /** For wrapped words, the client's words by number, or markup: the colour, as a 15-bit one (as 0x7fff) or as '#rrggbb', in place of the tone's. */
  color?: number | `#${string}`;
  /** For wrapped words and the client's: on a backing, with a scrollbar if `scroll`. */
  back?: boolean;
  scroll?: boolean;
  /** For the client's words, how many lines tall (18 pixels each): 1 if not said. */
  lines?: number;
}

const HTML_LINE = 18;
/** The room the client keeps inside a markup box: 16 for its scrollbar, and 17 off its width and 4 all round on a backing (ClassicUO's HtmlControl). */
const htmlRoom = (props: {
  back?: boolean;
  scroll?: boolean;
}): { across: number; down: number } => ({
  across: (props.scroll ? 16 : 0) + (props.back ? 17 : 0),
  down: props.back ? 8 : 0,
});

/**
 * Words of the script's own made safe for the client's markup, which reads
 * no entities (`&lt;` is shown as it is written) and drops a `<` with what
 * follows it to the next `>`: a `<` is shown as "‹" where the font has it,
 * or left out.
 */
export const escapeMarkup = (words: string): string =>
  words.replaceAll('<', fonts.advance('‹') > 0 ? '‹' : '');

const rgbOf = (color: number | `#${string}`): string =>
  typeof color === 'string' ? color : rgbOf15(color);

/**
 * The same for a line drawn as markup (in a size of its own), which is
 * measured as the client draws it: the longest beginning of the words that
 * fits once `make` has made markup of it, with "…" after it.
 */
function croppedMarkup(line: string, width: number, make: (plain: string) => string): string {
  const wide = (plain: string): number => fonts.measure(make(plain), { html: true }).width;
  if (wide(line) <= width) return make(line);
  const ellipsis = fonts.advance('…') > 0 ? '…' : '...';
  const chars = [...line];
  const cut = (count: number): string => `${chars.slice(0, count).join('').trimEnd()}${ellipsis}`;
  let fits = 0;
  let over = chars.length;
  while (fits < over) {
    const middle = Math.ceil((fits + over) / 2);
    if (wide(cut(middle)) <= width) fits = middle;
    else over = middle - 1;
  }
  return make(cut(fits));
}

/** Cuts a line short to fit a width, with "…" (or "..." where the font has no glyph for it). */
function cropped(line: string, width: number): string {
  if (fonts.measure(line).width <= width) return line;
  const ellipsis = fonts.advance('…') > 0 ? '…' : '...';
  const room = width - fonts.measure(ellipsis).width;
  let used = 0;
  let cut = 0;
  for (const char of line) {
    const advance = fonts.advance(char);
    if (used + advance > room) break;
    used += advance;
    cut += char.length;
  }
  return `${line.slice(0, cut).trimEnd()}${ellipsis}`;
}

/** The tone words are in: the one said, or the theme's body. */
const toneFor = (theme: Theme, tone: string | undefined): Tone => toneOf(theme, tone ?? 'body');

/**
 * Whether words in the client's own colour must be given it: markup that
 * scrolls with no backing of its own, which the client draws in white where
 * no colour is said (ClassicUO's HtmlControl).
 */
const saysInk = (props: { scroll?: boolean; back?: boolean }): boolean =>
  props.scroll === true && props.back !== true;

/** Markup in a tone and a size: in the tone's colour (none for the client's own, unless `ink`), `<BIG>` or `<SMALL>` about it. */
function inTone(
  markup: string,
  tone: Tone | undefined,
  size: TextSize | undefined,
  color?: number | `#${string}`,
  ink = false,
): string {
  const sized =
    size === 'big'
      ? `<BIG>${markup}</BIG>`
      : size === 'small'
        ? `<SMALL>${markup}</SMALL>`
        : markup;
  const rgb =
    color !== undefined ? rgbOf(color) : tone && (!tone.native || ink) ? tone.rgb : undefined;
  return rgb !== undefined ? `<BASEFONT COLOR=${rgb}>${sized}</BASEFONT>` : sized;
}

/**
 * The 15-bit colour of the client's words in a tone: none for the client's
 * own, unless `ink` (then at least 1: the client reads 0 as none).
 */
const clilocColor = (tone: Tone, ink = false): number | undefined =>
  tone.native && !ink ? undefined : Math.max(ink ? 1 : 0, color15(tone.rgb));

/**
 * Words. A line of the script's words is the client's `text` (one line, in
 * the hue of its tone), as wide as it measures; `wrap` makes it a markup box
 * wrapped to its width and as tall as its lines (`maxLines` at the most), in
 * its tone's colour; `crop` cuts a line too long short; a `size` other than
 * the body's makes it markup in that font. The client's words by number
 * (`{ cliloc, args }`) are a box as wide as the room given and `lines` lines
 * tall, in the tone's colour: they cannot be measured.
 */
export function text(words: Words, props: TextProps = {}): Node<never> {
  if (typeof words !== 'string') {
    const lines = props.lines ?? 1;
    return leaf(
      'cliloc',
      { width: 'grow', ...props },
      () => 0,
      () => lines * HTML_LINE,
      (out, at, theme) => {
        const color =
          typeof props.color === 'number'
            ? props.color
            : typeof props.color === 'string'
              ? color15(props.color)
              : clilocColor(toneFor(theme, props.tone), saysInk(props));
        out.sheet.cliloc(at.x, at.y, at.width, at.height, words.cliloc, {
          ...(words.args !== undefined ? { args: words.args } : {}),
          ...(color !== undefined ? { color } : {}),
          ...(props.back !== undefined ? { back: props.back } : {}),
          ...(props.scroll !== undefined ? { scroll: props.scroll } : {}),
        });
      },
    );
  }
  const sizeOf = (theme: Theme): TextSize | undefined =>
    props.size ?? (props.tone !== undefined ? toneOf(theme, props.tone).size : undefined);
  if (props.wrap)
    return markupLeaf(
      'html',
      (theme) =>
        inTone(
          escapeMarkup(words),
          toneFor(theme, props.tone),
          sizeOf(theme),
          props.color,
          saysInk(props),
        ),
      { width: 'grow', ...props },
    );
  const line = words.replace(/\s+/g, ' ');
  const asMarkup = (theme: Theme): boolean => {
    const size = sizeOf(theme);
    return size !== undefined && size !== 'body';
  };
  const markupOf = (theme: Theme, plain: string): string =>
    inTone(escapeMarkup(plain), toneFor(theme, props.tone), sizeOf(theme), props.color);
  const markup = (theme: Theme): string => markupOf(theme, line);
  return leaf(
    'text',
    props,
    (theme) =>
      asMarkup(theme)
        ? fonts.measure(markup(theme), { html: true }).width
        : fonts.measure(line).width,
    (_w, theme) => (asMarkup(theme) ? HTML_LINE : fonts.measure(line).height),
    (out, at, theme) => {
      if (asMarkup(theme))
        return void out.sheet.html(
          at.x,
          at.y,
          at.width,
          at.height,
          props.crop
            ? croppedMarkup(line, at.width, (plain) => markupOf(theme, plain))
            : markup(theme),
        );
      const tone = toneFor(theme, props.tone);
      const hue = props.hue ?? (tone.native ? undefined : tone.hue);
      out.sheet.text(at.x, at.y, props.crop ? cropped(line, at.width) : line, hue);
    },
  );
}

/** A markup box: as wide as its longest line unless given a width, as tall as its lines (18 each, `maxLines` at the most). */
function markupLeaf(
  kind: string,
  markupOf: (theme: Theme) => string,
  props: TextProps,
): Node<never> {
  const room = htmlRoom(props);
  return leaf(
    kind,
    props,
    (theme) => fonts.measure(markupOf(theme), { html: true }).width + room.across,
    (width, theme) => {
      const lines = fonts.wrap(markupOf(theme), Math.max(1, width - room.across), {
        html: true,
      }).length;
      return Math.min(lines, props.maxLines ?? lines) * HTML_LINE + room.down;
    },
    (out, at, theme) =>
      void out.sheet.html(at.x, at.y, at.width, at.height, markupOf(theme), {
        ...(props.back !== undefined ? { back: props.back } : {}),
        ...(props.scroll !== undefined ? { scroll: props.scroll } : {}),
      }),
  );
}

/**
 * The client's markup, wrapped into a box: as wide as its longest line
 * unless given a width, as tall as its lines (18 each). In its `tone`'s
 * colour if one is said, or in the theme's body where that is not the
 * client's own; otherwise as written.
 */
export function html(markup: string, props: TextProps = {}): Node<never> {
  return markupLeaf(
    'html',
    (theme) => {
      const tone = toneFor(theme, props.tone);
      return props.tone !== undefined ||
        props.size !== undefined ||
        !tone.native ||
        props.color !== undefined ||
        saysInk(props)
        ? inTone(markup, tone, props.size, props.color, saysInk(props))
        : markup;
    },
    props,
  );
}

const gumpSize = (id: number): readonly [number, number] => art.gumpSize(id) ?? [0, 0];

/** One of the client's pictures for windows, as big as it is (or as said). */
export function image(picture: number, props: BoxProps & { hue?: number } = {}): Node<never> {
  return leaf(
    'image',
    props,
    () => gumpSize(picture)[0],
    () => gumpSize(picture)[1],
    (out, at) => void out.sheet.picture(at.x, at.y, picture, props.hue),
  );
}

/** One of the client's pictures for windows, tiled over the box: as big as it is said to be, or as it grows. */
export function tiled(picture: number, props: BoxProps = {}): Node<never> {
  return leaf(
    'tiled',
    props,
    () => 0,
    () => 0,
    (out, at) => void out.sheet.tiled(at.x, at.y, at.width, at.height, picture),
  );
}

/** A box drawn as a surface (the theme's by name, or one of its own), with nothing in it: as big as said. */
export function fill(surface: Named<SurfaceName> | Surface, props: BoxProps = {}): Node<never> {
  return leaf(
    'fill',
    props,
    () => 0,
    () => 0,
    (out, at, theme) => drawSurface(surfaceOf(theme, surface), out, at),
  );
}

/** A line across the box it is in (or down, in a row with `down`): the theme's divider, as thick as the theme says. */
export function divider(
  props: BoxProps & {
    surface?: Named<SurfaceName> | Surface;
    thickness?: number;
    down?: boolean;
  } = {},
): Node<never> {
  const { surface, thickness, down, ...box } = props;
  const thick = (theme: Theme): number => thickness ?? theme.divider.thickness;
  return leaf(
    'divider',
    down ? { height: 'grow', ...box } : { width: 'grow', ...box },
    (theme) => (down ? thick(theme) : 0),
    (_w, theme) => (down ? 0 : thick(theme)),
    (out, at, theme) => drawSurface(surfaceOf(theme, surface ?? theme.divider.surface), out, at),
  );
}

/** What a bar of progress says over itself: words, its value out of its most (`count`), or how far through it is (`percent`). */
export type ProgressLabel = Words | 'count' | 'percent';

/** A bar's count, "1,250 / 10,000": thousands marked, as the words beside it are. */
const countWords = (value: number, max: number): string =>
  `${value.toLocaleString('en-US')} / ${max.toLocaleString('en-US')}`;

/**
 * A bar of progress: the theme's `track` across the box, its `fill` as far
 * along as `value` is of `max`, and words over it, centred, if `label`. As
 * wide as the room given, and the theme's height, unless said.
 */
export function progress(
  value: number,
  max: number,
  props: BoxProps & {
    track?: Named<SurfaceName> | Surface;
    fill?: Named<SurfaceName> | Surface;
    label?: ProgressLabel;
    tone?: Named<ToneName>;
  } = {},
): Node<never> {
  const { track, fill: filled, label, tone, ...box } = props;
  const part = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return leaf(
    'progress',
    { width: 'grow', ...box },
    // No narrower than its words and a little room either side.
    () =>
      label === undefined || (typeof label === 'object' && 'cliloc' in label)
        ? 0
        : fonts.measure(
            label === 'count' ? countWords(value, max) : label === 'percent' ? '100%' : label,
          ).width + 8,
    (_w, theme) => theme.progress.height,
    (out, at, theme) => {
      drawSurface(surfaceOf(theme, track ?? 'track'), out, at);
      const along = Math.floor(at.width * part);
      if (along > 0) drawSurface(surfaceOf(theme, filled ?? 'fill'), out, { ...at, width: along });
      if (label === undefined) return;
      const said: Words =
        label === 'count'
          ? countWords(value, max)
          : label === 'percent'
            ? `${Math.floor(part * 100)}%`
            : label;
      if (typeof said === 'string') {
        // A line of the client's words, which it draws with a black border, so it reads over the track and the fill alike: white unless a tone is said.
        const size = fonts.measure(said);
        const hue = tone !== undefined ? toneFor(theme, tone).hue : PROGRESS_HUE;
        out.sheet.text(
          at.x + Math.floor((at.width - size.width) / 2),
          at.y + Math.floor((at.height - size.height) / 2),
          said,
          hue,
        );
      } else {
        // The client's words cannot be measured: a line of markup (18 tall, lest it be cut) centred on the bar.
        const words = toneFor(theme, tone);
        out.sheet.cliloc(
          at.x,
          at.y + Math.floor((at.height - HTML_LINE) / 2),
          at.width,
          Math.max(at.height, HTML_LINE),
          said.cliloc,
          {
            ...(said.args !== undefined ? { args: said.args } : {}),
            ...(clilocColor(words) !== undefined ? { color: clilocColor(words) as number } : {}),
          },
        );
      }
    },
  );
}

/** The hue of a bar of progress's words when no tone is said: white, which with the client's black border reads on any bar. */
const PROGRESS_HUE = 0x481;

/**
 * The picture of an item: as big as its art, or in a `box` of a size with
 * its drawn pixels in the box's centre. With `properties`, the thing (or its
 * serial, for a window drawn from a plain view) whose tooltip it shows.
 */
export function item(
  graphic: number,
  props: BoxProps & {
    hue?: number;
    properties?: Thing | number;
    box?: readonly [number, number];
  } = {},
): Node<never> {
  const size = (): readonly [number, number] => {
    if (props.box) return props.box;
    const bounds = art.itemBounds(graphic);
    return bounds ? [bounds.width, bounds.height] : [0, 0];
  };
  return leaf(
    'item',
    props,
    () => size()[0],
    () => size()[1],
    (out, at) => drawItem(out, at, graphic, props),
  );
}

/**
 * The box a list's (or a table's) pictures of items need, to give each
 * `item(graphic, { box })` and the rows `rowHeight`: as big as the biggest of
 * them is drawn, so that none reaches past its row, within `least` and
 * `most` (48 by 48 and 120 by 120 if not said). Big art (a statue, a
 * boat) makes the rows taller; small art keeps them even.
 */
export function itemBox(
  graphics: readonly number[],
  options: { least?: number; most?: number } = {},
): [width: number, height: number] {
  const [least, most] = [options.least ?? 48, options.most ?? 120];
  const sizes = graphics.map((graphic) => art.itemBounds(graphic)?.drawn);
  const side = (which: 'width' | 'height'): number =>
    Math.min(most, Math.max(least, ...sizes.map((one) => one?.[which] ?? 0)));
  return [side('width'), side('height')];
}

/** An item drawn at a box's corner, or with its drawn pixels in the box's centre where it is in a `box`. */
function drawItem(
  out: Emit,
  at: Rect,
  graphic: number,
  props: { hue?: number; properties?: Thing | number; box?: readonly [number, number] },
): void {
  let { x, y } = at;
  const bounds = props.box ? art.itemBounds(graphic) : undefined;
  if (bounds) {
    x += Math.floor((at.width - bounds.drawn.width) / 2) - bounds.drawn.x;
    y += Math.floor((at.height - bounds.drawn.height) / 2) - bounds.drawn.y;
  }
  out.sheet.item(x, y, graphic, {
    ...(props.hue !== undefined ? { hue: props.hue } : {}),
    ...(props.properties ? { properties: props.properties } : {}),
  });
}

/** The theme's swatch (the item a hue is shown on) in a hue, in a `box` of a size (44 by 32 if not said), its pixels centred. */
export function swatch(
  hue: number,
  props: BoxProps & { box?: readonly [number, number] } = {},
): Node<never> {
  const box = props.box ?? [44, 32];
  return leaf(
    'swatch',
    props,
    () => box[0],
    () => box[1],
    (out, at, theme) => drawItem(out, at, theme.swatch, { hue, box }),
  );
}

/** A label beside something: words, the client's words, or a box of one's own. */
export type Label<T> = Words | Node<T>;

/** How a label beside something is said. */
interface LabelProps extends BoxProps {
  gap?: Space;
  labelHue?: number;
  labelColor?: number;
  labelTone?: Named<ToneName>;
}

const labelled = <T>(control: Node<T>, label: Label<T> | undefined, props: LabelProps): Node<T> => {
  if (label === undefined) return control;
  const words =
    typeof label === 'string' || 'cliloc' in label
      ? text(label as Words, {
          ...(props.labelHue !== undefined ? { hue: props.labelHue } : {}),
          ...(props.labelColor !== undefined ? { color: props.labelColor } : {}),
          tone: props.labelTone ?? 'label',
        })
      : (label as Node<T>);
  const { gap = 5, labelHue: _hue, labelColor: _color, labelTone: _tone, ...box } = props;
  return row<T>({ gap, align: 'center', ...box }, control, words);
};

export interface ButtonProps<T> extends BoxProps {
  /** The theme's look for it (`'okay'`, `'cancel'`, `'next'`...): `pick`, the round arrow, if neither this nor `art` is said. */
  look?: Named<LookName>;
  /** Its pictures, up and pressed, in place of a look. */
  art?: Art;
  /** The number the client is told it by, kept for players' macros: the lowest not given if not said. */
  id?: number;
  /** The client's words, by number, shown when the pointer rests on it. */
  tooltip?: number;
  /** Words beside it, `gap` (5) to its right, in the theme's `label` tone (or `labelTone`, or `labelHue`; the client's words in `labelColor`). */
  label?: Label<T>;
  gap?: Space;
  labelHue?: number;
  labelColor?: number;
  labelTone?: Named<ToneName>;
}

const splitBox = (props: BoxProps & Record<string, unknown>): BoxProps => {
  const { width, height, minWidth, maxWidth, minHeight, maxHeight, grow, self, order, name } =
    props;
  const box: BoxProps = {};
  if (width !== undefined) box.width = width;
  if (height !== undefined) box.height = height;
  if (minWidth !== undefined) box.minWidth = minWidth;
  if (maxWidth !== undefined) box.maxWidth = maxWidth;
  if (minHeight !== undefined) box.minHeight = minHeight;
  if (maxHeight !== undefined) box.maxHeight = maxHeight;
  if (grow !== undefined) box.grow = grow;
  if (self !== undefined) box.self = self;
  if (order !== undefined) box.order = order;
  if (name !== undefined) box.name = name;
  return box;
};

const labelProps = (props: ButtonProps<unknown> & Record<string, unknown>): LabelProps => ({
  ...splitBox(props),
  ...(props.gap !== undefined ? { gap: props.gap } : {}),
  ...(props.labelHue !== undefined ? { labelHue: props.labelHue } : {}),
  ...(props.labelColor !== undefined ? { labelColor: props.labelColor } : {}),
  ...(props.labelTone !== undefined ? { labelTone: props.labelTone } : {}),
});

/** A button's pictures: its own, or its look's in the theme. */
const artOf = (theme: Theme, props: { art?: Art; look?: string }, look = 'pick'): Art =>
  props.art ?? lookOf(theme, props.look ?? look);

/**
 * A button standing for a value, which closes the window: as big as its
 * picture, with its words beside it if `label`. The answer says what it
 * stands for (`answer.pressed`).
 */
export function button<T>(value: T, props: ButtonProps<T> = {}): Node<T> {
  const box =
    props.label === undefined ? splitBox(props as BoxProps & Record<string, unknown>) : {};
  const control = leaf<T>(
    'button',
    box,
    (theme) => gumpSize(artOf(theme, props)[0])[0],
    (_w, theme) => gumpSize(artOf(theme, props)[0])[1],
    (out, at, theme) =>
      void (out.sheet as Sheet<T>).button(at.x, at.y, value, artOf(theme, props), {
        ...(props.id !== undefined ? { id: props.id } : {}),
        ...(props.tooltip !== undefined ? { tooltip: props.tooltip } : {}),
      }),
  );
  return props.label === undefined
    ? control
    : labelled(
        control,
        props.label,
        labelProps(props as ButtonProps<unknown> & Record<string, unknown>),
      );
}

/**
 * Words to press: a button of the theme's `link` look (the smallest the
 * client has: it draws no button of words alone) with the words beside it
 * in the theme's `link` tone.
 */
export function textButton<T>(
  value: T,
  words: Words,
  props: Omit<ButtonProps<T>, 'label'> = {},
): Node<T> {
  return button(value, { look: 'link', labelTone: 'link', ...props, label: words });
}

/** A button that turns to a page of the window (one the client turns itself) without closing it. */
export function turn<T = never>(
  page: number,
  props: Omit<ButtonProps<T>, 'id' | 'tooltip'> = {},
): Node<T> {
  const control = leaf<T>(
    'turn',
    props.label === undefined ? splitBox(props as BoxProps & Record<string, unknown>) : {},
    (theme) => gumpSize(artOf(theme, props)[0])[0],
    (_w, theme) => gumpSize(artOf(theme, props)[0])[1],
    (out, at, theme) => void out.sheet.turn(at.x, at.y, page, artOf(theme, props)),
  );
  return props.label === undefined
    ? control
    : labelled(
        control,
        props.label,
        labelProps(props as ButtonProps<unknown> & Record<string, unknown>),
      );
}

/** A look's picture, up (or `pressed`), drawn but not pressed: a tab that is open, a button that cannot be pressed now. */
export function lookImage(
  look: Named<LookName>,
  props: BoxProps & { pressed?: boolean; hue?: number } = {},
): Node<never> {
  const picture = (theme: Theme): number => lookOf(theme, look)[props.pressed ? 1 : 0];
  return leaf(
    'image',
    props,
    (theme) => gumpSize(picture(theme))[0],
    (_w, theme) => gumpSize(picture(theme))[1],
    (out, at, theme) => void out.sheet.picture(at.x, at.y, picture(theme), props.hue),
  );
}

/** As much room as a look's picture takes, with nothing in it: where a button would be in a row of ones that have it. */
export function blank(look: Named<LookName>, props: BoxProps = {}): Node<never> {
  return leaf(
    'blank',
    props,
    (theme) => gumpSize(lookOf(theme, look)[0])[0],
    (_w, theme) => gumpSize(lookOf(theme, look)[0])[1],
    () => undefined,
  );
}

const sameArt = (a: Art, b: Art): boolean => a[0] === b[0] && a[1] === b[1];
const CHECK: Art = [210, 211];
const RADIO: Art = [208, 209];

/** What a tick box or a round button may say. */
export interface SwitchProps<T> extends BoxProps {
  on?: boolean;
  /** Its pictures, off and on, in place of the theme's. */
  art?: Art;
  label?: Label<T>;
  gap?: Space;
  labelHue?: number;
  labelColor?: number;
  labelTone?: Named<ToneName>;
  /** The number the client is told it by (its switch), for a window that must send it as the game's did: the lowest not yet given, if not said. */
  id?: number;
}

/** A box to tick, under a name (`answer.on(name)`), with words beside it if `label`; in the theme's pictures. */
export function check<T = never>(name: string, props: SwitchProps<T> = {}): Node<T> {
  const pictures = (theme: Theme): Art => props.art ?? theme.check;
  const control = leaf<T>(
    'check',
    props.label === undefined ? splitBox(props as BoxProps & Record<string, unknown>) : {},
    (theme) => gumpSize(pictures(theme)[0])[0],
    (_w, theme) => gumpSize(pictures(theme)[0])[1],
    (out, at, theme) => {
      const drawn = pictures(theme);
      out.sheet.check(
        at.x,
        at.y,
        name,
        props.on,
        props.art || !sameArt(drawn, CHECK) ? drawn : undefined,
        props.id !== undefined ? { id: props.id } : {},
      );
    },
  );
  return labelled(
    control,
    props.label,
    labelProps(props as ButtonProps<unknown> & Record<string, unknown>),
  );
}

/** A round button: of those of one group only one is on, the one on named among `answer.checked`; in the theme's pictures. */
export function radio<T = never>(
  name: string,
  props: SwitchProps<T> & { group?: number } = {},
): Node<T> {
  const pictures = (theme: Theme): Art => props.art ?? theme.radio;
  const control = leaf<T>(
    'radio',
    props.label === undefined ? splitBox(props as BoxProps & Record<string, unknown>) : {},
    (theme) => gumpSize(pictures(theme)[0])[0],
    (_w, theme) => gumpSize(pictures(theme)[0])[1],
    (out, at, theme) => {
      const drawn = pictures(theme);
      out.sheet.radio(at.x, at.y, name, {
        ...(props.group !== undefined ? { group: props.group } : {}),
        ...(props.on !== undefined ? { on: props.on } : {}),
        ...(props.art || !sameArt(drawn, RADIO) ? { art: drawn } : {}),
        ...(props.id !== undefined ? { id: props.id } : {}),
      });
    },
  );
  return labelled(
    control,
    props.label,
    labelProps(props as ButtonProps<unknown> & Record<string, unknown>),
  );
}

/**
 * One of a group of choices, standing for a value of the script's own: of
 * a group only one is on, and the answer says which by its value
 * (`answer.choice(group)`); a round button in the theme's pictures.
 */
export function option<V, T = never>(group: string, value: V, props: SwitchProps<T> = {}): Node<T> {
  const pictures = (theme: Theme): Art => props.art ?? theme.radio;
  const control = leaf<T>(
    'option',
    props.label === undefined ? splitBox(props as BoxProps & Record<string, unknown>) : {},
    (theme) => gumpSize(pictures(theme)[0])[0],
    (_w, theme) => gumpSize(pictures(theme)[0])[1],
    (out, at, theme) => {
      const drawn = pictures(theme);
      out.sheet.option(at.x, at.y, group, value, {
        ...(props.on !== undefined ? { on: props.on } : {}),
        ...(props.art || !sameArt(drawn, RADIO) ? { art: drawn } : {}),
        ...(props.id !== undefined ? { id: props.id } : {}),
      });
    },
  );
  return labelled(
    control,
    props.label,
    labelProps(props as ButtonProps<unknown> & Record<string, unknown>),
  );
}

/**
 * A box to type in, its words coming back under its name (`answer.typed`):
 * as wide as the room given unless said, 20 tall; on the theme's entry frame
 * (or `surface`'s art; 0 for none), the box in from the frame's corner as
 * the theme says (2 across and 1 down), so 22 tall in all. `limit`: the most
 * letters that may be typed (the client stops there, and the answer is cut
 * to it); `hue`, what is typed is drawn in.
 */
export function entry(
  name: string,
  props: BoxProps & { value?: string; surface?: number; limit?: number; hue?: number } = {},
): Node<never> {
  const frameOf = (theme: Theme): number => props.surface ?? theme.entry.frame;
  return leaf(
    'entry',
    { width: 'grow', ...props },
    () => 0,
    (_w, theme) => (frameOf(theme) ? 20 + 2 * theme.entry.inset[1] : 20),
    (out, at, theme) => {
      const frame = frameOf(theme);
      const hue = props.hue ?? theme.entry.hue;
      const more = {
        ...(hue ? { hue } : {}),
        ...(props.limit !== undefined ? { limit: props.limit } : {}),
      };
      if (frame) {
        const [ix, iy] = theme.entry.inset;
        out.sheet.panel(at.x, at.y, at.width, at.height, frame);
        out.sheet.entry(at.x + ix, at.y + iy, at.width - 2 * ix, name, props.value, more);
      } else out.sheet.entry(at.x, at.y, at.width, name, props.value, more);
    },
  );
}

/** How far a Canvas part reaches, right and down, where it says. */
function reach(part: CanvasPart): [number, number] {
  if (!('x' in part)) return [0, 0];
  const size = ((): readonly [number, number] => {
    if ('panel' in part) return part.panel;
    if ('alpha' in part) return part.alpha;
    if ('tiled' in part || 'words' in part || 'cliloc' in part) return [part.width, part.height];
    if ('entry' in part) return [part.width, 20];
    if ('picture' in part) return gumpSize(part.picture);
    if ('button' in part || 'turn' in part) return gumpSize(part.art?.[0] ?? 4005);
    if ('radio' in part) return gumpSize(part.art?.[0] ?? 208);
    if ('check' in part) return gumpSize(part.art?.[0] ?? 210);
    if ('text' in part) return [fonts.measure(part.text).width, fonts.measure(part.text).height];
    return [0, 0];
  })();
  return [part.x + size[0], part.y + size[1]];
}

/**
 * Parts as a Canvas has them, placed from the box's top left: the way down
 * to the client's own parts inside a laid-out window (a frame composed of
 * pictures, kept as it was drawn). As big as said, or as far as its parts
 * reach. A button given this way is not answered: give buttons with `button`.
 */
export function raw(parts: readonly CanvasPart[], props: BoxProps = {}): Node<never> {
  const extent = (): [number, number] => {
    let [w, h] = [0, 0];
    for (const part of parts) {
      const [r, b] = reach(part);
      w = Math.max(w, r);
      h = Math.max(h, b);
    }
    return [w, h];
  };
  return leaf(
    'raw',
    props,
    () => extent()[0],
    () => extent()[1],
    (out, at) =>
      void out.sheet.add(
        ...parts.map((part) =>
          'x' in part ? { ...part, x: part.x + at.x, y: part.y + at.y } : part,
        ),
      ),
  );
}

/**
 * Parts placed by hand with a Sheet's own calls, buttons and all, from the
 * box's top left: a script's boxes in a slot of a window placed part for part
 * as the game's (laid over the whole Sheet, its corner is the window's, so
 * the parts go where the game puts them). As big as said, or as far as its
 * parts reach.
 *
 * ```ts
 * byHand<SlotPress>((s) =>
 *   s.panel(65, 400, 170, 26, 0x2486).button(67, 405, press('join'), [0x4b9, 0x4ba]),
 * );
 * ```
 */
export function byHand<T>(draw: (sheet: Sheet<T>) => void, props: BoxProps = {}): Node<T> {
  const extent = (): [number, number] => {
    const scratch = new Sheet<T>({ width: 0, height: 0 });
    draw(scratch);
    let [w, h] = [0, 0];
    for (const part of scratch.parts) {
      const [r, b] = reach(part);
      w = Math.max(w, r);
      h = Math.max(h, b);
    }
    return [w, h];
  };
  return leaf<T>(
    'by hand',
    props,
    () => extent()[0],
    () => extent()[1],
    (out, at) => {
      const sheet = out.sheet as Sheet<T>;
      // The window's own sheet, every part it is given moved to the box's corner: its buttons, options and limits are the window's.
      const moved = Object.create(sheet) as Sheet<T>;
      moved.add = (...parts: readonly CanvasPart[]) => {
        sheet.add(
          ...parts.map((part) =>
            'x' in part ? { ...part, x: part.x + at.x, y: part.y + at.y } : part,
          ),
        );
        return moved;
      };
      draw(moved);
    },
  );
}

// ---- lists ------------------------------------------------------------------------------------

/** The buttons that turn a list's pages: the theme's `back` and `next` looks unless their pictures are said. */
export type Pager<T> =
  /** Pages turned by the server: the window drawn again from the page each button stands for. */
  | { turn: (page: number) => T; previous?: Art; next?: Art }
  /** Pages the client turns itself, each laid out at once after its page mark: what is drawn after the list is on every page. */
  | { client: true; previous?: Art; next?: Art };

export interface ListProps<I, T> extends BoxProps {
  items: readonly I[];
  /** One box for each, laid out across the list's width. */
  row: (item: I, index: number) => Child<T>;
  /** How many to a page: so many, or as many as fit the list's height (`'fit'`, the default). */
  perPage?: number | 'fit';
  /** The page shown, from 0 (kept within the pages there are). For a client pager, the page it opens on is the first. */
  page?: number;
  /** Every row this tall: as tall as the tallest if not said. */
  rowHeight?: number;
  gap?: Space;
  pad?: Pad;
  surface?: Named<SurfaceName> | Surface;
  theme?: ThemeRef;
  pager?: Pager<T>;
  /** Shown where there is nothing in the list. */
  empty?: Child<T>;
}

/**
 * A list over pages: as many rows as fit the room it is given (`perPage:
 * 'fit'`), so it fills the room left in its window and goes on over pages
 * rather than growing past the most a window may be; or so many to a page.
 * Its pager draws the buttons to the page before and after at its foot.
 */
export function list<I, T>(props: ListProps<I, T>): Node<T> {
  // As wide as the room it is given, unless it says otherwise.
  return node({ type: 'list', props: { width: 'grow', ...props } as ListProps<unknown, unknown> });
}

// ---- the window -------------------------------------------------------------------------------

/**
 * The most a window may be unless said: 1000 by 700, a size that suits the
 * screen and that lists page within. A choice of layout, not a client's limit;
 * the packets hold far bigger.
 */
export const MOST_WINDOW: readonly [width: number, height: number] = [1000, 700];

export interface WindowProps<T = never> extends StackProps {
  width?: number | 'fit';
  height?: number | 'fit';
  /** The client's art for its frame, in place of its theme's: 0 for none. Its insets and the theme's `framePad` (8) more are its padding unless `pad` is said. */
  frame?: number;
  /** Words across its top, in the theme's title tone (centred where the theme says), before what is in it. */
  title?: Words;
  /** Its children stacked down (the default) or across. */
  direction?: 'column' | 'row';
  kind?: number;
  at?: readonly [x: number, y: number];
  closable?: boolean;
  /** Taken away after so many seconds if not answered first, told as a close (`SheetOptions.closeAfter`). */
  closeAfter?: number;
  /** The most it may be, which lists that fit page within: MOST_WINDOW's 1000 by 700 if not said. */
  most?: readonly [width: number, height: number];
  /**
   * A window in layers (any of these said): its `header` on the theme's
   * band across the top, its `rail` on the theme's rail down the left,
   * what it holds on the theme's well beside the rail, and its `footer`
   * across the bottom on the frame. `well: true` alone puts what it holds
   * on the well.
   */
  header?: Child<T>;
  rail?: Child<T>;
  footer?: Child<T>;
  well?: boolean;
}

/** One box as it was laid out: what it is, and where. For the preview's inspector and the checker; never sent. */
export interface LaidBox extends Rect {
  kind: string;
  name?: string;
  depth: number;
  /** The theme it was drawn in, where that is not its box's (the window's always says). */
  theme?: string;
  /** What it drew, a leaf: its parts of the canvas, from the first to before the last (`canvas.parts.slice(...parts)`). */
  parts?: readonly [first: number, end: number];
}

/** A window laid out: a Sheet, and the boxes it was laid out as. */
export class Laid<T> extends Sheet<T> {
  boxes: readonly LaidBox[] = [];
  /** How many pages the client turns it has (a client-paged list's, tabs'), if it has any. */
  pages = 0;
  /** The theme it was laid out in, by name. */
  theme = 'standard';
}

/**
 * The window's title as a box: in the title tone, centred if the theme says.
 * Words of the script's are made safe for the client's markup, as `text`'s
 * are: a title is often a name a player chose.
 */
function titleNode(title: Words, theme: Theme, at?: ComposedFrame['title']): Node<never> {
  const tone = theme.title.tone;
  if (typeof title !== 'string')
    return text(title, {
      name: 'title',
      tone,
      ...(at ? { width: at.width, height: at.height } : {}),
    });
  const safe = escapeMarkup(title);
  const markup = theme.title.center ? `<CENTER>${safe}</CENTER>` : safe;
  return html(markup, {
    name: 'title',
    ...(tone !== 'title' || !toneOf(theme, tone).native ? { tone } : {}),
    ...(at ? { width: at.width, height: at.height } : { width: 'grow' }),
  });
}

/**
 * A window: its children laid out down it (or across), on its theme's frame,
 * as big as they need (or as said, within `most`), and drawn onto a sheet
 * whose buttons stand for values of type T.
 */
export function window<T>(props: WindowProps<T>, ...children: Child<T>[]): Laid<T> {
  const theme = themeOf(props.theme);
  const composed =
    typeof theme.frame === 'number' || props.frame !== undefined ? undefined : theme.frame;
  const frame = props.frame ?? (typeof theme.frame === 'number' ? theme.frame : 0);
  const most = props.most ?? MOST_WINDOW;
  const titleAt = composed?.title;
  const title =
    props.title === undefined
      ? undefined
      : titleAt && composed
        ? place(
            { x: titleAt.x - composed.pad.left, y: titleAt.y - composed.pad.top },
            titleNode(props.title, theme, titleAt),
          )
        : titleNode(props.title, theme);
  const {
    width: _w,
    height: _h,
    frame: _f,
    title: _t,
    direction,
    kind,
    at,
    closable,
    closeAfter,
    most: _m,
    theme: _theme,
    header,
    rail: side,
    footer,
    well: inWell,
    ...stack
  } = props;
  // In layers: the header on the band, the rail and the well side by side, the footer under them.
  // A part said as nothing (`false`, `undefined`, an empty list) is not there: no band drawn empty.
  const has = (part: Child<T> | undefined): part is Child<T> =>
    part !== undefined && flatten([part]).length > 0;
  const layers = has(header) || has(side) || has(footer) || inWell;
  const body: Child<T>[] = layers
    ? [
        has(header) && band<T>({ name: 'header', width: 'grow', gap: stack.gap ?? 's' }, header),
        row<T>(
          { name: 'body', gap: stack.gap ?? 'm', align: 'stretch', width: 'grow', grow: 1 },
          has(side) && rail<T>({ gap: 's' }, side),
          well<T>({ gap: stack.gap ?? 's', grow: 1 }, ...children),
        ),
        has(footer) && row<T>({ name: 'footer', gap: 'm', align: 'center', width: 'grow' }, footer),
      ]
    : children;
  // The frame's room inside: its corners' sizes, or what its theme says of its art, and the theme's framePad more.
  const inset = frame && frame === theme.frame ? theme.frameInset : undefined;
  const pad: Pad = composed
    ? composed.pad
    : inset
      ? {
          top: inset.top + theme.framePad,
          right: inset.right + theme.framePad,
          bottom: inset.bottom + theme.framePad,
          left: inset.left + theme.framePad,
        }
      : frame
        ? { frame: theme.framePad }
        : 0;
  const least = composed?.least ?? [0, 0];
  const root: StackSpec = {
    type: 'stack',
    kind: direction ?? 'column',
    props: {
      pad,
      ...stack,
      ...(frame ? { surface: { resize: frame } } : {}),
    },
    children: flatten<T>([title, ...body]),
  };
  const tree = build(root, theme);
  const fitW = fitWidth(tree);
  const width =
    typeof props.width === 'number'
      ? Math.max(least[0], props.width)
      : Math.min(most[0], Math.max(40, least[0], fitW));
  sizeWidth(tree, width);
  const fitH = fitHeight(tree);
  const height =
    typeof props.height === 'number'
      ? Math.max(least[1], props.height)
      : Math.min(most[1], Math.max(40, least[1], fitH));
  sizeHeight(tree, height);
  position(tree, 0, 0);
  // The canvas's own frame is 5054 unless said: said only where it is another.
  const sheet = new Laid<T>({
    width,
    height,
    ...(props.frame !== undefined || frame !== 5054 ? { frame } : {}),
    ...(kind !== undefined ? { kind } : {}),
    ...(at !== undefined ? { at } : {}),
    ...(closable !== undefined ? { closable } : {}),
    ...(closeAfter !== undefined ? { closeAfter } : {}),
  });
  sheet.theme = theme.name;
  const out: Emit = { sheet: sheet as Sheet<unknown>, deferred: [], boxes: [], pages: 0 };
  // A frame of many pictures is drawn first, at the window's size; one of nine is the canvas's own.
  if (composed) sheet.add(...composed.parts(width, height));
  for (const child of ordered(tree.children)) draw(child, out, 1, tree.theme);
  for (const later of out.deferred) later();
  sheet.boxes = [
    { kind: 'window', x: 0, y: 0, width, height, depth: 0, theme: theme.name },
    ...out.boxes,
  ];
  sheet.pages = out.pages;
  return sheet;
}

/**
 * Lays a tree out at a place on a sheet of one's own, in a box of a size:
 * for a window drawn partly by hand, with one part laid out. In `theme`, or
 * the shard's if none is said.
 */
export function layOut<T>(
  sheet: Sheet<T>,
  at: Rect & { theme?: ThemeRef },
  ...children: Child<T>[]
): readonly LaidBox[] {
  const tree = build(
    { type: 'stack', kind: 'column', props: {}, children: flatten(children) },
    themeOf(at.theme),
  );
  fitWidth(tree);
  sizeWidth(tree, at.width);
  fitHeight(tree);
  sizeHeight(tree, at.height);
  position(tree, at.x, at.y);
  const out: Emit = { sheet: sheet as Sheet<unknown>, deferred: [], boxes: [], pages: 0 };
  draw(tree, out, 0);
  for (const later of out.deferred) later();
  return out.boxes;
}

/** The standard theme, for the classic looks: the game's windows as they were, whatever the shard's theme. */
export const CLASSIC: Theme = standard;

// ---- laying out -------------------------------------------------------------------------------

/** A box being laid out: its spec, its theme, its children, and its size and place once known. */
interface Box {
  spec: Spec;
  theme: Theme;
  children: Box[];
  fitW: number;
  fitH: number;
  w: number;
  h: number;
  x: number;
  y: number;
  /** A list's: its rows on the page shown, its pager, and what it shows. */
  list?: {
    rowHeight: number;
    /** Its pager's, and the gap above it. */
    pagerHeight: number;
    perPage: number;
    page: number;
    pages: number;
    rows: Box[];
    pager?: Box;
    /** Each page's rows, for a pager of the client's. */
    all?: Box[][];
    turns?: Box[][];
  };
  /** A list's row boxes as they were first made, by the item's place: each is made once, however often it is measured. */
  made?: (Box | undefined)[];
}

const ownTheme = (spec: Spec): ThemeRef | undefined =>
  spec.type === 'stack' || spec.type === 'grid' || spec.type === 'list'
    ? (spec.props as StackProps).theme
    : undefined;

const build = (spec: Spec, parent: Theme): Box => {
  const said = ownTheme(spec);
  const theme = said !== undefined ? themeOf(said) : parent;
  return {
    spec,
    theme,
    children:
      spec.type === 'stack' || spec.type === 'grid'
        ? spec.children.map((child) => build(child, theme))
        : spec.type === 'place'
          ? [build(spec.child, theme)]
          : [],
    fitW: 0,
    fitH: 0,
    w: 0,
    h: 0,
    x: 0,
    y: 0,
  };
};

const propsOf = (box: Box): BoxProps & Partial<StackProps> => box.spec.props as BoxProps;

const clamp = (n: number, min = 0, max = Number.POSITIVE_INFINITY): number =>
  Math.max(min, Math.min(max, n));

const percentOf = (length: Length | undefined): number | undefined =>
  typeof length === 'string' && length.endsWith('%')
    ? Number(length.slice(0, -1)) / 100
    : undefined;

/** Whether a box grows along a way, given the way its box stacks. */
function grows(box: Box, axis: 'w' | 'h', main: 'w' | 'h' | undefined): boolean {
  const p = propsOf(box);
  const length = axis === 'w' ? p.width : p.height;
  if (length === 'grow') return true;
  return length === undefined && p.grow !== undefined && axis === main;
}

/** A box's surface, its theme's by name resolved. */
const surfaceIn = (box: Box): Surface | undefined => {
  const said = (propsOf(box) as StackProps).surface;
  return said === undefined ? undefined : surfaceOf(box.theme, said);
};

const SPACE_NAMES: readonly string[] = ['xs', 's', 'm', 'l', 'xl'] satisfies readonly SpaceName[];

/** A box's padding, its frame's insets and its theme's room resolved. */
function padOf(box: Box): { top: number; right: number; bottom: number; left: number } {
  const p = propsOf(box) as StackProps;
  const surface = surfaceIn(box);
  const pad = p.pad ?? (surface && 'resize' in surface ? 'frame' : 0);
  const n = (space: Space | undefined): number => spaceOf(box.theme, space);
  if (typeof pad === 'number' || (typeof pad === 'string' && SPACE_NAMES.includes(pad))) {
    const all = n(pad as Space);
    return { top: all, right: all, bottom: all, left: all };
  }
  if (pad === 'frame' || (typeof pad === 'object' && 'frame' in pad)) {
    const more = pad === 'frame' ? 0 : n(pad.frame);
    const insets = surface && 'resize' in surface ? art.frameInsets(surface.resize) : undefined;
    return {
      top: (insets?.top ?? 0) + more,
      right: (insets?.right ?? 0) + more,
      bottom: (insets?.bottom ?? 0) + more,
      left: (insets?.left ?? 0) + more,
    };
  }
  const sides = pad as Exclude<Pad, Space | 'frame' | { frame: Space }>;
  return {
    top: n(sides.top ?? sides.y),
    right: n(sides.right ?? sides.x),
    bottom: n(sides.bottom ?? sides.y),
    left: n(sides.left ?? sides.x),
  };
}

const gapOf = (box: Box): number => spaceOf(box.theme, (propsOf(box) as StackProps).gap);
const inFlow = (box: Box): Box[] => box.children.filter((child) => child.spec.type !== 'place');

/** How big a box is along a way before the room is shared: as said, or as big as it fits. */
function base(box: Box, axis: 'w' | 'h'): number {
  const p = propsOf(box);
  const length = axis === 'w' ? p.width : p.height;
  const fit = axis === 'w' ? box.fitW : box.fitH;
  const n = typeof length === 'number' ? length : percentOf(length) !== undefined ? 0 : fit;
  return clamp(
    n,
    (axis === 'w' ? p.minWidth : p.minHeight) ?? 0,
    (axis === 'w' ? p.maxWidth : p.maxHeight) ?? Number.POSITIVE_INFINITY,
  );
}

/** Shares `room` among weights: whole pixels, what is left over given one each from the first. */
function share(room: number, weights: readonly number[]): number[] {
  const total = weights.reduce((sum, w) => sum + w, 0);
  if (total <= 0 || room <= 0) return weights.map(() => 0);
  const shares = weights.map((w) => Math.floor((room * w) / total));
  let left = room - shares.reduce((sum, s) => sum + s, 0);
  for (let i = 0; left > 0 && i < shares.length; i++)
    if ((weights[i] ?? 0) > 0) {
      shares[i] = (shares[i] ?? 0) + 1;
      left--;
    }
  return shares;
}

/** The widths of a grid's columns in a room. */
function trackWidths(box: Box, room: number | undefined): number[] {
  const p = box.spec.props as GridProps;
  const cells = inFlow(box);
  const count = p.columns.length;
  const widest = p.columns.map((_t, c) =>
    Math.max(0, ...cells.filter((_cell, i) => i % count === c).map((cell) => base(cell, 'w'))),
  );
  if (p.shared)
    widest.forEach((w, c) => {
      const most = Math.max(w, p.shared?.widest[c] ?? 0);
      (p.shared as SharedTracks).widest[c] = most;
      widest[c] = most;
    });
  const widths = p.columns.map((track, c) => {
    if (typeof track === 'number') return track;
    const pct = percentOf(track as Length);
    if (pct !== undefined) return room === undefined ? 0 : Math.floor(room * pct);
    if (track === 'fit') return widest[c] ?? 0;
    return room === undefined ? (widest[c] ?? 0) : 0;
  });
  if (room === undefined) return widths;
  const weights = p.columns.map((track) =>
    typeof track === 'object' && 'share' in track ? track.share : 0,
  );
  const left = room - widths.reduce((sum, w) => sum + w, 0);
  const shares = share(Math.max(0, left), weights);
  return widths.map((w, i) => w + (shares[i] ?? 0));
}

const gridGaps = (box: Box): [number, number] => {
  const p = box.spec.props as GridProps;
  return [spaceOf(box.theme, p.gaps?.[0] ?? p.gap), spaceOf(box.theme, p.gaps?.[1] ?? p.gap)];
};

/**
 * A list's row boxes for some of its items. A row is made of its item once
 * (the script's `row` is asked once for each) and measured again as often as
 * the list is: for its width, for its height, and on its page.
 */
function listRows(box: Box, spec: ListSpec, from: number, to: number): Box[] {
  const { items, row: draw } = spec.props;
  const made = (box.made ??= []);
  const rows: Box[] = [];
  for (let i = from; i < Math.min(to, items.length); i++)
    rows.push(
      (made[i] ??= build(
        {
          type: 'stack',
          kind: 'row',
          props: { align: 'center' },
          children: flatten([draw(items[i], i)]),
        },
        box.theme,
      )),
    );
  return rows;
}

/** The pager row of a list, for the buttons there are on a page. */
function pagerRow(
  box: Box,
  spec: ListSpec,
  page: number,
  pages: number,
  client: boolean,
): Box | undefined {
  const pager = spec.props.pager as Pager<unknown> | undefined;
  if (!pager) return undefined;
  const make = (to: number, pictures: Art | undefined, look: LookName): Node<unknown> =>
    client
      ? turn(to + 1, { ...(pictures ? { art: pictures } : { look }), name: 'pager' })
      : button((pager as { turn: (page: number) => unknown }).turn(to), {
          ...(pictures ? { art: pictures } : { look }),
          // The client's "Previous page" and "Next page", as the pointer rests on it.
          tooltip: to < page ? 1011067 : 1011066,
          name: 'pager',
        });
  const previous = page > 0 ? make(page - 1, pager.previous, 'back') : spacer({ width: 0 });
  const next = page < pages - 1 ? make(page + 1, pager.next, 'next') : spacer({ width: 0 });
  return build(
    row({ justify: 'between', width: 'grow', name: 'pager' }, previous, next)[SPEC],
    box.theme,
  );
}

/** Widths as boxes fit them, from the leaves up. */
function fitWidth(box: Box): number {
  const spec = box.spec;
  for (const child of box.children) fitWidth(child);
  let fit = 0;
  if (spec.type === 'leaf') fit = spec.fit(box.theme);
  else if (spec.type === 'place') fit = base(box.children[0] as Box, 'w');
  else if (spec.type === 'list') {
    // Every row, so a table's columns that fit are as wide as their widest cell on any page.
    const rows = listRows(box, spec, 0, spec.props.items.length);
    for (const one of rows) fitWidth(one);
    const pad = padOf(box);
    fit = Math.max(0, ...rows.map((one) => base(one, 'w'))) + pad.left + pad.right;
  } else {
    const pad = padOf(box);
    const flow = inFlow(box);
    if (spec.type === 'grid') {
      const widths = trackWidths(box, undefined);
      fit =
        widths.reduce((sum, w) => sum + w, 0) + Math.max(0, widths.length - 1) * gridGaps(box)[0];
    } else if (spec.kind === 'row')
      fit =
        flow.reduce((sum, c) => sum + base(c, 'w'), 0) + Math.max(0, flow.length - 1) * gapOf(box);
    else fit = Math.max(0, ...flow.map((c) => base(c, 'w')));
    fit += pad.left + pad.right;
  }
  box.fitW = fit;
  return fit;
}

/** Shares a stack's room along its way among what is in it: those said or fitted first, the rest by weight to those that grow. */
function spread(children: Box[], room: number, axis: 'w' | 'h', of: number): number[] {
  const sizes = children.map((child) => {
    const p = propsOf(child);
    const pct = percentOf(axis === 'w' ? p.width : p.height);
    return pct !== undefined ? Math.floor(of * pct) : base(child, axis);
  });
  const growing = children.map((child) => grows(child, axis, axis));
  const fixed = sizes.reduce((sum, s, i) => (growing[i] ? sum : sum + s), 0);
  const weights = children.map((child, i) => (growing[i] ? (propsOf(child).grow ?? 1) : 0));
  const shares = share(Math.max(0, room - fixed), weights);
  return sizes.map((s, i) => {
    if (!growing[i]) return s;
    const p = propsOf(children[i] as Box);
    return clamp(
      shares[i] ?? 0,
      (axis === 'w' ? p.minWidth : p.minHeight) ?? 0,
      (axis === 'w' ? p.maxWidth : p.maxHeight) ?? Number.POSITIVE_INFINITY,
    );
  });
}

/** Across a stack: as big as said or fitted, or the whole room where it grows or stretches. */
function across(child: Box, room: number, axis: 'w' | 'h', parentAlign: Align | undefined): number {
  const p = propsOf(child);
  const length = axis === 'w' ? p.width : p.height;
  const pct = percentOf(length);
  if (pct !== undefined) return Math.floor(room * pct);
  if (length === 'grow' || (length === undefined && (p.self ?? parentAlign) === 'stretch'))
    return clamp(
      room,
      (axis === 'w' ? p.minWidth : p.minHeight) ?? 0,
      (axis === 'w' ? p.maxWidth : p.maxHeight) ?? Number.POSITIVE_INFINITY,
    );
  // As big as it fits, but no bigger than the room it is in unless it says so in pixels: wrapped words fit on one long line.
  if (typeof length === 'number') return base(child, axis);
  return Math.max(
    (axis === 'w' ? p.minWidth : p.minHeight) ?? 0,
    Math.min(base(child, axis), room),
  );
}

/** Gives a box its width, and shares it among what is in it. */
function sizeWidth(box: Box, width: number): void {
  box.w = width;
  const spec = box.spec;
  if (spec.type === 'leaf') return;
  if (spec.type === 'place') {
    const child = box.children[0] as Box;
    sizeWidth(child, across(child, width, 'w', undefined));
    return;
  }
  const pad = padOf(box);
  const inner = Math.max(0, width - pad.left - pad.right);
  for (const placed of box.children.filter((c) => c.spec.type === 'place'))
    sizeWidth(placed, inner);
  if (spec.type === 'list') return; // its rows are made once its height is known
  const flow = inFlow(box);
  if (spec.type === 'grid') {
    const columns = (spec.props as GridProps).columns.length;
    const widths = trackWidths(box, inner - Math.max(0, columns - 1) * gridGaps(box)[0]);
    flow.forEach((cell, i) => {
      const track = widths[i % columns] ?? 0;
      const p = propsOf(cell);
      sizeWidth(
        cell,
        p.width === undefined ? track : Math.min(track, across(cell, track, 'w', 'stretch')),
      );
    });
    return;
  }
  if (spec.kind === 'row') {
    const room = inner - Math.max(0, flow.length - 1) * gapOf(box);
    spread(flow, room, 'w', inner).forEach((w, i) => sizeWidth(flow[i] as Box, w));
  } else {
    const align = (spec.props as StackProps).align;
    for (const child of flow) sizeWidth(child, across(child, inner, 'w', align));
  }
}

/** Heights as boxes fit them at their widths, from the leaves up. */
function fitHeight(box: Box): number {
  const spec = box.spec;
  for (const child of box.children) fitHeight(child);
  let fit = 0;
  const pad = spec.type === 'leaf' || spec.type === 'place' ? undefined : padOf(box);
  if (spec.type === 'leaf') fit = spec.heightAt(box.w, box.theme);
  else if (spec.type === 'place') fit = base(box.children[0] as Box, 'h');
  else if (spec.type === 'list') {
    const { items, perPage = 'fit' } = spec.props;
    const gap = spaceOf(box.theme, spec.props.gap);
    const inner = Math.max(0, box.w - (pad?.left ?? 0) - (pad?.right ?? 0));
    const rows = listRows(box, spec, 0, items.length);
    for (const one of rows) {
      fitWidth(one);
      sizeWidth(one, inner);
      fitHeight(one);
    }
    const rowHeight = spec.props.rowHeight ?? Math.max(0, ...rows.map((one) => base(one, 'h')));
    // So many to a page and more than a page of them: a page's room, and the pager's. Else room for what there is.
    const paged = perPage !== 'fit' && items.length > Math.max(1, perPage);
    const count = paged ? Math.max(1, perPage) : Math.max(1, items.length);
    const pager = pagerRow(box, spec, 0, 2, 'client' in (spec.props.pager ?? {}));
    let pagerHeight = 0;
    if (pager) {
      fitWidth(pager);
      sizeWidth(pager, inner);
      pagerHeight = fitHeight(pager) + gap;
    }
    // A list that fits is cut down to what the window may hold (`sizeHeight`), and its pager given room then.
    fit = count * rowHeight + Math.max(0, count - 1) * gap + (paged ? pagerHeight : 0);
    // Nothing in it: room for what is shown where there is nothing.
    if (items.length === 0 && spec.props.empty !== undefined)
      for (const empty of flatten([spec.props.empty])) {
        const one = build(empty, box.theme);
        fitWidth(one);
        sizeWidth(one, inner);
        fit = Math.max(fit, fitHeight(one));
      }
    box.list = { rowHeight, pagerHeight, perPage: count, page: 0, pages: 1, rows: [] };
  } else {
    const flow = inFlow(box);
    if (spec.type === 'grid')
      fit =
        gridRowHeights(box).reduce((sum, h) => sum + h, 0) +
        Math.max(0, Math.ceil(flow.length / (spec.props as GridProps).columns.length) - 1) *
          gridGaps(box)[1];
    else if (spec.kind === 'column')
      fit =
        flow.reduce((sum, c) => sum + base(c, 'h'), 0) + Math.max(0, flow.length - 1) * gapOf(box);
    else fit = Math.max(0, ...flow.map((c) => base(c, 'h')));
  }
  if (pad) fit += pad.top + pad.bottom;
  box.fitH = fit;
  return fit;
}

function gridRowHeights(box: Box): number[] {
  const p = box.spec.props as GridProps;
  const flow = inFlow(box);
  const rows = Math.ceil(flow.length / p.columns.length);
  return Array.from(
    { length: rows },
    (_r, r) =>
      p.rowHeight ??
      Math.max(
        0,
        ...flow.slice(r * p.columns.length, (r + 1) * p.columns.length).map((c) => base(c, 'h')),
      ),
  );
}

/** The least height a list that fits may be cut down to: a row and its pager. */
function leastList(box: Box): number {
  const pad = padOf(box);
  return (box.list?.rowHeight ?? 0) + (box.list?.pagerHeight ?? 0) + pad.top + pad.bottom;
}

/** Gives a box its height, and shares it among what is in it. */
function sizeHeight(box: Box, height: number): void {
  box.h = height;
  const spec = box.spec;
  if (spec.type === 'leaf') return;
  if (spec.type === 'place') {
    const child = box.children[0] as Box;
    sizeHeight(child, across(child, height, 'h', undefined));
    return;
  }
  const pad = padOf(box);
  const inner = Math.max(0, height - pad.top - pad.bottom);
  for (const placed of box.children.filter((c) => c.spec.type === 'place'))
    sizeHeight(placed, inner);
  if (spec.type === 'list') return void pageList(box, spec, inner);
  const flow = inFlow(box);
  if (spec.type === 'grid') {
    const heights = gridRowHeights(box);
    const columns = (spec.props as GridProps).columns.length;
    flow.forEach((cell, i) => {
      const h = heights[Math.floor(i / columns)] ?? 0;
      sizeHeight(
        cell,
        propsOf(cell).height === undefined
          ? Math.min(h, base(cell, 'h'))
          : across(cell, h, 'h', 'stretch'),
      );
    });
    return;
  }
  if (spec.kind === 'column') {
    const room = inner - Math.max(0, flow.length - 1) * gapOf(box);
    const sizes = spread(flow, room, 'h', inner);
    // Too tall for its room: lists that fit are cut down, the last first, to a row each at the least.
    let over = sizes.reduce((sum, s) => sum + s, 0) - room;
    for (let i = flow.length - 1; over > 0 && i >= 0; i--) {
      const child = flow[i] as Box;
      if (child.spec.type !== 'list' || (child.spec.props.perPage ?? 'fit') !== 'fit') continue;
      const cut = Math.min(over, (sizes[i] ?? 0) - leastList(child));
      if (cut <= 0) continue;
      sizes[i] = (sizes[i] ?? 0) - cut;
      over -= cut;
    }
    sizes.forEach((h, i) => sizeHeight(flow[i] as Box, h));
  } else {
    const align = (spec.props as StackProps).align;
    // One that grows is as tall as the room, within the least and the most it says, as in a column.
    for (const child of flow) sizeHeight(child, across(child, inner, 'h', align));
  }
}

/** Lays a list's page out in its height: as many rows as fit, the page asked for kept within the pages there are. */
function pageList(box: Box, spec: ListSpec, inner: number): void {
  const { items, perPage = 'fit', page = 0 } = spec.props;
  const gap = spaceOf(box.theme, spec.props.gap);
  const pad = padOf(box);
  const width = Math.max(0, box.w - pad.left - pad.right);
  const rowHeight = box.list?.rowHeight ?? 0;
  const client = 'client' in (spec.props.pager ?? {});
  const probe = pagerRow(box, spec, 0, 2, client);
  let pagerHeight = 0;
  if (probe) {
    fitWidth(probe);
    sizeWidth(probe, width);
    pagerHeight = fitHeight(probe) + gap;
  }
  // A list that fits shows every row where they all fit without a pager; else as many as fit beside it.
  const every = items.length * rowHeight + Math.max(0, items.length - 1) * gap;
  const count =
    perPage === 'fit'
      ? every <= inner
        ? Math.max(1, items.length)
        : Math.max(1, Math.floor((inner - pagerHeight + gap) / Math.max(1, rowHeight + gap)))
      : Math.max(1, perPage);
  const pages = Math.max(1, Math.ceil(items.length / count));
  const shown = Math.min(pages - 1, Math.max(0, Math.trunc(page)));
  const lay = (rows: Box[]): Box[] => {
    for (const one of rows) {
      fitWidth(one);
      sizeWidth(one, width);
      fitHeight(one);
      sizeHeight(one, rowHeight);
    }
    return rows;
  };
  const layPager = (at: number): Box | undefined => {
    const pager = pagerRow(box, spec, at, pages, client);
    if (!pager) return undefined;
    fitWidth(pager);
    sizeWidth(pager, width);
    sizeHeight(pager, fitHeight(pager));
    return pager;
  };
  box.list = { rowHeight, pagerHeight, perPage: count, page: shown, pages, rows: [] };
  if (client) {
    box.list.all = Array.from({ length: pages }, (_p, p) =>
      lay(listRows(box, spec, p * count, (p + 1) * count)),
    );
    box.list.turns = Array.from({ length: pages }, (_p, p) => {
      const pager = layPager(p);
      return pager ? [pager] : [];
    });
  } else {
    box.list.rows = lay(listRows(box, spec, shown * count, (shown + 1) * count));
    const pager = layPager(shown);
    if (pager) box.list.pager = pager;
  }
}

/** Where along a way each goes: from the start, the centre or the end, or spread out between. */
function along(
  sizes: readonly number[],
  room: number,
  gap: number,
  justify: Justify | undefined,
): number[] {
  const used = sizes.reduce((sum, s) => sum + s, 0) + Math.max(0, sizes.length - 1) * gap;
  const left = Math.max(0, room - used);
  let at = justify === 'center' ? Math.floor(left / 2) : justify === 'end' ? left : 0;
  // Spread out: what is over goes into the gaps between, a pixel more to the first where it does not share evenly.
  const extra =
    justify === 'between' && sizes.length > 1
      ? share(
          left,
          sizes.slice(1).map(() => 1),
        )
      : [];
  return sizes.map((s, i) => {
    const here = at;
    at += s + gap + (extra[i] ?? 0);
    return here;
  });
}

const offset = (size: number, room: number, align: Align | undefined): number =>
  align === 'center' ? Math.floor((room - size) / 2) : align === 'end' ? room - size : 0;

/** Puts a box at a place, and what is in it where it goes. */
function position(box: Box, x: number, y: number): void {
  box.x = x;
  box.y = y;
  const spec = box.spec;
  if (spec.type === 'leaf') return;
  if (spec.type === 'place') return void position(box.children[0] as Box, x, y);
  const pad = padOf(box);
  const left = x + pad.left;
  const top = y + pad.top;
  const innerW = Math.max(0, box.w - pad.left - pad.right);
  const innerH = Math.max(0, box.h - pad.top - pad.bottom);
  for (const placed of box.children.filter((c) => c.spec.type === 'place')) {
    const at = (placed.spec as PlaceSpec).at;
    const child = placed.children[0] as Box;
    position(
      placed,
      at.right !== undefined ? left + innerW - child.w - at.right : left + (at.x ?? 0),
      at.bottom !== undefined ? top + innerH - child.h - at.bottom : top + (at.y ?? 0),
    );
  }
  if (spec.type === 'list') {
    const list = box.list;
    if (!list) return;
    const gap = spaceOf(box.theme, spec.props.gap);
    const put = (rows: Box[], pager: Box | undefined): void => {
      rows.forEach((one, i) => position(one, left, top + i * (list.rowHeight + gap)));
      if (pager) position(pager, left, top + innerH - pager.h);
    };
    if (list.all) list.all.forEach((rows, p) => put(rows, list.turns?.[p]?.[0]));
    else put(list.rows, list.pager);
    return;
  }
  const flow = inFlow(box);
  const p = spec.props as StackProps;
  if (spec.type === 'grid') {
    const g = spec.props as GridProps;
    const [gapX, gapY] = gridGaps(box);
    const widths = trackWidths(box, innerW - Math.max(0, g.columns.length - 1) * gapX);
    const heights = gridRowHeights(box);
    const xs = along(widths, innerW, gapX, p.justify);
    const ys = along(heights, innerH, gapY, undefined);
    flow.forEach((cell, i) => {
      const c = i % g.columns.length;
      const r = Math.floor(i / g.columns.length);
      const align = propsOf(cell).self ?? p.align;
      position(
        cell,
        left + (xs[c] ?? 0) + offset(cell.w, widths[c] ?? 0, align),
        top + (ys[r] ?? 0),
      );
    });
    return;
  }
  if (spec.kind === 'layer' || spec.kind === 'pages') {
    for (const child of flow)
      position(
        child,
        left + offset(child.w, innerW, propsOf(child).self ?? p.align),
        top +
          offset(
            child.h,
            innerH,
            p.justify === 'between' ? 'start' : (p.justify as Align | undefined),
          ),
      );
    return;
  }
  const main = spec.kind === 'row' ? 'w' : 'h';
  const starts = along(
    flow.map((c) => c[main]),
    main === 'w' ? innerW : innerH,
    gapOf(box),
    p.justify,
  );
  flow.forEach((child, i) => {
    const align = propsOf(child).self ?? p.align;
    if (main === 'w')
      position(
        child,
        left + (starts[i] ?? 0),
        top + offset(child.h, innerH, align === 'stretch' ? 'start' : align),
      );
    else
      position(
        child,
        left + offset(child.w, innerW, align === 'stretch' ? 'start' : align),
        top + (starts[i] ?? 0),
      );
  });
}

// ---- drawing ----------------------------------------------------------------------------------

/** Children in the order they are drawn: by `order`, then as written. */
const ordered = (boxes: readonly Box[]): Box[] =>
  boxes
    .map((box, i) => ({ box, i, order: propsOf(box).order ?? 0 }))
    .sort((a, b) => a.order - b.order || a.i - b.i)
    .map(({ box }) => box);

/** A surface over a box: a frame stretched, a picture tiled (and faded straight after), a picture at its corner, a colour, or a see-through patch. */
function drawSurface(surface: Surface, out: Emit, at: Rect): void {
  if ('resize' in surface) out.sheet.panel(at.x, at.y, at.width, at.height, surface.resize);
  else if ('tiled' in surface) {
    out.sheet.tiled(at.x, at.y, at.width, at.height, surface.tiled);
    if (surface.alpha) out.sheet.alpha(at.x, at.y, at.width, at.height);
  } else if ('picture' in surface) out.sheet.picture(at.x, at.y, surface.picture, surface.hue);
  else if ('color' in surface) out.sheet.colour(at.x, at.y, at.width, at.height, surface.color);
  else out.sheet.alpha(at.x, at.y, at.width, at.height);
}

/** Where a client's pages are wanted twice in one window. */
const ONE_PAGED =
  'a window may have one box whose pages the client turns (a list paged by the client, or tabs)';

function draw(box: Box, out: Emit, depth: number, parent?: Theme): void {
  const spec = box.spec;
  const rect: Rect = { x: box.x, y: box.y, width: box.w, height: box.h };
  const kind = spec.type === 'leaf' || spec.type === 'stack' ? spec.kind : spec.type;
  const name = (spec.props as BoxProps).name;
  out.boxes.push({
    kind,
    ...(name !== undefined ? { name } : {}),
    ...rect,
    depth,
    ...(parent && parent !== box.theme ? { theme: box.theme.name } : {}),
  });
  if (spec.type === 'leaf') {
    const laid = out.boxes[out.boxes.length - 1] as LaidBox;
    const first = out.sheet.parts.length;
    spec.draw(out, rect, box.theme);
    if (out.sheet.parts.length > first) laid.parts = [first, out.sheet.parts.length];
    return;
  }
  if (spec.type === 'stack' || spec.type === 'grid' || spec.type === 'list') {
    const surface = surfaceIn(box);
    if (surface) drawSurface(surface, out, rect);
  }
  if (spec.type === 'list') {
    const list = box.list;
    if (!list) return;
    // Nothing in it: what is shown then, before any page's mark, so a list the client pages shows it too.
    if (spec.props.items.length === 0 && spec.props.empty)
      for (const empty of flatten([spec.props.empty])) {
        const one = build(empty, box.theme);
        fitWidth(one);
        sizeWidth(one, Math.max(0, box.w - padOf(box).left - padOf(box).right));
        fitHeight(one);
        sizeHeight(one, one.fitH);
        position(one, box.x + padOf(box).left, box.y + padOf(box).top);
        draw(one, out, depth + 1, box.theme);
      }
    for (const one of list.rows) draw(one, out, depth + 1, box.theme);
    if (list.pager) draw(list.pager, out, depth + 1, box.theme);
    const all = list.all;
    if (all) {
      // Pages the client turns: each after its mark, once everything on every page is drawn.
      if (out.pages > 0) throw new Error(ONE_PAGED);
      out.pages = all.length;
      out.deferred.push(() =>
        all.forEach((rows, p) => {
          out.sheet.page(p + 1);
          for (const one of rows) draw(one, out, depth + 1, box.theme);
          for (const pager of list.turns?.[p] ?? []) draw(pager, out, depth + 1, box.theme);
        }),
      );
    }
    return;
  }
  if (spec.type === 'stack' && spec.kind === 'pages') {
    const each = ordered(box.children);
    if (out.pages > 0) throw new Error(ONE_PAGED);
    out.pages = each.length;
    out.deferred.push(() =>
      each.forEach((child, p) => {
        out.sheet.page(p + 1);
        draw(child, out, depth + 1, box.theme);
      }),
    );
    return;
  }
  for (const child of ordered(box.children)) draw(child, out, depth + 1, box.theme);
}
