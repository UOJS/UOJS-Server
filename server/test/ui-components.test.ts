import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { CanvasPart } from '../src/scripting/index.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  LABEL_WIDTH,
  SKILL_GROUPS,
  ask,
  askSheet,
  button,
  checkWindow,
  confirm,
  confirmDialog,
  dataTable,
  error,
  errorSheet,
  hueName,
  hueSheet,
  item,
  labelledButton,
  link,
  live,
  menu,
  notice,
  noticeSheet,
  pickFrom,
  pickHue,
  pickNumber,
  pickSkill,
  shownNodes,
  skillGroups,
  skillSheet,
  tabs,
  text,
  tree,
  window,
  type Laid,
  type TreeNode,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The window components added on the layout engine (scripts/game/_ui:
 * widgets.ts, dialogs.ts, live.ts's `every` and `link`), each in its
 * theme, measured in the tests' made-up font and art (test-metrics.ts:
 * letters 6 wide, capitals 7, 12 tall; buttons 28 by 20).
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

type Placed = Extract<CanvasPart, { x: number }>;
const placed = (laid: { parts: readonly CanvasPart[] }): Placed[] =>
  laid.parts.filter((part): part is Placed => 'x' in part);
const buttonsOf = (laid: Laid<unknown>) =>
  placed(laid).filter((part): part is Extract<Placed, { button: string }> => 'button' in part);
const textsOf = (laid: Laid<unknown>): string[] =>
  placed(laid).flatMap((part) =>
    'text' in part ? [part.text] : 'words' in part ? [part.words] : [],
  );
const pressedBy = <T>(laid: Laid<T>, index: number): T | undefined =>
  laid.read({ button: `\u0001${index}`, text: {}, checked: [] })?.pressed;

function setup() {
  const s = scene();
  const pat = s.person(1, 'Pat', 30, 30);
  const who = s.scripts.being(pat);
  const open = (): [number, { typeId: number }] =>
    [...pat.gumps.entries()].at(-1) ?? assert.fail('no window is open');
  const press = (button: number, switches: number[] = [], text: [number, string][] = []): void => {
    const [serial, { typeId }] = open();
    answerGump(pat, serial, typeId, { button, switches, text: new Map(text) });
  };
  const last = () => readGump(s.packets(pat, 0xb0).at(-1) ?? assert.fail('no window was sent'));
  const sentCount = (): number => s.packets(pat, 0xb0).length;
  return { s, pat, who, open, press, last, sentCount };
}

/** Lets what was put off run: the answer a promise waits for. */
const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

describe('a menu', () => {
  test('choices down a column, the one in force lit, each standing for its value', () => {
    const w = window<string>(
      { frame: 0, pad: 0 },
      menu({
        items: [
          { value: 'a', label: 'Alpha' },
          { value: 'b', label: 'Beta' },
          { value: 'c', label: { cliloc: 1011036 } },
        ],
        now: 'b',
      }),
    );
    assert.deepEqual(
      buttonsOf(w).map((part) => [part.y, part.art]),
      [
        [0, [4005, 4007]],
        [24, [4006, 4007]],
        [48, [4005, 4007]],
      ],
    );
    assert.deepEqual(
      [0, 1, 2].map((i) => pressedBy(w, i)),
      ['a', 'b', 'c'],
    );
    // The lit one's words are in the lit tone; the client's words as wide as said.
    const lit = placed(w).find((part) => 'text' in part && part.text === 'Beta');
    assert.equal((lit as { hue?: number }).hue, 0x35);
    const cliloc = placed(w).find((part) => 'cliloc' in part) as { width: number };
    assert.equal(cliloc.width, 160 - 28 - 5);
  });

  test('with wrap, words too long for the room wrap beside their button, within the window', () => {
    const long = 'Take the long road through the marshes, past the old mill, and on to the coast';
    const w = window<string>(
      { frame: 0, pad: 0, width: 200 },
      menu({
        wrap: true,
        items: [
          { value: 'long', label: long },
          { value: 'short', label: 'Stay' },
        ],
      }),
    );
    const [words, stay] = placed(w).filter(
      (part): part is Extract<Placed, { words: string }> => 'words' in part,
    );
    assert.ok(words && stay, 'each wrapped, as markup');
    assert.ok(words.x + words.width <= 200, 'within the window');
    assert.ok(words.height > 18, 'the long one over more than a line');
    assert.equal(stay.height, 18, 'the short one on one');
    assert.deepEqual(
      checkWindow({ canvas: w.canvas(), boxes: w.boxes, theme: w.theme }).filter(
        (one) => one.severity === 'error',
      ),
      [],
    );
    assert.deepEqual(
      [0, 1].map((i) => pressedBy(w, i)),
      ['long', 'short'],
    );
  });
});

describe('tabs', () => {
  test('each over a page of its own: the open one shown lit, the others turning to theirs; what is outside on every page', () => {
    const w = window<'done'>(
      { frame: 0, pad: 0, width: 300 },
      tabs({
        tabs: [
          { title: 'One', body: text('first') },
          { title: 'Two', body: text('second') },
        ],
      }),
      button('done'),
    );
    assert.equal(w.pages, 2);
    const marks = w.parts.flatMap((part, i) => ('page' in part && !('x' in part) ? [i] : []));
    assert.equal(marks.length, 2);
    // The button outside the tabs comes first, before the first page.
    assert.ok('button' in (w.parts[0] as object));
    const first = w.parts.slice((marks[0] as number) + 1, marks[1]);
    const second = w.parts.slice((marks[1] as number) + 1);
    // The open tab's picture and words (28, 5 and 19), the theme's large room (12), then the other.
    assert.deepEqual(first.slice(0, 4), [
      { x: 0, y: 0, picture: 4006 },
      { x: 33, y: 4, text: 'One', hue: 0x35 },
      { x: 64, y: 0, turn: 2, art: [4005, 4007] },
      { x: 97, y: 4, text: 'Two' },
    ]);
    assert.deepEqual(first.at(-1), { x: 0, y: 28, text: 'first' });
    assert.deepEqual(second.slice(0, 2), [
      { x: 0, y: 0, turn: 1, art: [4005, 4007] },
      { x: 33, y: 4, text: 'One' },
    ]);
    assert.deepEqual(second.at(-1), { x: 0, y: 28, text: 'second' });
  });

  test('one box of pages the client turns to a window', () => {
    assert.throws(
      () =>
        window(
          {},
          tabs({ tabs: [{ title: 'a', body: text('a') }] }),
          tabs({ tabs: [{ title: 'b', body: text('b') }] }),
        ),
      /one box whose pages the client turns/,
    );
  });
});

describe('a tree', () => {
  const NODES: readonly TreeNode<string>[] = [
    {
      key: 'a',
      label: 'Alpha',
      children: [
        { key: 'a1', label: 'One' },
        { key: 'a2', label: 'Two', children: [{ key: 'a2x', label: 'Deep' }] },
      ],
    },
    { key: 'b', label: 'Beta' },
  ];
  type Press = { toggle: string } | { pick: string };

  test("the nodes shown: a branch's children only where it is open", () => {
    const open = new Set(['a']);
    assert.deepEqual(
      shownNodes(NODES, (key) => open.has(key)).map(({ node, depth }) => [node.key, depth]),
      [
        ['a', 0],
        ['a1', 1],
        ['a2', 1],
        ['b', 0],
      ],
    );
  });

  test('each a row in by its depth, a branch with its button to open or close it, the chosen one lit', () => {
    const open = new Set(['a', 'a2']);
    const w = window<Press>(
      { frame: 0, pad: 0, width: 300 },
      tree<string, Press>({
        nodes: NODES,
        open: (key) => open.has(key),
        toggle: (key) => ({ toggle: key }),
        pick: (key) => ({ pick: key }),
        selected: 'a2x',
      }),
    );
    const buttons = buttonsOf(w);
    // Alpha: collapse and pick; One: pick, in 16, past where a toggle would be; Two: collapse, pick; Deep: lit pick; Beta: pick.
    // The small arrows have no size in the tests' art, so a pick is the gap (4) past its toggle.
    assert.deepEqual(
      buttons.map((part) => [part.x, part.art]),
      [
        [0, [0x15e2, 0x15e6]],
        [4, [4005, 4007]],
        [16 + 4, [4005, 4007]],
        [16, [0x15e2, 0x15e6]],
        [16 + 4, [4005, 4007]],
        [32 + 4, [4006, 4007]],
        [4, [4005, 4007]],
      ],
    );
    assert.deepEqual(
      buttons.map((_b, i) => pressedBy(w, i)),
      [
        { toggle: 'a' },
        { pick: 'a' },
        { pick: 'a1' },
        { toggle: 'a2' },
        { pick: 'a2' },
        { pick: 'a2x' },
        { pick: 'b' },
      ],
    );
    const closed = window<Press>(
      { frame: 0, pad: 0, width: 300 },
      tree<string, Press>({ nodes: NODES, open: () => false, toggle: (key) => ({ toggle: key }) }),
    );
    // Closed, with nothing to pick: words to read, and the branch's button to open it.
    assert.deepEqual(
      buttonsOf(closed).map((part) => part.art),
      [[0x15e1, 0x15e5]],
    );
    assert.deepEqual(textsOf(closed), ['Alpha', 'Beta']);
  });
});

describe('a table', () => {
  type Row = { name: string; price: number };
  const ROWS: Row[] = [
    { name: 'a dagger', price: 5 },
    { name: 'a lantern', price: 120 },
    { name: 'ruby', price: 7 },
  ];

  test("its columns' titles across the top, a line, its rows; a column that fits as wide as its widest cell in any row", () => {
    const w = window<number>(
      { frame: 0, pad: 0, width: 300 },
      dataTable<Row, number>({
        columns: [
          { title: 'Good' },
          { title: 'Price', width: 'fit', align: 'end' },
          { width: 'fit' },
        ],
        rows: ROWS,
        stripes: true,
        selected: (one) => one.price === 7,
        cells: (one, i) => [text(one.name), text(String(one.price)), button(i)],
        gapAcross: 10,
      }),
    );
    const texts = placed(w).filter(
      (part): part is Extract<Placed, { text: string }> => 'text' in part,
    );
    // "Price" is 28 wide, the widest of its column: each price ends where it does.
    const price = texts.find((part) => part.text === 'Price') as Placed;
    const ends = texts
      .filter((part) => ['5', '120', '7', 'Price'].includes(part.text))
      .map((part) => part.x + (part.text === 'Price' ? 28 : part.text.length * 6));
    assert.deepEqual(new Set(ends).size, 1, 'the prices end where their title does');
    // 300, less 4 of padding each side, two gaps of 10, Price (28) and a button (28): Good has the rest.
    assert.equal(price.x, 4 + (300 - 8 - 20 - 28 - 28) + 10);
    const words = placed(w).filter(
      (part): part is Extract<Placed, { words: string }> => 'words' in part,
    );
    assert.deepEqual(
      words.map((part) => [part.words, part.width]),
      [
        ['<BODY BGCOLOR=#4a4a4a> </BODY>', 300], // the line under the titles
        ['<BODY BGCOLOR=#d6d6d6> </BODY>', 300], // the second row's stripe
        ['<BODY BGCOLOR=#ffe7a5> </BODY>', 300], // the third, lit
      ],
    );
    assert.deepEqual(
      buttonsOf(w).map((_b, i) => pressedBy(w, i)),
      [0, 1, 2],
    );
  });

  test('each cell centred up and down in its row: words beside a taller picture, and in a row of a set height', () => {
    const at = (rowHeight?: number) => {
      const w = window<never>(
        { frame: 0, pad: 0, width: 300 },
        dataTable<Row, never>({
          columns: [{ width: 'fit' }, { title: 'Good' }],
          rows: ROWS.slice(0, 1),
          ...(rowHeight !== undefined ? { rowHeight } : {}),
          cells: (one) => [item(0x0e2e, { box: [44, 44] }), text(one.name)],
        }),
      );
      const words = placed(w).find((part) => 'text' in part && part.text === 'a dagger');
      const picture = placed(w).find((part) => 'item' in part);
      return { words: words?.y ?? NaN, picture: picture?.y ?? NaN };
    };
    // The titles (12), a gap (4), the line (1), a gap (4): the row starts at 21, the picture's top.
    const free = at();
    const line = 2 * (21 + 22 - free.words); // the words' height, from where they are centred
    assert.equal(free.picture, 21);
    assert.ok(line > 0 && line < 20, 'centred beside the picture, 44 tall');
    const set = at(60);
    assert.equal(set.words - free.words, (60 - 44) / 2, 'centred in a row of 60');
  });

  test('over pages, as many rows as fit, the pager at its foot', () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ name: `good ${i}`, price: i }));
    const draw = (page: number) =>
      window<{ page: number } | number>(
        { frame: 0, pad: 0, width: 200, height: 140 },
        dataTable<Row, { page: number } | number>({
          columns: [{ title: 'Good' }],
          rows: many,
          page,
          rowHeight: 20,
          gap: 0,
          pager: { turn: (to) => ({ page: to }) },
          cells: (one) => [text(one.name)],
        }),
      );
    const first = draw(0);
    const shown = (w: Laid<unknown>) => textsOf(w).filter((t) => t.startsWith('good'));
    // 140: the titles (12), a gap (4), the line (1), a gap (4); 119 left, less the pager (20): four rows of 20.
    assert.deepEqual(shown(first), ['good 0', 'good 1', 'good 2', 'good 3']);
    assert.deepEqual(shown(draw(2)), ['good 8', 'good 9', 'good 10', 'good 11']);
    assert.deepEqual(pressedBy(first, 0), { page: 1 });
  });
});

describe('dialogs', () => {
  test("a dialog's button with its words: the client's given 80 (or as said), the script's measured", () => {
    const w = window<'yes' | 'no' | 'maybe'>(
      { frame: 0, pad: 0 },
      labelledButton('yes', 'okay', { cliloc: 1011036 }), // OKAY
      labelledButton('no', 'cancel', { cliloc: 1011012 }, 120), // CANCEL
      labelledButton('maybe', 'pick', 'Perhaps'),
    );
    const clilocs = placed(w).filter(
      (part): part is Extract<Placed, { cliloc: number }> => 'cliloc' in part,
    );
    assert.deepEqual(
      clilocs.map((part) => [part.cliloc, part.width]),
      [
        [1011036, LABEL_WIDTH],
        [1011012, 120],
      ],
    );
    assert.ok(placed(w).some((part) => 'text' in part && part.text === 'Perhaps'));
    assert.deepEqual(
      [0, 1, 2].map((i) => pressedBy(w, i)),
      ['yes', 'no', 'maybe'],
    );
  });

  test('a confirmation in a theme as wide as said, its yes above its no where they are stacked', () => {
    const asked = confirmDialog({
      text: 'Will you cross Lake Mortis with them?',
      yes: "Yes, let's go!",
      no: 'No thanks, I would rather stay here.',
      width: 360,
      stack: true,
    });
    assert.equal(asked.options.width, 360);
    const [yes, no] = buttonsOf(asked);
    assert.ok(yes && no);
    assert.equal(yes.x, no.x, 'one above the other');
    assert.ok(no.y > yes.y);
    assert.deepEqual([pressedBy(asked, 0), pressedBy(asked, 1)], [true, false]);
    const across = buttonsOf(confirmDialog({ text: 'Cross?' }));
    assert.equal(across[0]?.y, across[1]?.y, 'side by side, unless stacked');
  });

  test('a notice: its words wrapped, an OKAY in the theme; waited for until read', async () => {
    const t = setup();
    const sheet = noticeSheet({ title: 'Heard', text: 'The bridge is out.', theme: 'stone' });
    assert.equal(sheet.options.frame, 9200);
    assert.deepEqual(
      buttonsOf(sheet).map((part) => part.art),
      [[4023, 4025]],
    );
    let read = false;
    const waiting = notice(t.who, { text: 'The bridge is out.' }).then(() => (read = true));
    await settle();
    assert.equal(read, false);
    t.press(1);
    await waiting;
    assert.equal(read, true);
  });

  test("an error: its title a line in the theme's bad tone (the client borders it, so it reads on any frame); its words in the body's", async () => {
    const titled = errorSheet({ title: 'Lost', text: 'Gone.' });
    assert.deepEqual(
      placed(titled).find((part) => 'text' in part && part.text === 'Lost'),
      { x: 18, y: 18, text: 'Lost', hue: 0x44b },
    );
    assert.ok(textsOf(titled).includes('Gone.'));
    const bare = errorSheet({ text: 'Gone.' });
    assert.ok(textsOf(bare).includes('Gone.'));
    const t = setup();
    const waiting = error(t.who, { text: 'Gone.' });
    t.press(0);
    await waiting;
  });

  test('ask: what was typed with OKAY, cut to its limit; nothing with CANCEL or closed', async () => {
    const t = setup();
    const sheet = askSheet({ text: 'Name it', value: 'Book', limit: 4 });
    assert.deepEqual(
      placed(sheet).filter((part) => 'entry' in part),
      // Below the words (18 in, 18 tall, the gap 8), on its frame, 2 in and 1 down.
      [{ x: 20, y: 45, entry: 'answer', width: 260, value: 'Book', limit: 4 }],
    );
    const typed = ask(t.who, { text: 'Name it', limit: 4 });
    assert.match(t.last().layout, /textentrylimited/);
    t.press(1, [], [[1, 'Runebook']]);
    assert.equal(await typed, 'Rune');
    const cancelled = ask(t.who, { text: 'Name it' });
    t.press(2, [], [[1, 'Runebook']]);
    assert.equal(await cancelled, undefined);
    const closed = ask(t.who, { text: 'Name it' });
    t.press(0);
    assert.equal(await closed, undefined);
  });

  test('a confirmation in a theme: sized to its words, OKAY and CANCEL in its looks', async () => {
    const t = setup();
    const asked = confirm(t.who, { text: 'Sure?', theme: 'highSeas', item: { graphic: 0x0eed } });
    const { layout } = t.last();
    assert.match(layout, /resizepic 0 0 30546 320/);
    assert.match(layout, /button \d+ \d+ 30534 30534 1 0 1 .*button \d+ \d+ 30535 30535 1 0 2/);
    t.press(1);
    assert.equal(await asked, true);
    const refused = confirm(t.who, { text: 'Sure?', theme: 'dark' });
    t.press(2);
    assert.equal(await refused, false);
  });

  test('a number in a theme: the steps within its least and most, the number typed taken, done with OKAY', async () => {
    const t = setup();
    const picked = pickNumber(t.who, {
      value: 5,
      min: 0,
      max: 10,
      step: 2,
      entry: 'n',
      theme: 'parchment',
    });
    assert.match(t.last().layout, /resizepic 0 0 9300 260/);
    t.press(3); // more
    assert.ok(t.last().lines.some((line) => line.includes('>7<')));
    t.press(4); // most
    assert.ok(t.last().lines.some((line) => line.includes('>10<')));
    t.press(5, [], [[1, '3']]); // done, with 3 typed
    assert.equal(await picked, 3);
  });

  test('one of a list: its pages turned, the one picked given', async () => {
    const t = setup();
    const items = Array.from({ length: 30 }, (_, i) => `thing ${i}`);
    const picked = pickFrom(t.who, { items, label: (one) => one, height: 200 });
    const first = t.last().lines;
    assert.ok(first.includes('thing 0') && !first.includes('thing 20'));
    // The next page: the pager's button is the last.
    const ids = [...t.last().layout.matchAll(/button \d+ \d+ \d+ \d+ 1 0 (\d+)/g)].map((m) =>
      Number(m[1]),
    );
    t.press(ids.at(-1) as number);
    const second = t.last().lines;
    assert.ok(!second.includes('thing 0'));
    const shownFirst = Number(
      (second.find((line) => line.startsWith('thing ')) as string).slice(6),
    );
    t.press(1);
    assert.equal(await picked, `thing ${shownFirst}`);
    const none = pickFrom(t.who, { items, label: (one) => one });
    t.press(0);
    assert.equal(await none, undefined);
  });

  test("a hue: each on the theme's swatch with its number, the one in force lit; the one pressed given", async () => {
    const sheet = hueSheet({ hues: [0x481, 0x35, 0x21], now: 0x35, columns: 3 }, 0);
    assert.deepEqual(
      placed(sheet)
        .filter((part): part is Extract<Placed, { item: number }> => 'item' in part)
        .map((part) => [part.item, part.hue]),
      [
        [0x0fab, 0x481],
        [0x0fab, 0x35],
        [0x0fab, 0x21],
      ],
    );
    assert.deepEqual(
      buttonsOf(sheet).map((part) => part.art),
      [
        [5220, 5220],
        [4006, 4007],
        [5220, 5220],
      ],
    );
    assert.ok(textsOf(sheet).some((line) => line.includes(hueName(0x35))));
    assert.equal(hueName(0x481), '0x0481');
    const t = setup();
    const picked = pickHue(t.who, { hues: [0x481, 0x35, 0x21] });
    t.press(2);
    assert.equal(await picked, 0x35);
  });

  test("a skill: a tab for each of the client's groups with any offered, the rest under Other; the one pressed given", async () => {
    assert.deepEqual(skillGroups({ skills: ['Magery', 'Tactics', 'Juggling'] }), [
      { title: 'Combat', skills: ['Tactics'] },
      { title: 'Magical', skills: ['Magery'] },
      { title: 'Other', skills: ['Juggling'] },
    ]);
    const all = skillGroups({});
    assert.deepEqual(
      all.map((group) => group.title),
      SKILL_GROUPS.map((group) => group.title),
      "every one of the client's skills is in one of its groups",
    );
    const sheet = skillSheet({ skills: ['Magery', 'Tactics'], now: 'Tactics' });
    assert.equal(sheet.pages, 2);
    const t = setup();
    const picked = pickSkill(t.who, { skills: ['Magery', 'Tactics'] });
    // Combat's page first, then Magical's: Tactics is the first button.
    t.press(1);
    assert.equal(await picked, 'Tactics');
  });
});

describe('a live window', () => {
  test('drawn again every so many seconds while it is open, on the game clock, and no more once closed', () => {
    const t = setup();
    let drawn = 0;
    const w = live<number, 'more'>(t.who, {
      state: 0,
      every: 2,
      draw: () => {
        drawn++;
        return window({ kind: 3 }, text(`drawn ${drawn}`), button('more'));
      },
      answer: (_a, n) => n + 1,
    });
    assert.equal(drawn, 1);
    t.s.clock.advance(1900);
    assert.equal(drawn, 1);
    t.s.clock.advance(200);
    assert.equal(drawn, 2);
    t.s.clock.advance(2000);
    assert.equal(drawn, 3);
    t.press(1); // drawn again by its answer: the clock starts again from there
    assert.equal(drawn, 4);
    t.s.clock.advance(1000);
    assert.equal(drawn, 4);
    t.s.clock.advance(1000);
    assert.equal(drawn, 5);
    w.close();
    t.s.clock.advance(10_000);
    assert.equal(drawn, 5);
    assert.equal(w.open, false);
  });

  test('windows linked close together, however one is closed', () => {
    const t = setup();
    const make = (kind: number) =>
      live<number, 'go'>(t.who, {
        state: 0,
        draw: () => window({ kind }, button('go')),
        answer: () => undefined,
      });
    const a = make(1);
    const b = make(2);
    const c = make(3);
    link(a, b, c);
    let told = 0;
    b.whenClosed(() => told++);
    assert.deepEqual([a.open, b.open, c.open], [true, true, true]);
    // The player closes the last shown (c): the others go with it.
    t.press(0);
    assert.deepEqual([a.open, b.open, c.open], [false, false, false]);
    assert.equal(told, 1);
    const d = make(4);
    const e = make(5);
    link(d, e);
    d.close();
    assert.equal(e.open, false);
    let late = false;
    d.whenClosed(() => (late = true));
    assert.equal(late, true, 'one already closed is told at once');
  });
});
