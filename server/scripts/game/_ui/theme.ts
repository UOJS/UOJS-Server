import type { CanvasPart } from '@uojs/server/scripting';
import type { Art } from './sheet.ts';

/**
 * Themes: how a laid-out window looks, apart from what is in it. A theme is
 * named values ("tokens") over the client's art and colours: the window's
 * frame, the surfaces boxes are drawn on, the tones words are drawn in, the
 * looks of buttons, the tick box and round button, the box to type in, and
 * the room between things. A window says which theme it is in (`window({
 * theme: 'stone' })`), or is in the shard's (the `windows` system's setting),
 * and a box may put what is in it in another (`column({ theme: 'dark' })`).
 * Scripts name tokens (`tone: 'muted'`, `look: 'cancel'`, `surface: 'inset'`,
 * `gap: 'm'`); a number of the script's own is taken anywhere instead.
 *
 * A colour is needed twice over in the client: as a hue (a number into the
 * client's table of colours: for a line of words, a picture, an item) and as
 * a colour of red, green and blue (for markup, `<BASEFONT COLOR=#rrggbb>`, and
 * as 15 bits of five each for the client's words by number). So every colour
 * here has both, chosen to look alike: `hue`, and `rgb`, from which its
 * 15-bit colour comes (`color15`).
 */

/** A colour of red, green and blue as markup has it: `'#rrggbb'`. */
export type Rgb = `#${string}`;

/**
 * A colour as both of the client's ways need it: a hue, and the same colour
 * in red, green and blue. `native`: the client's own colour for words said
 * with none (near black), which is sent as no colour at all; `rgb` says what
 * it looks like, for the preview.
 */
export interface Colour {
  hue: number;
  rgb: Rgb;
  native?: boolean;
}

/** How big words are: the client's unicode fonts 0 (`big`), 1 (`body`, the default) and 2 (`small`). */
export type TextSize = 'big' | 'body' | 'small';

/** A colour words are drawn in, and how big. */
export interface Tone extends Colour {
  size?: TextSize;
}

/** The tones every theme has. A theme may have more of its own. */
export type ToneName =
  | 'body'
  | 'title'
  | 'heading'
  | 'muted'
  | 'label'
  | 'link'
  | 'lit'
  | 'good'
  | 'bad'
  | 'warn'
  | 'gold';

/**
 * The surfaces every theme has. A window in layers is drawn on three of
 * them over its frame: `band` under its header, `rail` under what is down its
 * side, and `well` under what it holds (`window`'s `header`, `rail` and
 * `well`; or `band`, `rail` and `well` boxes anywhere).
 */
export type SurfaceName =
  | 'inset'
  | 'dark'
  | 'header'
  | 'stripe'
  | 'selected'
  | 'track'
  | 'fill'
  | 'divider'
  | 'band'
  | 'rail'
  | 'well';

/** The looks of buttons every theme has: each a picture up and a picture pressed. */
export type LookName =
  | 'okay'
  | 'cancel'
  | 'pick'
  | 'lit'
  | 'next'
  | 'back'
  | 'close'
  | 'small'
  | 'gem'
  | 'up'
  | 'down'
  | 'expand'
  | 'collapse'
  | 'danger'
  | 'link';

/** The room between things, smallest to largest. */
export type SpaceName = 'xs' | 's' | 'm' | 'l' | 'xl';

/** A number of pixels, or a theme's room by name. */
export type Space = number | SpaceName;

/** A token's name: one every theme has, or one a theme has of its own. */
export type Named<N extends string> = N | (string & {});

/**
 * What is drawn under a box: a frame of nine pictures stretched from the
 * client's art (`resize`: its corners' sizes are the box's padding unless it
 * says otherwise), a picture tiled over it (with `alpha`, faded see-through
 * as the dark panels are), a see-through patch alone, one picture at its
 * corner, or a box of one colour (`color`: a markup box whose backing is that
 * colour, which the client fills the box with; for stripes, highlights,
 * bars and lines in any colour without art).
 */
export type Surface =
  | { resize: number }
  | { tiled: number; alpha?: boolean }
  | { alpha: true }
  | { picture: number; hue?: number }
  | { color: Rgb };

/** Sides of a box, in pixels. */
export interface Sides {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * A window's frame drawn of many pictures rather than one frame of nine (the
 * Mondain's Legacy quest window's): the parts for a window of a size, the
 * room it leaves inside, and where the window's title goes on it.
 */
export interface ComposedFrame {
  parts(width: number, height: number): CanvasPart[];
  pad: Sides;
  /** Where the title is put, from the window's corner; in the flow at the top if not said. */
  title?: { x: number; y: number; width: number; height: number };
  /** The least size its pictures fit together at: a window in it is never smaller. */
  least?: readonly [width: number, height: number];
}

export interface Theme {
  readonly name: string;
  /** A line saying what it looks like, for the panel's theme page. */
  readonly description: string;
  /** The window's frame: a frame of nine pictures by its number (0 for none), or one of many pictures. */
  readonly frame: number | ComposedFrame;
  /** How much room there is inside a frame of nine pictures beyond its corners. */
  readonly framePad: number;
  /**
   * How far in from the window's edges its frame of nine pictures leaves
   * room, where that is not its corners' sizes: a frame whose corners are
   * mostly open paper (the scroll's, 114 by 140, whose paper starts 32 down).
   * `framePad` more is the window's padding.
   */
  readonly frameInset?: Sides;
  readonly surfaces: Readonly<Record<SurfaceName, Surface>> & Readonly<Record<string, Surface>>;
  readonly tones: Readonly<Record<ToneName, Tone>> & Readonly<Record<string, Tone>>;
  readonly buttons: Readonly<Record<LookName, Art>> & Readonly<Record<string, Art>>;
  /** The tick box's pictures, off and on. */
  readonly check: Art;
  /** The round button's pictures, off and on. */
  readonly radio: Art;
  /** The box to type in: its frame (0 for none), the hue of what is typed, and how far in from the frame's corner the box is. */
  readonly entry: {
    readonly frame: number;
    readonly hue: number;
    readonly inset: readonly [x: number, y: number];
  };
  /** A line across: what it is drawn as, and how thick. */
  readonly divider: { readonly surface: SurfaceName | Surface; readonly thickness: number };
  /** A bar of progress: how tall, unless said. */
  readonly progress: { readonly height: number };
  /** The title across a window's top: its tone, and whether it is centred. */
  readonly title: { readonly tone: Named<ToneName>; readonly center: boolean };
  /** The item a hue picker shows each hue on. */
  readonly swatch: number;
  readonly space: Readonly<Record<SpaceName, number>>;
  /** The least a row with something to press in it should be. */
  readonly rowHeight: number;
  /** This theme with some of its tokens changed: a new theme by another name. */
  extend(changes: ThemeChanges): Theme;
}

/** What may be changed of a theme to make another: a name, and any of its tokens (tones, surfaces, buttons and room one by one). */
export interface ThemeChanges {
  name: string;
  description?: string;
  frame?: number | ComposedFrame;
  framePad?: number;
  frameInset?: Sides;
  surfaces?: Readonly<Record<string, Surface>>;
  tones?: Readonly<Record<string, Tone>>;
  buttons?: Readonly<Record<string, Art>>;
  check?: Art;
  radio?: Art;
  entry?: Partial<Theme['entry']>;
  divider?: Partial<Theme['divider']>;
  progress?: Partial<Theme['progress']>;
  title?: Partial<Theme['title']>;
  swatch?: number;
  space?: Partial<Record<SpaceName, number>>;
  rowHeight?: number;
}

/** What makes a theme: everything, but `extend`. */
export type ThemeSpec = Omit<Theme, 'extend'>;

/** A theme, or one by its name. */
export type ThemeRef = string | Theme;

// ---- colours ----------------------------------------------------------------------------------

/** A colour's 15 bits, five each of red, green and blue, as the client's words by number take it. */
export function color15(rgb: Rgb): number {
  const n = parseInt(rgb.slice(1, 7), 16);
  return (((n >> 19) & 31) << 10) | (((n >> 11) & 31) << 5) | ((n >> 3) & 31);
}

/** A colour of 15 bits as markup has it. */
export function rgbOf15(color: number): Rgb {
  const five = (shift: number): string =>
    Math.round((((color >> shift) & 31) * 255) / 31)
      .toString(16)
      .padStart(2, '0');
  return `#${five(10)}${five(5)}${five(0)}`;
}

/**
 * The colours the themes are made of, each a hue and its look in red, green
 * and blue. Each hue is one the client draws a line of words in looking like
 * its red, green and blue (ClassicUO draws a line in hue n in the 31st shade
 * of hues.mul's entry n): the layout checker's `theme-tone` rule holds them
 * to it against the client's table of hues. Some are the game's own (white
 * 0x481, pale 0x480); others were chosen as the nearest in the table.
 */
export const colours = {
  /** The client's own colour for words said with none: near black. */
  ink: { hue: 0, rgb: '#000000', native: true },
  white: { hue: 0x481, rgb: '#ffffff' },
  pale: { hue: 0x480, rgb: '#e8e8e8' },
  grey: { hue: 0x388, rgb: '#a5a5a5' },
  gold: { hue: 0x35, rgb: '#ffce42' },
  green: { hue: 0x44, rgb: '#42c642' },
  red: { hue: 0x44b, rgb: '#e62121' },
  blue: { hue: 0x552, rgb: '#5a84ff' },
  orange: { hue: 0x2b, rgb: '#ff8c21' },
  /** The scrolls' and papers' dark red-brown (15-bit 0x3442). */
  oxblood: { hue: 0xaa5, rgb: '#6b1010' },
  /** Near-black for words on paper (15-bit 0x0C63). */
  soot: { hue: 0x805, rgb: '#181818' },
  /** The dark red of a light window's warnings (15-bit 0x4000). */
  maroon: { hue: 0xabc, rgb: '#840000' },
  /** Mondain's Legacy's quest window: its light green words (15-bit 0x5F90), its dark green titles (0x2710) and its red (0x3C00). */
  leaf: { hue: 0x3c, rgb: '#bde684' },
  moss: { hue: 0x179, rgb: '#4ac584' },
  rust: { hue: 0xabc, rgb: '#7b0000' },
} as const satisfies Record<string, Colour>;

// ---- making themes ----------------------------------------------------------------------------

const merge = <V>(base: Readonly<Record<string, V>>, more?: Readonly<Record<string, V>>) => ({
  ...base,
  ...(more ?? {}),
});

/** A theme from all its tokens. */
export function theme(spec: ThemeSpec): Theme {
  const made: Theme = {
    ...spec,
    extend: (changes) => extendTheme(made, changes),
  };
  return Object.freeze(made);
}

/** A theme with some of another's tokens changed. */
export function extendTheme(base: Theme, changes: ThemeChanges): Theme {
  const { extend: _extend, frameInset: _inset, ...spec } = base;
  return theme({
    ...spec,
    name: changes.name,
    description: changes.description ?? base.description,
    frame: changes.frame ?? base.frame,
    framePad: changes.framePad ?? base.framePad,
    // A frame's insets go with its art: kept only while the frame is.
    ...(changes.frameInset !== undefined
      ? { frameInset: changes.frameInset }
      : changes.frame === undefined && base.frameInset !== undefined
        ? { frameInset: base.frameInset }
        : {}),
    surfaces: merge(base.surfaces, changes.surfaces) as Theme['surfaces'],
    tones: merge(base.tones, changes.tones) as Theme['tones'],
    buttons: merge(base.buttons, changes.buttons) as Theme['buttons'],
    check: changes.check ?? base.check,
    radio: changes.radio ?? base.radio,
    entry: { ...base.entry, ...(changes.entry ?? {}) },
    divider: { ...base.divider, ...(changes.divider ?? {}) },
    progress: { ...base.progress, ...(changes.progress ?? {}) },
    title: { ...base.title, ...(changes.title ?? {}) },
    swatch: changes.swatch ?? base.swatch,
    space: { ...base.space, ...(changes.space ?? {}) },
    rowHeight: changes.rowHeight ?? base.rowHeight,
  });
}

// ---- the themes -------------------------------------------------------------------------------

/** The buttons of the client's own windows that every theme starts from. */
const BUTTONS: Record<LookName, Art> = {
  okay: [4023, 4025], // the tick in a circle
  cancel: [4017, 4019], // the cross in a circle
  pick: [4005, 4007], // the round arrow right
  lit: [4006, 4007], // the round arrow, pressed in: the choice in force
  next: [4005, 4007],
  back: [4014, 4016], // the round arrow left
  close: [4017, 4019],
  small: [5220, 5220], // the small square
  gem: [2103, 2104], // the small gem, as runebooks have
  up: [0x15e0, 0x15e4], // the small arrows: up, down, right
  down: [0x15e2, 0x15e6],
  expand: [0x15e1, 0x15e5],
  collapse: [0x15e2, 0x15e6],
  danger: [4017, 4019],
  link: [2103, 2104],
};

/**
 * The standard look: the frame every window and canvas of UOJS has had when
 * none is said (5054, 0x13BE: grey, with a raised border), words in the
 * client's own colour. A window laid out with nothing said of its look is
 * sent exactly as it was before themes.
 */
export const standard = theme({
  name: 'standard',
  description:
    "UOJS's own look when none is said: the grey frame (5054), the client's own colour for words, the round buttons.",
  frame: 5054,
  framePad: 8,
  surfaces: {
    inset: { resize: 3000 }, // a plain light inset
    dark: { tiled: 2624, alpha: true }, // the dark see-through panel
    header: { tiled: 2624, alpha: true },
    stripe: { color: '#d6d6d6' },
    selected: { color: '#ffe7a5' },
    track: { color: '#303030' },
    fill: { color: '#42c642' },
    divider: { color: '#4a4a4a' },
    band: { resize: 9350 }, // the light box
    rail: { resize: 9350 },
    well: { resize: 3000 }, // light paper
  },
  tones: {
    body: colours.ink,
    title: colours.ink,
    heading: colours.ink,
    muted: colours.grey,
    label: colours.ink,
    link: colours.blue,
    lit: colours.gold,
    good: colours.green,
    bad: colours.red,
    warn: colours.orange,
    gold: colours.gold,
  },
  buttons: BUTTONS,
  check: [210, 211],
  radio: [208, 209],
  entry: { frame: 9350, hue: 0, inset: [2, 1] }, // the light entry box
  divider: { surface: 'divider', thickness: 1 },
  progress: { height: 12 },
  title: { tone: 'title', center: true },
  swatch: 0x0fab, // a dye tub
  space: { xs: 2, s: 4, m: 8, l: 12, xl: 20 },
  rowHeight: 20,
});

/** Words in white on a dark frame. */
const LIGHT_ON_DARK = {
  body: colours.white,
  title: colours.white,
  heading: colours.gold,
  muted: colours.grey,
  label: colours.white,
  link: { hue: 0x64, rgb: '#84b5ff' },
  lit: colours.gold,
  good: colours.green,
  bad: { hue: 0x4a9, rgb: '#ff4242' },
  warn: colours.orange,
  gold: colours.gold,
} satisfies Record<ToneName, Tone>;

/** Words in dark ink on a light frame. */
const DARK_ON_LIGHT = {
  body: colours.ink,
  title: colours.oxblood,
  heading: colours.oxblood,
  muted: { hue: 0x3b2, rgb: '#5a5a5a' },
  label: colours.soot,
  link: { hue: 0xadf, rgb: '#10318c' },
  lit: colours.oxblood,
  good: { hue: 0x4f2, rgb: '#106b10' },
  bad: colours.maroon,
  warn: { hue: 0x5e4, rgb: '#9c4a00' },
  gold: { hue: 0x6b4, rgb: '#8c6310' },
} satisfies Record<ToneName, Tone>;

/** Tan paper with torn edges (9300, 0x2454), words in dark ink. (2600, once named for it, is grey stone with curled corners in the client's art.) */
export const parchment = standard.extend({
  name: 'parchment',
  description: 'Tan paper with torn edges (9300), words in dark ink and red-brown titles.',
  frame: 9300,
  tones: DARK_ON_LIGHT,
  surfaces: {
    stripe: { color: '#dec69c' },
    selected: { color: '#efd6a5' },
    divider: { color: '#6b1010' },
    track: { color: '#5a4229' },
    fill: { color: '#6b1010' },
    band: { color: '#dec69c' },
    rail: { color: '#dec69c' },
    well: { resize: 3000 },
  },
});

/** The scroll (9380, 0x24A4): a rolled scroll, words in soot and titles in red-brown, as the game's lore and fragment windows have. */
export const scroll = standard.extend({
  name: 'scroll',
  description:
    "An unrolled scroll (9380), the lore windows' look: near-black words, red-brown titles.",
  frame: 9380,
  // Its corners are 114 by 140, mostly paper: the rolls are 32 deep at the top and 30 at the foot, the edges 22 in.
  frameInset: { top: 32, right: 22, bottom: 30, left: 22 },
  tones: { ...DARK_ON_LIGHT, body: colours.soot },
  surfaces: {
    stripe: { color: '#e7d6ad' },
    selected: { color: '#f7e7bd' },
    divider: { color: '#6b1010' },
    track: { color: '#5a4229' },
    fill: { color: '#6b1010' },
    band: { color: '#efdfb5' },
    rail: { color: '#efdfb5' },
    well: { resize: 9300 }, // tan paper
  },
});

/** Grey stone (9200): white words, the look of the game's puzzle-room windows. */
export const stone = standard.extend({
  name: 'stone',
  description: 'Dark grey stone (9200), white words and gold headings.',
  frame: 9200,
  tones: LIGHT_ON_DARK,
  surfaces: {
    inset: { resize: 2620 }, // black with a grey border
    stripe: { color: '#4a4a4a' },
    selected: { color: '#6b5a29' },
    divider: { color: '#a5a5a5' },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { resize: 2620 },
  },
});

/** Light paper in a border of gold rings (302, 0x12E): black words, entries on the light box. (9260, once named for it, is grey in the client's art.) */
export const gold = standard.extend({
  name: 'gold',
  description: 'Light paper in a border of gold rings (302): black words.',
  frame: 302,
  tones: { ...DARK_ON_LIGHT, title: colours.ink, heading: { hue: 0x6b4, rgb: '#8c6310' } },
  surfaces: {
    inset: { resize: 9350 },
    stripe: { color: '#e7dec6' },
    selected: { color: '#f7e7a5' },
    divider: { tiled: 0x2711 }, // the guild windows' rule
    band: { color: '#e7dec6' },
    rail: { color: '#e7dec6' },
    well: { resize: 3000 },
  },
  divider: { thickness: 2 },
});

/** Dark (9270): a dark frame with a grey border, white words, dark see-through insets. */
export const dark = standard.extend({
  name: 'dark',
  description: 'A dark frame (9270) with white words; insets of the dark see-through panel (2624).',
  frame: 9270,
  tones: LIGHT_ON_DARK,
  surfaces: {
    inset: { tiled: 2624, alpha: true },
    stripe: { color: '#313131' },
    selected: { color: '#524210' },
    divider: { color: '#737373' },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { resize: 3600 }, // dark stone, bevelled
  },
});

/** High Seas' dark window (0x7752): white words, its own CANCEL and ACCEPT buttons (0x7747, 0x7746). */
export const highSeas = standard.extend({
  name: 'highSeas',
  description:
    "High Seas' dark window (0x7752), as its maps' fares and ships' windows: white words.",
  frame: 0x7752,
  tones: LIGHT_ON_DARK,
  buttons: { okay: [0x7746, 0x7746], cancel: [0x7747, 0x7747] },
  surfaces: {
    inset: { tiled: 2624, alpha: true },
    stripe: { color: '#29313a' },
    selected: { color: '#3a5263' },
    divider: { color: '#6b7b8c' },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { tiled: 2624, alpha: true },
  },
});

/** Slate (40000): a steel frame with rivets at its corners, white words, see-through dark wells. */
export const slate = standard.extend({
  name: 'slate',
  description:
    'A steel frame with riveted corners (40000), white words; its parts on see-through dark wells (2624).',
  frame: 40000,
  frameInset: { top: 12, right: 12, bottom: 12, left: 12 }, // its corners are mostly its dark inside
  tones: LIGHT_ON_DARK,
  surfaces: {
    inset: { tiled: 2624, alpha: true },
    stripe: { color: '#2a2a2a' },
    selected: { color: '#3a5263' },
    divider: { color: '#6b6b6b' },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { tiled: 2624, alpha: true },
  },
});

/** Gilded (39925): a dark frame with gold key-pattern corners, white words and gold headings, a dark bordered well. */
export const gilded = standard.extend({
  name: 'gilded',
  description:
    'A dark frame with gold key-pattern corners (39925), white words, gold headings; its table on a dark bordered panel (9270).',
  frame: 39925,
  frameInset: { top: 16, right: 16, bottom: 16, left: 16 }, // inside the gold corners
  tones: LIGHT_ON_DARK,
  surfaces: {
    inset: { resize: 9270 },
    stripe: { color: '#29293a' },
    selected: { color: '#524210' },
    divider: { color: '#8c7a4a' },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { resize: 9270 },
  },
});

/**
 * The Mondain's Legacy quest window's frame, for a window of a size: the
 * same pictures the quest engine draws (quests/ml-quests.ts), its lengths
 * stretched with the window. At 470 by 500 it is that window's exactly.
 */
export function mlQuestFrame(width: number, height: number): CanvasPart[] {
  const w = width;
  const h = height;
  return [
    { x: 50, y: 20, tiled: 0x1404, width: w - 70, height: h - 40 }, // the paper
    { x: 50, y: 29, tiled: 0x28dc, width: 30, height: h - 50 },
    { x: 34, y: 140, tiled: 0x242f, width: 17, height: h - 161 },
    { x: 48, y: 135, picture: 0x28ab },
    { x: -16, y: 285, picture: 0x28a2 },
    { x: 0, y: 10, picture: 0x28b5 },
    { x: 25, y: 0, picture: 0x28b4 },
    { x: 83, y: 15, tiled: 0x280a, width: w - 120, height: 15 },
    { x: 34, y: h - 21, picture: 0x2842 },
    { x: w - 28, y: h - 21, picture: 0x2840 },
    { x: 51, y: h - 21, tiled: 0x2775, width: w - 78, height: 17 },
    { x: w - 55, y: 29, tiled: 0xa2d, width: 44, height: h - 50 },
    { x: w - 55, y: 29, tiled: 0x28dc, width: 30, height: h - 50 },
    { x: w - 100, y: 50, picture: 0x589 }, // the emblem
    { x: w - 45, y: 0, picture: 0x28c9 },
    { x: 90, y: 33, picture: 0x232d },
    { x: 130, y: 65, tiled: 0x238d, width: 175, height: 1 }, // the line under the title
  ];
}

/** Mondain's Legacy's quest window: its frame of many pictures, light green words, dark green titles, its own buttons. */
export const mlQuest = standard.extend({
  name: 'mlQuest',
  description:
    "Mondain's Legacy's quest window: its composed frame, light green words, dark green titles, white header.",
  frame: {
    parts: mlQuestFrame,
    pad: { top: 70, right: 60, bottom: 45, left: 98 },
    title: { x: 130, y: 45, width: 270, height: 16 }, // the game's own quest window's: 16, short of a line of markup (the checker warns; one line of a title shows)
    // The title's box reaches 400 across, and the frame's lengths need room to stretch.
    least: [430, 320],
  },
  tones: {
    body: colours.leaf,
    title: colours.white,
    heading: colours.moss,
    muted: colours.grey,
    label: colours.white,
    link: colours.white,
    lit: colours.white,
    good: colours.moss,
    bad: colours.rust,
    warn: colours.orange,
    gold: colours.gold,
  },
  buttons: {
    okay: [0x2ee0, 0x2ee2], // ACCEPT
    cancel: [0x2ef2, 0x2ef4], // REFUSE
    close: [0x2eec, 0x2eee], // CLOSE
    next: [0x2ee9, 0x2eeb], // CONTINUE
    danger: [0x2ef5, 0x2ef7], // RESIGN
    pick: [0x26b0, 0x26b1], // a row's
  },
  surfaces: {
    stripe: { color: '#213121' }, // dark, under its light words
    selected: { color: '#315229' },
    divider: { tiled: 0x238d },
    fill: { color: '#4ac584' },
    // Dark see-through, as its band, rail and well: the standard's light inset cannot hold its light words.
    inset: { tiled: 2624, alpha: true },
    band: { tiled: 2624, alpha: true },
    rail: { tiled: 2624, alpha: true },
    well: { tiled: 2624, alpha: true },
  },
  title: { center: false },
});

// ---- which theme ------------------------------------------------------------------------------

const registry = new Map<string, Theme>();
let version = 0;

/** Makes a theme known by its name, in place of one of that name: a shard's own, or one of the game's changed. */
export function registerTheme(made: Theme): Theme {
  registry.set(made.name, made);
  version++;
  return made;
}

for (const made of [
  standard,
  parchment,
  scroll,
  stone,
  gold,
  dark,
  highSeas,
  slate,
  gilded,
  mlQuest,
])
  registerTheme(made);

/** Every theme known, the game's first. */
export const themes = (): readonly Theme[] => [...registry.values()];

/** How many times the themes have changed: what the panel's catalogue goes by. */
export const themesVersion = (): number => version;

/** A theme by its name, if there is one. */
export const themeNamed = (name: string): Theme | undefined => registry.get(name);

/** The shard's choice, asked each time a window is drawn. */
let chooser: (() => string | undefined) | undefined;
/** A theme every window is drawn in for a while (`withTheme`). */
let scoped: Theme | undefined;

/** How the shard's theme is found: the `windows` system's setting. Nothing to go back to the standard. */
export function useDefaultTheme(choose: (() => string | undefined) | undefined): void {
  chooser = choose;
}

/** The theme of a window that names none: the shard's, or the standard. */
export function defaultTheme(): Theme {
  if (scoped) return scoped;
  const name = chooser?.();
  return (
    (name !== undefined ? registry.get(name) : undefined) ?? registry.get('standard') ?? standard
  );
}

/** Draws with every window that names no theme in this one: for a preview of a window in each theme. */
export function withTheme<R>(ref: ThemeRef, draw: () => R): R {
  const before = scoped;
  scoped = themeOf(ref);
  try {
    return draw();
  } finally {
    scoped = before;
  }
}

/** A theme said by name or given, or the shard's if none is said. */
export function themeOf(ref?: ThemeRef): Theme {
  if (ref === undefined) return defaultTheme();
  if (typeof ref !== 'string') return ref;
  const found = registry.get(ref);
  if (!found)
    throw new Error(
      `there is no window theme called "${ref}" (there are ${[...registry.keys()].join(', ')})`,
    );
  return found;
}

// ---- reading tokens ---------------------------------------------------------------------------

/** Room as pixels: a number, or the theme's by name. */
export function spaceOf(t: Theme, space: Space | undefined): number {
  if (space === undefined) return 0;
  if (typeof space === 'number') return space;
  const n = t.space[space];
  if (n === undefined) throw new Error(`the theme "${t.name}" has no room called "${space}"`);
  return n;
}

export function toneOf(t: Theme, name: string): Tone {
  const tone = t.tones[name];
  if (!tone) throw new Error(`the theme "${t.name}" has no tone called "${name}"`);
  return tone;
}

export function surfaceOf(t: Theme, surface: Named<SurfaceName> | Surface): Surface {
  if (typeof surface !== 'string') return surface;
  const found = t.surfaces[surface];
  if (!found) throw new Error(`the theme "${t.name}" has no surface called "${surface}"`);
  return found;
}

export function lookOf(t: Theme, look: string): Art {
  const art = t.buttons[look];
  if (!art) throw new Error(`the theme "${t.name}" has no button look called "${look}"`);
  return art;
}

// ---- the catalogue ----------------------------------------------------------------------------

/** A theme as plain data, for the panel's theme page and the preview's renderer: a composed frame as its parts for a window of 470 by 500. */
export interface ThemeData {
  name: string;
  description: string;
  frame:
    | number
    | { parts: CanvasPart[]; pad: Sides; title?: ComposedFrame['title']; size: [number, number] };
  framePad: number;
  frameInset?: Sides;
  surfaces: Record<string, Surface>;
  tones: Record<string, Tone & { color15: number }>;
  buttons: Record<string, Art>;
  check: Art;
  radio: Art;
  entry: Theme['entry'];
  divider: Theme['divider'];
  progress: Theme['progress'];
  title: Theme['title'];
  swatch: number;
  space: Record<SpaceName, number>;
  rowHeight: number;
}

/** A theme as plain data. */
export function themeData(t: Theme): ThemeData {
  return {
    name: t.name,
    description: t.description,
    frame:
      typeof t.frame === 'number'
        ? t.frame
        : {
            parts: t.frame.parts(470, 500),
            pad: t.frame.pad,
            ...(t.frame.title ? { title: t.frame.title } : {}),
            size: [470, 500],
          },
    framePad: t.framePad,
    ...(t.frameInset ? { frameInset: t.frameInset } : {}),
    surfaces: { ...t.surfaces },
    tones: Object.fromEntries(
      Object.entries(t.tones).map(([name, tone]) => [
        name,
        { ...tone, color15: color15(tone.rgb) },
      ]),
    ),
    buttons: { ...t.buttons },
    check: t.check,
    radio: t.radio,
    entry: t.entry,
    divider: t.divider,
    progress: t.progress,
    title: t.title,
    swatch: t.swatch,
    space: { ...t.space },
    rowHeight: t.rowHeight,
  };
}
