import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { parseLayout, renderGump, type RenderedPart } from '@uojs/protocol/gump-render';
import { renderPreview } from '../scripts/game/_ui/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { fixtureAssets } from './support/gump-art.ts';
import '../web/windows-data.js';

/**
 * The panel's Windows page, without a browser: what it works out besides
 * drawing (server/web/windows-data.js, loaded before app.js as
 * `UojsWindows`), run on windows drawn by the panel's renderer from the
 * tests' made-up art (support/gump-art.ts): which windows match a search,
 * what is under the pointer, what a press does, what the inspector says of
 * a part, which art and hues match a search, and what is copied.
 */

interface View {
  page: number;
  checked: Record<number, boolean>;
  pressed?: number;
}
interface Lead {
  window: string;
  preview: string;
  missing?: true;
}
interface Preview {
  window?: string;
  buttons: { id: number; value: string; stands?: string; leads?: Lead }[];
  entries: string[];
  checks: string[];
  boxes: {
    kind: string;
    name?: string;
    x: number;
    y: number;
    width: number;
    height: number;
    depth: number;
  }[];
}
interface Finding {
  rule: string;
  severity: 'error' | 'warning';
  page?: number;
  at?: { x: number; y: number; width: number; height: number };
}
interface Windows {
  findWindows(
    windows: readonly { window: string; description?: string; previews: { name: string }[] }[],
    typed: string,
  ): { window: string; previews: { name: string }[] }[];
  previewPath(window: string, preview: string, theme?: string): string;
  checksPath(window: string, preview: string, theme?: string): string;
  sortFindings<T extends Finding>(findings: readonly T[], page: number): T[];
  checkSummary(check: { errors: number; warnings: number; withArt: boolean } | null): string;
  pagesOf(parts: readonly RenderedPart[]): number[];
  partAt(parts: readonly RenderedPart[], x: number, y: number): RenderedPart | undefined;
  freshView(parts: readonly RenderedPart[]): View;
  press(
    view: View,
    part: RenderedPart,
    parts: readonly RenderedPart[],
  ): { view: View; answer?: number };
  buttonValue(preview: Preview, id: number): string | undefined;
  buttonLead(preview: Preview, id: number): Lead | undefined;
  leadWords(lead: Lead, window: string): string;
  followTrail(
    trail: readonly { window: string; preview: string }[],
    to: { window: string; preview: string },
    led: boolean,
  ): { window: string; preview: string }[];
  describePart(
    part: RenderedPart,
    preview: Preview,
    commands: string[][],
    view: View,
  ): [string, string][];
  partLine(part: RenderedPart): string;
  expandRuns(runs: [number, number][]): number[];
  frameSets(ids: readonly number[], sizes: readonly [number, number][] | null): number[];
  parseSearch(typed: string): Record<string, unknown>;
  artMatching(ids: readonly number[], typed: string, names?: readonly string[]): number[];
  rgbOf(color: number): [number, number, number];
  hueInfo(
    colors: Uint16Array | undefined,
    names: readonly string[],
    hue: number,
  ):
    | {
        hue: number;
        name: string;
        shades: { color: number; rgb: string }[];
        color: number;
        rgb: string;
      }
    | undefined;
  huesMatching(count: number, names: readonly string[], typed: string): number[];
  gumpCopies(id: number, options?: { frame?: boolean; pair?: boolean }): [string, string][];
  itemCopies(id: number, hue?: number): [string, string][];
  hueCopies(info: { hue: number; rgb: string }): [string, string][];
}

const W = (globalThis as unknown as { UojsWindows: Windows }).UojsWindows;

/** A window with a frame, a button that answers, a page of ticks and round buttons and one that turns, and a second page. */
const LAYOUT =
  '{ resizepic 0 0 5054 300 200 }{ button 250 160 4005 4007 1 0 7 }' +
  '{ page 1 }{ checkbox 10 40 210 211 0 1 }{ radio 40 40 208 209 1 2 }{ radio 60 40 208 209 0 3 }' +
  '{ button 100 100 4005 4007 0 2 0 }{ textentry 10 70 120 20 0 1 1 }' +
  '{ page 2 }{ text 10 60 0 0 }';
const LINES = ['On the second page', 'typed'];
const SAMPLE: Preview = {
  buttons: [{ id: 7, value: 'okay' }],
  entries: ['name'],
  checks: ['tick', 'left', 'right'],
  boxes: [
    { kind: 'window', x: 0, y: 0, width: 300, height: 200, depth: 0 },
    { kind: 'row', name: 'choices', x: 5, y: 35, width: 80, height: 30, depth: 2 },
  ],
};
const drawn = (view?: View) =>
  renderGump(
    LAYOUT,
    LINES,
    fixtureAssets(),
    view ? { page: view.page, checked: view.checked } : {},
  );
const kindAt = (parts: readonly RenderedPart[], x: number, y: number) =>
  W.partAt(parts, x, y)?.kind;

describe("the Windows page's plumbing", () => {
  test('a button that leads on: where to, in words, and the trail of previews followed', () => {
    const preview: Preview = {
      ...SAMPLE,
      window: 'quest',
      buttons: [
        { id: 7, value: 'okay', stands: '"accept"', leads: { window: 'quest', preview: 'reward' } },
        { id: 8, value: 'no', leads: { window: 'shop', preview: 'goods', missing: true } },
      ],
    };
    assert.deepEqual(W.buttonLead(preview, 7), { window: 'quest', preview: 'reward' });
    assert.equal(W.buttonLead(preview, 9), undefined);
    assert.equal(W.leadWords({ window: 'quest', preview: 'reward' }, 'quest'), '“reward”');
    assert.equal(W.leadWords({ window: 'shop', preview: 'goods' }, 'quest'), '“shop: goods”');
    const button = drawn().parts.find((part) => part.kind === 'button' && part.id === 7);
    assert.ok(button);
    assert.deepEqual(
      W.describePart(button, preview, [], W.freshView(drawn().parts)).find(
        ([label]) => label === 'Leads to',
      ),
      ['Leads to', '“reward”'],
    );
    const step = (p: string) => ({ window: 'quest', preview: p });
    let trail = W.followTrail([], step('offer'), false);
    trail = W.followTrail(trail, step('under way'), true);
    trail = W.followTrail(trail, step('reward'), true);
    assert.deepEqual(
      trail.map((one) => one.preview),
      ['offer', 'under way', 'reward'],
    );
    assert.deepEqual(
      W.followTrail(trail, step('under way'), true).map((one) => one.preview),
      ['offer', 'under way'],
      'back along the trail',
    );
    assert.deepEqual(
      W.followTrail(trail, step('other'), false).map((one) => one.preview),
      ['other'],
      'chosen from the list: a trail of its own',
    );
  });

  test('the windows matching a search: by window, or by a preview alone', () => {
    const windows = [
      {
        window: 'confirmation',
        description: 'confirm()',
        previews: [{ name: 'plain' }, { name: 'accept' }],
      },
      { window: 'notice', previews: [{ name: 'words' }, { name: 'in stone' }] },
    ];
    assert.deepEqual(W.findWindows(windows, ''), windows);
    assert.deepEqual(
      W.findWindows(windows, 'CONFIRM').map((set) => set.previews.length),
      [2],
    );
    assert.deepEqual(W.findWindows(windows, 'stone'), [
      { window: 'notice', previews: [{ name: 'in stone' }] },
    ]);
    assert.deepEqual(W.findWindows(windows, 'nothing'), []);
    assert.equal(
      W.previewPath('vendor list', 'thirty goods, page 2', 'dark'),
      '/api/windows/preview?window=vendor+list&preview=thirty+goods%2C+page+2&theme=dark',
    );
    assert.equal(W.previewPath('a', 'b', ''), '/api/windows/preview?window=a&preview=b');
  });

  test("the checker's findings: errors first, then the page shown, then top to bottom", () => {
    assert.equal(
      W.checksPath('a b', 'c', 'dark'),
      '/api/windows/checks?window=a+b&preview=c&theme=dark',
    );
    const at = (y: number) => ({ x: 0, y, width: 10, height: 10 });
    const findings: Finding[] = [
      { rule: 'low', severity: 'warning', at: at(5) },
      { rule: 'other page', severity: 'error', page: 2, at: at(1) },
      { rule: 'lower', severity: 'error', page: 1, at: at(50) },
      { rule: 'every page', severity: 'error', at: at(20) },
      { rule: 'nowhere', severity: 'warning' },
    ];
    assert.deepEqual(
      W.sortFindings(findings, 1).map((f) => f.rule),
      ['every page', 'lower', 'other page', 'nowhere', 'low'],
    );
    assert.deepEqual(
      W.sortFindings(findings, 2).map((f) => f.rule),
      ['other page', 'every page', 'lower', 'nowhere', 'low'],
    );
    assert.equal(
      W.checkSummary({ errors: 2, warnings: 1, withArt: true }),
      "2 errors, 1 warning, checked with your client's art and words",
    );
    assert.equal(
      W.checkSummary({ errors: 0, warnings: 0, withArt: false }),
      "Nothing found, checked without the client's art (no client folder)",
    );
    assert.equal(W.checkSummary(null), '');
  });

  test('what is under the pointer: what does something before what it lies on, and nothing outside', () => {
    const { parts } = drawn();
    assert.deepEqual(W.pagesOf(parts), [1, 2]);
    assert.equal(kindAt(parts, 12, 42), 'checkbox');
    assert.equal(kindAt(parts, 150, 20), 'resizepic');
    assert.equal(kindAt(parts, 20, 75), 'textentry');
    assert.equal(kindAt(parts, 500, 500), undefined);
    // The second page's words are not under the pointer on the first.
    assert.equal(kindAt(parts, 12, 62), 'resizepic');
    assert.deepEqual(
      W.pagesOf(renderGump('{ resizepic 0 0 5054 100 100 }', [], fixtureAssets()).parts),
      [1],
    );
  });

  test('pressing as the client would: pages turn, ticks change, one round button of a group, an answer', () => {
    const first = drawn();
    let view = W.freshView(first.parts);
    assert.deepEqual(view, { page: 1, checked: {}, pressed: undefined });
    const part = (x: number, y: number): RenderedPart => {
      const found = W.partAt(drawn(view).parts, x, y);
      assert.ok(found);
      return found;
    };
    // The tick, on and off again.
    view = W.press(view, part(12, 42), first.parts).view;
    assert.deepEqual(view.checked, { 1: true });
    assert.equal(drawn(view).parts.find((p) => p.id === 1 && p.kind === 'checkbox')?.on, true);
    // The other round button: chosen, and the first not.
    view = W.press(view, part(62, 42), first.parts).view;
    assert.deepEqual(view.checked, { 1: true, 2: false, 3: true });
    const radios = drawn(view).parts.filter((p) => p.kind === 'radio');
    assert.deepEqual(
      radios.map((p) => p.on),
      [false, true],
    );
    // The button that answers: the window would close with its number, and nothing else changes.
    const answered = W.press(view, part(252, 162), first.parts);
    assert.equal(answered.answer, 7);
    assert.deepEqual(answered.view.checked, view.checked);
    assert.equal(W.buttonValue(SAMPLE, 7), '“okay”');
    assert.equal(
      W.buttonValue({ ...SAMPLE, buttons: [{ id: 7, value: 'okay', stands: '{"buy":3}' }] }, 7),
      '{"buy":3}',
      "the script's own value, where the server says it",
    );
    // The page button: to page 2, where the words are.
    view = W.press(view, part(102, 102), first.parts).view;
    assert.equal(view.page, 2);
    assert.equal(kindAt(drawn(view).parts, 12, 62), 'text');
  });

  test('what the inspector says of a part, and of the boxes it was laid out in', () => {
    const { parts } = drawn();
    const commands = parseLayout(LAYOUT);
    const view = W.freshView(parts);
    const facts = (x: number, y: number) =>
      Object.fromEntries(
        W.describePart(W.partAt(parts, x, y) as RenderedPart, SAMPLE, commands, view),
      );
    const tick = facts(12, 42);
    assert.equal(tick['Kind'], 'Tick box (checkbox)');
    assert.equal(tick['Place'], '10, 40');
    assert.equal(tick['Size'], '18 × 18');
    assert.equal(tick['Page'], 'Page 1');
    assert.equal(tick['State'], 'Off');
    assert.equal(tick['Stands for'], '“tick”');
    assert.equal(tick['Sent as'], '{ checkbox 10 40 210 211 0 1 }');
    assert.match(tick['Laid out in'] ?? '', /^choices \(row\) at 5, 35, 80 × 30; window at 0, 0/);
    const okay = facts(252, 162);
    assert.equal(okay['Page'], 'Every page');
    assert.equal(okay['Does'], 'Answers with “okay”');
    assert.equal(facts(102, 102)['Does'], 'Turns to page 2');
    assert.equal(facts(42, 42)['State'], 'On, group 0');
    assert.equal(facts(20, 75)['Stands for'], '“name”');
    assert.equal(facts(20, 75)['Text'], 'typed');
    assert.equal(W.partLine(W.partAt(parts, 252, 162) as RenderedPart), 'Button 7');
  });

  test('a real preview: the inspector tells what each of its buttons stands for in the script', () => {
    const preview = renderPreview('confirmation', 'plain');
    const laid = canvasLayout(preview.canvas, undefined);
    const data: Preview = {
      buttons: [...laid.buttons].map(([id, value]) => ({
        id,
        value,
        stands: preview.stands[value] as string,
      })),
      entries: laid.entries,
      checks: laid.checks,
      boxes: [...preview.boxes],
    };
    const layout = laid.layout.toString();
    const { parts } = renderGump(layout, laid.layout.lines, fixtureAssets());
    const buttons = parts.filter((part) => part.kind === 'button');
    assert.ok(buttons.length >= 2);
    for (const button of buttons) {
      const at = W.partAt(parts, button.x + 1, button.y + 1);
      assert.equal(at?.index, button.index);
      const does = Object.fromEntries(
        W.describePart(button, data, parseLayout(layout), W.freshView(parts)),
      )['Does'];
      // A confirmation's buttons stand for yes and no.
      assert.match(does ?? '', /^Answers with (true|false)$/);
      assert.equal(does, `Answers with ${preview.stands[laid.buttons.get(button.id ?? -1) ?? '']}`);
      assert.equal(W.press(W.freshView(parts), button, parts).answer, button.id);
    }
  });

  test('the art browsers: numbers, ranges and names; frames; what is copied', () => {
    const ids = W.expandRuns([
      [3000, 3008],
      [4005, 4007],
      [9000, 9000],
    ]);
    assert.equal(ids.length, 13);
    // Nine in a row that fit: the top three as tall as each other, the left three as wide, and so on.
    const fits: [number, number][] = [
      [10, 10],
      [20, 10],
      [10, 10],
      [10, 30],
      [20, 30],
      [10, 30],
      [10, 10],
      [20, 10],
      [10, 10],
      [28, 20],
      [28, 20],
      [28, 20],
      [1, 4],
    ];
    assert.deepEqual(W.frameSets(ids, fits), [3000]);
    const misfit = fits.map((size, i) => (i === 5 ? ([12, 30] as [number, number]) : size));
    assert.deepEqual(
      W.frameSets(ids, misfit),
      [],
      'the right side is not as wide all the way down',
    );
    assert.deepEqual(W.frameSets(ids, null), [], 'none until the sizes are known');
    const icons = W.expandRuns([[100, 108]]);
    assert.deepEqual(
      W.frameSets(
        icons,
        icons.map(() => [44, 44]),
      ),
      [],
      'nine of one size are a row of icons',
    );
    assert.deepEqual(W.parseSearch(''), { kind: 'all' });
    assert.deepEqual(W.parseSearch(' 0x2436 '), { kind: 'number', id: 9270 });
    assert.deepEqual(W.parseSearch('9100-9000'), { kind: 'range', from: 9000, to: 9100 });
    assert.deepEqual(W.parseSearch('0x100 to 0x1ff'), { kind: 'range', from: 256, to: 511 });
    assert.deepEqual(W.parseSearch('Silver  Lamp'), { kind: 'words', words: ['silver', 'lamp'] });
    assert.deepEqual(W.artMatching(ids, '4006'), [4006, 4007, 9000]);
    assert.deepEqual(W.artMatching(ids, '3007-4005'), [3007, 3008, 4005]);
    assert.deepEqual(W.artMatching(ids, 'frame'), [], 'pictures have no names');
    const items = [0x0a25, 0x0f52, 0x0fab];
    const names = ['lantern', 'dagger', 'dye tub'];
    assert.deepEqual(W.artMatching(items, 'TUB', names), [0x0fab]);
    assert.deepEqual(W.artMatching(items, '0xf00-0xfff', names), [0x0f52, 0x0fab]);
    assert.deepEqual(W.gumpCopies(9270, { frame: true, pair: false }), [
      ['Number', '9270'],
      ['Hex', '0x2436'],
      ['As a frame', '{ resize: 9270 }'],
      ['As a picture', '{ picture: 9270 }'],
      ['As tiled', '{ tiled: 9270 }'],
    ]);
    assert.deepEqual(W.gumpCopies(4005, { pair: true }).at(-1), ['As a button', '[4005, 4006]']);
    assert.deepEqual(W.itemCopies(0x0fab, 0x21).at(-1), [
      'As item art',
      'item(0xfab, { hue: 0x21 })',
    ]);
    assert.deepEqual(W.itemCopies(0x0fab).at(-1), ['As item art', 'item(0xfab)']);
  });

  test('the hue browser: a hue’s 32 shades and colour, found by number, range or name; copied as a tone', () => {
    const colors = fixtureAssets().hues();
    assert.ok(colors);
    const names = Array.from({ length: colors.length / 32 }, (_, i) =>
      i === 0x20 ? 'Bright Red' : `hue ${i + 1}`,
    );
    const info = W.hueInfo(colors, names, 0x21);
    assert.ok(info);
    assert.equal(info.name, 'Bright Red');
    assert.equal(info.shades.length, 32);
    assert.equal(info.shades[5]?.color, colors[0x20 * 32 + 5]);
    assert.deepEqual(W.rgbOf(0x7fff), [255, 255, 255]);
    assert.deepEqual(W.rgbOf(0x7c00), [255, 0, 0]);
    assert.equal(info.rgb, info.shades[22]?.rgb);
    assert.match(info.rgb, /^#[0-9a-f]{6}$/);
    assert.equal(W.hueInfo(colors, names, 0), undefined);
    assert.equal(W.hueInfo(colors, names, colors.length / 32 + 1), undefined);
    assert.deepEqual(W.huesMatching(3000, names, '33'), [33]);
    assert.deepEqual(W.huesMatching(3000, names, '10-12'), [10, 11, 12]);
    assert.deepEqual(W.huesMatching(3000, names, 'bright red'), [0x21]);
    assert.deepEqual(W.huesMatching(3000, names, '4000'), []);
    assert.deepEqual(W.hueCopies(info).at(-1), ['As a tone', `{ hue: 0x21, rgb: '${info.rgb}' }`]);
  });
});
