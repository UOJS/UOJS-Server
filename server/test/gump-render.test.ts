import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import {
  color16To32,
  decodeFontBlock,
  decodeHues,
  decodePictures,
  gumpNeeds,
  measureText,
  parseLayout,
  renderGump,
  translate,
  type GumpAssets,
  type RenderedGump,
} from '@uojs/protocol/gump-render';
import { ClientArt, encodeFontBlock, encodeHues, encodePictures } from '../src/world/client-art.ts';
import {
  buttonColor,
  fixtureArt,
  fixtureAssets,
  frameColor,
  frameCorner,
  hueShade,
  rgb,
  writeFixtureFolder,
} from './support/gump-art.ts';
import { encodePng } from './support/png.ts';
import { testMetrics } from './support/test-metrics.ts';
import { GOLDENS_DIR, parseGolden } from './support/window-goldens.ts';

/**
 * Drawing windows as ClassicUO draws them (protocol/src/gump-render.js):
 * from their layout and lines, with the tests' made-up art, hues and fonts
 * (support/gump-art.ts, the same sizes as the made-up metrics windows are
 * laid out by), pixel by pixel where the client's rules say what each must
 * be; three windows held to the hashes of their pixels; every window the
 * tests send drawn without a fault; and the server's reader of the client's
 * files (client-art.ts) reading the same art from files in the client's
 * formats, .mul and UOP.
 */

const assets = fixtureAssets();
const folders: string[] = [];
after(() => {
  for (const dir of folders) rmSync(dir, { recursive: true, force: true });
});
const tempFolder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'uojs-gump-art-'));
  folders.push(dir);
  return dir;
};

/** A pixel as [red, green, blue, alpha]. */
const px = (r: RenderedGump, x: number, y: number): number[] => {
  const at = (y * r.width + x) * 4;
  return [...r.data.slice(at, at + 4)];
};
/** A 15-bit colour as the client draws it, opaque. */
const opaque = (c16: number): number[] => {
  const c = color16To32(c16);
  return [c & 0xff, (c >> 8) & 0xff, (c >> 16) & 0xff, 255];
};
const CLEAR = [0, 0, 0, 0];
const near = (got: number[], want: number[], what: string): void =>
  assert.ok(
    got.every((v, i) => Math.abs(v - (want[i] ?? 0)) <= 1),
    `${what}: ${JSON.stringify(got)} is not ${JSON.stringify(want)}`,
  );
const draw = (
  layout: string,
  lines: string[] = [],
  options = {},
  art: GumpAssets = assets,
): RenderedGump => renderGump(layout, lines, art, options);

describe('the layout, read as the client reads it', () => {
  test('commands between braces, words at spaces and commas, and what is between @ signs one word', () => {
    assert.deepEqual(parseLayout('{ resizepic 0 0 5054 300 200 }{ text 10,10 53 0 }'), [
      ['resizepic', '0', '0', '5054', '300', '200'],
      ['text', '10', '10', '53', '0'],
    ]);
    assert.deepEqual(parseLayout('{ xmfhtmltok 1 2 3 4 0 0 0 1060658 @Gold\t5@ }')[0]?.slice(8), [
      '1060658',
      'Gold\t5',
    ]);
  });

  test('what a window needs of the client: its frames, pictures, item art, words and letters', () => {
    const needs = gumpNeeds(
      '{ resizepic 0 0 3000 10 10 }{ button 0 0 4005 4007 1 0 1 }{ tilepic 0 0 3821 }{ text 0 0 0 0 }{ xmfhtmlgump 0 0 9 9 1011036 1 1 }',
      ['Hi'],
    );
    assert.deepEqual(
      needs.gumps.filter((id) => id < 0x2486).sort((a, b) => a - b),
      [
        250, 251, 252, 253, 254, 255, 256, 257, 0x824, 0x825, 0x828, 3000, 3001, 3002, 3003, 3004,
        3005, 3006, 3007, 3008, 4005, 4007,
      ],
    );
    assert.ok(
      needs.gumps.includes(0x2486 + 8) && needs.gumps.includes(0x828),
      'the backing and scroll flag of markup',
    );
    assert.deepEqual(
      needs.items.sort((a, b) => a - b),
      [0, 3821],
    );
    assert.deepEqual(needs.clilocs, [1011036]);
    assert.equal(needs.text, 'Hi');
  });
});

describe('pictures', () => {
  test('a frame: its corners, its edges and centre tiled, the centre last, all within its box', () => {
    const r = draw('{ resizepic 0 0 3000 20 14 }');
    assert.deepEqual([r.width, r.height], [20, 14]);
    const piece = (n: number): number[] => opaque(frameColor(3000, n));
    const corner = (n: number): number[] => opaque(frameCorner(3000, n));
    assert.deepEqual(px(r, 0, 0), corner(0));
    assert.deepEqual(px(r, 1, 1), piece(0));
    // The top edge tiled from x 3: its corner pixel every 3.
    assert.deepEqual([px(r, 3, 0), px(r, 4, 0), px(r, 6, 0)], [corner(1), piece(1), corner(1)]);
    assert.deepEqual(px(r, 17, 0), corner(2));
    assert.deepEqual(px(r, 1, 4), piece(3));
    // The right edge is the sixth picture, the bottom ones the seventh to ninth, the centre the fifth.
    assert.deepEqual(px(r, 18, 4), piece(5));
    assert.deepEqual(px(r, 1, 12), piece(6));
    assert.deepEqual(px(r, 4, 12), piece(7));
    assert.deepEqual(px(r, 18, 12), piece(8));
    assert.deepEqual([px(r, 3, 3), px(r, 4, 4), px(r, 6, 6)], [corner(4), piece(4), corner(4)]);
    // A frame smaller than its corners is cut to its box.
    const small = draw('{ resizepic 5 5 5054 12 12 }');
    assert.deepEqual([small.width, small.height], [17, 17]);
    assert.deepEqual(px(small, 4, 4), CLEAR);
    // Its bottom right corner, drawn last of the corners, where they overlap.
    assert.deepEqual(px(small, 16, 16), opaque(frameColor(5054, 8)));
  });

  test("hues: a picture's hue= is the hue numbered one more, by each pixel's red; its darkest pixels the first hue's; hue=1 none", () => {
    const hued = draw('{ gumppic 0 0 9000 hue=10 }');
    assert.deepEqual(px(hued, 0, 0), opaque(hueShade(10, 16)));
    assert.deepEqual(px(hued, 1, 0), opaque(hueShade(10, 20)));
    assert.deepEqual(px(hued, 2, 0), opaque(hueShade(0, 0)));
    assert.deepEqual(px(hued, 3, 0), CLEAR);
    for (const plain of [
      '{ gumppic 0 0 9000 }',
      '{ gumppic 0 0 9000 hue=1 }',
      '{ gumppic 0 0 9000 hue=0 }',
    ])
      assert.deepEqual(px(draw(plain), 1, 0), opaque(rgb(20, 8, 4)), plain);
    // Partly hued (picinpicphued): only the grey pixels, by its hue as said.
    const partly = draw('{ picinpicphued 0 0 9000 0 0 4 1 10 }');
    assert.deepEqual(
      [px(partly, 0, 0), px(partly, 1, 0), px(partly, 2, 0)],
      [opaque(hueShade(9, 16)), opaque(rgb(20, 8, 4)), opaque(rgb(0, 12, 12))],
    );
    // A part of a picture.
    const part = draw('{ picinpic 0 0 9000 1 0 2 1 }');
    assert.deepEqual(
      [part.width, px(part, 0, 0), px(part, 1, 0)],
      [2, opaque(rgb(20, 8, 4)), opaque(rgb(0, 12, 12))],
    );
  });

  test("item art: hued by its hue as said, only where grey when tiledata says; art the client lacks drawn as its first item's", () => {
    const coin = draw('{ tilepichue 0 0 3821 10 }');
    assert.deepEqual([coin.width, coin.height], [20, 20]);
    assert.deepEqual(px(coin, 0, 0), CLEAR);
    assert.deepEqual(px(coin, 5, 5), opaque(hueShade(9, 28)));
    const partial = draw('{ tilepichue 0 0 4096 10 }');
    assert.deepEqual(
      [px(partial, 0, 0), px(partial, 1, 0)],
      [opaque(hueShade(9, 18)), opaque(rgb(24, 6, 2))],
    );
    const missing = draw('{ tilepic 0 0 1234 }');
    assert.deepEqual([missing.width, px(missing, 1, 1)], [4, opaque(rgb(31, 0, 31))]);
  });

  test('a tiled picture repeats from its corner to fill its box', () => {
    const r = draw('{ gumppictiled 0 0 9 2 9000 }');
    assert.deepEqual([r.width, r.height], [9, 2]);
    assert.deepEqual(
      [px(r, 0, 1), px(r, 1, 1), px(r, 3, 1), px(r, 4, 1), px(r, 8, 0)],
      [
        opaque(rgb(16, 16, 16)),
        opaque(rgb(20, 8, 4)),
        CLEAR,
        opaque(rgb(16, 16, 16)),
        opaque(rgb(16, 16, 16)),
      ],
    );
  });

  test("gump.def's stand-in, in its hue, for a picture the client lacks", () => {
    const r = draw('{ gumppic 0 0 9001 }');
    assert.deepEqual(px(r, 1, 0), opaque(hueShade(1, 20)));
  });
});

describe('buttons, ticks and pages', () => {
  test('a button in its art, pressed when asked; what each control is, for an inspector', () => {
    const layout = '{ button 0 0 4005 4007 1 0 9 }{ button 30 0 4014 4016 0 2 0 }';
    const r = draw(layout);
    assert.deepEqual([r.width, r.height], [58, 20]);
    assert.deepEqual(px(r, 1, 1), opaque(buttonColor(4005)));
    assert.deepEqual(px(draw(layout, [], { pressed: 0 }), 1, 1), opaque(buttonColor(4007)));
    assert.deepEqual(
      r.parts.map(({ kind, id, type, toPage, x, width }) => [kind, id, type, toPage, x, width]),
      [
        ['button', 9, 'reply', 0, 0, 28],
        ['button', 0, 'page', 2, 30, 28],
      ],
    );
  });

  test('ticks and round buttons as the layout has them, or as asked', () => {
    const layout = '{ checkbox 0 0 210 211 1 7 }{ group 0 }{ radio 20 0 208 209 0 8 }';
    const r = draw(layout);
    assert.deepEqual([px(r, 1, 1), px(r, 21, 1)], [opaque(rgb(4, 28, 4)), opaque(rgb(20, 20, 4))]);
    const asked = draw(layout, [], { checked: { 7: false, 8: true } });
    assert.deepEqual(
      [px(asked, 1, 1), px(asked, 21, 1)],
      [opaque(rgb(20, 20, 20)), opaque(rgb(28, 4, 28))],
    );
    assert.deepEqual(
      r.parts.map((p) => [p.kind, p.id, p.on]),
      [
        ['checkbox', 7, true],
        ['radio', 8, false],
      ],
    );
  });

  test('a page shows what is on it and what is before any page; the window is as big as what it shows', () => {
    const layout =
      '{ gumppic 0 0 9000 }{ page 1 }{ gumppic 0 1 9000 }{ page 2 }{ gumppic 0 2 9000 }';
    const one = draw(layout);
    const two = draw(layout, [], { page: 2 });
    assert.deepEqual([one.height, px(one, 0, 1)], [2, opaque(rgb(16, 16, 16))]);
    assert.deepEqual(
      [two.height, px(two, 0, 1), px(two, 0, 2)],
      [3, CLEAR, opaque(rgb(16, 16, 16))],
    );
    assert.deepEqual(
      one.parts.map((p) => [p.page, p.shown]),
      [
        [0, true],
        [1, true],
        [2, false],
      ],
    );
  });
});

describe('see-through patches (checkertrans), as ClassicUO draws them', () => {
  const grey = color16To32(rgb(16, 16, 16)) & 0xff;

  test('what is before it and overlaps it is half see-through, under black at half; what is after it, or apart from it, is not', () => {
    const r = draw(
      '{ gumppic 0 0 9000 }{ gumppic 10 0 9000 }{ checkertrans 0 0 2 2 }{ gumppic 0 1 9000 }',
    );
    // Grey at half, then black at half over it: a quarter of the grey, three quarters seen.
    near(
      px(r, 0, 0),
      [Math.round(grey / 3), Math.round(grey / 3), Math.round(grey / 3), 191],
      'faded and darkened',
    );
    // The faded picture's pixel beyond the patch: faded, not darkened.
    near(px(r, 2, 0), [...opaque(rgb(0, 12, 12)).slice(0, 3), 128], 'faded only');
    assert.deepEqual(px(r, 0, 1), opaque(rgb(16, 16, 16)), 'after it: as it is');
    assert.deepEqual(px(r, 10, 0), opaque(rgb(16, 16, 16)), 'apart from it: as it is');
    assert.deepEqual(
      r.parts.map((p) => p.faded),
      [true, false, true, false],
    );
  });

  test('words before it fade too; and a faded picture over a frame laid out before it shows what is behind the window, not the frame (the client draws its pictures first)', () => {
    const words = draw('{ text 0 0 0 0 }{ checkertrans 0 0 40 20 }', ['Ab']);
    const letter = px(words, 1, 2);
    near(letter, [0, 0, 3, 191], 'a letter faded under the patch');
    const r = draw('{ resizepic 0 0 3000 6 6 }{ gumppic 0 0 9000 }{ checkertrans 0 0 1 1 }');
    near(
      px(r, 0, 0),
      [Math.round(grey / 3), Math.round(grey / 3), Math.round(grey / 3), 191],
      'no frame under it',
    );
    // Where the picture is not, the faded frame and the patch.
    const frame = color16To32(frameColor(3000, 0));
    near(
      px(draw('{ resizepic 0 0 3000 6 6 }{ checkertrans 0 0 2 2 }'), 1, 1),
      [
        Math.round((frame & 0xff) / 3),
        Math.round(((frame >> 8) & 0xff) / 3),
        Math.round(((frame >> 16) & 0xff) / 3),
        191,
      ],
      'the frame faded and darkened',
    );
  });
});

describe('words', () => {
  const metrics = testMetrics();

  test('`text`: font 1 with a black border, in the 31st shade of the hue numbered one more; as wide as the layout engine measures it, and 4 more', () => {
    const r = draw('{ text 10 5 52 0 }', ['Ab']);
    const color = opaque(hueShade(52, 30));
    // 'A' (6 wide, 2 down) drawn a pixel in from where the line starts, its border around it.
    assert.deepEqual(px(r, 11, 7), color);
    assert.deepEqual(px(r, 10, 6), [1, 1, 1, 255]);
    // 'b' after 'A's advance of 7.
    assert.deepEqual(px(r, 18, 7), color);
    for (const words of ['Ab', 'Runebook', 'Charges: 2 / 6', 'W i l l']) {
      const part = draw('{ text 0 0 0 0 }', [words]).parts[0]!;
      const measured = metrics.measure(words);
      assert.deepEqual([part.width, part.height], [measured.width + 4, measured.height + 4], words);
    }
    // In the first hue's near black there is no border.
    assert.deepEqual(px(draw('{ text 10 5 0 0 }', ['Ab']), 10, 6), CLEAR);
  });

  test('`croppedtext` is cut to its width with "..." after', () => {
    const r = draw('{ croppedtext 0 0 30 20 0 0 }', ['Abcdefgh'], { width: 60 });
    // "Abc..." is 28 wide; the whole would reach 49.
    const inked = (x: number): boolean =>
      [...Array(20).keys()].some((y) => (px(r, x, y)[3] ?? 0) > 0);
    assert.ok(inked(27), 'the last dot');
    assert.ok(!inked(32), 'nothing past the dots');
  });

  test('markup: wrapped as the layout engine wraps it, 18 a line; colours, alignment, fonts and line breaks', () => {
    for (const [words, width] of [
      ['the quick brown fox jumps over the lazy dog', 60],
      ['Some words, <b>some bold</b> and <big>big</big> ones', 80],
      ['one<br>two three four<br>five', 50],
    ] as const) {
      // The same lines (the client's own widths of wrapped lines can be a letter out: see gump-render-client.test.ts).
      const lines = measureText(assets, words, { html: true, maxWidth: width }).lines;
      assert.deepEqual(
        lines.map((line) => line.text),
        metrics.wrap(words, width, { html: true }).map((line) => line.text),
        words,
      );
    }
    const r = draw('{ htmlgump 0 0 60 40 0 0 0 }', ['Ab<br>cd']);
    // With no colour, backing or scroll bar, near black; 'A' a pixel in, 2 down; the next line 18 lower.
    assert.deepEqual(px(r, 1, 2), [1, 1, 1, 255]);
    assert.deepEqual(px(r, 1, 20), [1, 1, 1, 255]);
    const red = draw('{ htmlgump 0 0 60 40 0 0 0 }', ['<basefont color=#FF0000>A']);
    assert.deepEqual(px(red, 1, 2), [255, 0, 0, 255]);
    // Centred: (64 - 8) / 2 - 7 / 2 = 25 in, and a pixel more.
    const centred = draw('{ htmlgump 0 0 60 40 0 0 0 }', ['<center>A</center>']);
    assert.deepEqual([px(centred, 25, 2), px(centred, 26, 2)], [CLEAR, [1, 1, 1, 255]]);
    // <big> is font 0: 'A' 13 tall from 2 down.
    const big = draw('{ htmlgump 0 0 60 40 0 0 0 }', ['<big>A</big>']);
    assert.deepEqual([px(big, 1, 14), px(big, 1, 15)], [[1, 1, 1, 255], CLEAR]);
  });

  test("markup: a background colour fills its words' box, cut to the markup box; a colour of 0x7FFF is white", () => {
    const r = draw('{ htmlgump 0 0 60 40 0 0 0 }', ['<body bgcolor=#00FF00>A</body>']);
    assert.deepEqual(px(r, 50, 10), [0, 255, 0, 255]);
    // The words' box is a line of 18 and 4 tall.
    assert.deepEqual(px(r, 50, 30), CLEAR);
    const white = draw('{ xmfhtmlgumpcolor 0 0 60 20 1011036 0 0 32767 }');
    assert.deepEqual(px(white, 1, 2), [255, 255, 255, 254]);
    assert.equal(white.parts[0]?.text, 'OKAY');
    assert.equal(
      draw('{ xmfhtmltok 0 0 90 20 0 0 0 1060658 @Gold\t5@ }').parts[0]?.text,
      'Gold: 5',
    );
    assert.equal(translate(assets, 1114513, '#1011012'), '<DIV ALIGN=CENTER>CANCEL</DIV>');
  });

  test('markup with a backing (0x2486) and a scroll bar: the words 4 in, the bar at the right, its slider only when the words run past', () => {
    const r = draw('{ htmlgump 0 0 60 40 0 1 1 }', ['A']);
    assert.deepEqual(px(r, 0, 0), opaque(frameCorner(0x2486, 0)));
    assert.deepEqual(px(r, 5, 6), [1, 1, 1, 255]);
    // The backing is as wide as the box less the bar's 16.
    assert.deepEqual([px(r, 42, 0), px(r, 44, 5)], [opaque(frameCorner(0x2486, 2)), CLEAR]);
    assert.deepEqual(
      [px(r, 50, 5), px(r, 50, 30)],
      [opaque(rgb(10, 30, 10)), opaque(rgb(30, 30, 10))],
    );
    const tall = (words: string): RenderedGump => draw('{ htmlgump 0 0 60 120 0 1 1 }', [words]);
    assert.deepEqual(px(tall('A'), 50, 25), opaque(rgb(20, 20, 20)), 'the track');
    assert.deepEqual(
      px(tall('A<br>A<br>A<br>A<br>A<br>A<br>A'), 50, 25),
      opaque(rgb(31, 31, 31)),
      'the slider',
    );
    const flag = (words: string): RenderedGump => draw('{ htmlgump 0 0 60 120 0 0 2 }', [words]);
    assert.deepEqual(px(flag('A'), 50, 5), CLEAR);
    assert.deepEqual(px(flag('A<br>A<br>A<br>A<br>A<br>A<br>A'), 50, 5), opaque(rgb(25, 25, 5)));
  });

  test('a box to type in: its words, and the caret in the first one, as the client focuses it', () => {
    const r = draw('{ textentry 0 0 60 20 0 1 0 }{ textentry 0 30 60 20 0 2 0 }', ['Ab']);
    const ink = opaque(hueShade(0, 30));
    assert.deepEqual(px(r, 1, 2), ink);
    // The caret '_' after "Ab" (13 across), a pixel in.
    assert.deepEqual(px(r, 14, 2), ink);
    assert.deepEqual(px(r, 14, 32), CLEAR);
    assert.deepEqual(
      px(draw('{ textentry 0 0 60 20 0 1 0 }', ['Ab'], { caret: false }), 14, 2),
      CLEAR,
    );
    assert.deepEqual(
      r.parts.map((p) => [p.id, p.text]),
      [
        [1, 'Ab'],
        [2, 'Ab'],
      ],
    );
  });
});

describe('whole windows', () => {
  const WINDOWS: Readonly<Record<string, [string, string[]]>> = {
    confirm: [
      '{ resizepic 0 0 5054 220 120 }{ gumppictiled 10 10 200 60 2624 }{ checkertrans 10 10 200 60 }{ htmlgump 16 14 188 52 0 0 0 }{ button 20 84 4023 4025 1 0 1 }{ xmfhtmlgumpcolor 54 86 60 20 1011036 0 0 32767 }{ button 120 84 4017 4019 1 0 0 }{ xmfhtmlgumpcolor 154 86 60 20 1011012 0 0 32767 }',
      ['<basefont color=#FFFFFF>Dye the whole house in this hue? It cannot be undone.'],
    ],
    list: [
      '{ resizepic 0 0 9350 240 160 }{ text 12 8 52 0 }{ tilepic 12 30 3821 }{ text 40 34 0 1 }{ tilepichue 12 60 4096 33 }{ text 40 64 0 2 }{ checkbox 200 34 210 211 1 1 }{ radio 200 64 208 209 0 2 }{ page 1 }{ button 200 120 4005 4007 0 2 0 }{ page 2 }{ button 12 120 4014 4016 0 1 0 }',
      ['Goods', 'Gold coins', 'A grey thing'],
    ],
    scroll: [
      '{ resizepic 0 0 3000 200 140 }{ htmlgump 8 8 184 90 0 1 1 }{ textentry 12 106 120 20 1152 1 1 }{ croppedtext 140 106 50 20 33 2 }',
      [
        '<p>A long paragraph of markup that wraps across many lines, <b>bold</b>, <i>slanted</i> and <u>under</u>, <center>centred</center><right>right</right> and on.</p><bq>quoted</bq>',
        'Typed',
        'Cropped words',
      ],
    ],
  };
  const file = join(GOLDENS_DIR, '..', 'window-renders.json');
  const update = process.env['UPDATE_GOLDENS'] === '1';
  const hashes: Record<string, string> = existsSync(file)
    ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>)
    : {};
  const hash = (r: RenderedGump): string =>
    createHash('sha256').update(`${r.width}x${r.height}:`).update(r.data).digest('hex');

  test("drawn from the made-up art as their pixels' hashes are kept (UPDATE_GOLDENS=1 to keep them afresh)", () => {
    const now: Record<string, string> = {};
    for (const [name, [layout, lines]] of Object.entries(WINDOWS))
      for (const page of [1, 2]) {
        const r = draw(layout, lines, { page });
        assert.deepEqual(r.problems, [], name);
        now[`${name} p${page}`] = hash(r);
        if (process.env['RENDER_PNG'] === '1') {
          const dir = join(import.meta.dirname, '..', '..', '.cache', 'window-renders');
          mkdirSync(dir, { recursive: true });
          writeFileSync(
            join(dir, `fixture-${name}-p${page}.png`),
            encodePng(r.width, r.height, r.data),
          );
        }
      }
    if (update) writeFileSync(file, JSON.stringify(now, null, 2) + '\n');
    else
      assert.deepEqual(
        now,
        hashes,
        'the windows are not drawn as before: if that is meant, keep them afresh with UPDATE_GOLDENS=1',
      );
  });

  test('every window the tests send (the golden layouts) is drawn on each of its pages without a fault', () => {
    let drawn = 0;
    for (const name of readdirSync(GOLDENS_DIR).filter((f) => f.endsWith('.txt'))) {
      for (const body of parseGolden(readFileSync(join(GOLDENS_DIR, name), 'utf8')).values()) {
        const rows = body.split('\n');
        for (let i = 0; i + 1 < rows.length; i += 2) {
          // A golden's settled time left is a number to the client.
          const layout = (rows[i] as string).replace(/<time left>/g, '1153089');
          const { lines } = JSON.parse(rows[i + 1] as string) as { lines: string[] };
          const pages = new Set([
            1,
            ...[...layout.matchAll(/\{ page (\d+) \}/g)].map((m) => Number(m[1])),
          ]);
          for (const page of pages) {
            const r = draw(layout, lines, { page });
            assert.deepEqual(r.problems, [], `${name}: ${layout.slice(0, 80)}`);
            assert.ok(r.width > 0 && r.height > 0 && r.data.length === r.width * r.height * 4);
            drawn++;
          }
        }
      }
    }
    assert.ok(drawn > 100, `${drawn} windows drawn`);
  });
});

describe("the client's files, read by the server (client-art.ts)", () => {
  const art = fixtureArt();

  for (const uop of [false, true])
    test(`${uop ? 'UOP containers' : '.mul files'}: the same pictures, item art, hues, fonts and words; gump.def's stand-in; tiledata's partial hue`, () => {
      const dir = tempFolder();
      writeFixtureFolder(dir, { uop });
      const read = new ClientArt(dir);
      assert.deepEqual(read.summary(), {
        folder: true,
        gumps: uop ? 'uop' : 'mul',
        items: uop ? 'uop' : 'mul',
        hues: 3000,
        fonts: [0, 1, 2],
        cliloc: true,
        tiledata: true,
      });
      for (const [id, picture] of art.gumps) assert.deepEqual(read.gump(id), picture, `gump ${id}`);
      assert.deepEqual(read.gump(9001), assets.gump(9001));
      assert.equal(read.gump(12345), undefined);
      for (const [graphic, picture] of art.items)
        assert.deepEqual(read.item(graphic), picture, `item ${graphic}`);
      assert.deepEqual(read.hues(), art.hues.colors);
      assert.equal(read.hueNames()[7], 'hue 7');
      assert.deepEqual(read.font(1)?.glyph(65), art.fonts.get(1)?.get(65));
      assert.equal(read.font(3), undefined);
      assert.equal(read.cliloc(1011036), 'OKAY');
      const [layout, lines] = [
        '{ resizepic 0 0 5054 100 60 }{ text 10 10 52 0 }{ tilepichue 10 30 4096 10 }{ htmlgump 40 30 50 20 1 1 0 }',
        ['Words', 'Mark<b>up</b>'],
      ];
      assert.deepEqual(draw(layout, lines, {}, read).data, draw(layout, lines).data);
    });

  test('as the panel is sent them, and read back by the renderer', () => {
    const pictures = decodePictures(
      new Uint8Array(
        encodePictures([
          [3000, art.gumps.get(3000)],
          [4096, art.items.get(4096)],
          [7, undefined],
        ]),
      ).buffer,
    );
    assert.deepEqual(pictures.get(3000), { ...art.gumps.get(3000), partialHue: false });
    assert.equal(pictures.get(4096)?.partialHue, true);
    assert.ok(pictures.has(7) && pictures.get(7) === undefined);
    const hues = decodeHues(new Uint8Array(encodeHues(art.hues.colors, art.hues.names)).buffer);
    assert.deepEqual([hues.colors, hues.names[2999]], [art.hues.colors, 'hue 2999']);
    const face = assets.font(1)!;
    const block = decodeFontBlock(new Uint8Array(encodeFontBlock(face, 0)).buffer, 0);
    assert.deepEqual(block.get(65), face.glyph(65));
    assert.equal(block.size, 94);
  });
});
