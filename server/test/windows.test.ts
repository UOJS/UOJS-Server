import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  Sheet,
  accessWindow,
  agreed,
  choices,
  clientPages,
  confirm,
  confirmSheet,
  confirmThen,
  darkPanel,
  framed,
  pageGrid,
  live,
  pageButtons,
  paged,
  pickNumber,
  pickNumberThen,
  stepper,
  table,
  tabbed,
  type Answer,
  type Step,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('windows');

/**
 * The scripts' window components (game/_ui): each laid out as
 * the Canvas it stands for, answered by what its buttons stand for; and
 * the looks windows were moved onto sent exactly as they were written by
 * hand before.
 */

function setup() {
  const s = scene();
  const pat = s.person(1, 'Pat', 30, 30);
  const who = s.scripts.being(pat);
  /** Every window sent to Pat, as the client is sent it, its serial left out (each window has its own). */
  const sent = (): Buffer[] =>
    s.packets(pat, 0xb0).map((packet) => {
      const copy = Buffer.from(packet);
      copy.fill(0, 3, 7);
      return copy;
    });
  const last = (): Buffer => sent().at(-1) ?? assert.fail('no window was sent');
  /** The layout of the last window sent, as text. */
  const layout = (): string => {
    const packet = last();
    return packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
  };
  /** The words of the last window sent: its lines, each two bytes a letter. */
  const words = (): string[] => {
    const packet = last();
    let at = 21 + packet.readUInt16BE(19);
    const count = packet.readUInt16BE(at);
    at += 2;
    const found: string[] = [];
    for (let i = 0; i < count; i++) {
      const length = packet.readUInt16BE(at);
      at += 2;
      found.push(
        packet
          .subarray(at, at + length * 2)
          .swap16()
          .toString('utf16le'),
      );
      at += length * 2;
    }
    return found;
  };
  /** The window open, by its kind on the client (0x5000 and the Canvas's own). */
  const open = (): [number, { typeId: number }] => {
    const found = [...pat.gumps.entries()].at(-1);
    assert.ok(found, 'no window is open');
    return found;
  };
  /** Presses a button by the number the client knows it by, with what was ticked and typed. */
  const press = (button: number, switches: number[] = [], text: [number, string][] = []): void => {
    const [serial, { typeId }] = open();
    answerGump(pat, serial, typeId, { button, switches, text: new Map(text) });
  };
  /** The packet a Canvas written by hand is sent as. */
  const asCanvas = (canvas: Canvas): Buffer => {
    who.showThen(canvas, () => undefined);
    const packet = last();
    press(0);
    return packet;
  };
  /** The packet a sheet is sent as. */
  const asSheet = <T>(sheet: Sheet<T>): Buffer => {
    sheet.showThen(who, () => undefined);
    const packet = last();
    press(0);
    return packet;
  };
  return { s, pat, who, sent, last, layout, words, open, press, asCanvas, asSheet };
}

const sameAs = (
  { asCanvas, asSheet }: ReturnType<typeof setup>,
  sheet: Sheet<unknown>,
  canvas: Canvas,
): void => assert.deepEqual(asSheet(sheet), asCanvas(canvas));

describe('a sheet', () => {
  test('lays out every part as the Canvas it stands for, in the order drawn', () => {
    const t = setup();
    const thing = t.s.scripts.thing(t.s.give(t.pat, 0x0f52));
    const sheet = new Sheet<string>({ width: 300, height: 200, kind: 7, at: [40, 50] })
      .text(10, 10, 'Words', 0x35)
      .cliloc(10, 30, 100, 20, 1011036, 0x7fff)
      .cliloc(10, 50, 100, 20, 1114513, { args: '#1011036', back: true })
      .html(10, 70, 100, 40, '<b>bold</b>', { scroll: true })
      .picture(10, 110, 0x2635, 5)
      .tiled(10, 120, 50, 10, 2624)
      .alpha(10, 120, 50, 10)
      .panel(150, 10, 100, 100, 9350)
      .item(150, 120, 0x0f52, { hue: 0x21, properties: thing })
      .button(150, 150, 'go', [4005, 4007], { tooltip: 1011036 })
      .button(190, 150, 'stay', undefined, { id: 9 })
      .entry(10, 150, 100, 'name', 'Pat')
      .check(10, 170, 'sure', true)
      .radio(120, 170, 'a', { group: 1, on: true })
      .page(1)
      .turn(250, 170, 2, [4014, 4016])
      .add({ x: 0, y: 0, text: 'raw' });
    const canvas: Canvas = {
      width: 300,
      height: 200,
      kind: 7,
      at: [40, 50],
      parts: [
        { x: 10, y: 10, text: 'Words', hue: 0x35 },
        { x: 10, y: 30, cliloc: 1011036, width: 100, height: 20, color: 0x7fff },
        { x: 10, y: 50, cliloc: 1114513, width: 100, height: 20, args: '#1011036', back: true },
        { x: 10, y: 70, words: '<b>bold</b>', width: 100, height: 40, scroll: true },
        { x: 10, y: 110, picture: 0x2635, hue: 5 },
        { x: 10, y: 120, tiled: 2624, width: 50, height: 10 },
        { x: 10, y: 120, alpha: [50, 10] },
        { x: 150, y: 10, panel: [100, 100], art: 9350 },
        { x: 150, y: 120, item: 0x0f52, hue: 0x21, properties: thing },
        { x: 150, y: 150, button: 'go', art: [4005, 4007], tooltip: 1011036 },
        { x: 190, y: 150, button: 'stay', id: 9 },
        { x: 10, y: 150, entry: 'name', width: 100, value: 'Pat' },
        { x: 10, y: 170, check: 'sure', on: true },
        { x: 120, y: 170, radio: 'a', group: 1, on: true },
        { page: 1 },
        { x: 250, y: 170, turn: 2, art: [4014, 4016] },
        { x: 0, y: 0, text: 'raw' },
      ],
    };
    sameAs(t, sheet, canvas);
  });

  test('answers with what the button pressed stands for, and what was typed and ticked; nothing for a close or a button not its own', async () => {
    const t = setup();
    type Press = 'cancel' | { take: number };
    const sheet = new Sheet<Press>({ width: 200, height: 100 })
      .entry(10, 10, 100, 'name')
      .check(10, 40, 'wrapped')
      .button(10, 70, { take: 3 })
      .button(60, 70, 'cancel')
      .add({ x: 110, y: 70, button: 'raw' });
    const waited = sheet.show(t.who);
    t.press(1, [1], [[1, ' Bob ']]);
    const answer = await waited;
    assert.deepEqual(answer?.pressed, { take: 3 });
    assert.equal(answer?.typed('name'), 'Bob', 'trimmed, as the server reads boxes');
    assert.equal(answer?.typed('nothing'), '');
    assert.equal(answer?.on('wrapped'), true);
    assert.deepEqual(answer?.checked, ['wrapped']);
    // The same step: the callback runs before the press returns.
    const got: (Answer<Press> | undefined)[] = [];
    for (const button of [2, 0, 3]) {
      sheet.showThen(t.who, (one) => void got.push(one));
      t.press(button);
    }
    assert.deepEqual(
      got.map((one) => one?.pressed),
      ['cancel', undefined, undefined],
      'cancel, a close, and a button not its own',
    );
  });

  test('showThen gives a way to take it away, told as a close; one with no client is answered with nothing at once', () => {
    const t = setup();
    let told: unknown = 'not yet';
    const take = new Sheet<'ok'>({ width: 100, height: 60, kind: 3 })
      .button(10, 10, 'ok')
      .showThen(t.who, (answer) => (told = answer));
    assert.equal(t.pat.gumps.size, 1);
    take();
    assert.equal(told, undefined);
    assert.equal(t.pat.gumps.size, 0);
    const gone = t.s.person(2, 'Gone', 31, 31);
    gone.client = undefined;
    told = 'not yet';
    const window = live<number, 'ok'>(t.s.scripts.being(gone), {
      state: 0,
      draw: () => new Sheet<'ok'>({ width: 100, height: 60 }).button(10, 10, 'ok'),
      answer: () => undefined,
      closed: () => void (told = 'closed'),
    });
    assert.equal(told, 'closed');
    assert.equal(window.open, false, 'not open on a screen that is not there');
  });

  test('framed has a title on parchment; darkPanel is the see-through dark panel', () => {
    const t = setup();
    sameAs(t, framed({ width: 300, height: 100, title: 'Hello' }), {
      width: 300,
      height: 100,
      parts: [{ x: 20, y: 15, words: '<CENTER>Hello</CENTER>', width: 260, height: 20 }],
    });
    sameAs(t, framed({ width: 300, height: 100, title: 1011036 }), {
      width: 300,
      height: 100,
      parts: [{ x: 20, y: 15, cliloc: 1011036, width: 260, height: 20, color: 0x7fff }],
    });
    sameAs(t, darkPanel(new Sheet({ width: 100, height: 100, frame: 0 }), 5, 6, 70, 80), {
      width: 100,
      height: 100,
      frame: 0,
      parts: [
        { x: 5, y: 6, tiled: 2624, width: 70, height: 80 },
        { x: 5, y: 6, alpha: [70, 80] },
      ],
    });
  });
});

describe('a live window', () => {
  test('is drawn again from the state its answer gives, in place of the one before, until it is left closed', () => {
    const t = setup();
    const closed: number[] = [];
    const closes = t.s.packets(t.pat, 0xbf).length;
    const window = live<number, 'more' | 'done'>(t.who, {
      state: 1,
      draw: (n) =>
        new Sheet<'more' | 'done'>({ width: 200, height: 100, kind: 5 })
          .text(10, 10, `count ${n}`)
          .button(10, 40, 'more')
          .button(60, 40, 'done'),
      answer: ({ pressed }, n) => (pressed === 'more' ? n + 1 : undefined),
      closed: (n) => void closed.push(n),
    });
    assert.deepEqual(t.words(), ['count 1']);
    assert.equal(window.open, true);
    t.press(1);
    t.press(1);
    assert.equal(window.state, 3);
    assert.deepEqual(t.words(), ['count 3']);
    assert.equal(t.sent().length, 3);
    assert.equal(t.pat.gumps.size, 1, 'one of its kind at a time');
    // Drawn again in place: nothing is closed between, and the client is sent the same kind.
    assert.equal(t.s.packets(t.pat, 0xbf).length, closes, 'no window closed by the server');
    assert.deepEqual(closed, [], 'drawing again is not a close');
    t.press(2);
    assert.equal(window.open, false);
    assert.deepEqual(closed, [], 'done is not a close either');
    window.show();
    assert.equal(window.open, true, 'opened again');
    t.press(0);
    assert.deepEqual(closed, [3], 'they closed it');
  });

  test('show() draws it again from outside as what it shows changes; close() takes it away untold', () => {
    const t = setup();
    let gold = 10;
    let closes = 0;
    const window = live<null, 'ok'>(t.who, {
      state: null,
      draw: () =>
        new Sheet<'ok'>({ width: 200, height: 100, kind: 6 })
          .text(10, 10, `gold ${gold}`)
          .button(10, 40, 'ok'),
      answer: () => undefined,
      closed: () => void closes++,
    });
    assert.deepEqual(t.words(), ['gold 10']);
    gold = 25;
    window.show();
    assert.deepEqual(t.words(), ['gold 25']);
    assert.equal(t.pat.gumps.size, 1);
    window.close();
    assert.equal(window.open, false);
    assert.equal(t.pat.gumps.size, 0);
    assert.equal(closes, 0);
  });

  test('a drawing of nothing shows none and takes the one open away; one of another kind takes the old away', () => {
    const t = setup();
    let allowed = true;
    const window = live<number, 'next'>(t.who, {
      state: 1,
      draw: (kind) =>
        allowed
          ? new Sheet<'next'>({ width: 100, height: 60, kind }).button(10, 10, 'next')
          : undefined,
      answer: (_answer, kind) => kind + 1,
    });
    window.show(2);
    assert.equal(t.pat.gumps.size, 1, 'the first kind taken away for the second');
    allowed = false;
    window.show();
    assert.equal(window.open, false);
    assert.equal(t.pat.gumps.size, 0);
  });
});

describe('pages', () => {
  test('a page of a list: its places, filled or not, kept within the pages there are', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const view = paged(list, 3, 2);
    assert.deepEqual(
      [view.page, view.pages, view.first, view.hasPrevious, view.hasNext],
      [2, 3, 6, true, false],
    );
    assert.deepEqual(
      view.slots.map(({ item, index, slot }) => [item, index, slot]),
      [
        ['g', 6, 0],
        [undefined, 7, 1],
        [undefined, 8, 2],
      ],
    );
    assert.deepEqual(
      view.rows.map((one) => one.item),
      ['g'],
    );
    assert.equal(paged(list, 3, 9).page, 2);
    assert.equal(paged(list, 3, -1).page, 0);
    assert.deepEqual([paged([], 5, 0).pages, paged([], 5, 0).rows.length], [1, 0]);
    // A book of 48 places has three pages, however few are filled.
    const book = paged(['one'], 16, 0, { capacity: 48 });
    assert.deepEqual([book.pages, book.hasNext, book.slots.length], [3, true, 16]);
  });

  test('a page grid places them down a column and on, or across a row and down', () => {
    const down = pageGrid({ x: 10, y: 20, dx: 200, dy: 20, down: 8 });
    assert.deepEqual(
      [down(0), down(7), down(8), down(9)],
      [
        [10, 20],
        [10, 160],
        [210, 20],
        [210, 40],
      ],
    );
    const across = pageGrid({ dx: 50, dy: 30, across: 3 });
    assert.deepEqual(
      [across(2), across(3)],
      [
        [100, 0],
        [0, 30],
      ],
    );
    assert.deepEqual(pageGrid({ dy: 10 })(4), [0, 40]);
  });

  test('page buttons stand for the page they turn to, previous first unless next is', async () => {
    const t = setup();
    const view = paged([1, 2, 3, 4, 5, 6, 7], 3, 1);
    const sheet = pageButtons(
      new Sheet<{ page: number }>({ width: 200, height: 100 }),
      view,
      {
        previous: { x: 10, y: 80, art: [4014, 4016], label: { x: 45, y: 80, text: 'Back' } },
        next: { x: 150, y: 80 },
      },
      (page) => ({ page }),
    );
    sameAs(t, sheet, {
      width: 200,
      height: 100,
      parts: [
        { x: 10, y: 80, button: 'previous', art: [4014, 4016] },
        { x: 45, y: 80, text: 'Back' },
        { x: 150, y: 80, button: 'next' },
      ],
    });
    const waited = sheet.show(t.who);
    t.press(2);
    assert.deepEqual((await waited)?.pressed, { page: 2 });
    const first = pageButtons(
      new Sheet<number>({ width: 100, height: 100 }),
      paged([1, 2], 1, 0),
      { previous: { x: 1, y: 1 }, next: { x: 2, y: 2 }, nextFirst: true },
      (page) => page,
    );
    assert.equal(first.parts.length, 1, 'no previous on the first page');
  });

  test('pages the client turns itself: each after its page mark, with turns to the pages beside it', () => {
    const t = setup();
    const sheet = clientPages(
      new Sheet<never>({ width: 200, height: 100 }).text(10, 5, 'every page'),
      ['a', 'b', 'c'],
      2,
      (s, view) => view.rows.forEach(({ item, slot }) => void s.text(10, 20 + slot * 20, item)),
      { previous: { x: 10, y: 80, art: [0x15e3, 0x15e7] }, next: { x: 150, y: 80 } },
    );
    sameAs(t, sheet, {
      width: 200,
      height: 100,
      parts: [
        { x: 10, y: 5, text: 'every page' },
        { page: 1 },
        { x: 10, y: 20, text: 'a' },
        { x: 10, y: 40, text: 'b' },
        { x: 150, y: 80, turn: 2 },
        { page: 2 },
        { x: 10, y: 20, text: 'c' },
        { x: 10, y: 80, turn: 1, art: [0x15e3, 0x15e7] },
      ],
    });
  });
});

describe('a table', () => {
  test('titles at their y, then a row of cells for each, column by column, words as wide as their column', async () => {
    const t = setup();
    type Row = { name: string; price: number };
    const rows: Row[] = [
      { name: 'a dagger', price: 20 },
      { name: 'a sword', price: 55 },
    ];
    const sheet = table(new Sheet<Row>({ width: 300, height: 200 }), {
      titleY: 10,
      y: 40,
      rowHeight: 30,
      columns: [
        { x: 10, width: 120, title: { text: 'Item', hue: 0x35 } },
        { x: 140, width: 80, title: { cliloc: 1062218, height: 18, color: 0x7fff } },
        { x: 230, width: 40 },
      ],
      rows,
      cells: (row) => [
        [
          { item: 0x0f52, dy: 2 },
          { text: row.name, dx: 30 },
        ],
        { cliloc: 1114513, args: String(row.price) },
        row.price > 50 ? { button: row, art: [4005, 4007] } : null,
      ],
    });
    sameAs(t, sheet, {
      width: 300,
      height: 200,
      parts: [
        { x: 10, y: 10, text: 'Item', hue: 0x35 },
        { x: 140, y: 10, cliloc: 1062218, width: 80, height: 18, color: 0x7fff },
        { x: 10, y: 42, item: 0x0f52 },
        { x: 40, y: 40, text: 'a dagger' },
        { x: 140, y: 40, cliloc: 1114513, width: 80, height: 30, args: '20' },
        { x: 10, y: 72, item: 0x0f52 },
        { x: 40, y: 70, text: 'a sword' },
        { x: 140, y: 70, cliloc: 1114513, width: 80, height: 30, args: '55' },
        { x: 230, y: 70, button: 'sword', art: [4005, 4007] },
      ],
    });
    const waited = sheet.show(t.who);
    t.press(1);
    assert.equal((await waited)?.pressed, rows[1]);
  });
});

describe('a confirmation', () => {
  test('plain: parchment, the words, the picture, OKAY and CANCEL; agreed only by OKAY', async () => {
    const t = setup();
    const options = { title: 'Dye it?', text: 'It cannot be undone.', item: { graphic: 0x0f52 } };
    sameAs(t, confirmSheet(options), {
      width: 320,
      height: 235,
      parts: [
        { x: 20, y: 15, words: 'Dye it?', width: 280, height: 20 },
        { x: 90, y: 45, words: 'It cannot be undone.', width: 210, height: 140 },
        { x: 25, y: 55, item: 0x0f52 },
        { x: 20, y: 195, button: 'okay', art: [4023, 4025] },
        { x: 55, y: 197, cliloc: 1011036, width: 100, height: 20 },
        { x: 180, y: 195, button: 'cancel', art: [4017, 4019] },
        { x: 215, y: 197, cliloc: 1011012, width: 100, height: 20 },
      ],
    });
    for (const [button, yes] of [
      [1, true],
      [2, false],
      [0, false],
    ] as const) {
      const waited = confirm(t.who, options);
      t.press(button);
      assert.equal(await waited, yes, `button ${button}`);
    }
  });

  test("accept: High Seas' dark window as the vendor search's map sends it", () => {
    const t = setup();
    const CONFIRM_TEXT = 0x4e73;
    const args = '1000\tKatrin\t30';
    sameAs(
      t,
      confirmSheet({
        look: 'accept',
        kind: 0x3ee,
        text: { cliloc: 1154635, args },
        colors: { text: CONFIRM_TEXT, cancel: CONFIRM_TEXT, accept: CONFIRM_TEXT },
      }),
      // As game/economy/vendor-search.ts wrote it by hand.
      {
        kind: 0x3ee,
        at: [10, 10],
        width: 414,
        height: 214,
        frame: 0,
        parts: [
          { x: 0, y: 0, panel: [414, 214], art: 0x7752 },
          { x: 27, y: 47, cliloc: 1154635, args, width: 380, height: 80, color: CONFIRM_TEXT },
          { x: 7, y: 167, button: 'cancel', art: [0x7747, 0x7747] },
          { x: 47, y: 167, cliloc: 1150300, width: 100, height: 40, color: CONFIRM_TEXT },
          { x: 377, y: 167, button: 'accept', art: [0x7746, 0x7746] },
          {
            x: 267,
            y: 167,
            cliloc: 1114514,
            args: '#1150299',
            width: 100,
            height: 40,
            color: CONFIRM_TEXT,
          },
        ],
      },
    );
    let yes: boolean | undefined;
    confirmThen(t.who, { look: 'accept', text: 'Go?' }, (answer) => (yes = answer));
    t.press(2);
    assert.equal(yes, true, 'ACCEPT, in the same step');
  });

  test("reward: the collections' Confirm Selection, agreed by OK with Yes chosen", () => {
    const t = setup();
    const common: CanvasPart[] = [
      { x: 25, y: 25, cliloc: 1074974, width: 200, height: 20, color: 0x7d00 },
      { x: 25, y: 55, cliloc: 1074975, width: 300, height: 120, color: 0x7fff },
      { x: 25, y: 175, radio: 'yes', on: true, art: [0x25f8, 0x25fb] },
      { x: 25, y: 210, radio: 'no', art: [0x25f8, 0x25fb] },
      { x: 60, y: 180, cliloc: 1074976, width: 280, height: 20, color: 0x7fff },
      { x: 60, y: 215, cliloc: 1074977, width: 280, height: 20, color: 0x7fff },
      { x: 265, y: 220, button: 'confirm', art: [0xf7, 0xf8], id: 2 },
      { x: 150, y: 100, item: 0x1f14, hue: 0x480 },
    ];
    const canvas = (parts: CanvasPart[]): Canvas => ({
      kind: 0x6c22,
      width: 350,
      height: 265,
      frame: 0,
      at: [120, 50],
      closable: false,
      parts: [
        { x: 0, y: 0, tiled: 0xa8e, width: 348, height: 262 },
        { x: 0, y: 0, alpha: [348, 262] },
        ...parts,
      ],
    });
    const options = {
      look: 'reward',
      kind: 0x6c22,
      text: { cliloc: 1074975 },
      item: { graphic: 0x1f14, hue: 0x480 },
    } as const;
    // As game/features/cleanup-britannia/index.ts wrote it by hand, and game/features/collections/index.ts with its border.
    sameAs(t, confirmSheet(options), canvas(common));
    sameAs(
      t,
      confirmSheet({ ...options, bordered: true }),
      canvas([
        { x: 0, y: 15, picture: 0x27a8 },
        { x: 0, y: 30, tiled: 0x27a7, width: 17, height: 200 },
        { x: 0, y: 230, picture: 0x27aa },
        { x: 15, y: 230, picture: 0x280c },
        { x: 30, y: 0, tiled: 0x280a, width: 300, height: 17 },
        { x: 315, y: 0, picture: 0x280e },
        { x: 15, y: 244, picture: 0x280c },
        { x: 30, y: 244, tiled: 0x280a, width: 300, height: 17 },
        { x: 315, y: 244, picture: 0x280e },
        { x: 330, y: 15, picture: 0x27a8 },
        { x: 330, y: 30, tiled: 0x27a7, width: 17, height: 200 },
        { x: 330, y: 230, picture: 0x27aa },
        { x: 333, y: 2, picture: 0x2716 },
        { x: 315, y: 248, picture: 0x2716 },
        { x: 2, y: 248, picture: 0x2716 },
        { x: 2, y: 2, picture: 0x2716 },
        common[0]!,
        { x: 25, y: 40, picture: 0xbbf },
        ...common.slice(1),
      ]),
    );
    const results: boolean[] = [];
    for (const switches of [[1], [2]]) {
      confirmThen(t.who, options, (yes) => void results.push(yes));
      t.press(2, switches);
    }
    assert.deepEqual(results, [true, false], 'OK with Yes, and with No');
    const answer = { pressed: true, text: {}, checked: [], typed: () => '', on: () => false };
    assert.equal(agreed(answer, options), false);
    assert.equal(agreed(answer, { text: 'plain' }), true);
  });
});

describe('choices and the Set Access window', () => {
  const LEVELS = [
    ['owner', 1061277],
    ['co-owner', 1061278],
    ['friend', 1061279],
    ['anyone', 1061626],
  ] as const;

  test("house: as the bulk order book's was written by hand, the level in force lit, answered by the level", async () => {
    const t = setup();
    const level = (name: string, cliloc: number, i: number, now: boolean): CanvasPart[] => [
      { x: 10, y: 70 + i * 20, button: name, art: [now ? 4006 : 4005, 4007] },
      { x: 45, y: 70 + i * 20, cliloc, width: 150, height: 20, color: now ? 0x7f18 : 0x7fff },
    ];
    const sheet = accessWindow({
      look: 'house',
      kind: 0x225b,
      choices: LEVELS,
      now: 'friend',
      owner: 'Pat',
    });
    sameAs(t, sheet, {
      width: 220,
      height: 160,
      kind: 0x225b,
      at: [50, 50],
      parts: [
        { x: 10, y: 10, tiled: 5124, width: 200, height: 20 },
        { x: 10, y: 40, tiled: 5124, width: 200, height: 20 },
        { x: 10, y: 70, tiled: 5124, width: 200, height: 80 },
        { x: 10, y: 10, alpha: [200, 140] },
        { x: 10, y: 10, cliloc: 1061276, width: 200, height: 20, color: 32767 },
        { x: 10, y: 40, cliloc: 1041474, width: 100, height: 20, color: 32767 },
        { x: 110, y: 40, text: 'Pat', hue: 1152 },
        ...LEVELS.flatMap(([name, cliloc], i) => level(name, cliloc, i, name === 'friend')),
      ],
    });
    const waited = sheet.show(t.who);
    t.press(4);
    assert.equal((await waited)?.pressed, 'anyone');
    // Taller where Guild Members is offered, and a choice may be placed where it goes.
    const taller = accessWindow({
      look: 'house',
      choices: [['anyone', 1061626, 150]],
      now: 'anyone',
      extra: 20,
    });
    assert.equal(taller.options.height, 180);
    assert.deepEqual(taller.parts.at(-1), {
      x: 45,
      y: 150,
      cliloc: 1061626,
      width: 150,
      height: 20,
      color: 0x7f18,
    });
  });

  test("simple: as the seed box's was written by hand", () => {
    const t = setup();
    sameAs(t, accessWindow({ look: 'simple', kind: 0x5bb3, choices: LEVELS, now: 'owner' }), {
      width: 220,
      height: 180,
      kind: 0x5bb3,
      at: [50, 50],
      parts: [
        { x: 0, y: 0, panel: [220, 180], art: 5054 },
        { x: 10, y: 10, cliloc: 1061276, width: 200, height: 20, color: 0x7fff },
        ...LEVELS.flatMap(([level, cliloc], i): CanvasPart[] => [
          { x: 10, y: 40 + i * 25, button: level, art: [level === 'owner' ? 4006 : 4005, 4007] },
          {
            x: 45,
            y: 40 + i * 25,
            cliloc,
            width: 150,
            height: 20,
            color: level === 'owner' ? 0x7f18 : 0x7fff,
          },
        ]),
      ],
    });
  });

  test('choices of their own colours and places', () => {
    const sheet = choices(new Sheet<number>({ width: 100, height: 100 }), {
      x: 5,
      y: 10,
      step: 30,
      choices: [
        [1, 1011036],
        [2, 1011012],
      ],
      now: 2,
      labelX: 40,
      labelWidth: 60,
      colors: { lit: 1, plain: 2 },
    });
    const [, , second, label] = sheet.parts;
    assert.ok(second && 'button' in second);
    assert.deepEqual(
      { ...second, button: 'second' },
      {
        x: 5,
        y: 40,
        button: 'second',
        art: [4006, 4007],
      },
    );
    assert.deepEqual(label, { x: 45, y: 40, cliloc: 1011012, width: 60, height: 20, color: 1 });
  });
});

describe('a number picker', () => {
  test('steps within its least and most, drawn again each step, and gives the number when done', async () => {
    const t = setup();
    const waited = pickNumber(t.who, { value: 5, min: 0, max: 12, step: 5, title: 'How many?' });
    // |< < > >| are buttons 1 to 4, OK 5.
    t.press(3);
    assert.deepEqual(t.words().slice(1), ['10', '(0 - 12)', '<<', '<', '>', '>>']);
    t.press(3);
    assert.equal(t.words()[1], '12');
    t.press(5);
    assert.equal(await waited, 12, 'five and five more, kept to the most');
    const less = pickNumber(t.who, { value: 5, min: 2, max: 12 });
    t.press(2);
    t.press(1);
    t.press(5);
    assert.equal(await less, 2);
    const most = pickNumber(t.who, { value: 5, min: () => 0, max: () => 40 });
    t.press(4);
    t.press(5);
    assert.equal(await most, 40);
    const closed = pickNumber(t.who, { value: 5, min: 0, max: 9 });
    t.press(0);
    assert.equal(await closed, undefined);
  });

  test('a number typed is taken with any button', async () => {
    const t = setup();
    const waited = pickNumber(t.who, { value: 1, min: 0, max: 100, entry: 'amount' });
    t.press(3, [], [[1, '41']]);
    assert.ok(t.layout().includes('textentry'));
    t.press(5, [], [[1, 'nonsense']]);
    assert.equal(await waited, 42, 'typed 41, a step more; nonsense typed is the number shown');
  });

  test('a look of its own, drawn by the script; nothing drawn shows none', () => {
    const t = setup();
    const told: (number | undefined)[] = [];
    pickNumberThen(
      t.who,
      {
        value: 100,
        min: 0,
        max: 500,
        step: 100,
        draw: (value) =>
          new Sheet<Step>({ width: 280, height: 320, frame: 0 })
            .text(87, 274, String(value), 53)
            .with((s) => stepper(s, 105, 230, { gap: 21 }))
            .button(217, 272, 'done', [4023, 4024]),
      },
      (value) => void told.push(value),
    );
    assert.equal(t.layout().split('{ button').length - 1, 5);
    t.press(3);
    assert.equal(t.words()[0], '200');
    t.press(5);
    assert.deepEqual([...told], [200]);
    pickNumberThen(t.who, { value: 1, min: 0, max: 5, draw: () => undefined }, (value) =>
      told.push(value),
    );
    assert.equal(t.pat.gumps.size, 0, 'none shown');
    assert.deepEqual(told, [200, undefined]);
  });
});

describe('tabs', () => {
  test('each tab over a page of its own, the open one lit and the others turning to theirs', () => {
    const t = setup();
    const sheet = tabbed(new Sheet<'save'>({ width: 300, height: 200 }).button(250, 170, 'save'), {
      x: 10,
      y: 10,
      tabs: [
        { title: 'Skills', draw: (s) => void s.text(10, 40, 'the skills') },
        { title: 'Stats', draw: (s) => void s.text(10, 40, 'the stats') },
      ],
    });
    sameAs(t, sheet, {
      width: 300,
      height: 200,
      parts: [
        { x: 250, y: 170, button: 'save' },
        { page: 1 },
        { x: 10, y: 10, picture: 4006 },
        { x: 45, y: 11, text: 'Skills', hue: 0x35 },
        { x: 110, y: 10, turn: 2, art: [4005, 4007] },
        { x: 145, y: 11, text: 'Stats', hue: 0 },
        { x: 10, y: 40, text: 'the skills' },
        { page: 2 },
        { x: 10, y: 10, turn: 1, art: [4005, 4007] },
        { x: 45, y: 11, text: 'Skills', hue: 0 },
        { x: 110, y: 10, picture: 4006 },
        { x: 145, y: 11, text: 'Stats', hue: 0x35 },
        { x: 10, y: 40, text: 'the stats' },
      ],
    });
  });
});
