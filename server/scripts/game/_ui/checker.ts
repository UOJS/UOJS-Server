import { art, fonts, type Canvas, type CanvasPart } from '@uojs/server/scripting';
import type { LaidBox } from './layout.ts';
import {
  WINDOWS_BRIDGE,
  previewSets,
  renderPreview,
  type RenderedPreview,
  type WindowsBridge,
} from './previews.ts';
import { colourFilled } from './sheet.ts';
import { rgbOf15, themeNamed, themeOf, type Rgb, type Theme, type ThemeRef } from './theme.ts';

/**
 * The layout checker: what is wrong with a window as the client will draw
 * it, found from the window as it is given to the server (its canvas) and,
 * for a laid-out one, the boxes it was laid out as. Each finding says what
 * is wrong, where (the part of the canvas, the box), and how it may be put
 * right. An `error` is a window the client draws wrongly (words cut off,
 * buttons over each other, words faded by a see-through patch laid after
 * them, a window too big for the client's packet); a `warning` is one that
 * may be meant but is worth a look (a button with nothing to say what it
 * does, words hard to read on what is under them, art off the window's edge).
 *
 *     const found = checkWindow(renderPreview('notice', 'words'));
 *     checkPreview('notice', 'words', { theme: 'stone' }).findings;
 *
 * What the client draws is ClassicUO's (protocol/src/gump-render.js follows
 * it): see each rule for the client's behaviour it stands on. Some rules need
 * what only the server has (the packet's size, the client's hues and the
 * pixels under words): the server's checks (src/admin/window-checks.ts) hand
 * them in as `CheckOptions`; without them those rules work from what the
 * window itself says (colour boxes under words, the theme's colours).
 */

/** How bad a finding is: an `error` is drawn wrongly by the client; a `warning` may be meant. */
export type Severity = 'error' | 'warning';

/** The rules, each a kind of finding. */
export type CheckRule =
  /** A line of words wider than the box it was laid out in. */
  | 'overflow'
  /** Wrapped words with more lines than their box shows, and no scroll bar. */
  | 'cut-off'
  /** Buttons, ticks, round buttons or boxes to type in over one another: a press may go to either. */
  | 'overlap'
  /** Something past the window's edge. */
  | 'outside'
  /** Words or something to press on the window frame's border. */
  | 'under-frame'
  /** Words, a button or a picture laid out before a see-through patch over them: ClassicUO fades them too. */
  | 'fade-order'
  /** Round buttons of a group with another group's between them. */
  | 'radio-split'
  /** Two buttons given the same number: the client answers only one of them. */
  | 'duplicate-id'
  /** A button turning to a page the window does not have. */
  | 'turn-page'
  /** A button a preview says leads to a preview that is not declared. */
  | 'lead'
  /** Too many bytes for the client's packet. */
  | 'packet'
  /** A button of a picture alone, with no words beside it, no item's picture beside, over or under it, and no tooltip. */
  | 'label'
  /** A markup box shorter than a line of markup (18). */
  | 'short-line'
  /** More than three tones of words in one window. */
  | 'tones'
  /** Words too near in lightness to what is under them. */
  | 'contrast'
  /** A box of one colour the client fills less of than its size. */
  | 'colour-box'
  /** A theme's tone whose hue and colour of red, green and blue do not look alike. */
  | 'theme-tone'
  /** What the client refuses or passes over: a command it does not know, a number it does not read (found drawing it). */
  | 'client'
  /** A picture the client's files do not have: it draws nothing there (found with the client's art). */
  | 'missing-art';

/** A box in pixels, from the window's top left. */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** One thing found wrong. */
export interface Finding {
  rule: CheckRule;
  severity: Severity;
  /** What is wrong, in a sentence. */
  message: string;
  /** How it may be put right. */
  hint: string;
  /** The part of the canvas it is (`canvas.parts[part]`); the first, where it is two. */
  part?: number;
  /** The other part, where it is two (overlapping buttons, a part faded and the patch fading it). */
  other?: number;
  /** The laid-out box it is (`boxes[box]`), where it was laid out. */
  box?: number;
  /** What the box is, and its name if it has one, for the reader. */
  node?: string;
  /**
   * The library's components of the game's own windows that drew its part
   * (`classicConfirm`, `selectionGrid`...), the innermost first: what the
   * game's own window does is known by its component.
   */
  components?: readonly string[];
  /** Where it is. */
  at?: Rect;
  /** The page it is on (0: every page). */
  page?: number;
}

/** What only the server knows, handed in by its checks (src/admin/window-checks.ts). */
export interface CheckOptions {
  /** The window's packets' sizes, in bytes: plain (0xB0, to clients before 5.0.0a) and compressed (0xDD). */
  sent?: { plain: number; compressed: number };
  /** The colour the client draws a line of words in, by the hue the window gives it (the client's table of hues). */
  hueRgb?: (hue: number) => Rgb | undefined;
  /** The colour under a box on a page, words left out (the pixels the client draws there, on average): nothing where it cannot be told. */
  backdrop?: (at: Rect, page: number) => Rgb | undefined;
}

/** A window drawn, as `renderPreview` gives it: its canvas, and (laid out) its boxes and theme. */
export type Drawn = Pick<RenderedPreview, 'canvas'> &
  Partial<Pick<RenderedPreview, 'boxes' | 'theme' | 'leads' | 'components'>>;

// ---- the client's numbers ---------------------------------------------------------------------

/** A line of markup is 18 tall (ClassicUO's MAX_HTML_TEXT_HEIGHT). */
const HTML_LINE = 18;

/**
 * How many lines of words are drawn, up to the last with any in it: the empty
 * lines after (the one a closing `</CENTER>` ends with, say) show nothing,
 * so cutting them off cuts nothing.
 */
function shownLines(lines: readonly { text: string }[]): number {
  let count = lines.length;
  while (count > 0 && (lines[count - 1] as { text: string }).text.trim() === '') count--;
  return count;
}
/** The most bytes a gump packet may be: its length is 16 bits. */
const MOST_BYTES = 0xffff;
/** Past this, a plain gump is near the most: worth a look. */
const NEAR_BYTES = 48 * 1024;
/** More tones than this in a window is busy. */
const MOST_TONES = 3;
/** The least contrast for words (WCAG's 4.5 to 1), for large words and titles (3 to 1), and below which words are hard to see at all. */
const CONTRAST_BODY = 4.5;
const CONTRAST_LARGE = 3;
const CONTRAST_UNREADABLE = 1.5;
/** How far from a button words may be and still say what it does. */
const LABEL_REACH = 48;
/** Two tones of words nearer than this (CIE76 ΔE) look alike: soot and the client's ink count as one. */
const ALIKE_DELTA = 12;
/** A tone whose hue and colour differ by more than this (CIE76 ΔE) do not look alike. */
const TONE_DELTA = 30;

/** Buttons whose pictures are words already: OKAY, CANCEL, APPLY and the like, which need nothing beside them. */
const WORD_BUTTONS = new Set([
  241, 242, 243, 247, 248, 249, 0x817, 0x818, 0x819, 0x81a, 0x81b, 0x81c, 0x7746, 0x7747, 0x2ee0,
  0x2ee2, 0x2ef2, 0x2ef4, 0x2eec, 0x2eee, 0x2ee9, 0x2eeb, 0x2ef5, 0x2ef7,
]);

// ---- the parts as the client places them -------------------------------------------------------

type Kind =
  | 'text'
  | 'words'
  | 'colour'
  | 'cliloc'
  | 'button'
  | 'turn'
  | 'entry'
  | 'check'
  | 'radio'
  | 'item'
  | 'picture'
  | 'tiled'
  | 'alpha'
  | 'panel';

/** A part placed, with its kind, its page and how far it reaches. */
interface Placed {
  index: number;
  kind: Kind;
  page: number;
  at: Rect;
  part: CanvasPart & { x: number; y: number };
}

const COLOUR_BOX = /^<BODY BGCOLOR=(#[0-9a-f]{6})>[\s]*(?:<BR>\s*)*<\/BODY>$/i;
const BASEFONT = /<BASEFONT\b[^>]*\bCOLOR=["']?(#[0-9a-f]{6})/i;

const sizeOf = (id: number): readonly [number, number] => art.gumpSize(id) ?? [0, 0];

function kindOf(part: CanvasPart & { x: number; y: number }): Kind {
  if ('text' in part) return 'text';
  if ('words' in part) return COLOUR_BOX.test(part.words) ? 'colour' : 'words';
  if ('cliloc' in part) return 'cliloc';
  if ('button' in part) return 'button';
  if ('turn' in part) return 'turn';
  if ('entry' in part) return 'entry';
  if ('check' in part) return 'check';
  if ('radio' in part) return 'radio';
  if ('item' in part) return 'item';
  if ('picture' in part) return 'picture';
  if ('tiled' in part) return 'tiled';
  if ('alpha' in part) return 'alpha';
  return 'panel';
}

function reachOf(part: CanvasPart & { x: number; y: number }, kind: Kind): Rect {
  const at = (width: number, height: number): Rect => ({ x: part.x, y: part.y, width, height });
  switch (kind) {
    case 'text': {
      const m = fonts.measure((part as { text: string }).text);
      // A cropped line is drawn no further than its box: as far as it measures, within it.
      const crop = (part as { crop?: readonly [number, number] }).crop;
      return crop
        ? at(Math.min(m.width, crop[0]), Math.min(m.height, crop[1]))
        : at(m.width, m.height);
    }
    case 'words':
    case 'colour':
    case 'cliloc':
    case 'tiled': {
      const p = part as { width: number; height: number };
      return at(p.width, p.height);
    }
    case 'entry':
      return at((part as { width: number }).width, 20);
    case 'button':
    case 'turn':
      return at(...sizeOf((part as { art?: readonly number[] }).art?.[0] ?? 4005));
    case 'check':
      return at(...sizeOf((part as { art?: readonly number[] }).art?.[0] ?? 210));
    case 'radio':
      return at(...sizeOf((part as { art?: readonly number[] }).art?.[0] ?? 208));
    case 'item': {
      const bounds = art.itemBounds((part as { item: number }).item);
      return at(bounds?.width ?? 0, bounds?.height ?? 0);
    }
    case 'picture':
      return at(...sizeOf((part as { picture: number }).picture));
    case 'alpha':
      return at(...(part as { alpha: readonly [number, number] }).alpha);
    default:
      return at(...(part as { panel: readonly [number, number] }).panel);
  }
}

/** The canvas's parts placed, in the order they are sent, each with the page it is on. */
function placeAll(canvas: Canvas): Placed[] {
  const placed: Placed[] = [];
  let page = 0;
  canvas.parts.forEach((part, index) => {
    if (!('x' in part)) {
      page = part.page;
      return;
    }
    const kind = kindOf(part);
    placed.push({ index, kind, page, at: reachOf(part, kind), part });
  });
  return placed;
}

const WORDS: ReadonlySet<Kind> = new Set(['text', 'words', 'cliloc']);
const PRESSED: ReadonlySet<Kind> = new Set(['button', 'turn', 'check', 'radio', 'entry']);
/** What ClassicUO draws with its alpha, and so fades under a see-through patch laid after it: frames, pictures, tiled pictures, buttons and lines of words. */
const FADED: ReadonlySet<Kind> = new Set(['text', 'button', 'turn', 'picture']);

const area = (r: Rect): number => Math.max(0, r.width) * Math.max(0, r.height);
const meet = (a: Rect, b: Rect): Rect => {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x,
    y,
    width: Math.min(a.x + a.width, b.x + b.width) - x,
    height: Math.min(a.y + a.height, b.y + b.height) - y,
  };
};
const overlaps = (a: Rect, b: Rect): boolean => {
  const m = meet(a, b);
  return m.width > 0 && m.height > 0;
};
/** Seen together: on the same page, or one of them on every page. */
const together = (a: Placed, b: Placed): boolean =>
  a.page === 0 || b.page === 0 || a.page === b.page;

// ---- colours ----------------------------------------------------------------------------------

const channels = (rgb: Rgb): [number, number, number] => {
  const n = parseInt(rgb.slice(1, 7), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const hex = (r: number, g: number, b: number): Rgb =>
  `#${[r, g, b]
    .map((c) =>
      Math.round(Math.max(0, Math.min(255, c)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** The relative luminance of a colour (WCAG 2). */
export function luminance(rgb: Rgb): number {
  const [r, g, b] = channels(rgb).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** The contrast of two colours, 1 (none) to 21 (black on white). */
export function contrast(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** How far apart two colours look (CIE76: the distance between them in CIELAB). */
export function colourDistance(a: Rgb, b: Rgb): number {
  const lab = (rgb: Rgb): [number, number, number] => {
    const [r, g, b2] = channels(rgb).map((c) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    const f = (t: number): number =>
      t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116;
    const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b2) / 0.95047);
    const y = f(0.2126 * r + 0.7152 * g + 0.0722 * b2);
    const z = f((0.0193 * r + 0.1192 * g + 0.9505 * b2) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  };
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
}

/** Half black over a colour: what a see-through patch makes of what is under it. */
const darkened = (rgb: Rgb): Rgb => {
  const [r, g, b] = channels(rgb);
  return hex(r / 2, g / 2, b / 2);
};

/** The near black the client draws words in when none is said (0x010101). */
const NEAR_BLACK: Rgb = '#010101';
/** The client's colour for markup that scrolls with no backing and no colour of its own: white. */
const SCROLL_WHITE: Rgb = '#ffffff';

// ---- the checker ------------------------------------------------------------------------------

/** What a box is, and its name, for a finding. */
const nodeOf = (box: LaidBox): string =>
  box.name !== undefined ? `${box.kind} "${box.name}"` : box.kind;

/** Words of a part, short, for a message. */
const saying = (p: Placed): string => {
  const raw =
    'text' in p.part
      ? p.part.text
      : 'words' in p.part
        ? p.part.words.replace(/<[^>]*>/g, '')
        : 'cliloc' in p.part
          ? `the client's words ${p.part.cliloc}`
          : '';
  const one = raw.replace(/\s+/g, ' ').trim();
  return one.length > 40 ? `"${one.slice(0, 39)}…"` : `"${one}"`;
};

/**
 * Checks a window drawn: its canvas, and where it was laid out, its boxes.
 * Findings in the order of the rules, then of the parts.
 */
export function checkWindow(drawn: Drawn, options: CheckOptions = {}): Finding[] {
  const { canvas } = drawn;
  const boxes = drawn.boxes ?? [];
  const theme = drawn.theme !== undefined ? themeNamed(drawn.theme) : undefined;
  const parts = placeAll(canvas);
  const findings: Finding[] = [];
  /** The leaf box that drew a part. */
  const boxOf = (index: number): number | undefined => {
    const at = boxes.findIndex(
      (box) => box.parts !== undefined && index >= box.parts[0] && index < box.parts[1],
    );
    return at >= 0 ? at : undefined;
  };
  /** The components that drew a part, the innermost (fewest parts) first. */
  const drewIt = (index: number): string[] =>
    (drawn.components ?? [])
      .filter((one) => index >= one.parts[0] && index < one.parts[1])
      .sort((a, b) => a.parts[1] - a.parts[0] - (b.parts[1] - b.parts[0]))
      .map((one) => one.name);
  const found = (finding: Finding, p?: Placed): void => {
    const box = p ? boxOf(p.index) : undefined;
    const components = p ? drewIt(p.index) : [];
    findings.push({
      ...finding,
      ...(p ? { part: p.index, at: p.at, page: p.page } : {}),
      ...(box !== undefined ? { box, node: nodeOf(boxes[box] as LaidBox) } : {}),
      ...(components.length > 0 ? { components } : {}),
    });
  };
  const width = Math.round(canvas.width);
  const height = Math.round(canvas.height);
  const frame = canvas.frame ?? 5054;
  const insets = !frame
    ? undefined
    : theme?.frameInset && theme.frame === frame
      ? theme.frameInset
      : art.frameInsets(frame);

  // Words too wide for their box: a line of words laid out in a box narrower than it measures runs over what is beside it.
  for (const p of parts) {
    if (p.kind !== 'text') continue;
    const at = boxOf(p.index);
    const box = at !== undefined ? boxes[at] : undefined;
    if (!box || box.kind !== 'text') continue;
    if (p.at.width > box.width)
      found(
        {
          rule: 'overflow',
          severity: 'error',
          message: `The words ${saying(p)} are ${p.at.width} pixels wide in a box of ${box.width}: they run over what is beside them.`,
          hint: 'Give the box more room, wrap the words (`wrap: true`), or cut them short (`crop: true`).',
        },
        p,
      );
  }

  // Markup with more lines than its box shows: ClassicUO draws what fits and cuts the rest, unless the box scrolls.
  for (const p of parts) {
    if (p.kind !== 'words') continue;
    const part = p.part as {
      words: string;
      width: number;
      height: number;
      scroll?: boolean;
      back?: boolean;
    };
    if (part.scroll) continue;
    const across = part.back ? 17 : 0;
    const down = part.back ? 8 : 0;
    const lines = shownLines(
      fonts.wrap(part.words.replaceAll('\n', '<br>'), Math.max(1, part.width - across), {
        html: true,
      }),
    );
    const shown = Math.max(0, Math.floor((part.height - down) / HTML_LINE));
    if (lines * HTML_LINE + down > part.height && lines > Math.max(1, shown))
      found(
        {
          rule: 'cut-off',
          severity: 'error',
          message: `The words ${saying(p)} take ${lines} lines (${lines * HTML_LINE + down} pixels) in a box ${part.height} tall: the client shows ${shown} and cuts the rest.`,
          hint: 'Let the box be as tall as its words (no height said), make it wider, or let it scroll (`scroll: true`).',
        },
        p,
      );
  }

  // A box of one colour taller than the client fills it: the backing is behind the words only, 18 a line and 4.
  for (const p of parts) {
    if (p.kind !== 'colour') continue;
    const words = (p.part as { words: string }).words;
    const lines = 1 + (words.match(/<BR>/gi)?.length ?? 0);
    const filled = colourFilled(lines);
    if (p.at.height > filled)
      found(
        {
          rule: 'colour-box',
          severity: 'error',
          message: `A box of one colour ${p.at.height} tall has ${lines} line${lines === 1 ? '' : 's'}: the client fills only its top ${filled} pixels.`,
          hint: 'Draw it with `sheet.colour` (or a surface `{ color }`), which gives it the lines it needs.',
        },
        p,
      );
  }

  // Things to press over one another.
  const pressed = parts.filter((p) => PRESSED.has(p.kind) && area(p.at) > 0);
  for (let i = 0; i < pressed.length; i++)
    for (let j = i + 1; j < pressed.length; j++) {
      const a = pressed[i] as Placed;
      const b = pressed[j] as Placed;
      if (!together(a, b) || !overlaps(a.at, b.at)) continue;
      found(
        {
          rule: 'overlap',
          severity: 'error',
          message: `A ${a.kind} at ${a.at.x},${a.at.y} and a ${b.kind} at ${b.at.x},${b.at.y} lie over each other: a press there goes to the one drawn last.`,
          hint: 'Put room between them (a gap, or a row of their own).',
          other: b.index,
        },
        a,
      );
    }

  // Past the window's edges, and on its frame's border.
  for (const p of parts) {
    if (area(p.at) === 0) continue;
    const r = p.at;
    const out = r.x < 0 || r.y < 0 || r.x + r.width > width || r.y + r.height > height;
    const shown = WORDS.has(p.kind) || PRESSED.has(p.kind) || p.kind === 'item';
    if (out) {
      found(
        {
          rule: 'outside',
          severity: shown ? 'error' : 'warning',
          message: `A ${p.kind}${WORDS.has(p.kind) ? ` (${saying(p)})` : ''} at ${r.x},${r.y}, ${r.width} by ${r.height}, reaches past the window's edge (${width} by ${height}).`,
          hint: shown
            ? 'Make the window bigger, or the part smaller; laid out, give it no size of its own.'
            : 'Art past the edge is drawn, but outside the window: meant only for a frame that hangs over it.',
        },
        p,
      );
      continue;
    }
    if (!insets || !shown) continue;
    const inside: Rect = {
      x: insets.left,
      y: insets.top,
      width: width - insets.left - insets.right,
      height: height - insets.top - insets.bottom,
    };
    if (area(meet(r, inside)) < area(r))
      found(
        {
          rule: 'under-frame',
          severity: 'warning',
          message: `A ${p.kind}${WORDS.has(p.kind) ? ` (${saying(p)})` : ''} at ${r.x},${r.y} lies on the frame's border (${insets.left} in at the left, ${insets.top} at the top, ${insets.right} at the right, ${insets.bottom} at the foot).`,
          hint: "Keep it within the frame's insets: laid out, the window's padding is the frame's.",
        },
        p,
      );
  }

  // A see-through patch fades what was laid out before it under it (ClassicUO's checkertrans): words and buttons laid before it go half see-through.
  parts.forEach((patch, at) => {
    if (patch.kind !== 'alpha') return;
    for (const p of parts.slice(0, at)) {
      if (!FADED.has(p.kind) || !together(p, patch) || !overlaps(p.at, patch.at)) continue;
      found(
        {
          rule: 'fade-order',
          severity: p.kind === 'picture' ? 'warning' : 'error',
          message: `A ${p.kind}${WORDS.has(p.kind) ? ` (${saying(p)})` : ''} at ${p.at.x},${p.at.y} is laid out before the see-through patch at ${patch.at.x},${patch.at.y} over it: ClassicUO draws it half see-through.`,
          hint: 'Lay the patch out first, straight after what it fades (a surface `{ tiled, alpha: true }` does), and what is on it after.',
          other: patch.index,
        },
        p,
      );
    }
  });

  // Round buttons of a group split by another group's.
  {
    const seen = new Set<number>();
    let last: number | undefined;
    for (const p of parts) {
      if (p.kind !== 'radio') continue;
      const group = (p.part as { group?: number }).group ?? 0;
      if (group !== last && seen.has(group))
        found(
          {
            rule: 'radio-split',
            severity: 'warning',
            message: `Round buttons of group ${group} come before and after another group's: the client keeps them one group, but the window reads as two.`,
            hint: 'Lay each group out together.',
          },
          p,
        );
      seen.add(group);
      last = group;
    }
  }

  // Buttons given the same number: the server knows one of them by it. Those numbered 0 close the
  // window, as a right-click does (the client answers 0 for both): any number of them mean the same.
  // As the server numbers them: every number a button says for itself is set aside first, wherever
  // it is drawn, and each button given no number takes the lowest neither said nor yet given. So
  // only two buttons saying the same number can share one.
  {
    const saidOf = (p: Placed): number | undefined => {
      const given = (p.part as { id?: number }).id;
      return given !== undefined && Number.isInteger(given) && given >= 0 && given <= 0x7fffffff
        ? given
        : undefined;
    };
    const saidIds = new Set<number>();
    for (const p of parts) {
      if (p.kind !== 'button') continue;
      const given = saidOf(p);
      if (given !== undefined) saidIds.add(given);
    }
    const ids = new Map<number, { button: Placed }>();
    for (const p of parts) {
      if (p.kind !== 'button') continue;
      const given = saidOf(p);
      let id = 1;
      if (given !== undefined) id = given;
      else while (ids.has(id) || saidIds.has(id)) id++;
      if (id === 0) continue;
      const first = ids.get(id);
      if (!first) {
        ids.set(id, { button: p });
        continue;
      }
      found(
        {
          rule: 'duplicate-id',
          severity: 'error',
          message: `Two buttons are numbered ${id}: pressed, either answers as the last of them.`,
          hint: 'Give each its own `id`, or none (the lowest not said and not yet given).',
          other: first.button.index,
        },
        p,
      );
    }
  }

  // A button turning to a page there is not.
  {
    const pages = new Set(canvas.parts.flatMap((part) => ('x' in part ? [] : [part.page])));
    for (const p of parts) {
      if (p.kind !== 'turn') continue;
      const to = (p.part as { turn: number }).turn;
      if (to >= 1 && pages.has(to)) continue;
      found(
        {
          rule: 'turn-page',
          severity: 'error',
          message: `A button turns to page ${to}, which the window does not have${pages.size ? ` (it has ${[...pages].sort((a, b) => a - b).join(', ')})` : ''}.`,
          hint: 'Turn to a page the window has: pages are numbered from 1.',
        },
        p,
      );
    }
  }

  // A button a preview says leads to a preview there is not.
  if (drawn.leads)
    for (const p of parts) {
      if (p.kind !== 'button') continue;
      const lead = drawn.leads[(p.part as { button: string }).button];
      if (!lead?.missing) continue;
      found(
        {
          rule: 'lead',
          severity: 'error',
          message: `A button leads to the preview "${lead.preview}" of the window "${lead.window}", which is not declared.`,
          hint: "Name a preview the window declares, or `{ window, preview }` for another window's.",
        },
        p,
      );
    }

  // Too big for the client's packet.
  if (options.sent) {
    const { plain, compressed } = options.sent;
    if (compressed > MOST_BYTES)
      found({
        rule: 'packet',
        severity: 'error',
        message: `The window is ${compressed} bytes compressed: no client can be sent it (at most ${MOST_BYTES}).`,
        hint: 'Put it over pages the server turns, or show fewer things at once.',
      });
    else if (plain > MOST_BYTES)
      found({
        rule: 'packet',
        severity: 'warning',
        message: `The window is ${plain} bytes plain: clients before 5.0.0a, which are sent the plain packet, are refused it (${compressed} bytes compressed reaches the others).`,
        hint: 'Put it over pages the server turns if older clients matter.',
      });
    else if (plain > NEAR_BYTES)
      found({
        rule: 'packet',
        severity: 'warning',
        message: `The window is ${plain} bytes plain, near the most the plain packet holds (${MOST_BYTES}).`,
        hint: 'Put it over pages the server turns before it grows more.',
      });
  }

  // A button of a picture alone: nothing says what it does.
  for (const p of parts) {
    if (p.kind !== 'button' && p.kind !== 'turn') continue;
    const part = p.part as { art?: readonly number[]; tooltip?: number };
    if (part.tooltip !== undefined || WORD_BUTTONS.has(part.art?.[0] ?? 4005)) continue;
    const beside = (w: Placed): boolean =>
      w.at.y < p.at.y + p.at.height &&
      w.at.y + Math.max(w.at.height, 1) > p.at.y &&
      (w.at.x >= p.at.x + p.at.width - 2
        ? w.at.x - (p.at.x + p.at.width) <= LABEL_REACH
        : p.at.x - (w.at.x + w.at.width) <= LABEL_REACH);
    // An item's picture over or under it says what it does too (`pictureButton`), as one beside it.
    const overOrUnder = (w: Placed): boolean =>
      w.at.x < p.at.x + p.at.width &&
      w.at.x + Math.max(w.at.width, 1) > p.at.x &&
      (w.at.y >= p.at.y + p.at.height - 2
        ? w.at.y - (p.at.y + p.at.height) <= LABEL_REACH
        : p.at.y - (w.at.y + w.at.height) <= LABEL_REACH);
    const near = parts.some(
      (w) =>
        together(w, p) &&
        (WORDS.has(w.kind) ? beside(w) : w.kind === 'item' && (beside(w) || overOrUnder(w))),
    );
    if (!near)
      found(
        {
          rule: 'label',
          severity: 'warning',
          message: `A ${p.kind === 'turn' ? 'button turning the page' : 'button'} at ${p.at.x},${p.at.y} is a picture alone: nothing beside it says what it does.`,
          hint: "Give it a `label`, or a `tooltip` (the client's words by number, shown as the pointer rests on it).",
        },
        p,
      );
  }

  // A markup box shorter than a line: the client cuts its words' feet off.
  for (const p of parts) {
    if ((p.kind !== 'words' && p.kind !== 'cliloc') || p.at.height >= HTML_LINE) continue;
    found(
      {
        rule: 'short-line',
        severity: 'warning',
        message: `A box of ${p.kind === 'cliloc' ? "the client's words" : 'markup'} (${saying(p)}) is ${p.at.height} tall, less than a line (${HTML_LINE}): the client cuts off what hangs below.`,
        hint: 'Let it be a line tall, or draw a single line of words as `text`.',
      },
      p,
    );
  }

  // Colours of words, for the tones in use and their contrast.
  const toneByHue = (hue: number): Rgb | undefined =>
    theme ? Object.values(theme.tones).find((tone) => tone.hue === hue)?.rgb : undefined;
  const colourOf = (p: Placed): { key: string; rgb: Rgb | undefined } | undefined => {
    const part = p.part as Record<string, unknown>;
    if (p.kind === 'text' || p.kind === 'entry') {
      const hue = typeof part['hue'] === 'number' ? part['hue'] : 0;
      return {
        key: `hue ${hue}`,
        rgb: options.hueRgb?.(hue) ?? (hue === 0 ? '#000000' : toneByHue(hue)),
      };
    }
    // Markup that scrolls with no backing of its own and no colour said the client draws in white, not its ink (ClassicUO's HtmlControl).
    const unsaid = (): { key: string; rgb: Rgb } =>
      part['scroll'] === true && part['back'] !== true
        ? { key: SCROLL_WHITE, rgb: SCROLL_WHITE }
        : { key: 'ink', rgb: NEAR_BLACK };
    if (p.kind === 'words') {
      const said = BASEFONT.exec(part['words'] as string)?.[1]?.toLowerCase() as Rgb | undefined;
      return said ? { key: said, rgb: said } : unsaid();
    }
    if (p.kind === 'cliloc') {
      const color = part['color'];
      if (typeof color !== 'number') return unsaid();
      const rgb = rgbOf15(color);
      return { key: rgb, rgb };
    }
    return undefined;
  };

  // More than three tones: a window reads best in few.
  {
    const name = (key: string, rgb: Rgb | undefined): string => {
      if (!theme) return key;
      const hue = key.startsWith('hue ') ? Number(key.slice(4)) : undefined;
      const tone = Object.entries(theme.tones).find(([, t]) =>
        hue !== undefined
          ? t.hue === hue || (hue === 0 && t.native)
          : rgb !== undefined && t.rgb === rgb,
      );
      return tone ? (tone[1].native ? 'ink' : tone[1].rgb) : (rgb ?? key);
    };
    /** What each tone looks like, where it is known: the client's own ink as near-black. */
    const looks = new Map<string, Rgb | undefined>();
    for (const p of parts) {
      if (!WORDS.has(p.kind)) continue;
      const colour = colourOf(p);
      if (!colour) continue;
      const key = name(colour.key, colour.rgb);
      looks.set(key, key === 'ink' ? NEAR_BLACK : colour.rgb);
    }
    // Tones that look alike (soot and the client's ink, say) read as one; a hue of no known colour is its own.
    const seen: (Rgb | undefined)[] = [];
    for (const rgb of looks.values())
      if (
        rgb === undefined ||
        !seen.some((one) => one !== undefined && colourDistance(one, rgb) <= ALIKE_DELTA)
      )
        seen.push(rgb);
    if (seen.length > MOST_TONES)
      found({
        rule: 'tones',
        severity: 'warning',
        message: `The window's words are in ${seen.length} tones: more than ${MOST_TONES} reads as busy.`,
        hint: 'Keep to the body, a muted and one more; let size and place say the rest.',
      });
  }

  // Words against what is under them.
  const under = (p: Placed): Rgb | undefined => {
    const at = textBox(p);
    if (options.backdrop) return options.backdrop(at, p.page);
    // From the window itself: the last colour box (or see-through patch over one) under the words' middle.
    const mid = { x: at.x + at.width / 2, y: at.y + at.height / 2 };
    const covers = (r: Rect): boolean =>
      mid.x >= r.x && mid.x < r.x + r.width && mid.y >= r.y && mid.y < r.y + r.height;
    let colour: Rgb | undefined;
    for (const q of parts) {
      if (q.index >= p.index) break;
      if (!together(q, p) || !covers(q.at)) continue;
      if (q.kind === 'colour')
        colour = COLOUR_BOX.exec((q.part as { words: string }).words)?.[1] as Rgb;
      else if (q.kind === 'alpha') colour = colour ? darkened(colour) : undefined;
      else if (
        q.kind === 'panel' ||
        q.kind === 'tiled' ||
        ((q.kind === 'words' || q.kind === 'cliloc') && (q.part as { back?: boolean }).back)
      )
        colour = undefined; // art: its colours are the client's, not known here
    }
    // Words on a backing of their own are on that: art, whose colours are the client's.
    if ((p.kind === 'words' || p.kind === 'cliloc') && (p.part as { back?: boolean }).back)
      return undefined;
    return colour;
  };
  for (const p of parts) {
    if (!WORDS.has(p.kind) && p.kind !== 'entry') continue;
    const fore = colourOf(p)?.rgb;
    const back = under(p);
    if (!fore || !back) continue;
    // A line of words (not markup) is drawn with a black border unless it is near black itself: it stands out from the border as much as from what is under it.
    const bordered = p.kind === 'text' && channels(fore).some((c) => c > 8);
    const ratio = Math.max(contrast(fore, back), bordered ? contrast(fore, '#000000') : 0);
    const box = boxOf(p.index);
    const large =
      (p.kind === 'words' && /<(BIG|H[1-3])\b/i.test((p.part as { words: string }).words)) ||
      (box !== undefined && boxes[box]?.name === 'title');
    const least = large ? CONTRAST_LARGE : CONTRAST_BODY;
    if (ratio >= least) continue;
    found(
      {
        rule: 'contrast',
        severity: ratio < CONTRAST_UNREADABLE ? 'error' : 'warning',
        message: `The words ${saying(p)} in ${fore} on ${back} have a contrast of ${ratio.toFixed(2)} to 1 (${least} wanted${large ? ' for large words' : ''}).`,
        hint: 'Use a tone that stands out from the surface under it: dark on light, light on dark.',
      },
      p,
    );
  }

  return findings;
}

/** Where words are drawn: a line as wide as it measures; markup as far as its lines reach in its box. */
function textBox(p: Placed): Rect {
  if (p.kind !== 'words') return p.at;
  const part = p.part as { words: string; width: number; height: number };
  const lines = fonts.wrap(part.words.replaceAll('\n', '<br>'), Math.max(1, part.width), {
    html: true,
  });
  const wide = Math.max(1, ...lines.map((line) => line.width));
  return {
    x: p.at.x,
    y: p.at.y,
    width: Math.min(part.width, wide),
    height: Math.min(part.height, Math.max(1, lines.length) * HTML_LINE),
  };
}

/**
 * Checks a theme's tones: where the client's hues are known (`hueRgb`), a
 * tone whose hue (for lines of words and art) and colour (for markup) do not
 * look alike is a warning, as the window would be in two colours where it
 * means one.
 */
export function checkTheme(ref: ThemeRef, options: Pick<CheckOptions, 'hueRgb'> = {}): Finding[] {
  const t: Theme = themeOf(ref);
  const findings: Finding[] = [];
  if (!options.hueRgb) return findings;
  for (const [name, tone] of Object.entries(t.tones)) {
    if (tone.native) continue;
    const drawn = options.hueRgb(tone.hue);
    if (!drawn) continue;
    const distance = colourDistance(drawn, tone.rgb);
    if (distance <= TONE_DELTA) continue;
    findings.push({
      rule: 'theme-tone',
      severity: 'warning',
      message: `The theme "${t.name}"'s tone "${name}" is hue ${tone.hue} (drawn ${drawn}) for lines of words and ${tone.rgb} for markup: they differ by ${Math.round(distance)} (ΔE).`,
      hint: `Choose a hue that looks like ${tone.rgb}, or a colour like ${drawn}.`,
      node: `tone "${name}"`,
    });
  }
  return findings;
}

/** A preview checked. */
export interface PreviewCheck {
  window: string;
  preview: string;
  /** The theme it was laid out in; nothing for a sheet drawn by hand. */
  theme?: string;
  findings: Finding[];
  errors: number;
  warnings: number;
}

const counted = (drawn: RenderedPreview, findings: Finding[]): PreviewCheck => ({
  window: drawn.window,
  preview: drawn.preview,
  ...(drawn.theme !== undefined ? { theme: drawn.theme } : {}),
  findings,
  errors: findings.filter((f) => f.severity === 'error').length,
  warnings: findings.filter((f) => f.severity === 'warning').length,
});

/** Draws one preview and checks it (in `theme`, as `renderPreview` draws it). */
export function checkPreview(
  window: string,
  preview: string,
  options: CheckOptions & { theme?: ThemeRef } = {},
): PreviewCheck {
  const { theme, ...rest } = options;
  const drawn = renderPreview(window, preview, theme !== undefined ? { theme } : {});
  return counted(drawn, checkWindow(drawn, rest));
}

/** Every preview of every window, checked. */
export function checkAll(options: CheckOptions & { theme?: ThemeRef } = {}): PreviewCheck[] {
  return previewSets().flatMap((set) =>
    set.previews.map((one) => checkPreview(set.window, one.name, options)),
  );
}

/** The checker on the way to the previews from outside the scripts (the server's checks), beside `render`. */
export interface WindowsChecker {
  check(drawn: RenderedPreview, options?: CheckOptions): PreviewCheck;
  checkTheme(theme: string, options?: Pick<CheckOptions, 'hueRgb'>): Finding[];
}

const bridge = (globalThis as { [WINDOWS_BRIDGE]?: WindowsBridge & Partial<WindowsChecker> })[
  WINDOWS_BRIDGE
];
if (bridge) {
  bridge.check = (drawn, options) => counted(drawn, checkWindow(drawn, options));
  bridge.checkTheme = (theme, options) => checkTheme(theme, options);
}
