import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import type {
  Glyph,
  GumpAssets,
  ItemPicture,
  Picture,
  UnicodeFont,
} from '@uojs/protocol/gump-render';
import { uopHash } from '../../src/world/uop.ts';
import { testFont } from './test-metrics.ts';

/**
 * Made-up art, hues, fonts and words for drawing windows in the tests:
 * nothing here is read from or copied out of the client's files. Its sizes
 * are those of the tests' made-up metrics (test-metrics.ts), so a window laid
 * out in the tests' font is drawn in the same font.
 *
 * - Frames (nine pictures from their number, each piece square): 5054
 *   (pieces 10), 3000 (3) and 9350 (2; it is 0x2486, the client's backing
 *   for markup). Each piece is one colour of its own, with a lighter pixel
 *   at its top left corner, so where a piece is tiled can be seen.
 * - Buttons 28 by 20 (4005 to 5220 and 2103/2104, as test-metrics), the
 *   tick boxes 210/211 (18 by 18), round buttons 208/209 (16 by 16), the
 *   dark tile 2624 (200 by 200, a checker), the scroll bar (250 to 257,
 *   15 wide) and flag (0x824, 0x825, 0x828).
 * - 9000: four pixels, 1 by 4: a grey one, a coloured one, one with no red
 *   (the darkest) and a clear one, for hues. 9001 is not there: gump.def
 *   stands 9000 in for it, in hue 2.
 * - Item 0 (the client's stand-in for art it lacks) 4 by 4; 0x0EED 20 by 20
 *   with its pixels from 5,5 to 14,14; 0x1000 2 by 1, a grey pixel and a
 *   coloured one, hued only where grey (tiledata's flag).
 * - 3000 hues, each of 32 shades worked out from its number.
 * - Unicode fonts 0, 1 and 2 with the letters of test-metrics (each glyph
 *   as wide as its advance less one, from 2 down), drawn as outlined boxes
 *   with a stroke.
 * - A few words of the client's (clilocs).
 */

export const rgb = (r: number, g: number, b: number): number =>
  ((r & 31) << 10) | ((g & 31) << 5) | (b & 31);

const solid = (width: number, height: number, color: number, corner = color): Picture => {
  const pixels = new Uint16Array(width * height).fill(color);
  pixels[0] = corner;
  return { width, height, pixels };
};

/** The colour of each frame's piece: by frame and piece, never 0. */
export const frameColor = (base: number, piece: number): number =>
  rgb(
    ((base * 7 + piece * 3) % 28) + 2,
    ((base + piece * 5) % 28) + 2,
    ((piece * 11 + base * 3) % 28) + 2,
  );
/** The lighter pixel at each piece's corner. */
export const frameCorner = (base: number, piece: number): number =>
  rgb(31, (base + piece) % 31, (piece * 3) % 31);

/** Frames by number, and the size of their pieces (9350 is 0x2486, the client's backing for markup). */
export const FRAMES: Readonly<Record<number, number>> = { 5054: 10, 3000: 3, 9350: 2 };
export const BUTTONS = [4005, 4006, 4007, 4014, 4016, 4017, 4019, 4023, 4025, 5220, 2103, 2104];
export const buttonColor = (id: number): number => rgb(id % 31, (id >> 3) % 31, 20);

function gumps(): Map<number, Picture> {
  const all = new Map<number, Picture>();
  for (const [base, size] of Object.entries(FRAMES))
    for (let piece = 0; piece < 9; piece++)
      all.set(
        Number(base) + piece,
        solid(size, size, frameColor(Number(base), piece), frameCorner(Number(base), piece)),
      );
  for (const id of BUTTONS) all.set(id, solid(28, 20, buttonColor(id), rgb(31, 31, 31)));
  all.set(210, solid(18, 18, rgb(20, 20, 20)));
  all.set(211, solid(18, 18, rgb(4, 28, 4)));
  all.set(208, solid(16, 16, rgb(20, 20, 4)));
  all.set(209, solid(16, 16, rgb(28, 4, 28)));
  const checker = new Uint16Array(200 * 200);
  for (let y = 0; y < 200; y++)
    for (let x = 0; x < 200; x++)
      checker[y * 200 + x] = (x >> 2) % 2 === (y >> 2) % 2 ? rgb(3, 3, 5) : rgb(6, 6, 8);
  all.set(2624, { width: 200, height: 200, pixels: checker });
  // The scroll bar: up and down 15 by 21, the track's ends and middle 15 by 32, the slider 13 by 25.
  all.set(250, solid(15, 21, rgb(10, 10, 30)));
  all.set(251, solid(15, 21, rgb(10, 30, 10)));
  all.set(252, solid(15, 21, rgb(30, 10, 10)));
  all.set(253, solid(15, 21, rgb(30, 30, 10)));
  all.set(254, solid(13, 25, rgb(31, 31, 31)));
  all.set(255, solid(15, 32, rgb(12, 12, 12)));
  all.set(256, solid(15, 32, rgb(16, 16, 16)));
  all.set(257, solid(15, 32, rgb(20, 20, 20)));
  all.set(0x824, solid(15, 10, rgb(5, 25, 25)));
  all.set(0x825, solid(15, 10, rgb(25, 5, 25)));
  all.set(0x828, solid(13, 12, rgb(25, 25, 5)));
  all.set(9000, {
    width: 4,
    height: 1,
    pixels: Uint16Array.from([rgb(16, 16, 16), rgb(20, 8, 4), rgb(0, 12, 12), 0]),
  });
  return all;
}

function items(): Map<number, ItemPicture & { partialHue: boolean }> {
  const all = new Map<number, ItemPicture & { partialHue: boolean }>();
  all.set(0, { ...solid(4, 4, rgb(31, 0, 31)), partialHue: false });
  const coin = new Uint16Array(20 * 20);
  for (let y = 5; y <= 14; y++)
    for (let x = 5; x <= 14; x++) coin[y * 20 + x] = rgb(28, 24, (x + y) % 8);
  all.set(0x0eed, { width: 20, height: 20, pixels: coin, partialHue: false });
  all.set(0x1000, {
    width: 2,
    height: 1,
    pixels: Uint16Array.from([rgb(18, 18, 18), rgb(24, 6, 2)]),
    partialHue: true,
  });
  return all;
}

/** 3000 made-up hues: shade i of hue h. The first is all but black, as the client's is (its words show without a border). */
export const hueShade = (h: number, i: number): number =>
  h === 0
    ? 1
    : rgb(Math.min(31, (i * ((h % 5) + 1)) % 32), (i + h) % 32, (h * 7 + i * 3) % 32) || 1;

function hues(): { colors: Uint16Array; names: string[] } {
  const colors = new Uint16Array(3000 * 32);
  for (let h = 0; h < 3000; h++) for (let i = 0; i < 32; i++) colors[h * 32 + i] = hueShade(h, i);
  return { colors, names: Array.from({ length: 3000 }, (_, h) => `hue ${h}`) };
}

/** A made-up letter: an outlined box with a stroke across, from its code. */
function glyphOf(code: number, advance: number, tall: number): Glyph {
  const width = Math.max(1, advance - 1);
  const offsetY = 2;
  const height = Math.max(1, tall - offsetY);
  const row = ((width - 1) >> 3) + 1;
  const bits = new Uint8Array(row * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const on =
        y === 0 || y === height - 1 || x === 0 || x === width - 1 || (x + y + code) % 4 === 0;
      if (on) bits[y * row + (x >> 3)]! |= 1 << (7 - (x & 7));
    }
  return { offsetX: 0, offsetY, width, height, bits };
}

/** The tests' fonts 0, 1 and 2: test-metrics' letters as glyphs. */
function fonts(): Map<number, Map<number, Glyph>> {
  const all = new Map<number, Map<number, Glyph>>();
  (
    [
      [0, 1, 15],
      [1, 0, 12],
      [2, -1, 10],
    ] as const
  ).forEach(([font, extra, tall]) => {
    const glyphs = new Map<number, Glyph>();
    for (const [code, [advance, height]] of Object.entries(testFont(extra, tall)))
      glyphs.set(Number(code), glyphOf(Number(code), advance, height));
    all.set(font, glyphs);
  });
  return all;
}

export const CLILOCS: ReadonlyMap<number, string> = new Map([
  [1011036, 'OKAY'],
  [1011012, 'CANCEL'],
  [1114513, '<DIV ALIGN=CENTER>~1_TOKEN~</DIV>'],
  [1060658, '~1_val~: ~2_val~'],
  [1072201, 'Objective'],
]);

/** The made-up art, as pieces. */
export function fixtureArt() {
  return {
    gumps: gumps(),
    items: items(),
    hues: hues(),
    fonts: fonts(),
    clilocs: CLILOCS,
    def: new Map([[9001, { instead: [9000], hue: 2 }]]),
  };
}

/** The made-up art as assets to draw with, straight from memory (gump.def's stand-in as the client makes it). */
export function fixtureAssets(): GumpAssets {
  const art = fixtureArt();
  const standIn = (id: number): Picture | undefined => {
    const stand = art.def.get(id);
    const found = stand && art.gumps.get(stand.instead[0] ?? -1);
    if (!stand || !found) return undefined;
    const pixels = found.pixels.map((c) =>
      c === 0 ? 0 : art.hues.colors[(stand.hue - 1) * 32 + ((c >> 10) & 31)]!,
    );
    return { width: found.width, height: found.height, pixels };
  };
  return {
    gump: (id) => art.gumps.get(id) ?? standIn(id),
    item: (id) => art.items.get(id),
    hues: () => art.hues.colors,
    font: (n): UnicodeFont | undefined => {
      const glyphs = art.fonts.get(n);
      return glyphs ? { glyph: (code) => glyphs.get(code) } : undefined;
    },
    cliloc: (id) => art.clilocs.get(id),
  };
}

// ---- the client's files, written --------------------------------------------------------------

/** Gump art's rows: an offset (4-byte units) a row, then colour and run pairs. */
export function encodeGumpRows(picture: Picture): Buffer {
  const rows: number[][] = [];
  for (let y = 0; y < picture.height; y++) {
    const runs: number[] = [];
    let x = 0;
    while (x < picture.width) {
      const color = picture.pixels[y * picture.width + x]!;
      let run = 1;
      while (x + run < picture.width && picture.pixels[y * picture.width + x + run] === color)
        run++;
      runs.push(color, run);
      x += run;
    }
    rows.push(runs);
  }
  const out = Buffer.alloc(picture.height * 4 + rows.reduce((sum, r) => sum + r.length * 2, 0));
  let at = picture.height;
  rows.forEach((runs, y) => {
    out.writeInt32LE(at, y * 4);
    runs.forEach((word, i) => out.writeUInt16LE(word, at * 4 + i * 2));
    at += runs.length / 2;
  });
  return out;
}

/** Item art as art.mul has it: a flag, width, height, row starts, then gaps and runs of pixels. */
export function encodeItem(picture: Picture): Buffer {
  const lines: number[][] = [];
  for (let y = 0; y < picture.height; y++) {
    const words: number[] = [];
    let x = 0;
    let gapFrom = 0;
    while (x < picture.width) {
      if (picture.pixels[y * picture.width + x] === 0) {
        x++;
        continue;
      }
      const start = x;
      while (x < picture.width && picture.pixels[y * picture.width + x] !== 0) x++;
      words.push(
        start - gapFrom,
        x - start,
        ...picture.pixels.subarray(y * picture.width + start, y * picture.width + x),
      );
      gapFrom = x;
    }
    words.push(0, 0);
    lines.push(words);
  }
  const words: number[] = [0, 0, picture.width, picture.height];
  let offset = 0;
  for (const line of lines) {
    words.push(offset);
    offset += line.length;
  }
  for (const line of lines) words.push(...line);
  const out = Buffer.alloc(words.length * 2);
  words.forEach((w, i) => out.writeUInt16LE(w, i * 2));
  return out;
}

function uop(files: { name: string; data: Buffer; flag: 0 | 1 }[]): Buffer {
  const header = Buffer.alloc(28);
  header.writeUInt32LE(0x0050594d, 0);
  header.writeUInt32LE(5, 4);
  header.writeBigInt64LE(28n, 12);
  header.writeUInt32LE(files.length, 20);
  header.writeUInt32LE(files.length, 24);
  const block = Buffer.alloc(12 + files.length * 34);
  block.writeUInt32LE(files.length, 0);
  const bodies: Buffer[] = [];
  let at = 28 + block.length;
  files.forEach(({ name, data, flag }, i) => {
    const stored = flag === 0 ? data : deflateSync(data);
    const e = 12 + i * 34;
    block.writeBigInt64LE(BigInt(at), e);
    block.writeUInt32LE(stored.length, e + 12);
    block.writeUInt32LE(data.length, e + 16);
    block.writeBigUInt64LE(uopHash(name), e + 20);
    block.writeUInt16LE(flag, e + 32);
    bodies.push(stored);
    at += stored.length;
  });
  return Buffer.concat([header, block, ...bodies]);
}

function unicodeFontFile(glyphs: ReadonlyMap<number, Glyph>): Buffer {
  const table = Buffer.alloc(0x10000 * 4);
  const bodies: Buffer[] = [];
  let at = table.length;
  for (const [code, g] of glyphs) {
    table.writeUInt32LE(at, code * 4);
    const body = Buffer.alloc(4 + g.bits.length);
    body.writeInt8(g.offsetX, 0);
    body.writeInt8(g.offsetY, 1);
    body.writeInt8(g.width, 2);
    body.writeInt8(g.height, 3);
    Buffer.from(g.bits).copy(body, 4);
    bodies.push(body);
    at += body.length;
  }
  return Buffer.concat([table, ...bodies]);
}

function huesFile(colors: Uint16Array, names: readonly string[]): Buffer {
  const groups = Math.ceil(colors.length / 32 / 8);
  const out = Buffer.alloc(groups * 708);
  for (let h = 0; h < colors.length / 32; h++) {
    const at = Math.floor(h / 8) * 708 + 4 + (h % 8) * 88;
    for (let i = 0; i < 32; i++) out.writeUInt16LE(colors[h * 32 + i]!, at + i * 2);
    out.write(names[h] ?? '', at + 68, 20, 'latin1');
  }
  return out;
}

function clilocFile(words: ReadonlyMap<number, string>): Buffer {
  const parts = [Buffer.alloc(6)];
  for (const [n, text] of words) {
    const body = Buffer.from(text, 'utf8');
    const head = Buffer.alloc(7);
    head.writeInt32LE(n, 0);
    head.writeUInt16LE(body.length, 5);
    parts.push(head, body);
  }
  return Buffer.concat(parts);
}

/** tiledata.mul (64-bit flags) with the partial-hue flag on the items that have it. */
function tiledataFile(partial: readonly number[]): Buffer {
  const land = (0x4000 / 32) * (4 + 32 * 30);
  const groups = 0x10000 / 32;
  const out = Buffer.alloc(land + groups * (4 + 32 * 41));
  for (const graphic of partial)
    out.writeUInt32LE(
      0x00040000,
      land + Math.floor(graphic / 32) * (4 + 32 * 41) + 4 + (graphic % 32) * 41,
    );
  return out;
}

/**
 * Writes the made-up art into a folder as the client's files: as the .mul
 * files, or (`uop`) the later clients' UOP containers (some files packed by
 * zlib, some not); with hues.mul, the unicode fonts, Cliloc.enu, gump.def
 * and, unless `tiledata` is false, a tiledata.mul with the partial hue.
 */
export function writeFixtureFolder(
  dir: string,
  options: { uop?: boolean; tiledata?: boolean } = {},
): void {
  const art = fixtureArt();
  const gumpIds = [...art.gumps.keys()].sort((a, b) => a - b);
  if (options.uop) {
    writeFileSync(
      join(dir, 'gumpartLegacyMUL.uop'),
      uop(
        gumpIds.map((id, i) => {
          const picture = art.gumps.get(id)!;
          const size = Buffer.alloc(8);
          size.writeUInt32LE(picture.width, 0);
          size.writeUInt32LE(picture.height, 4);
          return {
            name: `build/gumpartlegacymul/${String(id).padStart(8, '0')}.tga`,
            data: Buffer.concat([size, encodeGumpRows(picture)]),
            flag: i % 2 === 0 ? 0 : 1,
          };
        }),
      ),
    );
    writeFileSync(
      join(dir, 'artLegacyMUL.uop'),
      uop(
        [...art.items].map(([graphic, picture], i) => ({
          name: `build/artlegacymul/${String(0x4000 + graphic).padStart(8, '0')}.tga`,
          data: encodeItem(picture),
          flag: i % 2 === 0 ? 1 : 0,
        })),
      ),
    );
  } else {
    const index = Buffer.alloc((gumpIds[gumpIds.length - 1]! + 1) * 12);
    index.fill(0xff);
    const bodies: Buffer[] = [];
    let at = 0;
    for (const id of gumpIds) {
      const picture = art.gumps.get(id)!;
      const body = encodeGumpRows(picture);
      index.writeInt32LE(at, id * 12);
      index.writeInt32LE(body.length, id * 12 + 4);
      index.writeUInt32LE(((picture.width << 16) | picture.height) >>> 0, id * 12 + 8);
      bodies.push(body);
      at += body.length;
    }
    writeFileSync(join(dir, 'gumpidx.mul'), index);
    writeFileSync(join(dir, 'gumpart.mul'), Buffer.concat(bodies));
    const graphics = [...art.items.keys()];
    const artIndex = Buffer.alloc((0x4000 + Math.max(...graphics) + 1) * 12).fill(0xff);
    const artBodies: Buffer[] = [];
    at = 0;
    for (const graphic of graphics) {
      const body = encodeItem(art.items.get(graphic)!);
      artIndex.writeInt32LE(at, (0x4000 + graphic) * 12);
      artIndex.writeInt32LE(body.length, (0x4000 + graphic) * 12 + 4);
      artBodies.push(body);
      at += body.length;
    }
    writeFileSync(join(dir, 'artidx.mul'), artIndex);
    writeFileSync(join(dir, 'art.mul'), Buffer.concat(artBodies));
  }
  writeFileSync(join(dir, 'hues.mul'), huesFile(art.hues.colors, art.hues.names));
  for (const [font, glyphs] of art.fonts)
    writeFileSync(
      join(dir, font === 0 ? 'unifont.mul' : `unifont${font}.mul`),
      unicodeFontFile(glyphs),
    );
  writeFileSync(join(dir, 'Cliloc.enu'), clilocFile(art.clilocs));
  writeFileSync(join(dir, 'gump.def'), '# stand-ins\n9001 {9000} 2\n');
  if (options.tiledata !== false)
    writeFileSync(
      join(dir, 'tiledata.mul'),
      tiledataFile([...art.items].filter(([, p]) => p.partialHue).map(([g]) => g)),
    );
}
