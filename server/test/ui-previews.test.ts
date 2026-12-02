import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { answerGump } from '../src/world/interaction.ts';
import {
  MOST_WINDOW,
  WINDOWS_BRIDGE,
  button,
  checkWindow,
  confirmDialog,
  previewCatalogue,
  previewSets,
  previews,
  renderAll,
  renderPreview,
  sample,
  text,
  themes,
  window,
  type WindowsBridge,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ui-previews');

/**
 * Previews (scripts/game/_ui/previews.ts): windows drawn from sample state,
 * declared beside them in their scripts. Every preview the game declares is
 * laid out here in every theme, and each is shown to a player as the client
 * is sent it, held to the golden `goldens/windows/ui-previews.txt`: so every
 * component, and every window with previews, has its layout kept.
 */

/** Every preview, in the order of its window's name and then as declared. */
const ALL = [...previewSets()]
  .filter((set) => !set.window.startsWith('ui test'))
  .sort((a, b) => a.window.localeCompare(b.window))
  .flatMap((set) => set.previews.map((one) => ({ window: set.window, preview: one.name })));

describe('the previews the game declares', () => {
  test('the components and the windows moved onto them have them', () => {
    const windows = new Set(ALL.map((one) => one.window));
    for (const name of [
      'theme sample',
      'confirmation',
      'set access',
      'number picker',
      'sheet components',
      'notice',
      'error',
      'ask',
      'pick from',
      'hue picker',
      'skill picker',
      'widgets',
      'runic atlas',
      'seed box access',
      'vendor map fare',
    ])
      assert.ok(windows.has(name), `${name} has previews`);
    assert.deepEqual(
      ALL.filter((one) => one.window === 'theme sample').map((one) => one.preview),
      themes().map((one) => one.name),
      'the theme sample in each theme',
    );
  });

  /** The game's own windows bigger than the most a laid-out window may be, kept at their size, and why. */
  const BIGGER: Readonly<Record<string, string>> = {
    'bulk order book filter':
      "Time of Legends' filter is 715 tall in the game, to hold the newer list of materials",
  };

  test('every one is laid out in every theme, within the most a window may be', () => {
    for (const theme of themes())
      for (const { window: name, preview } of ALL) {
        const drawn = renderPreview(name, preview, { theme: theme.name });
        const where = `${name}: ${preview} in ${theme.name}`;
        assert.ok(drawn.canvas.parts.length > 0, `${where} draws something`);
        if (BIGGER[name] !== undefined && drawn.boxes.length === 0) continue; // a sheet of the game's own, by hand
        assert.ok(
          drawn.canvas.width <= MOST_WINDOW[0] && drawn.canvas.height <= MOST_WINDOW[1],
          where,
        );
      }
  });

  test('a window naming its theme keeps it; one naming none is drawn in the one asked for', () => {
    assert.equal(renderPreview('notice', 'words', { theme: 'dark' }).theme, 'dark');
    assert.equal(renderPreview('notice', 'in stone').theme, 'stone', "the preview's own");
    assert.equal(
      renderPreview('notice', 'in stone', { theme: 'scroll' }).theme,
      'scroll',
      'the one asked for over it',
    );
    // The classic looks are the standard's, whatever is asked.
    assert.equal(renderPreview('confirmation', 'plain', { theme: 'dark' }).theme, 'standard');
    assert.deepEqual(
      renderPreview('confirmation', 'plain', { theme: 'dark' }).canvas,
      renderPreview('confirmation', 'plain').canvas,
    );
    // A sheet drawn by hand has no theme and no boxes.
    const atlas = renderPreview('runic atlas', 'a page of runes, one chosen');
    assert.equal(atlas.theme, undefined);
    assert.deepEqual(atlas.boxes, []);
    const laid = renderPreview('widgets', 'tabs');
    assert.equal(laid.pages, 3);
    assert.equal(laid.boxes[0]?.kind, 'window');
  });

  test('renderAll draws every one; a preview not there, or one drawing nothing, is a mistake', () => {
    assert.equal(renderAll().length, previewSets().flatMap((set) => set.previews).length);
    assert.throws(
      () => renderPreview('notice', 'no such'),
      /no preview "no such" of the window "notice"/,
    );
    previews('ui test nothing', { nothing: () => undefined });
    assert.throws(() => renderPreview('ui test nothing', 'nothing'), /drew nothing/);
  });
});

describe('buttons that lead to another preview', () => {
  /** A window of a button for each value given, in a row. */
  const buttons = (...values: unknown[]) =>
    window({}, text('Which?'), ...values.map((value) => button(value, { label: String(value) })));
  /** Each button's name, as the server is given it, by what it stands for. */
  const nameOf = (drawn: ReturnType<typeof renderPreview>, value: unknown) =>
    Object.entries(drawn.stands).find(([, words]) => words === JSON.stringify(value))?.[0] ?? '';

  test('by what a button stands for: a preview of the same window, or of another; a button not named leads nowhere', () => {
    previews('ui test other', { start: () => buttons('ok') });
    previews('ui test flow', {
      offer: {
        draw: () => buttons('accept', 'decline', 3, 'close'),
        leads: {
          accept: 'under way',
          decline: { window: 'ui test other', preview: 'start' },
          3: 'reward',
        },
      },
      'under way': () => buttons('done'),
      reward: () => buttons('ok'),
    });
    const drawn = renderPreview('ui test flow', 'offer');
    assert.deepEqual(drawn.leads[nameOf(drawn, 'accept')], {
      window: 'ui test flow',
      preview: 'under way',
    });
    assert.deepEqual(drawn.leads[nameOf(drawn, 'decline')], {
      window: 'ui test other',
      preview: 'start',
    });
    assert.deepEqual(drawn.leads[nameOf(drawn, 3)], { window: 'ui test flow', preview: 'reward' });
    assert.equal(drawn.leads[nameOf(drawn, 'close')], undefined, 'not named: it leads nowhere');
    assert.deepEqual(renderPreview('ui test flow', 'reward').leads, {}, 'no leads said: none');
    assert.deepEqual(
      previewCatalogue()
        .windows.find((one) => one.window === 'ui test flow')
        ?.previews.map((one) => one.leads),
      [['reward', 'under way', 'ui test other: start'], undefined, undefined],
      'the catalogue names where each leads (a number first, as JavaScript orders keys)',
    );
  });

  test("a confirmation's buttons, true and false, keyed by their words", () => {
    previews('ui test ashore', { stayed: () => buttons('ok') });
    previews('ui test agreed', {
      asked: {
        draw: () => confirmDialog({ text: 'Cross the lake?' }),
        leads: { true: 'crossed', false: { window: 'ui test ashore', preview: 'stayed' } },
      },
      crossed: () => buttons('ok'),
    });
    const drawn = renderPreview('ui test agreed', 'asked');
    assert.deepEqual(drawn.leads[nameOf(drawn, true)], {
      window: 'ui test agreed',
      preview: 'crossed',
    });
    assert.deepEqual(drawn.leads[nameOf(drawn, false)], {
      window: 'ui test ashore',
      preview: 'stayed',
    });
  });

  test('a function of what was pressed, for buttons standing for more than a word; one that throws leads nowhere', () => {
    previews('ui test chosen', {
      list: {
        draw: () => buttons({ pick: 1 }, { pick: 2 }, { pick: 3 }),
        leads: (pressed) => {
          const pick = (pressed as { pick: number }).pick;
          if (pick === 3) throw new Error('no third');
          return pick === 1 ? 'first' : undefined;
        },
      },
      first: () => buttons('back'),
    });
    const drawn = renderPreview('ui test chosen', 'list');
    assert.deepEqual(Object.values(drawn.leads), [{ window: 'ui test chosen', preview: 'first' }]);
    assert.deepEqual(
      previewCatalogue()
        .windows.find((one) => one.window === 'ui test chosen')
        ?.previews.find((one) => one.name === 'list')?.leads,
      [],
      "a function's are known only once drawn",
    );
  });

  test('a lead to a preview not declared is marked, and the checker says so', () => {
    previews('ui test broken', {
      start: { draw: () => buttons('go', 'stay'), leads: { go: 'nowhere', stay: 'start' } },
    });
    const drawn = renderPreview('ui test broken', 'start');
    assert.deepEqual(drawn.leads[nameOf(drawn, 'go')], {
      window: 'ui test broken',
      preview: 'nowhere',
      missing: true,
    });
    const found = checkWindow(drawn).filter((finding) => finding.rule === 'lead');
    assert.equal(found.length, 1);
    assert.equal(found[0]?.severity, 'error');
    assert.match(found[0]?.message ?? '', /"nowhere" of the window "ui test broken"/);
    assert.ok(found[0]?.at, 'with where the button is');
  });
});

describe('the catalogue', () => {
  test('every window with its previews, and every theme, as plain data; its version goes up as they are declared', () => {
    const before = previewCatalogue();
    assert.deepEqual(JSON.parse(JSON.stringify(before)), before);
    const notice = before.windows.find((one) => one.window === 'notice');
    assert.deepEqual(notice?.previews, [
      { name: 'words' },
      { name: "the client's words" },
      { name: 'in stone', theme: 'stone' },
    ]);
    assert.match(notice?.file ?? '', /component-previews\.ts$/);
    assert.deepEqual(
      before.themes.map((one) => one.name),
      themes().map((one) => one.name),
    );
    previews('ui test window', { one: () => window({}, text(sample.words(1))) });
    const after = previewCatalogue();
    assert.ok(after.version > before.version);
    previews('ui test window', { two: () => window({}, text('two')) });
    assert.deepEqual(
      previewCatalogue()
        .windows.find((one) => one.window === 'ui test window')
        ?.previews.map((one) => one.name),
      ['two'],
      'declared again, its previews are those last declared',
    );
  });

  test('the server reaches it without importing the scripts', () => {
    assert.equal(WINDOWS_BRIDGE, Symbol.for('uojs.windows'));
    const bridge = (globalThis as { [WINDOWS_BRIDGE]?: WindowsBridge })[WINDOWS_BRIDGE];
    assert.ok(bridge);
    assert.equal(bridge.catalogue().version, previewCatalogue().version);
    assert.deepEqual(bridge.render('ask', 'plain').canvas, renderPreview('ask', 'plain').canvas);
  });

  test('sample state is the same every time', () => {
    assert.deepEqual(sample.goods(12), sample.goods(12));
    assert.equal(sample.goods(12)[8]?.name, 'a dagger (2)');
    assert.deepEqual(sample.names(3), ['Lyra', 'Bram', 'Odessa']);
    assert.deepEqual(sample.hues(3, 5), [5, 6, 7]);
    assert.equal(sample.good({ name: 'a long name' }).name, 'a long name');
  });
});

describe('every preview, as the client is sent it', () => {
  for (const { window: name, preview } of ALL)
    test(`${name}: ${preview}`, () => {
      const s = scene();
      const pat = s.person(1, 'Pat', 30, 30);
      const who = s.scripts.being(pat);
      const { canvas } = renderPreview(name, preview);
      let answered = false;
      who.showThen(canvas, () => void (answered = true));
      const [serial, open] = [...pat.gumps.entries()].at(-1) ?? assert.fail('it was not shown');
      answerGump(pat, serial, open.typeId, { button: 0, switches: [], text: new Map() });
      assert.equal(answered, true);
    });
});
