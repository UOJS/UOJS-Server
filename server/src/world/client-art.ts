import {
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import type {
  Glyph,
  GumpAssets,
  ItemPicture,
  Picture,
  UnicodeFont,
} from '@uojs/protocol/gump-render';
import { TileData } from './tile-data.ts';
import { UopFile, bwtDecompress } from './uop.ts';

/**
 * The client's art, hues, fonts and words, read from its folder as windows
 * are drawn (the panel's, gump-render.js): pictures for windows (gump art)
 * and item art with their pixels, hues.mul, the unicode fonts and
 * Cliloc.enu. Read as ClassicUO reads them:
 * - gump art from gumpartLegacyMUL.uop (each file its width and height and
 *   then its rows), or gumpart.mul by gumpidx.mul (the size in the index);
 *   each row a run of colour and length pairs from a table of where rows
 *   start; a picture it lacks drawn as gump.def's stand-in, in its hue;
 * - item art from artLegacyMUL.uop, or art.mul by artidx.mul (from entry
 *   0x4000): a flag, width and height, where each row starts, and each row
 *   as gaps and runs of pixels; partly hued where tiledata says;
 * - hues.mul: groups of a header and eight hues, each 32 colours, two
 *   numbers and a name of 20 bytes;
 * - unifont.mul (font 0), unifont1.mul ...: 65,536 offsets, each to a
 *   glyph's offset across and down, width, height and its bits;
 * - Cliloc.enu: a 6-byte header, then each entry's number, a flag, its
 *   length and its words (UTF-8); packed by the later clients' transform
 *   where its fourth byte is 0x8E.
 * Nothing is written, and nothing is kept open between reads. Pictures
 * once read are kept, the most recently drawn, so a window drawn again
 * reads nothing.
 */

const UNICODE_FONTS = 13;
const GUMP_COUNT = 0x10000;
const ITEM_COUNT = 0x10000;
const STATIC_BASE = 0x4000;
/** tiledata's flag for item art hued only where it is grey. */
const PARTIAL_HUE = 0x00040000;
/** How much of each kind of art is kept, in bytes: the pictures windows are drawn with, item art, and the unicode fonts. */
const KEPT_GUMP_BYTES = 24 << 20;
const KEPT_ITEM_BYTES = 8 << 20;
const KEPT_FONT_BYTES = 12 << 20;

/** Item art and whether it is hued only where grey. */
type Item = ItemPicture & { partialHue: boolean };

/** What a folder has of the client's art, as the panel is told it (`/api/art`). */
export interface ArtSummary {
  /** Whether the folder is there to read at all. */
  folder: boolean;
  /** Where its pictures for windows come from: the UOP container, the .mul files, or nowhere. */
  gumps: 'uop' | 'mul' | null;
  items: 'uop' | 'mul' | null;
  /** How many hues hues.mul has. */
  hues: number;
  /** The unicode fonts it has, by number. */
  fonts: number[];
  cliloc: boolean;
  tiledata: boolean;
}

/**
 * Which art a folder has (`/api/art/index`): the numbers of its pictures for
 * windows and of its item art, as runs of `[first, last]`, each picture's
 * size, and the name of each item art, in the order of their numbers (""
 * where tiledata names none).
 */
export interface ArtIndex {
  gumps: [first: number, last: number][];
  /** Each picture's width and height, in the order of its numbers; null while they are still being read. */
  sizes: [width: number, height: number][] | null;
  items: [first: number, last: number][];
  names: string[];
}

/** Numbers in order as runs of those next to each other. */
function runsOf(ids: readonly number[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const id of ids) {
    const last = runs[runs.length - 1];
    if (last && last[1] === id - 1) last[1] = id;
    else runs.push([id, id]);
  }
  return runs;
}

/** A file of the client's read a piece at a time. */
class Pieces {
  readonly path: string;
  constructor(path: string) {
    this.path = path;
  }
  read(offset: number, length: number): Buffer {
    const fd = openSync(this.path, 'r');
    try {
      const out = Buffer.alloc(length);
      let done = 0;
      while (done < length) {
        const n = readSync(fd, out, done, length - done, offset + done);
        if (n === 0) break;
        done += n;
      }
      return done === length ? out : out.subarray(0, done);
    } finally {
      closeSync(fd);
    }
  }
}

/**
 * A map keeping only the most recently used, up to so many bytes of them by what `size` says of
 * each: a window's picture may be a few hundred bytes or a megabyte, so a count would not bound it.
 * The one last used is kept whatever its size.
 */
class Kept<K, V> {
  private readonly map = new Map<K, V>();
  private readonly most: number;
  private readonly size: (value: V) => number;
  private held = 0;
  constructor(most: number, size: (value: V) => number) {
    this.most = most;
    this.size = size;
  }
  /** How many bytes are kept now. */
  get bytes(): number {
    return this.held;
  }
  get(key: K): V | undefined {
    const value = this.map.get(key);
    if (value !== undefined) {
      this.map.delete(key);
      this.map.set(key, value);
    }
    return value;
  }
  has(key: K): boolean {
    return this.map.has(key);
  }
  set(key: K, value: V): void {
    const was = this.map.get(key);
    if (was !== undefined) this.held -= this.size(was);
    this.map.delete(key);
    this.map.set(key, value);
    this.held += this.size(value);
    while (this.held > this.most && this.map.size > 1) {
      const oldest = this.map.keys().next().value as K;
      this.held -= this.size(this.map.get(oldest) as V);
      this.map.delete(oldest);
    }
  }
}

/** What a picture takes to keep: its pixels, and a little for itself; next to nothing where the client has none. */
const pictureBytes = (picture: Picture | null): number =>
  picture ? picture.pixels.byteLength + 64 : 16;

/** A gump.def line: a picture the client lacks, drawn as the first of others it has, in a hue. */
export function readGumpDefHues(text: string): Map<number, { instead: number[]; hue: number }> {
  const found = new Map<number, { instead: number[]; hue: number }>();
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*\{([^}]*)\}\s*(-?\d+)?/.exec(line);
    if (!m) continue;
    const instead = (m[2] ?? '')
      .split(/[\s,]+/)
      .filter((one) => one !== '')
      .map(Number)
      .filter((n) => Number.isInteger(n));
    found.set(Number(m[1]), { instead, hue: Number(m[3] ?? 0) & 0xffff });
  }
  return found;
}

/** Gump art's rows: a 32-bit offset (in 4-byte units) a row, then pairs of a 16-bit colour (0 clear) and a run. */
export function decodeGump(rows: Buffer, width: number, height: number): Uint16Array {
  const pixels = new Uint16Array(width * height);
  const half = rows.length >> 2;
  if (rows.length < height * 4) return pixels;
  for (let y = 0; y < height; y++) {
    const start = rows.readInt32LE(y * 4);
    const size = y < height - 1 ? rows.readInt32LE((y + 1) * 4) - start : half - start;
    let at = start * 4;
    let p = y * width;
    for (let i = 0; i < size && at + 4 <= rows.length; i++, at += 4) {
      const value = rows.readUInt16LE(at);
      let run = rows.readUInt16LE(at + 2);
      // A run past the picture's end is cut short, as the client cuts it.
      if (p + run > pixels.length) run = Math.max(0, pixels.length - p);
      if (value !== 0) pixels.fill(value, p, p + run);
      p += run;
    }
  }
  return pixels;
}

/** Item art as its file is: a flag, width, height, each row's start (16-bit, in 2-byte units), then gaps and runs of pixels, a row ending at 0,0. */
export function decodeItem(data: Buffer): Picture | undefined {
  if (data.length < 8) return undefined;
  const width = data.readUInt16LE(4);
  const height = data.readUInt16LE(6);
  if (width === 0 || height === 0 || width > 2048 || height > 2048) return undefined;
  const lookup = 8;
  const start = lookup + height * 2;
  if (start > data.length) return undefined;
  const pixels = new Uint16Array(width * height);
  const word = (at: number): number => (at + 2 <= data.length ? data.readUInt16LE(at) : 0);
  let x = 0;
  let y = 0;
  let at = start + word(lookup) * 2;
  while (y < height && at + 4 <= data.length) {
    const gap = word(at);
    const run = word(at + 2);
    at += 4;
    if (gap + run >= 2048) break;
    if (gap + run !== 0) {
      x += gap;
      let p = y * width + x;
      for (let j = 0; j < run; j++, p++, at += 2) {
        const value = word(at);
        if (value !== 0 && p < pixels.length) pixels[p] = value;
      }
      x += run;
    } else {
      x = 0;
      y++;
      at = start + word(lookup + y * 2) * 2;
    }
  }
  return { width, height, pixels };
}

/** hues.mul's colours (32 a hue) and names. */
export function readHues(file: Buffer): { colors: Uint16Array; names: string[] } {
  const groups = Math.floor(file.length / 708);
  const colors = new Uint16Array(groups * 8 * 32);
  const names: string[] = [];
  for (let g = 0; g < groups; g++)
    for (let e = 0; e < 8; e++) {
      const at = g * 708 + 4 + e * 88;
      for (let c = 0; c < 32; c++) colors[(g * 8 + e) * 32 + c] = file.readUInt16LE(at + c * 2);
      const name = file.subarray(at + 68, at + 88);
      const end = name.indexOf(0);
      names.push(name.subarray(0, end < 0 ? 20 : end).toString('latin1'));
    }
  return { colors, names };
}

/** A unicode font file's letters, read as they are asked for. */
export function unicodeFont(file: Buffer): UnicodeFont {
  const glyphs = new Map<number, Glyph | null>();
  return {
    glyph(code: number): Glyph | undefined {
      const kept = glyphs.get(code);
      if (kept !== undefined) return kept ?? undefined;
      let glyph: Glyph | null = null;
      if (code >= 0 && code < 0x10000 && code * 4 + 4 <= file.length) {
        const offset = file.readUInt32LE(code * 4);
        if (offset !== 0 && offset !== 0xffffffff && offset + 4 <= file.length) {
          const width = file.readInt8(offset + 2);
          const height = file.readInt8(offset + 3);
          if (width > 0 && height > 0) {
            const size = (((width - 1) >> 3) + 1) * height;
            glyph = {
              offsetX: file.readInt8(offset),
              offsetY: file.readInt8(offset + 1),
              width,
              height,
              bits: new Uint8Array(file.subarray(offset + 4, offset + 4 + size)),
            };
          }
        }
      }
      glyphs.set(code, glyph);
      return glyph ?? undefined;
    },
  };
}

/** Cliloc.enu's words by number. */
export function readCliloc(file: Buffer): Map<number, string> {
  const data = file.length > 3 && file[3] === 0x8e ? bwtDecompress(file) : file;
  const words = new Map<number, string>();
  let at = 6;
  while (at + 7 <= data.length) {
    const number = data.readInt32LE(at);
    const length = data.readUInt16LE(at + 5);
    at += 7;
    if (at + length > data.length) break;
    words.set(number, data.toString('utf8', at, at + length));
    at += length;
  }
  return words;
}

const gumpName = (id: number): string =>
  `build/gumpartlegacymul/${String(id).padStart(8, '0')}.tga`;
const artName = (graphic: number): string =>
  `build/artlegacymul/${String(STATIC_BASE + graphic).padStart(8, '0')}.tga`;

/** The client's art in a folder, as windows are drawn from it. */
export class ClientArt implements GumpAssets {
  readonly folder: string;
  private readonly files = new Map<string, string>();
  private gumpSource: { uop: UopFile } | { index: Buffer; data: Pieces } | null | undefined;
  private itemSource: { uop: UopFile } | { index: Buffer; data: Pieces } | null | undefined;
  private def: Map<number, { instead: number[]; hue: number }> | undefined;
  private tiles: TileData | null | undefined;
  private hueTable: { colors: Uint16Array; names: string[] } | null | undefined;
  private clilocs: Map<number, string> | null | undefined;
  private readonly fonts = new Kept<number, { face: UnicodeFont | null; bytes: number }>(
    KEPT_FONT_BYTES,
    (font) => font.bytes,
  );
  private readonly gumps = new Kept<number, Picture | null>(KEPT_GUMP_BYTES, pictureBytes);
  private readonly items = new Kept<number, Item | null>(KEPT_ITEM_BYTES, pictureBytes);
  private artIndex: ArtIndex | undefined;
  private animData: Buffer | null | undefined;

  constructor(folder: string) {
    this.folder = folder;
    try {
      // The client's files are found whatever the case of their names.
      for (const name of readdirSync(folder))
        this.files.set(name.toLowerCase(), join(folder, name));
    } catch {
      // No folder: no art.
    }
  }

  /**
   * How an item's art is animated, as the client plays an effect or an
   * animated thing (animdata.mul, as ClassicUO's AnimDataLoader reads it):
   * its frames, as the graphics shown in turn, and how long each is held, in
   * the client's units (each the effect's speed × 10 milliseconds); nothing
   * for art that is not animated, or a folder with no animdata.mul.
   */
  animation(graphic: number): { frames: number[]; interval: number } | undefined {
    if (this.animData === undefined) {
      const path = this.file('animdata.mul');
      try {
        this.animData = path ? readFileSync(path) : null;
      } catch {
        this.animData = null;
      }
    }
    const data = this.animData;
    // Blocks of eight, each a four-byte header and eight entries of 68 bytes: 64 frame offsets, then a byte unused, the count, the interval and the start.
    const at = graphic * 68 + 4 * ((graphic >> 3) + 1);
    if (!data || graphic < 0 || at + 68 > data.length) return undefined;
    const count = Math.min(64, data[at + 65]!);
    if (count === 0) return undefined;
    const frames: number[] = [];
    for (let i = 0; i < count; i++) frames.push((graphic + data.readInt8(at + i)) & 0xffff);
    return { frames, interval: data[at + 66]! };
  }

  private file(name: string): string | undefined {
    const path = this.files.get(name.toLowerCase());
    return path && existsSync(path) && statSync(path).isFile() ? path : undefined;
  }

  private source(
    uop: string,
    mul: string,
    idx: string,
  ): { uop: UopFile } | { index: Buffer; data: Pieces } | null {
    const container = this.file(uop);
    if (container)
      try {
        return { uop: UopFile.open(container) };
      } catch {
        // A container that does not read leaves the .mul files to try.
      }
    const data = this.file(mul);
    const index = this.file(idx);
    return data && index ? { index: readFileSync(index), data: new Pieces(data) } : null;
  }

  private gumpFiles() {
    if (this.gumpSource === undefined)
      this.gumpSource = this.source('gumpartLegacyMUL.uop', 'gumpart.mul', 'gumpidx.mul');
    return this.gumpSource;
  }

  private itemFiles() {
    if (this.itemSource === undefined)
      this.itemSource = this.source('artLegacyMUL.uop', 'art.mul', 'artidx.mul');
    return this.itemSource;
  }

  /** A picture as its file has it, without gump.def's stand-ins. */
  private readGump(id: number): Picture | undefined {
    const files = this.gumpFiles();
    if (!files || id < 0 || id >= GUMP_COUNT) return undefined;
    if ('uop' in files) {
      const data = files.uop.read(gumpName(id));
      if (!data || data.length < 8) return undefined;
      const width = data.readUInt32LE(0);
      const height = data.readUInt32LE(4);
      if (width === 0 || height === 0 || width > 4096 || height > 4096) return undefined;
      return { width, height, pixels: decodeGump(data.subarray(8), width, height) };
    }
    const at = id * 12;
    if (at + 12 > files.index.length) return undefined;
    const offset = files.index.readInt32LE(at);
    const length = files.index.readInt32LE(at + 4);
    const extra = files.index.readUInt32LE(at + 8);
    const width = (extra >>> 16) & 0xffff;
    const height = extra & 0xffff;
    if (offset < 0 || length <= 0 || width === 0 || height === 0) return undefined;
    return { width, height, pixels: decodeGump(files.data.read(offset, length), width, height) };
  }

  gump(id: number): Picture | undefined {
    const kept = this.gumps.get(id);
    if (kept !== undefined) return kept ?? undefined;
    let picture = this.readGump(id);
    if (!picture) {
      if (!this.def) {
        const path = this.file('gump.def');
        this.def = path ? readGumpDefHues(readFileSync(path, 'latin1')) : new Map();
      }
      const stand = this.def.get(id);
      for (const other of stand?.instead ?? []) {
        const found = this.readGump(other);
        if (!found) continue;
        picture = stand && stand.hue !== 0 ? this.hued(found, stand.hue) : found;
        break;
      }
    }
    this.gumps.set(id, picture ?? null);
    return picture;
  }

  /** A picture with a hue put into its colours, as the client puts gump.def's (by each pixel's red). */
  private hued(picture: Picture, hue: number): Picture {
    const hues = this.hues();
    const count = hues ? hues.length >> 5 : 0;
    if (!hues || hue === 0 || hue >= count) return picture;
    const pixels = picture.pixels.map((c) =>
      c === 0 ? 0 : (hues[(hue - 1) * 32 + ((c >> 10) & 0x1f)] ?? c),
    );
    return { width: picture.width, height: picture.height, pixels };
  }

  item(graphic: number): Item | undefined {
    const kept = this.items.get(graphic);
    if (kept !== undefined) return kept ?? undefined;
    let found: Item | undefined;
    const files = this.itemFiles();
    if (files && graphic >= 0 && graphic < ITEM_COUNT) {
      let data: Buffer | undefined;
      if ('uop' in files) data = files.uop.read(artName(graphic));
      else {
        const at = (STATIC_BASE + graphic) * 12;
        if (at + 12 <= files.index.length) {
          const offset = files.index.readInt32LE(at);
          const length = files.index.readInt32LE(at + 4);
          if (offset >= 0 && length > 0) data = files.data.read(offset, length);
        }
      }
      const picture = data ? decodeItem(data) : undefined;
      if (picture) found = { ...picture, partialHue: this.partialHue(graphic) };
    }
    this.items.set(graphic, found ?? null);
    return found;
  }

  /** Whether tiledata says an item's art is hued only where it is grey. */
  private partialHue(graphic: number): boolean {
    return ((this.tileData()?.itemFlags[graphic] ?? 0) & PARTIAL_HUE) !== 0;
  }

  private tileData(): TileData | null {
    if (this.tiles === undefined) {
      const path = this.file('tiledata.mul');
      try {
        this.tiles = path ? TileData.load(path) : null;
      } catch {
        this.tiles = null;
      }
    }
    return this.tiles;
  }

  private hueFile(): { colors: Uint16Array; names: string[] } | null {
    if (this.hueTable === undefined) {
      const path = this.file('hues.mul');
      this.hueTable = path ? readHues(readFileSync(path)) : null;
    }
    return this.hueTable;
  }

  hues(): Uint16Array | undefined {
    return this.hueFile()?.colors;
  }

  hueNames(): readonly string[] {
    return this.hueFile()?.names ?? [];
  }

  font(font: number): UnicodeFont | undefined {
    if (!Number.isInteger(font) || font < 0 || font >= UNICODE_FONTS) return undefined;
    let kept = this.fonts.get(font);
    if (kept === undefined) {
      const path = this.file(font === 0 ? 'unifont.mul' : `unifont${font}.mul`);
      const file = path ? readFileSync(path) : undefined;
      kept = { face: file ? unicodeFont(file) : null, bytes: file?.length ?? 0 };
      this.fonts.set(font, kept);
    }
    return kept.face ?? undefined;
  }

  cliloc(id: number): string | undefined {
    if (this.clilocs === undefined) {
      const path = this.file('Cliloc.enu');
      try {
        this.clilocs = path ? readCliloc(readFileSync(path)) : null;
      } catch {
        this.clilocs = null;
      }
    }
    return this.clilocs?.get(id);
  }

  /**
   * Which pictures for windows and which item art the folder has, by number
   * (its own files only: gump.def's stand-ins are not counted), each
   * picture's size, and each item's name as tiledata.mul gives it: for the
   * panel's art browser. Worked out once. The sizes are in gumpidx.mul's
   * index; a UOP container has them only at the start of each picture, which
   * is packed, so there they are read after, a few pictures at a time between
   * the server's other work, and `sizes` is null until they have been.
   */
  index(): ArtIndex {
    if (this.artIndex) return this.artIndex;
    const gumps: number[] = [];
    const sizes: [number, number][] = [];
    const items: number[] = [];
    const gumpFiles = this.gumpFiles();
    if (gumpFiles)
      for (let id = 0; id < GUMP_COUNT; id++) {
        if ('uop' in gumpFiles) {
          if (gumpFiles.uop.has(gumpName(id))) gumps.push(id);
          continue;
        }
        const at = id * 12;
        if (at + 12 > gumpFiles.index.length) break;
        const extra = gumpFiles.index.readUInt32LE(at + 8);
        if (gumpFiles.index.readInt32LE(at) < 0 || gumpFiles.index.readInt32LE(at + 4) <= 0)
          continue;
        if (extra >>> 16 === 0 || (extra & 0xffff) === 0) continue;
        gumps.push(id);
        sizes.push([extra >>> 16, extra & 0xffff]);
      }
    const itemFiles = this.itemFiles();
    if (itemFiles)
      for (let graphic = 0; graphic < ITEM_COUNT; graphic++) {
        if ('uop' in itemFiles) {
          if (itemFiles.uop.has(artName(graphic))) items.push(graphic);
          continue;
        }
        const at = (STATIC_BASE + graphic) * 12;
        if (at + 12 > itemFiles.index.length) break;
        if (itemFiles.index.readInt32LE(at) >= 0 && itemFiles.index.readInt32LE(at + 4) > 0)
          items.push(graphic);
      }
    const names = this.tileData()?.itemNames ?? [];
    const index: ArtIndex = {
      gumps: runsOf(gumps),
      sizes: gumpFiles && 'uop' in gumpFiles ? null : sizes,
      items: runsOf(items),
      names: items.map((graphic) => names[graphic] ?? ''),
    };
    this.artIndex = index;
    if (gumpFiles && 'uop' in gumpFiles) void this.readSizes(gumpFiles.uop, gumps, index);
    return index;
  }

  /** The sizes of a UOP container's pictures, ten at a time, the server's other work let in between. */
  private async readSizes(uop: UopFile, gumps: readonly number[], index: ArtIndex): Promise<void> {
    const sizes: [number, number][] = [];
    for (let i = 0; i < gumps.length; i++) {
      if (i % 10 === 0) await new Promise((resolve) => setImmediate(resolve));
      let head: Buffer | undefined;
      try {
        head = uop.readStart(gumpName(gumps[i] as number), 8);
      } catch {
        head = undefined;
      }
      sizes.push(head && head.length >= 8 ? [head.readUInt32LE(0), head.readUInt32LE(4)] : [0, 0]);
    }
    index.sizes = sizes;
  }

  summary(): ArtSummary {
    const kind = (files: { uop: UopFile } | { index: Buffer; data: Pieces } | null) =>
      files ? ('uop' in files ? ('uop' as const) : ('mul' as const)) : null;
    const fonts: number[] = [];
    for (let n = 0; n < UNICODE_FONTS; n++)
      if (this.file(n === 0 ? 'unifont.mul' : `unifont${n}.mul`)) fonts.push(n);
    return {
      folder: this.files.size > 0,
      gumps: kind(this.gumpFiles()),
      items: kind(this.itemFiles()),
      hues: (this.hues()?.length ?? 0) >> 5,
      fonts,
      cliloc: this.file('Cliloc.enu') !== undefined,
      tiledata: this.file('tiledata.mul') !== undefined,
    };
  }
}

// ---- as the panel is sent them (gump-render.js reads these) -----------------------------------

/** Pictures as records: a 32-bit number, 16-bit width, height and flags (1: partly hued), then the pixels; nothing there has no size. */
export function encodePictures(
  pictures: readonly (readonly [id: number, picture: ItemPicture | undefined])[],
): Buffer {
  const parts: Buffer[] = [];
  for (const [id, picture] of pictures) {
    const head = Buffer.alloc(10);
    head.writeUInt32LE(id >>> 0, 0);
    if (picture) {
      head.writeUInt16LE(picture.width, 4);
      head.writeUInt16LE(picture.height, 6);
      head.writeUInt16LE(picture.partialHue ? 1 : 0, 8);
      const body = Buffer.alloc(picture.pixels.length * 2);
      picture.pixels.forEach((c, i) => body.writeUInt16LE(c, i * 2));
      parts.push(head, body);
    } else parts.push(head);
  }
  return Buffer.concat(parts);
}

/** Hues: their count, each one's 32 colours, then each one's name in 20 bytes. */
export function encodeHues(colors: Uint16Array, names: readonly string[]): Buffer {
  const count = colors.length >> 5;
  const out = Buffer.alloc(4 + count * 64 + count * 20);
  out.writeUInt32LE(count, 0);
  for (let i = 0; i < count * 32; i++) out.writeUInt16LE(colors[i] ?? 0, 4 + i * 2);
  names
    .slice(0, count)
    .forEach((name, h) => out.write(name.slice(0, 20), 4 + count * 64 + h * 20, 'latin1'));
  return out;
}

/** 256 letters of a font from `block * 256`: each one's offsets, width and height, then the bits of those with a size. */
export function encodeFontBlock(face: UnicodeFont, block: number): Buffer {
  const head = Buffer.alloc(256 * 4);
  const bodies: Buffer[] = [];
  for (let i = 0; i < 256; i++) {
    const glyph = face.glyph(block * 256 + i);
    if (!glyph) continue;
    head.writeInt8(Math.max(-128, Math.min(127, glyph.offsetX)), i * 4);
    head.writeInt8(Math.max(-128, Math.min(127, glyph.offsetY)), i * 4 + 1);
    head.writeUInt8(glyph.width, i * 4 + 2);
    head.writeUInt8(glyph.height, i * 4 + 3);
    bodies.push(Buffer.from(glyph.bits));
  }
  return Buffer.concat([head, ...bodies]);
}

const opened = new Map<string, ClientArt>();

/** The client's art in a folder, read once for every window drawn from it. */
export function clientArtOf(folder: string): ClientArt {
  let art = opened.get(folder);
  if (!art) opened.set(folder, (art = new ClientArt(folder)));
  return art;
}

/** What a client folder has of the art windows are drawn from, or that there is none (no folder set). */
export function artSummary(folder: string | null): ArtSummary {
  if (!folder)
    return {
      folder: false,
      gumps: null,
      items: null,
      hues: 0,
      fonts: [],
      cliloc: false,
      tiledata: false,
    };
  return clientArtOf(folder).summary();
}
