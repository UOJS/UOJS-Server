import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { system, untilScriptsRead, type CanvasPart } from '../src/scripting/index.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  PICK_MOST_HEIGHT,
  SOUTH_EAST,
  Sheet,
  button,
  byHand,
  checkWindow,
  classicOffer,
  dataTable,
  facingDialog,
  freeKind,
  isSlotPress,
  kindClashes,
  layOut,
  layer,
  live,
  liveGroup,
  pickFacing,
  pickFromSheet,
  pickPicture,
  pictureButton,
  pictureSheet,
  place,
  previewSets,
  renderPreview,
  row,
  sample,
  spacer,
  tableRows,
  tableTurn,
  text,
  titledConfirm,
  window,
  windowKind,
  windowKinds,
  windowSlot,
  type Laid,
  type SlotPress,
  type TablePress,
  type TableView,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The window library's plumbing added for the move of the game's windows
 * onto it: windows that close themselves (`closeAfter`), live windows for
 * many players (`liveGroup`), the kind registry, slots one script fills in
 * another's window, a thing's tooltip by serial, a table's sortable titles
 * and filter, the facing picker and the picture grid. Measured in the
 * tests' made-up font and art (test-metrics.ts).
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

function setup() {
  const s = scene();
  const pat = s.person(1, 'Pat', 30, 30);
  const who = s.scripts.being(pat);
  const open = (): [number, { typeId: number }] | undefined => [...pat.gumps.entries()].at(-1);
  const press = (button: number, text: [number, string][] = []): void => {
    const [serial, { typeId }] = open() ?? assert.fail('no window is open');
    answerGump(pat, serial, typeId, { button, switches: [], text: new Map(text) });
  };
  const last = () => readGump(s.packets(pat, 0xb0).at(-1) ?? assert.fail('no window was sent'));
  return { s, pat, who, open, press, last };
}

type Placed = Extract<CanvasPart, { x: number }>;
const placed = (laid: { parts: readonly CanvasPart[] }): Placed[] =>
  laid.parts.filter((part): part is Placed => 'x' in part);
/** The number the client is told a button by, from what it stands for: the first is 1. */
const numberOf = (laid: Sheet<unknown>, stands: (value: unknown) => boolean): number =>
  [...laid.buttonValues().values()].findIndex(stands) + 1;

describe('a window drawn again', () => {
  test('the client is told to close the one it had of that kind first, so that none is left behind on the screen', () => {
    const t = setup();
    let count = 0;
    const kind = 0x7a92;
    live<number, 'more'>(t.who, {
      state: 0,
      every: 1,
      draw: () => window<'more'>({ kind }, text(`Count ${count++}`), button('more')),
      answer: (_answer, state) => state + 1,
    });
    const closes = (): Buffer[] =>
      t.s.packets(t.pat, 0xbf).filter((p) => p.readUInt16BE(3) === 0x04);
    assert.equal(closes().length, 0, 'nothing to close the first time');
    t.s.clock.advance(1_050);
    t.s.clock.advance(1_050);
    assert.equal(closes().length, 2, 'one close for each drawing again');
    for (const close of closes()) assert.equal(close.readUInt32BE(5), 0x5000 + kind);
    assert.equal(t.pat.gumps.size, 1, 'one open on the server');
    // A press draws it again too, and the one pressed is not closed twice: the client closed it itself.
    t.press(1);
    assert.equal(closes().length, 2);
    assert.equal(t.pat.gumps.size, 1);
  });
});

describe('a window that closes itself', () => {
  test('a sheet with closeAfter is taken away when the time is up, told as a close; one answered first is not', () => {
    const t = setup();
    const told: (string | undefined)[] = [];
    const sheet = () =>
      new Sheet<string>({ width: 200, height: 100, kind: 0x7a90, closeAfter: 10 }).button(
        20,
        20,
        'go',
      );
    sheet().showThen(t.who, (answer) => told.push(answer?.pressed));
    t.s.clock.advance(9_900);
    assert.equal(t.pat.gumps.size, 1, 'still open');
    t.s.clock.advance(200);
    assert.equal(t.pat.gumps.size, 0, 'taken away');
    assert.deepEqual([...told], [undefined]);
    // Answered before the time: nothing more, and a window shown after is left open.
    sheet().showThen(t.who, (answer) => told.push(answer?.pressed));
    t.press(1);
    const again = new Sheet<string>({ width: 200, height: 100, kind: 0x7a90 }).button(20, 20, 'x');
    again.showThen(t.who, () => undefined);
    t.s.clock.advance(20_000);
    assert.deepEqual(told, [undefined, 'go']);
    assert.equal(t.pat.gumps.size, 1);
  });

  test('a laid-out window takes closeAfter too, and the canvas sent says nothing of it', () => {
    const laid = window<'ok'>({ closeAfter: 30, kind: 0x7a91 }, button('ok'));
    assert.equal(laid.options.closeAfter, 30);
    assert.equal('closeAfter' in laid.canvas(), false);
  });

  test('a live window lapses closeAfter seconds after it is first shown, however often it is drawn again; closed is told', () => {
    const t = setup();
    let closed = 0;
    const w = live<number, 'more'>(t.who, {
      state: 0,
      closeAfter: 5,
      draw: (n) => window({ kind: 0x7a92 }, text(`count ${n}`), button('more')),
      answer: (_a, n) => n + 1,
      closed: () => closed++,
    });
    t.s.clock.advance(3_000);
    t.press(1);
    assert.equal(w.state, 1);
    t.s.clock.advance(2_100);
    assert.equal(w.open, false);
    assert.equal(closed, 1);
    assert.equal(t.pat.gumps.size, 0);
  });
});

describe('a live window for many players', () => {
  test('shown to each from a state of their own, drawn again for all by refresh, each answered as live answers one', () => {
    const s = scene();
    const people = [s.person(1, 'Pat', 30, 30), s.person(2, 'Lee', 31, 30)];
    const [pat, lee] = people.map((one) => s.scripts.being(one)) as [
      ReturnType<typeof s.scripts.being>,
      ReturnType<typeof s.scripts.being>,
    ];
    let score = 3;
    const drawn: string[] = [];
    const answered: string[] = [];
    const group = liveGroup<{ seen: number }, 'leave'>({
      draw: (state, who) => {
        drawn.push(`${who.name} ${score} ${state.seen}`);
        return window({ kind: 0x7a93 }, text(`Score ${score}`), button('leave'));
      },
      answer: (_answer, _state, who) => void answered.push(who.name),
    });
    group.show(pat, { seen: 0 });
    group.show(lee, { seen: 0 });
    assert.deepEqual(
      group.viewers.map((one) => one.name),
      ['Pat', 'Lee'],
    );
    score = 4;
    group.refresh((state) => ({ seen: state.seen + 1 }));
    assert.deepEqual(drawn, ['Pat 3 0', 'Lee 3 0', 'Pat 4 1', 'Lee 4 1']);
    // Lee leaves: theirs is closed, and they are forgotten.
    const [serial, shown] = [...(people[1]?.gumps.entries() ?? [])].at(-1)!;
    answerGump(people[1]!, serial, shown.typeId, { button: 1, switches: [], text: new Map() });
    assert.deepEqual(answered, ['Lee']);
    assert.deepEqual(
      group.viewers.map((one) => one.name),
      ['Pat'],
    );
    assert.equal(group.windowOf(lee), undefined);
    // Shown again to one with it open: drawn again in place.
    assert.equal(group.show(pat, { seen: 9 }), group.windowOf(pat));
    assert.equal(group.windowOf(pat)?.state.seen, 9);
    group.close();
    assert.deepEqual(group.viewers, []);
    assert.equal(people[0]?.gumps.size, 0);
  });
});

describe('the kinds of window', () => {
  test('a kind claimed by two scripts is a clash; claimed again by the same one, it is not', () => {
    const base = freeKind(0xa000);
    windowKind(base, 'file:///shard/a.ts', 'the lock');
    windowKind(base, 'file:///shard/a.ts?again', 'the lock');
    assert.deepEqual(
      kindClashes().filter((one) => one.kind === base),
      [],
    );
    windowKind(base, 'file:///shard/b.ts', 'the board');
    assert.deepEqual(
      kindClashes().filter((one) => one.kind === base),
      [{ kind: base, owners: ['file:///shard/a.ts', 'file:///shard/b.ts'] }],
    );
    assert.equal(freeKind(base), base + 1);
    assert.ok(windowKinds().some((one) => one.kind === base && one.name === 'the board'));
    assert.throws(() => windowKind(0, 'x'), /whole number from 1 to 65535/);
    assert.throws(() => windowKind(70_000, 'x'), /whole number/);
  });

  test('the game declares no kinds that clash', () => {
    assert.deepEqual(
      kindClashes().filter((one) => !one.owners.some((o) => o.startsWith('file:///shard/'))),
      [],
    );
  });

  /**
   * The kinds the game's scripts give their windows by hand, found in their
   * source: a number, or a constant of one, after `kind:` (and so much more),
   * or claimed with `windowKind(...)`, and constants named for a window or gump.
   */
  function handSetKinds(): Map<number, Set<string>> {
    const root = fileURLToPath(new URL('../scripts/game/', import.meta.url));
    const files: string[] = [];
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const path = join(dir, name);
        if (statSync(path).isDirectory()) {
          if (name !== '_ui') walk(path);
        } else if (name.endsWith('.ts')) files.push(path);
      }
    };
    walk(root);
    const owners = new Map<number, Set<string>>();
    for (const file of files) {
      const source = readFileSync(file, 'utf8');
      const constants = new Map<string, number>();
      for (const m of source.matchAll(/\b([A-Z][A-Z0-9_]*)\s*=\s*(0x[0-9a-fA-F]+|\d+)\s*[,;]/g))
        constants.set(m[1] as string, Number(m[2]));
      const value = (said: string): number | undefined => {
        const m = /^(0x[0-9a-fA-F]+|\d+|[A-Z][A-Z0-9_]*)(?:\s*\+\s*(0x[0-9a-fA-F]+|\d+))?$/.exec(
          said.trim(),
        );
        if (!m) return undefined;
        const base = /^[A-Z]/.test(m[1] as string) ? constants.get(m[1] as string) : Number(m[1]);
        return base === undefined ? undefined : base + (m[2] ? Number(m[2]) : 0);
      };
      const kinds = new Set<number>();
      for (const m of source.matchAll(
        /\bkind:\s*([A-Z0-9_a-fx]+(?:\s*\+\s*(?:0x[0-9a-fA-F]+|\d+))?)\s*[,}\n]/g,
      )) {
        const kind = value(m[1] as string);
        if (kind !== undefined) kinds.add(kind);
      }
      for (const m of source.matchAll(
        /\bwindowKind\(\s*([A-Z0-9_a-fx]+(?:\s*\+\s*(?:0x[0-9a-fA-F]+|\d+))?)\s*,/g,
      )) {
        const kind = value(m[1] as string);
        if (kind !== undefined) kinds.add(kind);
      }
      for (const [name, kind] of constants) if (/WINDOW|GUMP/.test(name)) kinds.add(kind);
      const owner = relative(root, file).split(sep).join('/');
      for (const kind of kinds) {
        if (!owners.has(kind)) owners.set(kind, new Set());
        owners.get(kind)?.add(owner);
      }
    }
    return owners;
  }

  /**
   * The clashes among the kinds set by hand today, each with the number the
   * window that moves gets in its wave (the other keeps its own): to be
   * mended as each moves, and no new one.
   */
  const KNOWN_CLASHES: readonly {
    kind: number;
    owners: readonly string[];
    moves: string;
    to: number;
  }[] = [
    {
      kind: 0x7f,
      owners: ['features/anniversary-gifts/index.ts', 'items/harpsichords.ts'],
      moves: 'features/anniversary-gifts/index.ts',
      to: 0x7f01,
    },
    {
      kind: 0x7601,
      owners: ['features/veteran-rewards/index.ts', 'features/void-pool/index.ts'],
      moves: 'features/void-pool/index.ts',
      to: 0x7670,
    },
    {
      kind: 0x7a01,
      owners: ['economy/account-gold.ts', 'features/underworld/index.ts'],
      moves: 'features/underworld/index.ts',
      to: 0x7a40,
    },
    {
      kind: 0x7a02,
      owners: ['economy/account-gold.ts', 'features/underworld/index.ts'],
      moves: 'features/underworld/index.ts',
      to: 0x7a41,
    },
    {
      kind: 0x7a03,
      owners: ['economy/account-gold.ts', 'features/underworld/index.ts'],
      moves: 'features/underworld/index.ts',
      to: 0x7a42,
    },
    {
      kind: 0x7a11,
      owners: ['crafting/armour-refinement.ts', 'features/vice-vs-virtue/index.ts'],
      moves: 'features/vice-vs-virtue/index.ts',
      to: 0x7a70,
    },
    {
      kind: 0x7a12,
      owners: ['crafting/runic-reforging.ts', 'features/vice-vs-virtue/index.ts'],
      moves: 'features/vice-vs-virtue/index.ts',
      to: 0x7a71,
    },
    {
      kind: 0x7c01,
      owners: ['features/town-cryer/index.ts', 'items/puzzle-chests.ts'],
      moves: 'items/puzzle-chests.ts',
      to: 0x7c60,
    },
    {
      kind: 0x7c02,
      owners: ['features/town-cryer/index.ts', 'items/puzzle-chests.ts'],
      moves: 'items/puzzle-chests.ts',
      to: 0x7c61,
    },
    {
      kind: 0x7e40,
      owners: ['features/books-of-lore/index.ts', 'housing/interior-decorator.ts'],
      moves: 'features/books-of-lore/index.ts',
      to: 0x7e48,
    },
    {
      kind: 0x7e60,
      owners: ['features/astronomy/index.ts', 'housing/house-hitching-posts.ts'],
      moves: 'housing/house-hitching-posts.ts',
      to: 0x7e90,
    },
  ];

  test('the kinds the game sets by hand clash only where it is known, and each one to move has a number free', () => {
    const owners = handSetKinds();
    assert.ok(owners.size > 80, `only ${owners.size} kinds found`);
    const clashes = [...owners]
      .filter(([, of]) => of.size > 1)
      .map(([kind, of]) => ({ kind, owners: [...of].sort() }))
      .sort((x, y) => x.kind - y.kind);
    // Those not mended yet: the window to move still has the kind it shares.
    const waiting = KNOWN_CLASHES.filter((known) => owners.get(known.kind)?.has(known.moves));
    assert.deepEqual(
      clashes,
      waiting.map((known) => ({ kind: known.kind, owners: [...known.owners].sort() })),
    );
    for (const known of KNOWN_CLASHES) {
      const there = [...(owners.get(known.to) ?? [])].filter((one) => one !== known.moves);
      assert.deepEqual(there, [], `0x${known.to.toString(16)} is free for ${known.moves}`);
    }
  });
});

describe('a slot in a window, filled by another script', () => {
  test("each filler's boxes drawn, its buttons answered to it alone; filled again in place, cleared", () => {
    const t = setup();
    const slot = windowSlot<{ name: string }>('ui test slot');
    const told: unknown[] = [];
    slot.fill('one', {
      draw: (view, press) => button(press('wave'), { label: `Wave at ${view.name}` }),
      answer: (value, view) => void told.push(['one', value, view.name]),
    });
    slot.fill('two', {
      order: -1,
      draw: (_view, press) => button(press({ step: 2 }), { label: 'Step' }),
      answer: (value) => void told.push(['two', value]),
    });
    assert.deepEqual(slot.fillers, ['two', 'one']);
    assert.equal(windowSlot('ui test slot').fillers.length, 2, 'the same slot by its name');
    const view = { name: 'Lee' };
    const sheet = (): Laid<'done' | SlotPress> =>
      window<'done' | SlotPress>({ kind: 0x7a94 }, slot.draw(view), button('done'));
    const shown = sheet();
    const words = placed(shown).flatMap((part) => ('text' in part ? [part.text] : []));
    assert.deepEqual(words, ['Step', 'Wave at Lee']);
    let pressed: unknown;
    shown.showThen(t.who, (answer) => {
      pressed = answer?.pressed;
      if (!slot.answer(answer?.pressed, view)) told.push(['window', answer?.pressed]);
    });
    t.press(numberOf(shown, (v) => isSlotPress(v) && v.value === 'wave'));
    assert.ok(isSlotPress(pressed));
    assert.deepEqual([...told], [['one', 'wave', 'Lee']]);
    // A press of the window's own is not the slot's.
    const again = sheet();
    again.showThen(t.who, (answer) => {
      if (!slot.answer(answer?.pressed, view)) told.push(['window', answer?.pressed]);
    });
    t.press(numberOf(again, (v) => v === 'done'));
    assert.deepEqual(told.at(-1), ['window', 'done']);
    slot.fill('one', { draw: () => text('filled again') });
    slot.clear('two');
    assert.deepEqual(
      placed(sheet()).flatMap((part) => ('text' in part ? [part.text] : [])),
      ['filled again'],
    );
    slot.clear('one');
    assert.equal(slot.draw(view), undefined, 'nothing in it');
  });

  test("a system's boxes are taken out when the scripts are read again; others' stay", async () => {
    const s = scene();
    const slot = windowSlot<{ name: string }>('ui test reading slot');
    slot.fill('by hand', { draw: () => text('by hand') });
    // A system that fills it as it is set up, while it is in the game (as one in era).
    let inGame = true;
    s.scripts.builtin(
      system('ui-test-filler', () => {
        if (inGame) slot.fill('a system', { draw: () => text('a system') });
      }),
    );
    await s.scripts.load(null);
    assert.deepEqual([...slot.fillers].sort(), ['a system', 'by hand']);
    inGame = false;
    await s.scripts.load(null);
    assert.deepEqual(slot.fillers, ['by hand'], 'no longer set up, it leaves nothing');
    inGame = true;
    await s.scripts.load(null);
    assert.deepEqual(
      [...slot.fillers].sort(),
      ['a system', 'by hand'],
      'set up again, it fills it',
    );
    // Another server's reading takes it out too: the slots are every server's.
    scene();
    assert.deepEqual(slot.fillers, ['by hand']);
    assert.equal(
      untilScriptsRead(() => {}),
      false,
      'asked outside a setup, nothing is kept',
    );
    slot.clear('by hand');
  });

  test("the previews' window with a slot draws its filler's boxes", () => {
    const drawn = renderPreview('window slot', 'filled by another script');
    assert.ok(Object.values(drawn.stands).some((one) => one.includes('"slot":"ui sample slot"')));
  });
});

describe("a thing's tooltip by serial", () => {
  test("an item part given a serial shows that thing's properties, and its list is sent with the window", () => {
    const t = setup();
    t.s.world.setEra('aos', { by: 'a test', backup: null });
    const ring = t.s.scripts.thing(t.s.give(t.pat, 0x108a));
    const sheet = new Sheet<'ok'>({ width: 200, height: 120 })
      .item(20, 20, 0x108a, { properties: ring.serial })
      .item(60, 20, 0x108a, { properties: 0 })
      .button(20, 80, 'ok');
    assert.equal(JSON.stringify(sheet.canvas()).includes(`"properties":${ring.serial}`), true);
    sheet.showThen(t.who, () => undefined);
    const sent = t.last();
    assert.ok(sent.layout.includes(`{ itemproperty ${ring.serial} }`));
    assert.equal(sent.layout.match(/itemproperty/g)?.length, 1, 'a serial of 0 is none');
    assert.ok(t.s.packets(t.pat, 0xd6).some((packet) => packet.readUInt32BE(5) === ring.serial));
  });
});

describe('a table to sort and filter', () => {
  const GOODS = [
    { name: 'a dagger', price: 30 },
    { name: 'a lantern', price: 12 },
    { name: 'a ruby', price: 400 },
    { name: 'a bolt of cloth', price: 90 },
  ];
  type Good = (typeof GOODS)[number];
  const compare = [
    (a: Good, b: Good) => a.name.localeCompare(b.name),
    (a: Good, b: Good) => a.price - b.price,
  ];
  const matches = (good: Good, filter: string) => good.name.includes(filter);

  test('tableRows filters and sorts; tableTurn sorts again the other way, filters, turns the page', () => {
    const view: TableView = { sort: 1, ascending: true, filter: '', page: 2 };
    assert.deepEqual(
      tableRows(GOODS, view, { compare, matches }).map((g) => g.price),
      [12, 30, 90, 400],
    );
    const down = tableTurn(view, { sort: 1 });
    assert.deepEqual(down, { sort: 1, ascending: false, filter: '', page: 0 });
    assert.deepEqual(
      tableRows(GOODS, down, { compare, matches }).map((g) => g.price),
      [400, 90, 30, 12],
    );
    assert.deepEqual(tableTurn(down, { sort: 0 }), {
      sort: 0,
      ascending: true,
      filter: '',
      page: 0,
    });
    const filtered = tableTurn(view, { filter: true }, '  ru ');
    assert.equal(filtered.filter, 'ru');
    assert.deepEqual(
      tableRows(GOODS, filtered, { compare, matches }).map((g) => g.name),
      ['a ruby'],
    );
    assert.deepEqual(tableTurn(view, { page: 3 }).page, 3);
    // Another column, the way the table was sorted (the guild window's lists, as the game's).
    assert.deepEqual(tableTurn(down, { sort: 0 }, down.filter, { keepDirection: true }), {
      sort: 0,
      ascending: false,
      filter: '',
      page: 0,
    });
    assert.equal(
      tableTurn(down, { sort: 1 }, down.filter, { keepDirection: true }).ascending,
      true,
      'the same column again, the other way',
    );
    // Kept in their order where a column has nothing to compare by.
    assert.deepEqual(
      tableRows(GOODS, { sort: 2, ascending: true, filter: '' }, { compare }).map((g) => g.price),
      [30, 12, 400, 90],
    );
  });

  test("its titles stand for sorting by their column, the one sorted by its arrow beside it; its filter's box and button above", () => {
    type Press = TablePress | { take: number };
    const laid = window<Press>(
      { width: 360, height: 260, frame: 0, pad: 0 },
      dataTable<Good, Press>({
        columns: [
          { title: 'Good' },
          { title: 'Price', width: 'fit' },
          { width: 'fit', sortable: false },
        ],
        rows: GOODS,
        sort: { by: 1, ascending: false, press: (column) => ({ sort: column }) },
        filter: { name: 'filter', value: 'a', press: { filter: true } },
        cells: (good, i) => [text(good.name), text(`${good.price}`), button<Press>({ take: i })],
      }),
    );
    const values = [...laid.buttonValues().values()];
    assert.deepEqual(values.slice(0, 3), [{ filter: true }, { sort: 0 }, { sort: 1 }]);
    const parts = placed(laid);
    const entry = parts.find((part) => 'entry' in part) as { entry: string; value: string };
    assert.deepEqual([entry.entry, entry.value], ['filter', 'a']);
    // The down arrow (0x15E2) beside Price, sorted the other way; none beside Good.
    const arrows = parts.filter((part) => 'picture' in part && part.picture === 0x15e2);
    assert.equal(arrows.length, 1);
    const price = parts.find((part) => 'text' in part && part.text === 'Price') as Placed;
    assert.ok(arrows[0] && arrows[0].x > price.x && Math.abs(arrows[0].y - price.y) < 20);
  });
});

describe('the facing picker and the picture grid', () => {
  test('South and East, unless said, each standing for its way; with pictures, each above its button', async () => {
    const t = setup();
    const plain = facingDialog({});
    assert.deepEqual([...plain.buttonValues().values()], ['south', 'east']);
    assert.deepEqual(
      SOUTH_EAST.map((one) => one.label),
      [{ cliloc: 1075386 }, { cliloc: 1075387 }],
    );
    const pictured = facingDialog({
      facings: [
        { value: 'west', label: 'West', item: { graphic: 0x4 } },
        { value: 'north', label: 'North', item: { graphic: 0x2 } },
      ],
    });
    const items = placed(pictured).filter((part) => 'item' in part);
    const buttons = placed(pictured).filter((part) => 'button' in part);
    assert.equal(items.length, 2);
    assert.ok(items.every((it, i) => it.y < (buttons[i] as Placed).y));
    const way = pickFacing(t.who);
    t.press(2);
    assert.equal(await way, 'east');
  });

  test('pictures in rows over pages the server turns: the one picked, a page turned, nothing for a close', async () => {
    const t = setup();
    const signs = Array.from({ length: 30 }, (_, i) => ({ graphic: 0xb95 + i }));
    const options = { items: signs, picture: (s: (typeof signs)[number]) => ({ item: s.graphic }) };
    const first = pictureSheet(options, 0);
    const shownFirst = placed(first).filter((part) => 'item' in part).length;
    assert.ok(shownFirst > 0 && shownFirst < 30, 'a page of them');
    const picked = pickPicture(t.who, options);
    // To the next page, then the first picture on it.
    t.press(numberOf(first, (v) => (v as { page?: number }).page === 1));
    const second = pictureSheet(options, 1);
    const firstOnSecond = [...second.buttonValues().values()].find(
      (v) => (v as { picked?: number }).picked !== undefined,
    ) as { picked: number };
    assert.equal(firstOnSecond.picked, shownFirst);
    t.press(numberOf(second, (v) => v === firstOnSecond));
    assert.equal(await picked, signs[shownFirst]);
    const closed = pickPicture(t.who, options);
    t.press(0);
    assert.equal(await closed, undefined);
  });
});

describe('the previews of the new pieces', () => {
  test('each has its previews, the rewards list leading to its confirmation', () => {
    const names = new Set(previewSets().map((set) => set.window));
    for (const name of [
      'classic confirmations',
      'readers',
      'selection grid',
      'select list',
      'rewards list',
      'facing',
      'picture grid',
      'circuit',
      'table to sort and filter',
      'window slot',
      'window slot on a sheet',
    ])
      assert.ok(names.has(name), `${name} has previews`);
    const rewards = renderPreview('rewards list', 'collection, two pages');
    const leads = Object.values(rewards.leads);
    assert.ok(leads.length > 0);
    assert.ok(leads.every((lead) => lead.window === 'confirmation' && !lead.missing));
  });
});

describe('the pieces added after the third round', () => {
  test("byHand: a Sheet's own calls, from the box's corner; its buttons the window's, answered", () => {
    const t = setup();
    const sheet = new Sheet<'done' | 'join'>({ width: 300, height: 200 }).button(250, 160, 'done');
    layOut(
      sheet,
      { x: 0, y: 0, width: 300, height: 200 },
      layer<'join'>(
        {},
        place(
          { x: 10, y: 20 },
          byHand<'join'>((s) =>
            s.panel(5, 5, 100, 26, 0x2486).button(7, 10, 'join', [0x4b9, 0x4ba]),
          ),
        ),
      ),
    );
    assert.deepEqual(placed(sheet).slice(1), [
      { x: 15, y: 25, panel: [100, 26], art: 0x2486 },
      { x: 17, y: 30, button: '1', art: [0x4b9, 0x4ba] },
    ]);
    let pressed: unknown;
    sheet.showThen(t.who, (answer) => void (pressed = answer?.pressed));
    t.press(2);
    assert.equal(pressed, 'join');
    // As big as its parts reach.
    const laid = window<'join'>(
      { frame: 0, pad: 0 },
      byHand<'join'>((s) => s.panel(0, 0, 120, 40).button(10, 10, 'join')),
    );
    assert.deepEqual([laid.options.width, laid.options.height], [120, 40]);
  });

  test('pictureButton: the picture over the button, which stands for the value; the checker takes the picture for its label', () => {
    const t = setup();
    const laid = window<{ colour: number } | 'none'>(
      { width: 300, gap: 'm' },
      row<{ colour: number } | 'none'>(
        { gap: 's', align: 'end' },
        pictureButton({ colour: 1 }, { item: 0x0eed, box: [32, 44] }),
        spacer({ width: 150 }),
        button('none', { look: 'small' }),
      ),
    );
    const item = placed(laid).find((part) => 'item' in part) as Placed;
    const buttons = placed(laid).filter((part) => 'button' in part);
    assert.ok(item.y < (buttons[0] as Placed).y, 'the picture over the button');
    const labels = checkWindow({ canvas: laid.canvas(), boxes: laid.boxes }).filter(
      (f) => f.rule === 'label',
    );
    assert.equal(labels.length, 1, 'only the button with nothing to say what it does');
    assert.equal(labels[0]?.at?.y, (buttons[1] as Placed).y);
    let pressed: unknown;
    laid.showThen(t.who, (answer) => void (pressed = answer?.pressed));
    t.press(1);
    assert.deepEqual(pressed, { colour: 1 });
  });

  test('classicOffer: the parts as given and one button, standing for true; closed, nothing', async () => {
    const t = setup();
    const offer = () =>
      classicOffer({
        width: 300,
        height: 170,
        kind: 0x7a95,
        parts: [
          { x: 0, y: 0, panel: [300, 170], art: 9500 },
          { x: 10, y: 135, take: true, art: [4005, 4007], id: 7 },
          { x: 45, y: 137, cliloc: 1150498, width: 150, height: 20, color: 0x7fff },
        ],
      });
    assert.deepEqual(placed(offer())[1], { x: 10, y: 135, button: '0', art: [4005, 4007], id: 7 });
    assert.deepEqual(offer().components, [{ name: 'classicOffer', parts: [0, 3] }]);
    const taken = offer().show(t.who);
    t.press(7);
    assert.equal((await taken)?.pressed, true);
    const closed = offer().show(t.who);
    t.press(0);
    assert.equal(await closed, undefined);
  });

  test('pickFrom: as tall as its list, up to 400, and over pages past it; a height said is kept', () => {
    const few = pickFromSheet({ items: ['North', 'South'], label: (one) => one }, 0);
    const many = pickFromSheet({ items: sample.names(40), label: (one) => one }, 0);
    const said = pickFromSheet({ items: ['North'], label: (one) => one, height: 180 }, 0);
    assert.ok(few.options.height < many.options.height, 'two, shorter');
    assert.equal(many.options.height, PICK_MOST_HEIGHT);
    assert.ok(
      placed(many).some((part) => 'button' in part && part.tooltip === 1011066),
      'paged',
    );
    assert.ok(
      !placed(few).some((part) => 'button' in part && part.tooltip === 1011066),
      'one page',
    );
    assert.equal(said.options.height, 180);
  });

  test("a group's window taken away by serial, as onLogout names one who has left", () => {
    const t = setup();
    const group = liveGroup<number, 'go'>({
      draw: () => window({ kind: 0x7a96 }, button('go')),
      answer: () => undefined,
    });
    group.show(t.who, 1);
    assert.ok(group.windowOf({ serial: t.who.serial }));
    group.close({ serial: t.who.serial });
    assert.deepEqual(group.viewers, []);
  });

  test("the checker names the library's component of a game's window that drew what it finds", () => {
    const sheet = titledConfirm({ text: { cliloc: 1076597 } });
    assert.deepEqual(
      sheet.components.map((one) => one.name),
      ['classicConfirm', 'titledConfirm'],
    );
    const outside = checkWindow({ canvas: sheet.canvas(), components: sheet.components }).find(
      (f) => f.rule === 'outside',
    );
    assert.deepEqual(outside?.components, ['classicConfirm', 'titledConfirm']);
    // Drawn as a preview, the same.
    const drawn = renderPreview('classic confirmations', 'titled');
    assert.ok(drawn.components.some((one) => one.name === 'titledConfirm'));
    // Parts added after a component are not its.
    const more = titledConfirm({ text: 'Sure?' }).text(400, 10, 'Beyond the edge');
    const beyond = checkWindow({ canvas: more.canvas(), components: more.components }).find(
      (f) => f.rule === 'outside' && f.at?.x === 400,
    );
    assert.ok(beyond);
    assert.equal(beyond.components, undefined);
  });
});
