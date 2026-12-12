import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { eachUopFile } from './uop.ts';

/**
 * How big the client draws things: the width of words in its fonts, and the
 * size of its pictures. A window laid out by the server (scripts' `_ui`)
 * needs these to size boxes to their words and frames to their art, as the
 * client will draw them.
 *
 * They are read from the client's own files in the shard's client folder,
 * once, and kept in a table beside the shard's data (`client-metrics.json`,
 * never in the repository: the numbers are the client's). The table is made
 * again when the files change. With no table (no client folder), widths are
 * a guess of 7 pixels a letter and pictures have no size, and `estimated`
 * says so: windows are then laid out with their buttons and words out of
 * place, so `missing` names the files to put there.
 *
 * The rules are the client's (ClassicUO's, FontsLoader):
 * - unicode fonts (unifont.mul, unifont1.mul, ...): a letter is as wide as
 *   its glyph's offset across, its width and 1; a space with no glyph is 8;
 *   a letter with no glyph is nothing, and is not drawn;
 * - a line of plain words is as tall as its tallest letter (offset down and
 *   height), 14 for a line with none; a line of the client's markup (HTML)
 *   is 18;
 * - words wrap at spaces, the space they wrap at counting on neither line;
 *   a word longer than the line is broken where it runs over;
 * - in markup, `<big>` is font 0, `<small>` font 2, `<basefont size=n>` font 1
 *   for 0 and 4, font 2 for 1 to 3 and font 0 above 4; `<b>` and headings
 *   drawn solid are a pixel wider a letter; `<br>`, `<p>`, `<center>`,
 *   `<left>`, `<right>`, `<div>` and `<bq>` start a line; a tag it does not
 *   know is dropped to its `>` (or to the end), and entities such as `&lt;`
 *   are not read, but shown as they are written;
 * - ASCII fonts (fonts.mul): a letter is its glyph's width (letters before
 *   the space are the first glyph);
 * - a window's `text` is unicode font 1 (font 0 before client 3.0.5d), and
 *   its markup boxes are font 1 unless the markup says otherwise.
 */

/** A glyph of a unicode font: how far on it moves the next letter, and how far down it reaches. */
export type Glyph = readonly [advance: number, height: number];

/** What is kept of the client's files: the numbers only, no pictures. */
export interface MetricsTable {
  version: typeof TABLE_VERSION;
  /** The files it was made from, by name, with their size and when they were last written: a change makes it again. */
  files: Record<string, readonly [size: number, modified: number]>;
  /** Unicode fonts by number: each letter's glyph, by its character code. */
  unicode: Record<string, Record<string, Glyph>>;
  /** ASCII fonts by number: each of the 224 glyphs from the space on, its width and height. */
  ascii: (readonly [width: number, height: number])[][];
  /** The client's pictures for windows ("gump art"), by number: width and height. */
  gumps: Record<string, readonly [width: number, height: number]>;
  /** Item art by graphic: its width and height, and the box its drawn pixels fill within them. */
  items: Record<
    string,
    readonly [
      width: number,
      height: number,
      left: number,
      top: number,
      right: number,
      bottom: number,
    ]
  >;
}

const TABLE_VERSION = 1;
/** The unicode fonts windows use: 0 (`<big>`), 1 (the body) and 2 (`<small>`). */
export const WINDOW_FONTS = [0, 1, 2] as const;
const UNICODE_SPACE = 8;
export const HTML_LINE_HEIGHT = 18;
const PLAIN_LINE_HEIGHT = 14;
const GUESSED_ADVANCE = 7;

export type FontOptions = {
  /** The unicode font, 0 to 2: 1 if not said. */
  font?: number;
  /** Measured as the client's markup (HTML): its tags change the font and start lines, and every line is 18 tall. */
  html?: boolean;
};

/** A line of words as wrapped, with its width. */
export interface MeasuredLine {
  text: string;
  width: number;
}

/** A box of a size within something. */
export interface Insets {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One run of words between tags, in the font and style the tags around it give. */
interface Run {
  text: string;
  font: number;
  solid: boolean;
  /** A line starts before it. */
  breakBefore: boolean;
}

/** The files of a table that something was read from. */
function readFrom(table: MetricsTable): string[] {
  const some = (read: object | undefined): boolean => Object.keys(read ?? {}).length > 0;
  return Object.keys(table.files).filter((name) => {
    if (name.startsWith('unifont')) return some(table.unicode[/\d+/.exec(name)?.[0] ?? '0']);
    if (name === 'fonts.mul') return some(table.ascii);
    return some(name.startsWith('gump') ? table.gumps : table.items);
  });
}

/** Whether something was read from every file there: a table with one that could not be read is made again at the next start, as it may be readable then. */
const readWhole = (table: MetricsTable): boolean =>
  missingWindowFiles(readFrom(table)).length ===
  missingWindowFiles(Object.keys(table.files)).length;

/** The client's fonts and pictures, measured. */
export class ClientMetrics {
  /** True where there is no table: widths are a guess and pictures have no size. */
  readonly estimated: boolean;
  private readonly table: MetricsTable | undefined;

  /** The client folder they were looked for in, if any was. */
  readonly folder: string | undefined;

  constructor(table?: MetricsTable, folder?: string) {
    this.table = table;
    this.estimated = table === undefined;
    this.folder = folder;
  }

  /** The files windows are laid out by that the client folder lacked, or that nothing could be read from (empty, or cut short), by name: see missingWindowFiles. */
  get missing(): string[] {
    return missingWindowFiles(this.table ? readFrom(this.table) : []);
  }

  /** Whether the client's unicode font is known. */
  hasFont(font: number): boolean {
    return this.table?.unicode[String(font)] !== undefined;
  }

  /** How far a letter moves the next on, in a unicode font: 0 for one the font has no glyph for (it is not drawn). */
  advance(char: string, font = 1, solid = false): number {
    if (char === '\r' || char === '\n') return 0;
    const glyphs = this.fontOf(font);
    if (!glyphs) return GUESSED_ADVANCE;
    const glyph = glyphs[String(char.charCodeAt(0))];
    if (glyph) return glyph[0] + (solid ? 1 : 0);
    return char === ' ' ? UNICODE_SPACE : 0;
  }

  /** How tall a line of plain words in a unicode font is. */
  lineHeight(text: string, font = 1): number {
    const glyphs = this.fontOf(font);
    if (!glyphs) return HTML_LINE_HEIGHT;
    let height = 0;
    for (const char of text) {
      const glyph = glyphs[String(char.charCodeAt(0))];
      if (glyph && glyph[1] > height) height = glyph[1];
    }
    return height || PLAIN_LINE_HEIGHT;
  }

  /** How wide words are on one line (the widest line, where they have line breaks), and how tall. */
  measure(text: string, options: FontOptions = {}): { width: number; height: number } {
    const lines = this.wrap(text, Number.POSITIVE_INFINITY, options);
    return {
      width: Math.max(0, ...lines.map((line) => line.width)),
      height: this.heightOf(lines, options),
    };
  }

  /** How tall lines are, as the client draws them: 18 a line of markup, as tall as its letters a line of plain words. */
  heightOf(lines: readonly MeasuredLine[], options: FontOptions = {}): number {
    if (options.html) return lines.length * HTML_LINE_HEIGHT;
    return lines.reduce((sum, line) => sum + this.lineHeight(line.text, options.font ?? 1), 0);
  }

  /**
   * Words broken into lines no wider than `width`, as the client breaks them:
   * at spaces, the space broken at on neither line; a word longer than a
   * line is broken where it runs over. With `html`, tags change the font and
   * start lines, and are not in the lines' text.
   */
  wrap(text: string, width: number, options: FontOptions = {}): MeasuredLine[] {
    const font = options.font ?? 1;
    const runs: Run[] = options.html
      ? parseHtml(text, font)
      : [{ text, font, solid: false, breakBefore: false }];
    // The letters, each with its width, and where lines must start.
    const chars: { char: string; width: number; hard: boolean }[] = [];
    for (const run of runs) {
      if (run.breakBefore) chars.push({ char: '\n', width: 0, hard: true });
      for (const char of run.text) {
        if (char === '\r') continue;
        if (char === '\n') {
          chars.push({ char, width: 0, hard: true });
          continue;
        }
        const advance = this.advance(char, run.font, run.solid && char !== ' ');
        // A letter the font has no glyph for is not drawn, and takes no room.
        if (advance === 0) continue;
        chars.push({ char, width: advance, hard: false });
      }
    }
    const lines: MeasuredLine[] = [];
    const lineOf = (from: number, to: number, w: number): void =>
      void lines.push({
        text: chars
          .slice(from, to)
          .map((c) => c.char)
          .join(''),
        width: w,
      });
    let start = 0;
    let committed = 0;
    let reading = 0;
    let lastSpace = -1;
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i] as (typeof chars)[number];
      if (c.hard) {
        lineOf(start, i, committed + reading);
        start = i + 1;
        committed = reading = 0;
        lastSpace = -1;
        continue;
      }
      // A space first takes what was read before it onto the line, and is the place to break at.
      if (c.char === ' ') {
        lastSpace = i;
        committed += reading;
        reading = 0;
      }
      if (committed + reading + c.width > width && i > start) {
        if (lastSpace >= start) {
          // Broken at the last space: what follows it is read again on the next line.
          lineOf(start, lastSpace, committed);
          start = lastSpace + 1;
          committed = reading = 0;
          lastSpace = -1;
          i = start - 1;
          continue;
        }
        lineOf(start, i, committed + reading);
        start = i;
        committed = reading = 0;
        lastSpace = -1;
      }
      reading += c.width;
    }
    lineOf(start, chars.length, committed + reading);
    return lines;
  }

  /** How wide words are in one of the client's ASCII fonts: each letter its glyph's width. */
  asciiWidth(text: string, font = 0): number {
    const glyphs = this.table?.ascii[font];
    if (!glyphs) return text.length * GUESSED_ADVANCE;
    let width = 0;
    for (const char of text) {
      if (char === '\r' || char === '\0') continue;
      const code = char.charCodeAt(0) & 0xff;
      width += glyphs[code < 32 ? 0 : code - 32]?.[0] ?? 0;
    }
    return width;
  }

  /** The size of one of the client's pictures for windows, or nothing for one it does not have (or with no table). */
  gumpSize(id: number): readonly [width: number, height: number] | undefined {
    return this.table?.gumps[String(id)];
  }

  /**
   * How far in from its edges a frame stretched from art (a `resizepic`,
   * nine pictures from `base`) leaves room inside: its top left corner's
   * width and height, and its bottom right's. Nothing where its art is not known.
   */
  frameInsets(base: number): Insets | undefined {
    const first = this.gumpSize(base);
    const last = this.gumpSize(base + 8);
    if (!first || !last) return undefined;
    return { left: first[0], top: first[1], right: last[0], bottom: last[1] };
  }

  /** The size of an item's picture, and the box its drawn pixels fill within it. */
  itemBounds(graphic: number):
    | {
        width: number;
        height: number;
        drawn: { x: number; y: number; width: number; height: number };
      }
    | undefined {
    const item = this.table?.items[String(graphic)];
    if (!item) return undefined;
    const [width, height, left, top, right, bottom] = item;
    return {
      width,
      height,
      drawn: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 },
    };
  }

  private fontOf(font: number): Record<string, Glyph> | undefined {
    const fonts = this.table?.unicode;
    // As the client: a missing font 1 is font 0.
    return fonts?.[String(font)] ?? (font === 1 ? fonts?.['0'] : undefined);
  }
}

// ---- markup ----------------------------------------------------------------------------------

/** Tags that start a line, as the client reads them. */
const LINE_TAGS = new Set(['br', 'p', '/p', 'bq', '/bq', 'center', 'left', 'right', 'div', '/div']);
const HEADINGS: Record<string, { font: number; solid: boolean }> = {
  h1: { font: 0, solid: true },
  h2: { font: 0, solid: true },
  h3: { font: 0, solid: false },
  h4: { font: 2, solid: true },
  h5: { font: 2, solid: false },
  h6: { font: 2, solid: false },
};

/** The client's markup as runs of words in their fonts. Tags it does not know are left out, as it leaves them. */
function parseHtml(html: string, base: number): Run[] {
  const runs: Run[] = [];
  const stack: { tag: string; font: number; solid: boolean }[] = [];
  let font = base;
  let solid = false;
  let breakNext = false;
  let any = false;
  const tagRe = /<\s*(\/?)\s*([a-zA-Z0-9]+)([^>]*)>/g;
  let at = 0;
  const push = (text: string): void => {
    if (text === '') return;
    runs.push({ text, font, solid, breakBefore: breakNext });
    breakNext = false;
    any = true;
  };
  for (let m = tagRe.exec(html); m; m = tagRe.exec(html)) {
    push(html.slice(at, m.index));
    at = m.index + m[0].length;
    const closing = m[1] === '/';
    const tag = (m[2] ?? '').toLowerCase();
    const attributes = m[3] ?? '';
    const key = closing ? `/${tag}` : tag;
    if (LINE_TAGS.has(key) || (closing && tag in HEADINGS)) {
      // The alignments start a line only where something is before them.
      const opensAlign =
        !closing && (tag === 'center' || tag === 'left' || tag === 'right' || tag === 'div');
      if (!opensAlign || any) breakNext = breakNext || tag === 'br' || any;
      if (tag === 'br' && !any) {
        runs.push({ text: '', font, solid, breakBefore: true });
        any = true;
      }
    }
    if (closing) {
      const i = stack.map((s) => s.tag).lastIndexOf(tag);
      if (i >= 0) {
        const [opened] = stack.splice(i);
        if (opened) {
          font = opened.font;
          solid = opened.solid;
        }
      }
      continue;
    }
    if (tag === 'big' || tag === 'small' || tag === 'b' || tag === 'basefont' || tag in HEADINGS) {
      stack.push({ tag, font, solid });
      if (tag === 'big') font = 0;
      else if (tag === 'small') font = 2;
      else if (tag === 'b') solid = true;
      else if (tag === 'basefont') {
        const size = /size\s*=\s*["']?([^"'\s>]+)/i.exec(attributes)?.[1];
        if (size !== undefined) font = basefontSize(size);
      } else {
        const heading = HEADINGS[tag] as { font: number; solid: boolean };
        font = heading.font;
        solid = heading.solid;
      }
    }
  }
  // A tag left open to the end drops all after it, as the client reads it.
  const rest = html.slice(at);
  const open = /<\s*\/?\s*[a-zA-Z0-9]/.exec(rest);
  push(open ? rest.slice(0, open.index) : rest);
  // A break asked for after the last words starts an empty line.
  if (breakNext) runs.push({ text: '', font, solid, breakBefore: true });
  return runs;
}

/** The font `<basefont size>` gives: 1 for 0 and 4, 2 for 1 to 3, 0 above 4; by name, big and small. */
function basefontSize(size: string): number {
  const n = /^\d+$/.test(size)
    ? Number(size)
    : size.toLowerCase() === 'big'
      ? 4
      : size.toLowerCase() === 'small'
        ? 0
        : 1;
  if (n === 0 || n === 4) return 1;
  return n < 4 ? 2 : 0;
}

// ---- reading the client's files ---------------------------------------------------------------

/** A file of a folder by its name, in whatever case it is written there: a client copied to Linux keeps its own. */
const named = (folder: string, name: string): string | undefined => {
  const path = join(folder, name);
  if (existsSync(path)) return path;
  try {
    const wanted = name.toLowerCase();
    const found = readdirSync(folder).find((file) => file.toLowerCase() === wanted);
    return found === undefined ? undefined : join(folder, found);
  } catch {
    return undefined;
  }
};

/**
 * What a folder's files lack of those windows are laid out by, by name, for
 * its owner to put there: the pictures (the .uop of a newer client, else the
 * .mul and its index of an older one) and the fonts.
 */
export function missingWindowFiles(files: readonly string[]): string[] {
  const there = new Set(files.map((file) => file.toLowerCase()));
  const has = (name: string): boolean => there.has(name.toLowerCase());
  const missing: string[] = [];
  for (const [uop, mul, idx] of [
    ['artLegacyMUL.uop', 'art.mul', 'artidx.mul'],
    ['gumpartLegacyMUL.uop', 'gumpart.mul', 'gumpidx.mul'],
  ] as const)
    if (!has(uop) && !(has(mul) && has(idx))) missing.push(`${uop} (or ${mul} and ${idx})`);
  for (const name of ['fonts.mul', 'unifont.mul', 'unifont1.mul', 'unifont2.mul'])
    if (!has(name)) missing.push(name);
  return missing;
}

/** The files a table is made from, by name, as they are now. */
function sourceFiles(folder: string): Record<string, readonly [number, number]> {
  const files: Record<string, readonly [number, number]> = {};
  const names = [
    'unifont.mul',
    'unifont1.mul',
    'unifont2.mul',
    'fonts.mul',
    'gumpartLegacyMUL.uop',
    'gumpart.mul',
    'gumpidx.mul',
    'gump.def',
    'artLegacyMUL.uop',
    'art.mul',
    'artidx.mul',
  ];
  for (const name of names) {
    const path = named(folder, name);
    if (!path) continue;
    try {
      const stat = statSync(path);
      files[name] = [stat.size, Math.round(stat.mtimeMs)];
    } catch {
      // One that cannot be looked at, such as a link to nothing, is not there.
    }
  }
  return files;
}

/** A unicode font file's glyphs: a table of 65,536 offsets, each to an offset across, an offset down, a width and a height (signed bytes) and the bitmap. */
export function readUnicodeFont(file: Buffer): Record<string, Glyph> {
  const glyphs: Record<string, Glyph> = {};
  const count = Math.min(0x10000, Math.floor(file.length / 4));
  for (let code = 0; code < count; code++) {
    const offset = file.readUInt32LE(code * 4);
    if (offset === 0 || offset === 0xffffffff || offset + 4 > file.length) continue;
    const offsetX = file.readInt8(offset);
    const offsetY = file.readInt8(offset + 1);
    const width = file.readInt8(offset + 2);
    const height = file.readInt8(offset + 3);
    // A glyph with nothing to draw is no glyph: a space then is 8 wide, any other letter nothing.
    if (width <= 0 || height <= 0) continue;
    glyphs[String(code)] = [offsetX + width + 1, offsetY + height];
  }
  return glyphs;
}

/** fonts.mul: fonts one after another, each a header byte and 224 glyphs of a width, a height, a byte unused and their pixels. */
export function readAsciiFonts(file: Buffer): (readonly [number, number])[][] {
  const fonts: (readonly [number, number])[][] = [];
  let at = 0;
  while (at < file.length) {
    at++; // the header
    const glyphs: (readonly [number, number])[] = [];
    for (let i = 0; i < 224; i++) {
      if (at + 3 > file.length) return fonts;
      const width = file[at] ?? 0;
      const height = file[at + 1] ?? 0;
      at += 3 + width * height * 2;
      glyphs.push([width, height]);
    }
    if (at > file.length) return fonts;
    fonts.push(glyphs);
  }
  return fonts;
}

/** gump.def's lines: a picture the client lacks, drawn as the first of others it has. */
export function readGumpDef(text: string): [id: number, instead: number[]][] {
  const found: [number, number[]][] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*\{([^}]*)\}/.exec(line);
    if (!m) continue;
    const instead = (m[2] ?? '')
      .split(/[\s,]+/)
      .filter((one) => one !== '')
      .map(Number)
      .filter((n) => Number.isInteger(n));
    found.push([Number(m[1]), instead]);
  }
  return found;
}

const GUMP_COUNT = 0x10000;
const ITEM_COUNT = 0x10000;
const STATIC_BASE = 0x4000;

/** The sizes of the client's pictures for windows, from gumpartLegacyMUL.uop (each file's first 8 bytes) or gumpidx.mul (each entry's last 4). */
/**
 * What a reader makes of a file, or nothing where the file cannot be read
 * through, as one cut short on its way: the shard starts without it, and
 * `missing` names it.
 */
function whole<T extends object>(read: () => T, nothing: T): T {
  try {
    return read();
  } catch {
    return nothing;
  }
}

/** The first of two readings with anything in it: the newer client's one file, else the older one's pair. */
function either<T extends object>(newer: () => T, older: () => T, nothing: T): T {
  const read = whole(newer, nothing);
  return Object.keys(read).length > 0 ? read : whole(older, nothing);
}

type GumpSizes = Record<string, readonly [number, number]>;

function readGumpSizes(folder: string): GumpSizes {
  const fromUop = (): GumpSizes => {
    const gumps: GumpSizes = {};
    const uop = named(folder, 'gumpartLegacyMUL.uop');
    if (!uop) return gumps;
    const names = Array.from(
      { length: GUMP_COUNT },
      (_, id) => `build/gumpartlegacymul/${String(id).padStart(8, '0')}.tga`,
    );
    eachUopFile(
      uop,
      names,
      (id, data) => {
        if (data.length < 8) return;
        const width = data.readUInt32LE(0);
        const height = data.readUInt32LE(4);
        if (width > 0 && height > 0 && width <= 4096 && height <= 4096)
          gumps[String(id)] = [width, height];
      },
      { head: 8 },
    );
    return gumps;
  };
  const fromMul = (): GumpSizes => {
    const gumps: GumpSizes = {};
    const idx = named(folder, 'gumpidx.mul');
    const art = named(folder, 'gumpart.mul');
    // The sizes are the index's, but pictures sent there empty are none.
    if (idx && art && statSync(art).size > 0) {
      const index = readFileSync(idx);
      for (let id = 0; id < GUMP_COUNT && id * 12 + 12 <= index.length; id++) {
        const offset = index.readInt32LE(id * 12);
        const length = index.readInt32LE(id * 12 + 4);
        const extra = index.readUInt32LE(id * 12 + 8);
        if (offset < 0 || length <= 0) continue;
        const width = (extra >>> 16) & 0xffff;
        const height = extra & 0xffff;
        if (width > 0 && height > 0) gumps[String(id)] = [width, height];
      }
    }
    return gumps;
  };
  const gumps = either(fromUop, fromMul, {});
  // gump.def fills only what the files lack, with the first of its others they have.
  const def = named(folder, 'gump.def');
  if (def)
    for (const [id, instead] of whole(() => [...readGumpDef(readFileSync(def, 'latin1'))], [])) {
      if (gumps[String(id)]) continue;
      const other = instead.find((one) => gumps[String(one)]);
      if (other !== undefined)
        gumps[String(id)] = gumps[String(other)] as readonly [number, number];
    }
  return gumps;
}

/**
 * An item's picture as the client keeps it: a flag, a width and a height,
 * where each row starts, and each row as runs of pixels after gaps; the box
 * its pixels fill (a pixel of 0 is not drawn).
 */
export function itemArtBounds(
  data: Buffer,
): readonly [number, number, number, number, number, number] | undefined {
  if (data.length < 8) return undefined;
  const width = data.readUInt16LE(4);
  const height = data.readUInt16LE(6);
  if (width === 0 || height === 0 || width > 1024 || height > 1024) return undefined;
  const rows = 8;
  const start = rows + height * 2;
  if (start > data.length) return undefined;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    let at = start + data.readUInt16LE(rows + y * 2) * 2;
    let x = 0;
    while (at + 4 <= data.length) {
      const gap = data.readUInt16LE(at);
      const run = data.readUInt16LE(at + 2);
      at += 4;
      if (gap + run === 0) break;
      x += gap;
      for (let i = 0; i < run && at + 2 <= data.length; i++, at += 2, x++) {
        if (x >= width || data.readUInt16LE(at) === 0) continue;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }
    }
  }
  if (right < 0) return [width, height, 0, 0, width - 1, height - 1];
  return [width, height, left, top, right, bottom];
}

/** The sizes and drawn boxes of item art, from artLegacyMUL.uop or art.mul with artidx.mul. */
function readItemArt(folder: string): MetricsTable['items'] {
  return either(
    () => readItemUop(folder),
    () => readItemMul(folder),
    {},
  );
}

/** Keeps an item picture's box in a table of them, where it has one. */
const putting =
  (items: MetricsTable['items']) =>
  (graphic: number, data: Buffer): void => {
    const bounds = itemArtBounds(data);
    if (bounds) items[String(graphic)] = bounds;
  };

function readItemUop(folder: string): MetricsTable['items'] {
  const items: MetricsTable['items'] = {};
  const uop = named(folder, 'artLegacyMUL.uop');
  if (uop) {
    const names = Array.from(
      { length: ITEM_COUNT },
      (_, id) => `build/artlegacymul/${String(STATIC_BASE + id).padStart(8, '0')}.tga`,
    );
    eachUopFile(uop, names, putting(items));
  }
  return items;
}

function readItemMul(folder: string): MetricsTable['items'] {
  const items: MetricsTable['items'] = {};
  const put = putting(items);
  const mul = named(folder, 'art.mul');
  const idx = named(folder, 'artidx.mul');
  if (!mul || !idx) return items;
  const index = readFileSync(idx);
  const art = readFileSync(mul);
  for (let id = 0; id < ITEM_COUNT; id++) {
    const at = (STATIC_BASE + id) * 12;
    if (at + 12 > index.length) break;
    const offset = index.readInt32LE(at);
    const length = index.readInt32LE(at + 4);
    if (offset < 0 || length <= 0 || offset + length > art.length) continue;
    put(id, art.subarray(offset, offset + length));
  }
  return items;
}

/** Reads the numbers a layout needs from the client's files in a folder. */
export function generateMetrics(folder: string): MetricsTable {
  const unicode: MetricsTable['unicode'] = {};
  for (const font of WINDOW_FONTS) {
    const path = named(folder, font === 0 ? 'unifont.mul' : `unifont${font}.mul`);
    if (!path) continue;
    const glyphs = whole(() => readUnicodeFont(readFileSync(path)), {});
    // One nothing could be read from is none: its letters are guessed, not taken to have no width.
    if (Object.keys(glyphs).length > 0) unicode[String(font)] = glyphs;
  }
  const fonts = named(folder, 'fonts.mul');
  return {
    version: TABLE_VERSION,
    files: sourceFiles(folder),
    unicode,
    ascii: fonts ? whole(() => readAsciiFonts(readFileSync(fonts)), []) : [],
    gumps: readGumpSizes(folder),
    items: readItemArt(folder),
  };
}

const sameFiles = (a: MetricsTable['files'], b: MetricsTable['files']): boolean => {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key]?.[0] === b[key]?.[0] && a[key]?.[1] === b[key]?.[1])
  );
};

/**
 * The client's metrics for a folder: from the table kept at `cache` where it
 * was made from the files as they are, or made from them afresh and kept
 * there; guessed when the folder has none of the files. Says which files are
 * lacking.
 */
export function loadMetrics(
  folder: string,
  cache: string,
  log?: { info(message: string): void; warn(message: string): void },
): ClientMetrics {
  const metrics = new ClientMetrics(loadTable(folder, cache, log), folder);
  if (metrics.missing.length > 0)
    log?.warn(
      `${folder} lacks ${metrics.missing.join(', ')}, or they cannot be read: windows are laid out by guess, with buttons and words out of place, until the files are put there and the shard is restarted`,
    );
  return metrics;
}

function loadTable(
  folder: string,
  cache: string,
  log?: { info(message: string): void; warn(message: string): void },
): MetricsTable | undefined {
  const files = sourceFiles(folder);
  if (Object.keys(files).length === 0) return undefined;
  if (existsSync(cache))
    try {
      const kept = JSON.parse(readFileSync(cache, 'utf8')) as MetricsTable;
      if (kept.version === TABLE_VERSION && sameFiles(kept.files, files) && readWhole(kept))
        return kept;
    } catch {
      // A table that does not read is made again.
    }
  const started = Date.now();
  const table = generateMetrics(folder);
  try {
    mkdirSync(dirname(cache), { recursive: true });
    writeFileSync(cache, JSON.stringify(table));
  } catch (error) {
    log?.warn(`the client's metrics could not be kept in ${cache}: ${String(error)}`);
  }
  log?.info(
    `client metrics read from ${folder} in ${Date.now() - started} ms: ${Object.keys(table.unicode).length} unicode fonts, ${Object.keys(table.gumps).length} gump pictures, ${Object.keys(table.items).length} item pictures`,
  );
  return table;
}

// ---- the shard's ------------------------------------------------------------------------------

let current = new ClientMetrics();

/** The metrics windows are laid out by: the shard's client's, once read; guessed before. */
export function clientMetrics(): ClientMetrics {
  return current;
}

/** Sets the metrics windows are laid out by (the server, as it starts; a test, its own font). Returns those before. */
export function useClientMetrics(metrics: ClientMetrics | undefined): ClientMetrics {
  const before = current;
  current = metrics ?? new ClientMetrics();
  return before;
}
