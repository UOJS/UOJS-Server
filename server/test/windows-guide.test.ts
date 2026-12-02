import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { checkWindowPreview } from '../src/admin/window-checks.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  Sheet,
  ask,
  button,
  byHand,
  categoriesWindow,
  check,
  checkPreview,
  checkWindow,
  colourFilled,
  colours,
  column,
  confirm,
  dataTable,
  divider,
  entry,
  grid,
  item,
  layOut,
  link,
  list,
  live,
  liveGroup,
  noticeSheet,
  option,
  pages,
  previewSets,
  previews,
  progress,
  questCount,
  questLog,
  registerTheme,
  renderPreview,
  row,
  sample,
  standard,
  stoneConfirm,
  tabs,
  text,
  themeSample,
  themes,
  turn,
  window,
  windowKind,
  windowKinds,
  windowSlot,
  type Laid,
  type SlotPress,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The guide to windows (docs/windows.md): every example in it is here, as
 * it is written there, and each is laid out and checked by the layout
 * checker in every theme, with no error and no warning. The windows that
 * are shown are shown to a player and answered as the client answers. The
 * last test reads the guide and finds each of its TypeScript examples in
 * this file, so the two cannot drift apart.
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

// ---- what the examples are handed -------------------------------------------------------------

/** A good of a shop, as the examples' scripts would have their own. */
interface Good {
  name: string;
  price: number;
  graphic: number;
  hue: number;
}
const goods: Good[] = sample.goods(30);
const sold: Good[] = [];
const sell = (_to: Being, good: Good): void => void sold.push(good);
const ordered: unknown[][] = [];
const order = (...said: unknown[]): void => void ordered.push(said);

// ---- 1. a first window ------------------------------------------------------------------------

const greeting = (name: string) =>
  window<'wave' | 'leave'>(
    { title: 'A stranger', width: 260, gap: 'm' },
    text(`${name} looks up from the fire.`, { wrap: true }),
    button('wave', { label: 'Wave' }),
    button('leave', { label: 'Walk on' }),
  );

// ---- 2. laying out ----------------------------------------------------------------------------

const card = (name: string, title: string) =>
  window<'done'>(
    { title: 'Character', width: 300, gap: 'm' },
    row(
      { gap: 'm', align: 'center', width: 'grow' },
      item(0x0e2e, { box: [44, 44] }),
      column(
        { gap: 'xs', grow: 1 },
        text(name, { tone: 'heading' }),
        text(title, { tone: 'muted' }),
      ),
    ),
    divider(),
    row({ justify: 'end', width: 'grow' }, button('done', { look: 'okay', label: 'Done' })),
  );

const standing = (scores: readonly (readonly [string, number])[]) =>
  window<never>(
    { title: 'Standing', width: 240, gap: 's' },
    grid(
      { columns: [{ share: 1 }, 'fit'], gaps: ['m', 'xs'], width: 'grow' },
      scores.flatMap(([what, score]) => [text(what, { crop: true }), text(String(score))]),
    ),
    progress(scores.length, 10, { label: 'count' }),
  );

const almanac = () =>
  window<never>(
    { title: 'Almanac', width: 280 },
    pages(
      {},
      column(
        { gap: 's' },
        text('Spring', { tone: 'heading' }),
        text(sample.words(2), { wrap: true }),
        turn(2, { look: 'next', label: 'Summer' }),
      ),
      column(
        { gap: 's' },
        text('Summer', { tone: 'heading' }),
        text(sample.words(3), { wrap: true }),
        turn(1, { look: 'back', label: 'Spring' }),
      ),
    ),
  );

// ---- 3. buttons and answers -------------------------------------------------------------------

const tailor = (name: string) =>
  window<'order' | 'cancel'>(
    { title: 'The tailor', width: 300, gap: 'm' },
    text('Your name, for the label:'),
    entry('name', { value: name, limit: 24 }),
    row(
      { gap: 'l' },
      option('size', 'small', { label: 'Small' }),
      option('size', 'large', { label: 'Large', on: true }),
    ),
    check('hood', { label: 'With a hood' }),
    row(
      { justify: 'between', width: 'grow' },
      button('order', { look: 'okay', label: 'Order' }),
      button('cancel', { look: 'cancel', label: 'Cancel' }),
    ),
  );

type Press = { buy: Good } | { page: number };
const wares = (goods: readonly Good[], page: number) =>
  window<Press>(
    { title: 'Wares', width: 340, height: 300, kind: 0x7a31, gap: 'm' },
    list({
      items: goods,
      page,
      rowHeight: 24,
      height: 'grow',
      pager: { turn: (to) => ({ page: to }) },
      row: (good) => [
        item(good.graphic, { box: [44, 24], hue: good.hue }),
        text(good.name, { crop: true, width: 'grow' }),
        text(`${good.price} gold`, { tone: 'muted' }),
        button<Press>({ buy: good }, { label: 'Buy' }),
      ],
      empty: text('Nothing for sale today.', { tone: 'muted' }),
    }),
  );

const tally = (count: number) =>
  window<'more' | 'done'>(
    { title: 'Tally', width: 220, kind: 0x7a40, gap: 'm' },
    text(`Counted ${count}`),
    row(
      { gap: 'm' },
      button('more', { label: 'One more' }),
      button('done', { look: 'okay', label: 'Done' }),
    ),
  );

// ---- 4. components and dialogs ----------------------------------------------------------------

type Take = { take: Good } | { page: number };
const ledger = (rows: readonly Good[], page: number) =>
  window<Take>(
    { title: 'Ledger', width: 360, height: 280, theme: 'parchment' },
    dataTable({
      columns: [
        { title: 'Good' },
        { title: 'Price', width: 'fit', align: 'end' },
        { width: 'fit' },
      ],
      rows,
      page,
      stripes: true,
      pager: { turn: (to) => ({ page: to }) },
      cells: (good) => [
        text(good.name, { crop: true, width: 'grow' }),
        text(`${good.price}`),
        button<Take>({ take: good }, { look: 'small', label: 'Take' }),
      ],
    }),
  );

const preferences = (music: boolean) =>
  window<'save'>(
    { title: 'Preferences', width: 320, gap: 'm' },
    tabs({
      tabs: [
        { title: 'Sound', body: check('music', { label: 'Play music', on: music }) },
        { title: 'About', body: text(sample.words(2), { wrap: true }) },
      ],
    }),
    button('save', { look: 'okay', label: 'Save' }),
  );

// ---- 5. themes --------------------------------------------------------------------------------

const warning = (words: string) =>
  window<'go' | 'stay'>(
    { theme: 'stone', title: 'Beware', width: 280, gap: 'm' },
    text(words, { wrap: true }),
    text('There is no coming back.', { tone: 'bad' }),
    row(
      { justify: 'between', width: 'grow' },
      button('go', { look: 'okay', label: 'Go on' }),
      button('stay', { look: 'cancel', label: 'Stay' }),
    ),
  );

registerTheme(
  standard.extend({
    name: 'night',
    description: 'Dark stone, pale words.',
    frame: 9270,
    tones: { body: colours.pale, title: colours.gold, heading: colours.gold, label: colours.pale },
  }),
);

// ---- 6. drawing from a view -------------------------------------------------------------------

/** Everything the shrine's window shows, as plain values. */
interface ShrineView {
  name: string;
  offerings: number;
  /** Seconds until it may be blessed again: 0 when it may. */
  wait: number;
}

const viewOf = (shrine: Thing, by: Being): ShrineView => ({
  name: shrine.name,
  offerings: Number(shrine.data['offerings'] ?? 0),
  wait: Math.max(0, Math.ceil(Number(by.data['blessed until'] ?? 0) - by.engine.now())),
});

const shrineWindow = (view: ShrineView) =>
  window<'offer' | 'pray'>(
    { title: view.name, width: 280, kind: 0x7a60, gap: 'm' },
    text(`Offerings left here: ${view.offerings}`),
    view.wait > 0 && text(`You may pray again in ${view.wait} seconds.`, { tone: 'muted' }),
    row(
      { justify: 'between', width: 'grow' },
      button('offer', { label: 'Leave an offering' }),
      view.wait === 0 && button('pray', { look: 'okay', label: 'Pray' }),
    ),
  );

previews(
  'shrine',
  {
    'freshly built': () => shrineWindow({ name: 'A wayside shrine', offerings: 0, wait: 0 }),
    'just prayed': () => shrineWindow({ name: 'A wayside shrine', offerings: 12, wait: 40 }),
  },
  { description: 'A shrine by the road, opened by double-clicking it.', file: import.meta.url },
);

// ---- 7. previews and flows --------------------------------------------------------------------

const ferryOffer = (ferryman: string) =>
  window<'board' | 'stay'>(
    { title: 'The ferry', width: 280, kind: 0x7a70, gap: 'm' },
    text(`${ferryman} holds out a hand for the fare.`, { wrap: true }),
    row(
      { justify: 'between', width: 'grow' },
      button('board', { look: 'okay', label: 'Pay and board' }),
      button('stay', { look: 'cancel', label: 'Stay ashore' }),
    ),
  );

const ferryStops = (stops: readonly string[]) =>
  window<{ stop: number }>(
    { title: 'Where to?', width: 240, kind: 0x7a70, gap: 's' },
    stops.map((stop, i) => button({ stop: i }, { label: stop })),
  );

previews('ferry', {
  offer: {
    draw: () => ferryOffer(sample.name(4)),
    leads: { board: 'stops', stay: { window: 'notice', preview: 'words' } },
  },
  stops: {
    draw: () => ferryStops(['Vesper', 'Moonglow', 'Britain']),
    leads: (pressed) =>
      typeof pressed === 'object' ? { window: 'ferry landing', preview: 'landed' } : undefined,
  },
});

previews('ferry landing', {
  landed: () => noticeSheet({ title: 'Ashore', text: 'The ferry bumps against the jetty.' }),
});

// ---- 3. kinds, claimed --------------------------------------------------------------------------

const LOCK_WINDOW = windowKind(0x7a85, import.meta.url, 'the lock');

// ---- 4. more of the game's own windows ---------------------------------------------------------

const timers: string[] = [];
const startTimer = (who: Being): void => void timers.push(who.name);

// ---- 9. sheets placed by hand -----------------------------------------------------------------

const crossroads = () =>
  new Sheet<'north' | 'south'>({ width: 220, height: 110, kind: 0x7a50 })
    .text(24, 20, 'Which way?')
    .button(24, 60, 'north')
    .text(58, 60, 'North')
    .button(120, 60, 'south')
    .text(154, 60, 'South');

// ---- the guide's windows as previews of the tests' own, to be checked ------------------------

previews('guide', {
  greeting: () => greeting('Odessa'),
  card: () => card('Lyra of Vesper', 'Grandmaster Tailor'),
  standing: () =>
    standing([
      ['Honour', 120],
      ['Valour', 40],
      ['A virtue with a name far too long to be shown whole', 7],
    ]),
  almanac,
  tailor: () => tailor('Bram'),
  wares: () => wares(goods, 0),
  'wares, the last page': () => wares(goods, 9),
  'wares, none': () => wares([], 0),
  tally: () => tally(3),
  ledger: () => ledger(goods, 1),
  preferences: () => preferences(true),
  warning: () => warning(sample.words(1)),
  'in the night theme': { draw: () => tailor('Bram'), theme: 'night' },
  crossroads,
  'theme sample': () => themeSample('night'),
});

/**
 * Warnings the guide's windows may have, each with why: the library's own,
 * not the examples'.
 */
const LEFT = (preview: string, theme: string, f: { rule: string; node?: string }): boolean =>
  // Mondain's Legacy's quest frame puts the title in a box 16 tall, as the game's own quest window does.
  (theme === 'mlQuest' && f.rule === 'short-line' && f.node === 'html "title"') ||
  // The theme sample shows every look of button as its picture alone, and every tone, to be seen.
  (preview === 'theme sample' && (f.rule === 'label' || f.rule === 'tones'));

/** The errors and warnings the checker finds in a preview, in every theme, as lines to read. */
function findings(window: string, preview: string): string[] {
  return themes().flatMap((one) =>
    checkWindowPreview(window, preview, { theme: one.name })
      .findings.filter((f) => f.severity === 'error' || !LEFT(preview, one.name, f))
      .map((f) => `${preview} (${one.name}): ${f.severity} ${f.rule}: ${f.message}`),
  );
}

describe('every window of the guide, in every theme', () => {
  const guides = previewSets().filter((set) =>
    ['guide', 'shrine', 'ferry', 'ferry landing'].includes(set.window),
  );
  test('the guide declares them all', () => assert.equal(guides.length, 4));
  for (const set of guides)
    for (const { name } of set.previews)
      test(`${set.window}: ${name} is laid out, and the checker finds nothing wrong`, () => {
        const drawn = renderPreview(set.window, name);
        assert.ok(drawn.canvas.parts.length > 0);
        assert.deepEqual(findings(set.window, name), []);
      });
});

// ---- the windows shown, and answered as the client answers ------------------------------------

/** A player, and the way to answer the window last shown to them as their client would. */
function aPlayer() {
  const s = scene();
  const pat = s.person(1, 'Pat', 30, 30);
  const player = s.scripts.being(pat);
  const open = () => [...pat.gumps.entries()].at(-1);
  /** Answers the window open with a button by its number, what is typed by box, and what is on. */
  const press = (button: number, typed: readonly string[] = [], switches: number[] = []): void => {
    const [serial, shown] = open() ?? assert.fail('no window is open');
    const text = new Map(typed.map((words, i) => [i + 1, words] as const));
    answerGump(pat, serial, shown.typeId, { button, switches, text });
  };
  /** The number the client is told a button by, from what it stands for: the first button is 1. */
  const numberOf = (laid: Laid<unknown>, stands: (value: unknown) => boolean): number =>
    [...laid.buttonValues().values()].findIndex(stands) + 1;
  return { s, pat, player, open, press, numberOf };
}

describe('the examples shown to a player', () => {
  test('1. the first window: Wave answers as "wave"', async () => {
    const { s, pat, player, press } = aPlayer();
    const shown = (async () => {
      const answer = await greeting('Odessa').show(player);
      if (answer?.pressed === 'wave') player.tell('Odessa waves back.');
    })();
    press(1);
    await shown;
    assert.ok(s.told(pat).includes('Odessa waves back.'));
  });

  test('3. the tailor: what was typed, the option on and the box ticked come back', async () => {
    const { player, press } = aPlayer();
    const shown = (async () => {
      const answer = await tailor(player.name).show(player);
      if (answer?.pressed === 'order')
        order(answer.typed('name'), answer.choice<'small' | 'large'>('size'), answer.on('hood'));
    })();
    // The round buttons and the tick box are numbered in the order drawn: Small 1, Large 2, the hood 3.
    press(1, ['Bram'], [2, 3]);
    await shown;
    assert.deepEqual(ordered.at(-1), ['Bram', 'large', true]);
  });

  test('3. the wares: a live window turns its pages, and a good bought closes it', () => {
    const { pat, player, open, press, numberOf } = aPlayer();
    live<number, Press>(player, {
      state: 0,
      draw: (page) => wares(goods, page),
      answer: ({ pressed }) => {
        if ('page' in pressed) return pressed.page;
        sell(player, pressed.buy);
        return undefined;
      },
    });
    const next = numberOf(wares(goods, 0), (v) => (v as { page?: number }).page === 1);
    assert.ok(next > 0);
    press(next);
    assert.equal(pat.gumps.size, 1, 'drawn again on the next page');
    const page = wares(goods, 1);
    const first = [...page.buttonValues().values()][0] as { buy: Good };
    press(numberOf(page, (v) => v === first));
    assert.equal(sold.at(-1), first.buy);
    assert.equal(open(), undefined);
  });

  test('3. closing and linking: the tally done takes its help away with it', () => {
    const { pat, player } = aPlayer();
    const counter = live<number, 'more' | 'done'>(player, {
      state: 0,
      draw: (count) => tally(count),
      answer: ({ pressed }, count) => (pressed === 'more' ? count + 1 : undefined),
      closed: (count) => player.tell(`You stopped at ${count}.`),
    });
    const help = live<null, 'okay'>(player, {
      state: null,
      draw: () => noticeSheet({ text: 'Press One more for each sheep.', kind: 0x7a41 }),
      answer: () => undefined,
    });
    link(counter, help);
    assert.equal(pat.gumps.size, 2);
    // The tally is the first shown: answer it, not the help.
    const [serial, shown] = [...pat.gumps.entries()][0] ?? assert.fail('no tally');
    answerGump(pat, serial, shown.typeId, { button: 1, switches: [], text: new Map() });
    assert.equal(counter.state, 1);
    const [again, drawn] = [...pat.gumps.entries()].find(([, g]) => g.typeId === shown.typeId)!;
    answerGump(pat, again, drawn.typeId, { button: 2, switches: [], text: new Map() });
    assert.equal(counter.open, false);
    assert.equal(help.open, false, 'linked: closed with it');
    assert.equal(pat.gumps.size, 0);
  });

  test('3. one window for many players: shown, then drawn again for each', () => {
    const { pat, player } = aPlayer();
    const scoreboard = liveGroup<{ round: number }, 'leave'>({
      draw: ({ round }) =>
        window(
          { title: 'The match', width: 240, kind: 0x7a80, gap: 'm' },
          text(`Round ${round}`),
          button('leave', { look: 'cancel', label: 'Leave' }),
        ),
      answer: () => undefined,
    });
    scoreboard.show(player, { round: 1 });
    scoreboard.refresh(({ round }) => ({ round: round + 1 }));
    assert.equal(pat.gumps.size, 1);
    assert.equal(scoreboard.windowOf(player)?.state.round, 2);
  });

  test('3. a kind claimed is the kind given, and known as the script’s', () => {
    assert.equal(LOCK_WINDOW, 0x7a85);
    assert.ok(windowKinds().some((one) => one.kind === LOCK_WINDOW && one.name === 'the lock'));
  });

  test("4. the game's own windows: the stone confirmation's OK agrees", async () => {
    const { player, press } = aPlayer();
    const shown = (async () => {
      const timer = stoneConfirm({
        kind: 0x7a86,
        title: { cliloc: 1113390 }, // Puzzle Room Timer
        text: { cliloc: 1113391 }, // Click CANCEL to read the instruction book or OK to start the timer now.
      });
      if ((await timer.show(player))?.pressed === true) startTimer(player);
    })();
    press(2); // CANCEL is the first button, OK the second
    await shown;
    assert.deepEqual(timers, [player.name]);
  });

  test("4. the game's own two-column window: a selection pressed by the game's number", async () => {
    const { player, press } = aPlayer();
    let chosen: unknown;
    const shown = (async () => {
      const menu = categoriesWindow<{ category: string } | { property: number } | 'cancel'>({
        look: 'imbuing',
        kind: 0x7a87,
        title: 1079588, // IMBUING MENU
        categories: [{ value: { category: 'resists' }, cliloc: 1114254, id: 10004 }],
        selections: [{ value: { property: 1 }, cliloc: 1061159, id: 10101 }],
        foot: [{ value: 'cancel', label: { cliloc: 1011012 }, id: 1 }], // CANCEL
      });
      const picked = (await menu.show(player))?.pressed;
      chosen = picked;
    })();
    press(10101);
    await shown;
    assert.deepEqual(chosen, { property: 1 });
  });

  test("4. a slot: another script's button in a window, told to that script", async () => {
    const { s, pat, player, press } = aPlayer();
    const shown = (async () => {
      const guildPage = windowSlot<{ guild: string }>('guild page');
      guildPage.fill('militia', {
        draw: (view, press) => button(press('join'), { label: `Join the ${view.guild} militia` }),
        answer: (value) => void (value === 'join' && player.tell('You join the militia.')),
      });
      const guildWindow = (guild: string) =>
        window<'close' | SlotPress>(
          { title: guild, width: 300, gap: 'm' },
          guildPage.draw({ guild }),
          button('close', { look: 'cancel', label: 'Close' }),
        );
      const answer = await guildWindow('Britain').show(player);
      if (answer) guildPage.answer(answer.pressed, { guild: 'Britain' });
    })();
    press(1);
    await shown;
    assert.ok(s.told(pat).includes('You join the militia.'));
  });

  test("4. a slot on a Sheet: another script's boxes placed by hand where the game puts them", async () => {
    const { s, pat, player, press } = aPlayer();
    const shown = (async () => {
      const myGuild = windowSlot<{ member: boolean }>('my guild');
      myGuild.fill('militia', {
        draw: (view, press) =>
          byHand<SlotPress>((s) =>
            s
              .panel(65, 400, 170, 26, 0x2486)
              .button(67, 405, press(view.member ? 'leave' : 'join'), [0x4b9, 0x4ba])
              .text(92, 405, view.member ? 'Leave the militia' : 'Join the militia'),
          ),
        answer: (value) => void (value === 'join' && player.tell('You join the militia.')),
      });
      const page = new Sheet<'close' | SlotPress>({ width: 600, height: 440 }).button(
        500,
        400,
        'close',
      );
      const boxes = myGuild.draw({ member: false });
      if (boxes) layOut(page, { x: 0, y: 0, width: 600, height: 440 }, boxes);
      assert.deepEqual(
        page.parts.find((part) => 'panel' in part),
        { x: 65, y: 400, panel: [170, 26], art: 0x2486 },
        'where the game puts it',
      );
      const answer = await page.show(player);
      if (answer) myGuild.answer(answer.pressed, { member: false });
      myGuild.clear('militia');
    })();
    press(2);
    await shown;
    assert.ok(s.told(pat).includes('You join the militia.'));
  });

  test("4. the quest log: a quest line's progress from a slot, and OKAY reads it", async () => {
    const { player, press } = aPlayer();
    const read: string[] = [];
    const readObjectives = (who: Being): void => void read.push(who.name);
    const shown = (async () => {
      const progress = windowSlot<{ bones: number }>('quest log progress');
      progress.fill('the summoning', {
        // Number of bones collected:
        draw: (view) => questCount({ heading: 1050019, count: view.bones, of: 1000 }),
      });
      const log = questLog<SlotPress>({
        kind: 0x7a88,
        pages: [
          {
            message: 1050026,
            progress: progress.drawBy('the summoning', { bones: 300 }) ?? 1049078,
          },
        ],
      });
      if ((await log.show(player))?.pressed === 'okay') readObjectives(player);
    })();
    press(1);
    await shown;
    assert.deepEqual(read, [player.name]);
  });

  test('4. a dialog and then another: ask, then confirm in a theme', async () => {
    const { player, press } = aPlayer();
    const book = {
      name: 'a book',
      rename(name: string) {
        this.name = name;
      },
    };
    const asked = (async () => {
      const name = await ask(player, {
        title: 'Rename the book',
        text: 'Its new name?',
        limit: 40,
      });
      if (
        name !== undefined &&
        (await confirm(player, { text: `Call it ${name}?`, theme: 'parchment' }))
      )
        book.rename(name);
    })();
    press(1, ['Herbs of the north']);
    await new Promise((resolve) => setImmediate(resolve));
    press(1);
    await asked;
    assert.equal(book.name, 'Herbs of the north');
  });

  test('6. the view read from a shrine in the world draws the window its previews draw', () => {
    const { s, pat, player } = aPlayer();
    const shrine = s.scripts.thing(s.give(pat, 0x0e2e));
    shrine.set('offerings', 12);
    player.data['blessed until'] = player.engine.now() + 40;
    const view = viewOf(shrine, player);
    assert.deepEqual({ offerings: view.offerings, wait: view.wait }, { offerings: 12, wait: 40 });
    assert.deepEqual(
      shrineWindow({ ...view, name: 'A wayside shrine' }).canvas(),
      renderPreview('shrine', 'just prayed').canvas,
    );
  });

  test('7. the flow: each lead found, none missing, and the function asked of each stop', () => {
    const offer = renderPreview('ferry', 'offer');
    assert.deepEqual(
      Object.values(offer.leads).map((lead) => `${lead.window}: ${lead.preview}`),
      ['ferry: stops', 'notice: words'],
    );
    const stops = renderPreview('ferry', 'stops');
    assert.equal(Object.keys(stops.leads).length, 3);
    assert.ok(Object.values(stops.leads).every((lead) => !lead.missing));
  });

  test('8. the checker, as a script asks it', () => {
    const found = checkWindow(renderPreview('ferry', 'offer'));
    const { errors, warnings } = checkPreview('ferry', 'offer', { theme: 'stone' });
    assert.deepEqual(found, []);
    assert.equal(errors + warnings, 0);
  });

  test('8. a mistake and its mending: a name too long runs past the window; cut short, it fits', () => {
    const name = 'a very finely wrought silver candelabrum';
    const wrong = window<never>(
      { width: 200 },
      row({ width: 'grow', gap: 'm' }, text(name), text('120 gold')),
    );
    const right = window<never>(
      { width: 200 },
      row({ width: 'grow', gap: 'm' }, text(name, { crop: true, width: 'grow' }), text('120 gold')),
    );
    const errorsOf = (laid: Laid<never>) =>
      checkWindow({ canvas: laid.canvas(), boxes: laid.boxes, theme: laid.theme })
        .filter((f) => f.severity === 'error')
        .map((f) => f.rule);
    assert.deepEqual(errorsOf(wrong), ['outside', 'outside']);
    assert.deepEqual(errorsOf(right), []);
  });

  test('10. a box of one colour is filled 18 a line and 4', () => {
    assert.equal(colourFilled(1), 22);
    assert.equal(colourFilled(2), 40);
  });
});

describe('a window in layers', () => {
  test('1. its header on the band, its groups on the rail, what it holds in the well, its count under them', () => {
    const name = text('Patricia the Bold', { size: 'big' });
    const tools = button('refresh', { label: 'Refresh' });
    const groups = column({ gap: 's' }, text('Stats'), text('Skills'));
    const count = text('2 of 9');
    const search = entry('search');
    const table = text('Strength 77');
    const laid = window(
      {
        title: 'Properties',
        width: 720,
        height: 560,
        gap: 'm',
        header: [name, tools],
        rail: groups,
        footer: count,
      },
      search,
      table,
    );
    assert.deepEqual(
      ['header', 'rail', 'well', 'footer'].map((part) =>
        laid.boxes.some((box) => box.name === part),
      ),
      [true, true, true, true],
    );
  });
});

// ---- the guide and this file agree ------------------------------------------------------------

/** Code with its whitespace, and the commas Prettier adds where it breaks a line, left out. */
const bare = (code: string): string =>
  code
    .replace(/,(\s*[)\]}])/g, '$1')
    .replace(/\s+/g, ' ')
    .replace(/\s*([()[\]{},;:])\s*/g, '$1')
    .trim();

describe('the guide', () => {
  const guideFile = new URL('../../docs/windows.md', import.meta.url);
  test(
    'every TypeScript example in it is in this file, as written there',
    {
      skip: !existsSync(guideFile) && 'the windows guide is kept outside this repository',
    },
    () => {
      // Read as Git may check it out on Windows too: lines ended either way.
      const guide = readFileSync(guideFile, 'utf8').replace(/\r\n/g, '\n');
      const here = bare(readFileSync(new URL(import.meta.url), 'utf8').replace(/\r\n/g, '\n'));
      const blocks = [...guide.matchAll(/```ts\n([\s\S]*?)```/g)].map((m) => m[1] as string);
      assert.ok(blocks.length >= 10, `only ${blocks.length} examples`);
      const missing = blocks
        .map((block) => block.replace(/^import [\s\S]*?from '[^']+';\n/gm, ''))
        .filter((code) => !here.includes(bare(code)));
      assert.deepEqual(missing, []);
    },
  );
});
