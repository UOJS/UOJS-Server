import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { deflateSync } from 'node:zlib';
import {
  ClientMetrics,
  HTML_LINE_HEIGHT,
  clientMetrics,
  generateMetrics,
  itemArtBounds,
  loadMetrics,
  missingWindowFiles,
  readAsciiFonts,
  readGumpDef,
  readUnicodeFont,
  useClientMetrics,
} from '../src/world/client-metrics.ts';
import { bwtDecompress, eachUopBuffer, eachUopFile, uopHash } from '../src/world/uop.ts';
import { art, fonts } from '../src/scripting/index.ts';
import { testMetrics, testTable } from './support/test-metrics.ts';

/**
 * The client's fonts and art, measured (client-metrics.ts): read from files
 * made here in the client's formats with made-up glyphs and pictures (none
 * of the client's own), and measured by ClassicUO's rules in the tests'
 * made-up font (support/test-metrics.ts).
 */

const folders: string[] = [];
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'uojs-metrics-'));
  folders.push(dir);
  return dir;
};
after(() => {
  for (const dir of folders) rmSync(dir, { recursive: true, force: true });
});

// ---- the client's formats, written ------------------------------------------------------------

/** A unicode font file: 65,536 offsets, then each glyph's offsets across and down, width, height and bitmap. */
function unicodeFont(glyphs: Record<number, [x: number, y: number, w: number, h: number]>): Buffer {
  const table = Buffer.alloc(0x10000 * 4);
  const bodies: Buffer[] = [];
  let at = table.length;
  for (const [code, [x, y, w, h]] of Object.entries(glyphs)) {
    table.writeUInt32LE(at, Number(code) * 4);
    const body = Buffer.alloc(4 + Math.max(0, (Math.floor((w - 1) / 8) + 1) * h));
    body.writeInt8(x, 0);
    body.writeInt8(y, 1);
    body.writeInt8(w, 2);
    body.writeInt8(h, 3);
    bodies.push(body);
    at += body.length;
  }
  return Buffer.concat([table, ...bodies]);
}

/** fonts.mul: each font a header byte and 224 glyphs, a width, a height, a byte and the pixels. */
function asciiFonts(fontsOf: [w: number, h: number][][]): Buffer {
  const parts: Buffer[] = [];
  for (const glyphs of fontsOf) {
    parts.push(Buffer.from([1]));
    for (const [w, h] of glyphs) {
      parts.push(Buffer.from([w, h, 0]));
      parts.push(Buffer.alloc(w * h * 2, 1));
    }
  }
  return Buffer.concat(parts);
}

/** An item's picture as art.mul keeps it: a flag, width, height, row starts, and runs (gap, count, pixels) ending 0,0. */
function itemArt(width: number, rows: [gap: number, pixels: number[]][][]): Buffer {
  const lines = rows.map((runs) => {
    const words: number[] = [];
    for (const [gap, pixels] of runs) words.push(gap, pixels.length, ...pixels);
    words.push(0, 0);
    return words;
  });
  const words: number[] = [0, 0, width, rows.length];
  let offset = 0;
  for (const line of lines) {
    words.push(offset);
    offset += line.length;
  }
  for (const line of lines) words.push(...line);
  const buffer = Buffer.alloc(words.length * 2);
  words.forEach((w, i) => buffer.writeUInt16LE(w, i * 2));
  return buffer;
}

/** A UOP container of named files, each packed by its flag: 0 not at all, 1 zlib, 3 zlib and then the later clients' transform. */
function uop(files: { name: string; data: Buffer; flag: 0 | 1 | 3 }[]): Buffer {
  const header = Buffer.alloc(28);
  header.writeUInt32LE(0x0050594d, 0);
  header.writeUInt32LE(5, 4);
  header.writeBigInt64LE(28n, 12);
  header.writeUInt32LE(files.length, 20);
  header.writeUInt32LE(files.length, 24);
  const block = Buffer.alloc(12 + files.length * 34);
  block.writeUInt32LE(files.length, 0);
  block.writeBigInt64LE(0n, 4);
  const bodies: Buffer[] = [];
  let at = 28 + block.length;
  files.forEach(({ name, data, flag }, i) => {
    const stored = flag === 0 ? data : deflateSync(flag === 3 ? bwtCompress(data) : data);
    const e = 12 + i * 34;
    block.writeBigInt64LE(BigInt(at), e);
    block.writeUInt32LE(0, e + 8);
    block.writeUInt32LE(stored.length, e + 12);
    block.writeUInt32LE(data.length, e + 16);
    block.writeBigUInt64LE(uopHash(name), e + 20);
    block.writeUInt16LE(flag, e + 32);
    bodies.push(stored);
    at += stored.length;
  });
  return Buffer.concat([header, block, ...bodies]);
}

/**
 * The transform the later clients pack with after zlib, done forwards so
 * that its undoing can be tested: the 256 symbol counts, then for each
 * symbol (the most frequent first) where it starts in the queue of symbols
 * by next showing and, for each showing but its last, how many others show
 * before it again; all of it moved to front, after a 4-byte header and with
 * a byte after that is never read.
 */
function bwtCompress(output: Buffer): Buffer {
  const counts = new Array<number>(256).fill(0);
  for (const b of output) counts[b] = (counts[b] ?? 0) + 1;
  const left = [...counts];
  const byCount: number[] = [];
  for (;;) {
    let best = 0;
    let index = 0;
    for (let j = 0; j < 256; j++)
      if ((left[j] ?? 0) > best) {
        best = left[j] ?? 0;
        index = j;
      }
    if (best === 0) break;
    byCount.push(index);
    left[index] = 0;
  }
  const showings = new Map<number, number[]>();
  output.forEach((b, t) => showings.set(b, [...(showings.get(b) ?? []), t]));
  const nextAfter = (symbol: number, t: number): number =>
    (showings.get(symbol) ?? []).find((when) => when > t) ?? Number.POSITIVE_INFINITY;
  // The queue at the start: the symbols by first showing.
  let queue = [...showings.keys()].sort(
    (a, b) => (showings.get(a)?.[0] ?? 0) - (showings.get(b)?.[0] ?? 0),
  );
  const start = new Map(queue.map((symbol, place) => [symbol, place]));
  const moves = new Map<number, number[]>();
  output.forEach((symbol, t) => {
    assert.equal(queue[0], symbol);
    const next = nextAfter(symbol, t);
    queue = queue.slice(1);
    if (next === Number.POSITIVE_INFINITY) return;
    const place = queue.filter((other) => nextAfter(other, t) < next).length;
    moves.set(symbol, [...(moves.get(symbol) ?? []), place]);
    queue.splice(place, 0, symbol);
  });
  const list: number[] = [];
  const countBytes = Buffer.alloc(1024);
  counts.forEach((c, i) => countBytes.writeInt32LE(c, i * 4));
  list.push(...countBytes);
  for (const symbol of byCount) list.push(start.get(symbol) ?? 0, ...(moves.get(symbol) ?? []));
  // Moved to front: each byte said as its place in the list of bytes, which it then goes to the front of.
  const order = Array.from({ length: 256 }, (_, i) => i);
  const places = list.map((value) => {
    const place = order.indexOf(value);
    order.splice(place, 1);
    order.unshift(value);
    return place;
  });
  return Buffer.from([0, 0, 0, 0, ...places, 0]);
}

const gumpName = (id: number): string =>
  `build/gumpartlegacymul/${String(id).padStart(8, '0')}.tga`;
const artName = (graphic: number): string =>
  `build/artlegacymul/${String(0x4000 + graphic).padStart(8, '0')}.tga`;

/** A picture for windows as its file is: its width and height, then what would be its pixels. */
const gumpData = (width: number, height: number): Buffer => {
  const data = Buffer.alloc(8 + 40, 7);
  data.writeUInt32LE(width, 0);
  data.writeUInt32LE(height, 4);
  return data;
};

// ---- the tests --------------------------------------------------------------------------------

describe('reading the client files', () => {
  test("a unicode font: each glyph's advance is its offset across, its width and 1, its height its offset down and height", () => {
    const glyphs = readUnicodeFont(
      unicodeFont({ 65: [1, 2, 6, 10], 105: [0, 3, 2, 9], 32: [0, 0, 0, 0] }),
    );
    assert.deepEqual(glyphs['65'], [8, 12]);
    assert.deepEqual(glyphs['105'], [3, 12]);
    assert.equal(glyphs['32'], undefined, 'a glyph with nothing to draw is no glyph');
    assert.equal(glyphs['66'], undefined);
  });

  test('ASCII fonts: 224 glyphs a font, each its width and height', () => {
    const one = Array.from({ length: 224 }, (_, i): [number, number] => [(i % 5) + 1, 3]);
    const two = Array.from({ length: 224 }, (): [number, number] => [2, 4]);
    const read = readAsciiFonts(asciiFonts([one, two]));
    assert.equal(read.length, 2);
    assert.deepEqual(read[0]?.slice(0, 3), [
      [1, 3],
      [2, 3],
      [3, 3],
    ]);
    assert.deepEqual(read[1]?.[100], [2, 4]);
    const m = new ClientMetrics({ ...testTable(), ascii: read });
    // "A" is glyph 33 (from the space): 33 % 5 + 1 = 4; a letter before the space is glyph 0.
    assert.equal(m.asciiWidth('AA', 0), 8);
    assert.equal(m.asciiWidth('\u0001', 0), 1);
    assert.equal(m.asciiWidth('AA', 1), 4);
  });

  test("an item's picture: its size and the box its drawn pixels fill (0 is not drawn)", () => {
    const data = itemArt(10, [
      [],
      [[3, [0, 5, 5]]],
      [
        [2, [9]],
        [4, [9, 0]],
      ],
      [],
    ]);
    assert.deepEqual(itemArtBounds(data), [10, 4, 2, 1, 7, 2]);
    assert.equal(itemArtBounds(Buffer.alloc(4)), undefined);
  });

  test('gump.def: a picture the client lacks drawn as the first of others', () => {
    assert.deepEqual(readGumpDef('# a note\n50000 {60000, 60001} 0\n50001 {60002} 5\nbad line'), [
      [50000, [60000, 60001]],
      [50001, [60002]],
    ]);
  });

  test('the transform the later clients pack UOP files with comes undone as it was done', () => {
    for (const data of [
      Buffer.from('abracadabra'),
      gumpData(640, 480),
      Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 37) % 251)),
      Buffer.alloc(500, 9),
    ])
      assert.deepEqual(bwtDecompress(bwtCompress(data)), data);
    assert.deepEqual(
      bwtDecompress(bwtCompress(gumpData(30, 22)), 8),
      gumpData(30, 22).subarray(0, 8),
    );
    assert.equal(bwtDecompress(Buffer.alloc(3)).length, 0);
  });

  test('UOP indexes reject invalid block links and incomplete payloads', () => {
    const incomplete = uop([{ name: 'a', flag: 0, data: Buffer.from('content') }]).subarray(0, -1);
    assert.throws(
      () => eachUopBuffer(incomplete, ['a'], () => assert.fail('unexpected entry')),
      /entry is outside the file/,
    );
    const index = uop([]);
    index.writeBigUInt64LE(28n, 32);
    assert.throws(
      () => eachUopBuffer(index, [], () => assert.fail('unexpected entry')),
      /index contains a cycle/,
    );
  });

  test('a UOP container is read file by file, however each is packed', () => {
    const dir = folder();
    const path = join(dir, 'test.uop');
    writeFileSync(
      path,
      uop([
        { name: 'a', data: Buffer.from('plain words'), flag: 0 },
        { name: 'b', data: Buffer.from('zlib words'), flag: 1 },
        { name: 'c', data: Buffer.from('transformed words'), flag: 3 },
      ]),
    );
    const read: string[] = [];
    const { unread } = eachUopFile(path, ['a', 'b', 'c', 'missing'], (i, data) =>
      read.push(`${i}:${data.toString()}`),
    );
    assert.deepEqual(read, ['0:plain words', '1:zlib words', '2:transformed words']);
    assert.equal(unread, 0);
    const heads: string[] = [];
    eachUopFile(path, ['a', 'c'], (i, data) => heads.push(data.toString()), { head: 5 });
    assert.deepEqual(heads, ['plain', 'trans']);
  });

  test('a client folder of UOP files: fonts, picture sizes (gump.def filling what it lacks) and item art', () => {
    const dir = folder();
    writeFileSync(join(dir, 'unifont.mul'), unicodeFont({ 65: [0, 0, 8, 14] }));
    writeFileSync(join(dir, 'unifont1.mul'), unicodeFont({ 65: [1, 2, 6, 10] }));
    writeFileSync(
      join(dir, 'fonts.mul'),
      asciiFonts([Array.from({ length: 224 }, (): [number, number] => [5, 9])]),
    );
    writeFileSync(
      join(dir, 'gumpartLegacyMUL.uop'),
      uop([
        { name: gumpName(100), data: gumpData(30, 22), flag: 0 },
        { name: gumpName(101), data: gumpData(31, 23), flag: 1 },
        { name: gumpName(102), data: gumpData(640, 480), flag: 3 },
      ]),
    );
    writeFileSync(join(dir, 'gump.def'), '200 {999 101} 0\n100 {102} 0\n');
    writeFileSync(
      join(dir, 'artLegacyMUL.uop'),
      uop([{ name: artName(0x0eed), data: itemArt(6, [[[1, [3, 3]]], [[2, [3]]]]), flag: 0 }]),
    );
    const table = generateMetrics(dir);
    assert.deepEqual(Object.keys(table.unicode), ['0', '1']);
    assert.deepEqual(table.unicode['1']?.['65'], [8, 12]);
    assert.equal(table.ascii.length, 1);
    assert.deepEqual(table.gumps, { 100: [30, 22], 101: [31, 23], 102: [640, 480], 200: [31, 23] });
    assert.deepEqual(table.items, { [0x0eed]: [6, 2, 1, 0, 2, 1] });
    assert.ok(table.files['unifont1.mul'] && table.files['gump.def']);
  });

  test('a client folder of the older MUL files: picture sizes from gumpidx.mul, item art from art.mul', () => {
    const dir = folder();
    const idx = Buffer.alloc(12 * 6, 0xff);
    const put = (id: number, width: number, height: number): void => {
      idx.writeInt32LE(0, id * 12);
      idx.writeInt32LE(10, id * 12 + 4);
      idx.writeUInt32LE(((width << 16) | height) >>> 0, id * 12 + 8);
    };
    put(3, 19, 20);
    put(5, 210, 211);
    writeFileSync(join(dir, 'gumpidx.mul'), idx);
    writeFileSync(join(dir, 'gumpart.mul'), Buffer.alloc(10));
    const picture = itemArt(4, [[[0, [5, 5, 5, 5]]]]);
    const artIdx = Buffer.alloc((0x4000 + 2) * 12, 0xff);
    artIdx.writeInt32LE(0, (0x4000 + 1) * 12);
    artIdx.writeInt32LE(picture.length, (0x4000 + 1) * 12 + 4);
    writeFileSync(join(dir, 'artidx.mul'), artIdx);
    writeFileSync(join(dir, 'art.mul'), picture);
    const table = generateMetrics(dir);
    const art = join(dir, 'gumpart.mul');
    writeFileSync(art, '');
    assert.deepEqual(generateMetrics(dir).gumps, {}, 'sizes of pictures that are not there');
    writeFileSync(art, Buffer.alloc(10));
    assert.deepEqual(table.gumps, { 3: [19, 20], 5: [210, 211] });
    assert.deepEqual(table.items, { 1: [4, 1, 0, 0, 3, 0] });
    assert.deepEqual(table.unicode, {});
    // A newer client's files cut short on their way stop nothing: the older ones beside them are read.
    for (const name of ['gumpartLegacyMUL.uop', 'artLegacyMUL.uop'])
      for (const bytes of [Buffer.alloc(0), Buffer.from('MYP\0\x05\0\0\0'), Buffer.alloc(64, 7)]) {
        writeFileSync(join(dir, name), bytes);
        const again = generateMetrics(dir);
        assert.deepEqual([again.gumps, again.items], [table.gumps, table.items]);
      }
    // With nothing else to read, the shard starts without them, and they are named.
    const cut = folder();
    for (const name of ['gumpartLegacyMUL.uop', 'artLegacyMUL.uop', 'fonts.mul', 'unifont.mul'])
      writeFileSync(join(cut, name), Buffer.from('MYP\0\x05\0'));
    assert.equal(loadMetrics(cut, join(cut, 'kept.json')).missing.length, 6);
  });

  test('files are found in whatever case they are written, and those lacking are named', () => {
    const dir = folder();
    writeFileSync(join(dir, 'UNIFONT1.MUL'), unicodeFont({ 65: [1, 2, 6, 10] }));
    const told: string[] = [];
    const log = { info: () => undefined, warn: (m: string) => void told.push(m) };
    const metrics = loadMetrics(dir, join(dir, 'kept.json'), log);
    assert.equal(metrics?.advance('A'), 8);
    const missing = [
      'artLegacyMUL.uop (or art.mul and artidx.mul)',
      'gumpartLegacyMUL.uop (or gumpart.mul and gumpidx.mul)',
      'fonts.mul',
      'unifont.mul',
      'unifont2.mul',
    ];
    assert.deepEqual(metrics?.missing, missing);
    assert.equal(told.length, 1);
    assert.ok(told[0]?.includes(missing.join(', ')));
    assert.equal(new ClientMetrics().missing.length, 6, 'with no table, all of them');
    // One sent there empty is as good as missing, and its letters are guessed.
    writeFileSync(join(dir, 'unifont2.mul'), '');
    const again = loadMetrics(dir, join(dir, 'kept.json'));
    assert.deepEqual(again.missing, missing);
    assert.equal(again.hasFont(2), false);
    // An index without its pictures is neither; both, or the newer client's one file, will do.
    const fonts = ['fonts.mul', 'Unifont.mul', 'unifont1.mul', 'unifont2.mul'];
    const gumps = ['GumpArt.mul', 'gumpidx.mul'];
    assert.deepEqual(missingWindowFiles([...fonts, ...gumps, 'artidx.mul']), [missing[0]]);
    assert.deepEqual(missingWindowFiles([...fonts, ...gumps, 'artLegacyMUL.uop']), []);
  });

  test('the table is kept beside the data, read back while the files are as they were, and made again when one changes', () => {
    const dir = folder();
    const font = join(dir, 'unifont1.mul');
    writeFileSync(font, unicodeFont({ 65: [1, 2, 6, 10] }));
    const cache = join(dir, 'data', 'client-metrics.json');
    const told: string[] = [];
    const log = { info: (m: string) => void told.push(m), warn: (m: string) => void told.push(m) };
    const made = (): number => told.filter((m) => m.startsWith('client metrics read')).length;
    const first = loadMetrics(dir, cache, log);
    assert.equal(first?.advance('A'), 8);
    assert.ok(statSync(cache).isFile());
    assert.equal(made(), 1, 'made, and said so');
    // Read back: a table changed by hand is what comes back while the files are the same.
    const kept = JSON.parse(readFileSync(cache, 'utf8')) as ReturnType<typeof testTable>;
    (kept.unicode['1'] as Record<string, [number, number]>)['65'] = [20, 12];
    writeFileSync(cache, JSON.stringify(kept));
    assert.equal(loadMetrics(dir, cache, log)?.advance('A'), 20);
    assert.equal(made(), 1, 'not made again');
    // One kept with a font that nothing was read from is made again.
    writeFileSync(cache, JSON.stringify({ ...kept, unicode: { 1: {} } }));
    assert.equal(loadMetrics(dir, cache, log).advance('A'), 8);
    assert.equal(made(), 2);
    // The font changed: made again from it.
    writeFileSync(font, unicodeFont({ 65: [2, 2, 6, 10] }));
    utimesSync(font, new Date(2020, 0, 1), new Date(2020, 0, 2));
    assert.equal(loadMetrics(dir, cache, log)?.advance('A'), 9);
    assert.equal(made(), 3);
    // A folder with none of the files has none, and all is guessed.
    assert.equal(loadMetrics(folder(), join(dir, 'other.json'), log).estimated, true);
  });
});

describe("measuring by the client's rules", () => {
  const m = testMetrics();

  test("a letter is its glyph's advance; a space with no glyph 8; a letter with no glyph nothing", () => {
    assert.equal(m.advance('a'), 6);
    assert.equal(m.advance('i'), 3);
    assert.equal(m.advance('M'), 9);
    assert.equal(m.advance('A'), 7);
    assert.equal(m.advance(' '), 8);
    assert.equal(m.advance('一'), 0, 'not in the font, not drawn');
    assert.equal(m.advance('a', 0), 7, '<big> is font 0');
    assert.equal(m.advance('a', 2), 5, '<small> is font 2');
    assert.deepEqual(m.measure('Runebook'), { width: 7 + 6 * 7, height: 12 });
    assert.deepEqual(m.measure('a一b').width, 12);
    assert.equal(m.measure('ab cd').width, 6 + 6 + 8 + 6 + 6);
  });

  test('a line of plain words is as tall as its tallest letter, 14 with none; markup lines are 18', () => {
    assert.equal(m.lineHeight('abc'), 12);
    assert.equal(m.lineHeight('gap'), 14);
    assert.equal(m.lineHeight(''), 14);
    assert.equal(m.lineHeight('   '), 14);
    assert.equal(m.measure('two\nlines', { html: true }).height, 2 * HTML_LINE_HEIGHT);
    assert.equal(m.measure('wide\nnarrowest').width, 8 * 6 + 9, 'the widest line');
  });

  test('words wrap at spaces, the space broken at on neither line; a word too long is broken where it runs over', () => {
    // "aaa bbb ccc": each word 18, a space 8.
    assert.deepEqual(
      m.wrap('aaa bbb ccc', 44).map((l) => [l.text, l.width]),
      [
        ['aaa bbb', 44],
        ['ccc', 18],
      ],
    );
    assert.deepEqual(
      m.wrap('aaa bbb ccc', 43).map((l) => l.text),
      ['aaa', 'bbb', 'ccc'],
    );
    assert.deepEqual(
      m.wrap('aaaaaaaaaa', 20).map((l) => [l.text, l.width]),
      [
        ['aaa', 18],
        ['aaa', 18],
        ['aaa', 18],
        ['a', 6],
      ],
    );
    assert.deepEqual(
      m.wrap('one\ntwo', 1000).map((l) => l.text),
      ['one', 'two'],
    );
    assert.deepEqual(
      m.wrap('a', 1).map((l) => l.text),
      ['a'],
      'a letter wider than the line still goes on it',
    );
  });

  test('markup: <big>, <small> and <basefont size> change the font, <b> is a pixel wider a letter, <br> and <p> start lines', () => {
    assert.equal(m.measure('<big>aa</big>aa', { html: true }).width, 7 + 7 + 6 + 6);
    assert.equal(m.measure('<small>aa</small>', { html: true }).width, 10);
    assert.equal(m.measure('<basefont size=6>aa</basefont>', { html: true }).width, 14);
    assert.equal(m.measure('<basefont size=2>aa</basefont>', { html: true }).width, 10);
    assert.equal(
      m.measure('<basefont size=4 color=#ff0000>aa</basefont>', { html: true }).width,
      12,
    );
    assert.equal(m.measure('<b>aa</b> a', { html: true }).width, 7 + 7 + 8 + 6);
    assert.deepEqual(
      m.wrap('one<br>two<p>three</p>four', 1000, { html: true }).map((l) => l.text),
      ['one', 'two', 'three', 'four'],
    );
    assert.deepEqual(
      m.wrap('<center>one</center>', 1000, { html: true }).map((l) => l.text),
      ['one'],
      'an alignment at the start starts no line',
    );
    assert.equal(
      m.measure('<a href="x">aa</a><unknown>', { html: true }).width,
      12,
      'tags are not words',
    );
    assert.equal(m.measure('<h1>a</h1>', { html: true }).width, 8, 'a heading: font 0, solid');
  });

  test('with no table, widths are a guess of 7 a letter and pictures have no size', () => {
    const guess = new ClientMetrics();
    assert.equal(guess.estimated, true);
    assert.equal(guess.measure('abcd').width, 28);
    assert.equal(guess.gumpSize(5054), undefined);
    assert.equal(guess.frameInsets(5054), undefined);
    assert.equal(guess.itemBounds(1), undefined);
  });

  test("art: a picture's size, a frame's insets from its corners, an item's drawn box", () => {
    assert.deepEqual(m.gumpSize(4005), [28, 20]);
    assert.deepEqual(m.frameInsets(5054), { left: 10, top: 10, right: 10, bottom: 10 });
    assert.equal(m.frameInsets(4005), undefined, 'not a frame of nine');
    assert.deepEqual(m.itemBounds(0x0eed), {
      width: 20,
      height: 20,
      drawn: { x: 5, y: 5, width: 10, height: 10 },
    });
  });

  test("scripts measure with the shard's metrics: `fonts` and `art`", () => {
    const before = useClientMetrics(testMetrics());
    try {
      assert.equal(fonts.measure('Runebook').width, 49);
      assert.equal(fonts.wrap('aaa bbb', 30).length, 2);
      assert.equal(fonts.estimated, false);
      assert.deepEqual(art.gumpSize(210), [18, 18]);
      assert.deepEqual(art.frameInsets(3000), { left: 3, top: 3, right: 3, bottom: 3 });
      assert.equal(clientMetrics().estimated, false);
    } finally {
      useClientMetrics(before);
    }
  });
});
