import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { CanvasPart } from '../src/scripting/index.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  MOST_WINDOW,
  Sheet,
  accessWindow,
  button,
  check,
  column,
  confirmSheet,
  entry,
  grid,
  html,
  image,
  item,
  itemBox,
  layer,
  list,
  live,
  panel,
  place,
  radio,
  raw,
  row,
  spacer,
  tabbed,
  text,
  tiled,
  turn,
  window,
  type Laid,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { testMetrics, testTable } from './support/test-metrics.ts';

/**
 * The layout engine (scripts/game/_ui/layout.ts): a tree of boxes laid out
 * onto a sheet, measured in the tests' made-up font and art
 * (support/test-metrics.ts: letters 6 wide, capitals 7, `i l` 3, `m w` 9,
 * the space 8, 12 tall; buttons 28 by 20; parchment's corners 10 by 10).
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

const placed = (laid: Sheet<unknown>): Extract<CanvasPart, { x: number }>[] =>
  laid.parts.filter((part): part is Extract<CanvasPart, { x: number }> => 'x' in part);
const boxOf = (laid: Laid<unknown>, name: string) => {
  const found = laid.boxes.find((one) => one.name === name);
  assert.ok(found, `no box named ${name}`);
  return { x: found.x, y: found.y, width: found.width, height: found.height };
};
/** A box of a size that draws a tiled picture over itself, to see where it went. */
const block = (name: string, props: Parameters<typeof tiled>[1] = {}) =>
  tiled(1, { name, width: 10, height: 10, ...props });

describe('sizes', () => {
  test('a window is as big as what is in it, inside its frame: its corners and 8 more', () => {
    const w = window({}, text('Runebook'));
    assert.deepEqual([w.options.width, w.options.height], [18 + 49 + 18, 18 + 12 + 18]);
    assert.deepEqual(w.parts, [{ x: 18, y: 18, text: 'Runebook' }]);
    assert.equal(w.options.frame, undefined, 'parchment, the canvas default');
    assert.deepEqual(window({ frame: 0, pad: 4 }, text('ab')).options, {
      width: 40,
      height: 40,
      frame: 0,
    });
  });

  test('a column stacks down with its gap, a row across; each as big as what is in it and its pad', () => {
    const w = window(
      { frame: 0, pad: { top: 1, left: 2, right: 3, bottom: 4 }, gap: 5 },
      block('a', { width: 30, height: 10 }),
      row({ gap: 7, pad: 1, name: 'row' }, block('b', { width: 20 }), block('c', { height: 15 })),
    );
    assert.deepEqual(boxOf(w, 'a'), { x: 2, y: 1, width: 30, height: 10 });
    assert.deepEqual(boxOf(w, 'row'), { x: 2, y: 16, width: 1 + 20 + 7 + 10 + 1, height: 17 });
    assert.deepEqual(boxOf(w, 'b'), { x: 3, y: 17, width: 20, height: 10 });
    assert.deepEqual(boxOf(w, 'c'), { x: 30, y: 17, width: 10, height: 15 });
    // 1 + 10 + 5 + 17 + 4 is 37: a window is 40 at the least.
    assert.deepEqual([w.options.width, w.options.height], [2 + 39 + 3, 40]);
  });

  test('grow takes the room left, shared by weight in whole pixels, the first given what does not share evenly', () => {
    const w = window(
      { frame: 0, pad: 0, width: 100 },
      row(
        { width: 'grow' },
        block('a', { width: 'grow' }),
        block('b', { width: 'grow' }),
        block('c', { width: 'grow' }),
      ),
      row(
        { width: 'grow' },
        block('d', { width: undefined, grow: 1 }),
        block('e', { width: 40 }),
        block('f', { width: undefined, grow: 2 }),
      ),
    );
    assert.deepEqual(
      ['a', 'b', 'c'].map((n) => [boxOf(w, n).x, boxOf(w, n).width]),
      [
        [0, 34],
        [34, 33],
        [67, 33],
      ],
    );
    assert.deepEqual(
      ['d', 'e', 'f'].map((n) => [boxOf(w, n).x, boxOf(w, n).width]),
      [
        [0, 20],
        [20, 40],
        [60, 40],
      ],
    );
  });

  test('a share of the box it is in, and the least and most a box may be', () => {
    const w = window(
      { frame: 0, pad: 0, width: 200 },
      row(
        { width: 'grow' },
        block('half', { width: '50%' }),
        block('capped', { width: 'grow', maxWidth: 60 }),
        block('least', { width: 5, minWidth: 25 }),
      ),
    );
    assert.equal(boxOf(w, 'half').width, 100);
    assert.equal(boxOf(w, 'capped').width, 60);
    assert.deepEqual([boxOf(w, 'least').x, boxOf(w, 'least').width], [160, 25]);
  });

  test("a framed panel's padding is its frame art's insets; said, it is what is said", () => {
    const w = window(
      { frame: 0, pad: 0 },
      panel({ surface: { resize: 3000 }, name: 'inset' }, block('in')),
      panel({ surface: { resize: 3000 }, pad: { frame: 2 } }, block('more')),
      panel({ surface: { resize: 3000 }, pad: 0 }, block('none')),
    );
    assert.deepEqual(boxOf(w, 'inset'), { x: 0, y: 0, width: 16, height: 16 });
    assert.deepEqual([boxOf(w, 'in').x, boxOf(w, 'in').y], [3, 3]);
    assert.deepEqual([boxOf(w, 'more').x, boxOf(w, 'more').y], [5, 16 + 5]);
    assert.deepEqual([boxOf(w, 'none').x, boxOf(w, 'none').y], [0, 16 + 20]);
    assert.deepEqual(placed(w)[0], { x: 0, y: 0, panel: [16, 16], art: 3000 }, 'the surface first');
  });

  test('pictures and buttons are as big as their art; a box given no size of art not known is nothing', () => {
    const w = window(
      { frame: 0, pad: 0 },
      row({ name: 'r' }, button('x'), image(210), image(65000)),
    );
    assert.deepEqual(boxOf(w, 'r'), { x: 0, y: 0, width: 28 + 18, height: 20 });
  });
});

describe('where things go', () => {
  test('align across, justify along: start, centre, end, stretched, spread out between', () => {
    const w = window(
      { frame: 0, pad: 0, width: 100, gap: 0 },
      column({ width: 'grow', align: 'center' }, block('mid', { width: 21 })),
      column({ width: 'grow', align: 'end' }, block('end', { width: 20 })),
      column({ width: 'grow', align: 'stretch' }, block('wide', { width: undefined })),
      row({ width: 'grow', justify: 'center' }, block('c1'), block('c2')),
      row({ width: 'grow', justify: 'end' }, block('e1')),
      row({ width: 'grow', justify: 'between' }, block('b1'), block('b2'), block('b3')),
      row({ height: 30, align: 'center' }, block('v', { height: 11 })),
    );
    assert.equal(boxOf(w, 'mid').x, 39);
    assert.equal(boxOf(w, 'end').x, 80);
    assert.equal(boxOf(w, 'wide').width, 100);
    assert.deepEqual([boxOf(w, 'c1').x, boxOf(w, 'c2').x], [40, 50]);
    assert.equal(boxOf(w, 'e1').x, 90);
    assert.deepEqual(
      ['b1', 'b2', 'b3'].map((n) => boxOf(w, n).x),
      [0, 45, 90],
    );
    // The row of 30 is below six of 10: centred in it, (30 - 11) / 2 down.
    assert.equal(boxOf(w, 'v').y, 60 + 9);
  });

  test('a grid: columns of pixels, shares of what is left, as wide as the widest cell, a share of the grid', () => {
    const w = window(
      { frame: 0, pad: 0, width: 230 },
      grid(
        { columns: [40, { share: 1 }, { share: 2 }, 'fit', '10%'], gaps: [5, 3], width: 'grow' },
        block('a', { width: undefined }),
        block('b', { width: undefined }),
        block('c', { width: undefined }),
        block('d', { width: 14 }),
        block('e', { width: undefined }),
        block('f', { width: undefined, height: 20 }),
      ),
    );
    // 230 less 4 gaps is 210: 40, 21 (10%), 14 (fit); 135 shared 1 to 2, 45 and 90. A cell fills its column.
    assert.deepEqual(
      ['a', 'b', 'c', 'd', 'e'].map((n) => [boxOf(w, n).x, boxOf(w, n).width]),
      [
        [0, 40],
        [45, 45],
        [95, 90],
        [190, 14],
        [209, 21],
      ],
    );
    assert.deepEqual(
      [boxOf(w, 'f').x, boxOf(w, 'f').y],
      [0, 13],
      'the next row, after the tallest of the first and the gap',
    );
  });

  test('place: at a spot from the top left or the bottom right of its box, taking no room', () => {
    const w = window(
      { frame: 0, pad: 10, width: 100, height: 80 },
      layer(
        { width: 'grow', height: 'grow', name: 'box' },
        block('flow', { width: 30 }),
        place({ x: 5, y: 6 }, block('tl')),
        place({ right: 2, bottom: 3 }, block('br')),
      ),
    );
    assert.deepEqual(boxOf(w, 'box'), { x: 10, y: 10, width: 80, height: 60 });
    assert.deepEqual([boxOf(w, 'tl').x, boxOf(w, 'tl').y], [15, 16]);
    assert.deepEqual([boxOf(w, 'br').x, boxOf(w, 'br').y], [10 + 80 - 10 - 2, 10 + 60 - 10 - 3]);
  });

  test("raw parts are placed from the box's corner, as big as they reach; order draws a box before or after", () => {
    const w = window(
      { frame: 0, pad: 0 },
      row(
        { name: 'r' },
        block('first'),
        raw([
          { x: 1, y: 2, picture: 4005 },
          { page: 1 },
          { x: 0, y: 0, tiled: 9, width: 5, height: 40 },
        ]),
        block('drawn first', { order: -1 }),
      ),
    );
    assert.deepEqual(boxOf(w, 'r'), { x: 0, y: 0, width: 10 + 29 + 10, height: 40 });
    assert.deepEqual(
      placed(w)[0],
      { x: 39, y: 0, tiled: 1, width: 10, height: 10 },
      'order -1: drawn first',
    );
    assert.deepEqual(w.parts.slice(2), [
      { x: 11, y: 2, picture: 4005 },
      { page: 1 },
      { x: 10, y: 0, tiled: 9, width: 5, height: 40 },
    ]);
  });
});

describe('what is drawn', () => {
  test('words: one line as wide as it measures; wrapped, a markup box as tall as its lines; cut short with ...', () => {
    const w = window(
      { frame: 0, pad: 0, width: 50 },
      text('aaa bbb ccc', { wrap: true, name: 'wrapped' }),
      text('aaaaaaaaaaaa', { crop: true, width: 'grow' }),
      text('b<a>', { wrap: true, color: '#ff0000' }),
      text({ cliloc: 1011036, args: '#5' }, { lines: 2, color: 0x7fff }),
    );
    assert.deepEqual(boxOf(w, 'wrapped'), { x: 0, y: 0, width: 50, height: 36 });
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, words: 'aaa bbb ccc', width: 50, height: 36 },
      // 50 less "..." (9) leaves 41: six letters.
      { x: 0, y: 36, text: 'aaaaaa...' },
      // The client reads no entities and drops a '<' to its '>': it is left out where the font has no '‹'.
      { x: 0, y: 48, words: '<BASEFONT COLOR=#ff0000>ba></BASEFONT>', width: 50, height: 18 },
      { x: 0, y: 66, cliloc: 1011036, width: 50, height: 36, args: '#5', color: 0x7fff },
    ]);
  });

  test("markup's box leaves the client's room for a backing and a scrollbar", () => {
    // 'aaa bbb' is 44; on a backing 17 more across and 8 more down.
    const w = window({ frame: 0, pad: 0 }, html('aaa bbb', { back: true, name: 'h' }));
    assert.deepEqual(boxOf(w, 'h'), { x: 0, y: 0, width: 61, height: 26 });
    const narrow = window(
      { frame: 0, pad: 0, width: 60 },
      html('aaa bbb', { back: true, scroll: true, width: 'grow', name: 'h' }),
    );
    assert.equal(boxOf(narrow, 'h').height, 2 * 18 + 8, 'wrapped at 60 - 33');
  });

  test("an item in a box of a size has its drawn pixels in the box's centre", () => {
    const w = window({ frame: 0, pad: 0 }, item(0x0eed, { box: [40, 30], hue: 5 }), item(0x0eed));
    assert.deepEqual(placed(w), [
      { x: 15 - 5, y: 10 - 5, item: 0x0eed, hue: 5 },
      { x: 0, y: 30, item: 0x0eed },
    ]);
  });

  test('buttons stand for values, with their words beside them; ticks, round buttons and boxes to type in', () => {
    const w = window<'go' | { page: number }>(
      { frame: 0, pad: 0 },
      button('go', { label: 'Go', id: 9, tooltip: 1011036 }),
      button(
        { page: 2 },
        { art: [4014, 4016], label: { cliloc: 1011012 }, labelColor: 0x7fff, gap: 2, width: 200 },
      ),
      check('sure', { on: true, label: 'Sure' }),
      radio('red', { group: 1, label: 'Red' }),
      entry('name', { width: 100, value: 'Pat' }),
      entry('plain', { width: 50, surface: 0 }),
      turn(2),
    );
    const parts = placed(w);
    assert.deepEqual(parts[0], {
      x: 0,
      y: 0,
      button: '\u00010',
      art: [4005, 4007],
      id: 9,
      tooltip: 1011036,
    });
    assert.deepEqual(parts[1], { x: 33, y: 4, text: 'Go' }, 'beside it, centred on it');
    assert.deepEqual(parts[2], { x: 0, y: 20, button: '\u00011', art: [4014, 4016] });
    assert.deepEqual(parts[3], {
      x: 30,
      y: 21,
      cliloc: 1011012,
      width: 170,
      height: 18,
      color: 0x7fff,
    });
    assert.deepEqual(parts.slice(4), [
      { x: 0, y: 40, check: 'sure', on: true },
      { x: 23, y: 43, text: 'Sure' },
      { x: 0, y: 58, radio: 'red', group: 1 },
      { x: 21, y: 60, text: 'Red' },
      { x: 0, y: 74, panel: [100, 22], art: 9350 },
      { x: 2, y: 75, entry: 'name', width: 96, value: 'Pat' },
      { x: 0, y: 96, entry: 'plain', width: 50 },
      { x: 0, y: 116, turn: 2, art: [4005, 4007] },
    ]);
    const read = w.read({ button: '\u00011', text: { name: 'Lee' }, checked: ['sure'] });
    assert.deepEqual(read?.pressed, { page: 2 });
    assert.equal(read?.typed('name'), 'Lee');
    assert.equal(read?.on('sure'), true);
  });

  test('a surface: tiled and faded before what is on it, or one picture at its corner', () => {
    const w = window(
      { frame: 0, pad: 0 },
      layer({ surface: { tiled: 2624, alpha: true }, width: 30, height: 20 }, text('a')),
      layer({ surface: { picture: 100, hue: 3 } }, text('b')),
      layer({ surface: { alpha: true }, width: 5, height: 5 }),
    );
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, tiled: 2624, width: 30, height: 20 },
      { x: 0, y: 0, alpha: [30, 20] },
      { x: 0, y: 0, text: 'a' },
      { x: 0, y: 20, picture: 100, hue: 3 },
      { x: 0, y: 20, text: 'b' },
      { x: 0, y: 32, alpha: [5, 5] },
    ]);
  });

  test('a title across the top, centred, before what is in it', () => {
    const w = window({ title: 'Runes', width: 200 }, text('a'));
    assert.deepEqual(placed(w).slice(0, 2), [
      { x: 18, y: 18, words: '<CENTER>Runes</CENTER>', width: 164, height: 18 },
      { x: 18, y: 36, text: 'a' },
    ]);
  });

  test('the layout report: every box, what it is and where, never sent', () => {
    const w = window({ frame: 0, pad: 2 }, row({ name: 'r' }, text('a', { name: 'word' })));
    assert.deepEqual(
      w.boxes.map((b) => [b.kind, b.name, b.x, b.y, b.width, b.height, b.depth]),
      [
        ['window', undefined, 0, 0, 40, 40, 0],
        ['row', 'r', 2, 2, 6, 12, 1],
        ['text', 'word', 2, 2, 6, 12, 2],
      ],
    );
  });
});

describe('lists', () => {
  const goods = Array.from({ length: 10 }, (_, i) => `good ${i}`);

  test('in a window as tall as its content: so many to a page take a page only where there is more than a page; rows that all fit, no pager', () => {
    const draw = (items: readonly string[], perPage?: number) =>
      window<{ page: number }>(
        { frame: 0, pad: 0, width: 200, gap: 0 },
        list<string, { page: number }>({
          items,
          ...(perPage !== undefined ? { perPage } : {}),
          rowHeight: 18,
          gap: 2,
          row: (good) => text(good),
          pager: { turn: (to) => ({ page: to }) },
          empty: text('Nothing at all.'),
          name: 'list',
        }),
      );
    // Three of eight to a page: three rows' room, no pager.
    const three = draw(goods.slice(0, 3), 8);
    assert.equal(three.options.height, 3 * 18 + 2 * 2);
    assert.equal(placed(three).filter((p) => 'button' in p).length, 0);
    // Ten of four to a page: a page's room and the pager's (20 and its gap), on every page alike.
    const ten = draw(goods, 4);
    assert.equal(ten.options.height, 4 * 18 + 3 * 2 + 20 + 2);
    assert.equal(
      draw(goods, 4).options.height,
      window<{ page: number }>(
        { frame: 0, pad: 0, width: 200, gap: 0 },
        list<string, { page: number }>({
          items: goods,
          perPage: 4,
          page: 2,
          rowHeight: 18,
          gap: 2,
          row: (good) => text(good),
          pager: { turn: (to) => ({ page: to }) },
        }),
      ).options.height,
      'the last page as tall as the first',
    );
    // As many as fit, and all of them fit: no room for a pager, and none drawn.
    const fits = draw(goods.slice(0, 5));
    assert.equal(fits.options.height, 5 * 18 + 4 * 2);
    assert.deepEqual(
      placed(fits)
        .filter((p) => 'text' in p)
        .map((p) => (p as { text: string }).text),
      goods.slice(0, 5),
    );
    assert.equal(placed(fits).filter((p) => 'button' in p).length, 0);
    // Nothing in it: room for what is shown instead, inside the window.
    const none = draw([], 8);
    const words = placed(none).find((p) => 'text' in p) as { y: number; text: string };
    assert.equal(words.text, 'Nothing at all.');
    assert.ok(none.options.height >= words.y + 14, 'the words within the window');
  });

  test("itemBox: a list's pictures as big as the biggest is drawn, within 48 and 120 (or as said); its rows that tall", () => {
    const table = testTable();
    // A small coin, a statue 70 by 96 drawn (from 5, 2 to 74, 97), and a boat bigger than any row should be.
    table.items = {
      ...table.items,
      [String(0x2000)]: [80, 100, 5, 2, 74, 97],
      [String(0x2001)]: [300, 260, 0, 0, 299, 259],
    };
    const was = useClientMetrics(new ClientMetrics(table));
    try {
      assert.deepEqual(itemBox([0x0eed]), [48, 48], 'small art: the least');
      assert.deepEqual(itemBox([0x0eed, 0x2000]), [70, 96]);
      assert.deepEqual(itemBox([0x2001]), [120, 120], 'no more than the most');
      assert.deepEqual(itemBox([0x0eed], { least: 24, most: 60 }), [24, 24]);
      assert.deepEqual(itemBox([0x2001], { most: 200 }), [200, 200]);
      assert.deepEqual(itemBox([]), [48, 48]);
      // Its rows as tall as the box: the statue's centred in it, none past its row.
      const box = itemBox([0x0eed, 0x2000]);
      const w = window<never>(
        { frame: 0, pad: 0, width: 300, height: 400 },
        list<number, never>({
          items: [0x0eed, 0x2000],
          rowHeight: box[1],
          gap: 0,
          height: 'grow',
          row: (graphic) => [item(graphic, { box }), text('a thing')],
        }),
      );
      const items = w.parts.filter((part) => 'item' in part) as { x: number; y: number }[];
      // The statue's drawn pixels (from 5, 2) fill its box: drawn at its corner less where they start.
      assert.deepEqual(items[1], { x: -5, y: 96 - 2, item: 0x2000 });
    } finally {
      useClientMetrics(was);
    }
  });

  test("as many to a page as fit the room left, the page asked for kept within those there are, the server's pager at its foot", () => {
    const draw = (page: number) =>
      window<{ page: number }>(
        { frame: 0, pad: 0, width: 200, height: 100, gap: 0 },
        text('Goods', { name: 'heading' }),
        list<string, { page: number }>({
          items: goods,
          page,
          rowHeight: 18,
          gap: 2,
          row: (good) => text(good),
          pager: { turn: (to) => ({ page: to }) },
          height: 'grow',
          name: 'list',
        }),
      );
    const first = draw(0);
    assert.deepEqual(boxOf(first, 'list'), { x: 0, y: 12, width: 200, height: 88 });
    // 88 less the pager (20 and its gap) leaves 66: three rows of 18 two apart, each centred on its row (14 tall: it hangs below).
    assert.deepEqual(
      placed(first)
        .filter((p) => 'text' in p)
        .map((p) => [p.y, (p as { text: string }).text]),
      [
        [0, 'Goods'],
        [14, 'good 0'],
        [34, 'good 1'],
        [54, 'good 2'],
      ],
    );
    const buttons = placed(first).filter((p) => 'button' in p);
    assert.deepEqual(
      buttons,
      [{ x: 172, y: 80, button: '\u00010', art: [4005, 4007], tooltip: 1011066 }], // Next page
      'next only',
    );
    assert.deepEqual(first.read({ button: '\u00010', text: {}, checked: [] })?.pressed, {
      page: 1,
    });
    const last = draw(99);
    assert.deepEqual(
      placed(last)
        .filter((p) => 'text' in p)
        .map((p) => (p as { text: string }).text),
      ['Goods', 'good 9'],
      'the last page',
    );
    assert.deepEqual(
      placed(last).filter((p) => 'button' in p),
      [{ x: 0, y: 80, button: '\u00010', art: [4014, 4016], tooltip: 1011067 }], // Previous page
      'previous only',
    );
  });

  test('a list that fits every row is no taller than the most a window may be: it pages within it', () => {
    const many = Array.from({ length: 100 }, (_, i) => `row ${i}`);
    const w = window<number>(
      { frame: 0, pad: 0, width: 200 },
      list({ items: many, rowHeight: 20, row: (one) => text(one), pager: { turn: (to) => to } }),
    );
    assert.equal(w.options.height, MOST_WINDOW[1]);
    // 700 less the pager (20) is 34 rows.
    assert.equal(placed(w).filter((p) => 'text' in p).length, 34);
    const small = window<number>(
      { frame: 0, pad: 0, width: 200, most: [200, 100] },
      list({ items: many, rowHeight: 20, row: (one) => text(one), pager: { turn: (to) => to } }),
    );
    assert.equal(small.options.height, 100);
    assert.equal(placed(small).filter((p) => 'text' in p).length, 4);
    const few = window<number>(
      { frame: 0, pad: 0, width: 200 },
      list({ items: many.slice(0, 3), rowHeight: 20, row: (one) => text(one) }),
    );
    assert.equal(few.options.height, 60, 'as tall as its rows where they fit');
  });

  test('so many to a page, as tall as the tallest row; nothing in it shows what is shown for none', () => {
    const w = window(
      { frame: 0, pad: 0, width: 100 },
      list({
        items: goods,
        perPage: 2,
        row: (good) => row({}, text(good), image(210)),
        name: 'list',
      }),
    );
    assert.equal(boxOf(w, 'list').height, 36);
    const empty = window(
      { frame: 0, pad: 0, width: 100, height: 60 },
      list({
        items: [],
        row: (one: string) => text(one),
        empty: text('Nothing for sale'),
        height: 'grow',
      }),
    );
    assert.deepEqual(placed(empty), [{ x: 0, y: 0, text: 'Nothing for sale' }]);
  });

  test('pages the client turns: each after its mark, once everything on every page is drawn', () => {
    const w = window(
      { frame: 0, pad: 0, width: 200, height: 90 },
      list({
        items: goods.slice(0, 5),
        rowHeight: 20,
        row: (good) => text(good),
        pager: { client: true },
        height: 'grow',
      }),
      text('on every page'),
    );
    assert.equal(w.pages, 3);
    const marks = w.parts.flatMap((p, i) => ('page' in p && !('x' in p) ? [i] : []));
    assert.equal(marks.length, 3);
    // Its words hang below (14 tall): the list is 76, less the pager (20) two rows.
    assert.deepEqual(w.parts[0], { x: 0, y: 76, text: 'on every page' });
    assert.deepEqual(w.parts.slice(1, 5), [
      { page: 1 },
      { x: 0, y: 3, text: 'good 0' },
      { x: 0, y: 23, text: 'good 1' },
      { x: 172, y: 56, turn: 2, art: [4005, 4007] },
    ]);
    assert.deepEqual(w.parts.slice(-3), [
      { page: 3 },
      { x: 0, y: 3, text: 'good 4' },
      { x: 0, y: 56, turn: 2, art: [4014, 4016] },
    ]);
  });
});

describe('a laid-out window is a sheet', () => {
  test('a window made only of boxes is the one written by hand', () => {
    // Written by hand: a title, two buttons with words, and a box to type in.
    const hand = new Sheet<'save' | 'cancel'>({ width: 200, height: 120, kind: 7, at: [30, 40] })
      .text(18, 18, 'Rename', 0x35)
      .panel(18, 46, 164, 22, 9350)
      .entry(20, 47, 160, 'name', 'Runebook')
      .button(18, 78, 'save', [4023, 4025])
      .text(51, 82, 'Save')
      .button(154, 78, 'cancel', [4017, 4019]);
    const laid = window<'save' | 'cancel'>(
      { width: 200, height: 120, kind: 7, at: [30, 40], gap: 10 },
      text('Rename', { hue: 0x35, height: 18 }),
      entry('name', { value: 'Runebook' }),
      row(
        { justify: 'between', width: 'grow' },
        button('save', { art: [4023, 4025], label: 'Save' }),
        button('cancel', { art: [4017, 4019] }),
      ),
    );
    assert.deepEqual(laid.canvas(), hand.canvas());
  });

  test('it is shown, answered and drawn again live as any sheet', () => {
    const s = scene();
    const pat = s.person(1, 'Pat', 30, 30);
    const who = s.scripts.being(pat);
    let shown = 0;
    live<number, 'more'>(who, {
      state: 0,
      draw: (n) => {
        shown++;
        return window({ kind: 9 }, text(`Counted ${n}`), button('more'));
      },
      answer: (_answer, n) => n + 1,
    });
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    answerGump(pat, serial, open.typeId, { button: 1, switches: [], text: new Map() });
    assert.equal(shown, 2);
    assert.equal(open.typeId, 0x5000 + 9);
  });

  test("the window components are laid out the same whatever the client's fonts and art", () => {
    const wide = new ClientMetrics({
      ...testTable(),
      gumps: Object.fromEntries(
        Object.keys(testTable().gumps).map((id) => [id, [61, 47] as const]),
      ),
    });
    const shapes = (): unknown[] => [
      confirmSheet({ text: 'Sure?', title: 'Asked', item: { graphic: 0x0eed } }).canvas(),
      confirmSheet({ look: 'accept', text: { cliloc: 1 } }).canvas(),
      confirmSheet({ look: 'reward', text: 'Pick', bordered: true, item: { graphic: 2 } }).canvas(),
      accessWindow({
        look: 'house',
        choices: [
          ['a', 1],
          ['b', 2, 120],
        ],
        now: 'a',
        owner: 'Pat',
        extra: 20,
      }).canvas(),
      accessWindow({ look: 'simple', choices: [['a', 1]], now: 'a' }).canvas(),
      tabbed(new Sheet({ width: 300, height: 200 }), {
        x: 10,
        y: 10,
        tabs: [
          { title: 'One', draw: () => undefined },
          { title: 'Two', draw: () => undefined },
        ],
      }).canvas(),
    ];
    const before = useClientMetrics(new ClientMetrics());
    try {
      const guessed = shapes();
      useClientMetrics(testMetrics());
      assert.deepEqual(shapes(), guessed);
      useClientMetrics(wide);
      assert.deepEqual(shapes(), guessed);
    } finally {
      useClientMetrics(before);
    }
  });

  test('spacers push what follows to the end', () => {
    const w = window(
      { frame: 0, pad: 0, width: 100 },
      row({ width: 'grow' }, text('a'), spacer(), block('end')),
    );
    assert.equal(boxOf(w, 'end').x, 90);
  });

  test("a window's title of the script's words is made safe for the client's markup", () => {
    const words = (laid: Sheet<unknown>): string[] =>
      placed(laid).flatMap((part) => ('words' in part ? [part.words] : []));
    const named = window({ title: 'Bram <A HREF="x">here</A>', width: 300 }, text('a'));
    assert.equal(words(named).length, 1);
    assert.doesNotMatch(words(named)[0] ?? '', /<A|<\/A>/i);
    assert.match(words(named)[0] ?? '', /^<CENTER>.*Bram .*here.*<\/CENTER>$/);
    // Words with nothing of markup in them are sent as they were.
    assert.deepEqual(words(window({ title: "Bram's shop", width: 300 }, text('a'))), [
      "<CENTER>Bram's shop</CENTER>",
    ]);
  });

  test('a list the client pages shows what is said for nothing in it', () => {
    const nothing = window(
      { frame: 0, pad: 0, width: 200 },
      list<string, never>({
        items: [],
        row: (one) => text(one),
        pager: { client: true },
        empty: text('Nothing for sale'),
      }),
    );
    assert.deepEqual(
      placed(nothing).filter((part) => 'text' in part),
      [{ x: 0, y: 0, text: 'Nothing for sale' }],
    );
    // Before the first page's mark, so it is on whatever page the client shows.
    assert.ok(
      nothing.parts.findIndex((part) => 'text' in part) <
        nothing.parts.findIndex((part) => 'page' in part),
    );
  });

  test('words in a size of their own are cut short too, as markup, to the room they have', () => {
    const w = window(
      { frame: 0, pad: 0, width: 50 },
      text('aaaaaaaaaaaaaaaaaaaaaaaa', { crop: true, width: 'grow', size: 'big' }),
      text('aaa', { crop: true, width: 'grow', size: 'big' }),
    );
    const words = placed(w).map((part) => ('words' in part ? String(part.words) : ''));
    assert.match(words[0] ?? '', /^<BIG>a+\.\.\.<\/BIG>$/, 'cut, with what stands for the rest');
    assert.ok((words[0] ?? '').length < '<BIG>aaaaaaaaaaaaaaaaaaaaaaaa</BIG>'.length);
    assert.equal(words[1], '<BIG>aaa</BIG>', 'one that fits is as it was');
  });

  test('a row is asked of the script once for each item, however often the list is measured', () => {
    const asked: number[] = [];
    const items = Array.from({ length: 40 }, (_one, i) => `row ${i}`);
    const w = window(
      { frame: 0, pad: 0, width: 200, height: 120 },
      list<string, { page: number }>({
        items,
        page: 1,
        row: (one, i) => (asked.push(i), text(one)),
        pager: { turn: (page) => ({ page }) },
      }),
    );
    assert.equal(asked.length, items.length);
    assert.deepEqual([...new Set(asked)].length, items.length);
    assert.ok(placed(w).some((part) => 'text' in part && /^row \d+$/.test(String(part.text))));
  });
});
