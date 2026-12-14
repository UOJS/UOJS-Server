import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import { renderGump } from '@uojs/protocol/gump-render';
import { hueColour } from '../src/admin/window-art.ts';
import {
  buildWindowChecksApi,
  checkWindowPreview,
  checkWindowPreviewAside,
} from '../src/admin/window-checks.ts';
import { withClientWords } from '../src/admin/client-words.ts';
import { ClientArt } from '../src/world/client-art.ts';
import type { ServerContext } from '../src/network/connection.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import {
  Sheet,
  WINDOWS_BRIDGE,
  checkAll,
  checkPreview,
  checkTheme,
  checkWindow,
  colourMarkup,
  contrast,
  pickSkill,
  previewSets,
  previews,
  skillGroups,
  skillsOfEra,
  standard,
  text,
  useWorldEra,
  window,
  type CheckOptions,
  type CheckRule,
  type Finding,
} from '../scripts/game/_ui/index.ts';
import { fixtureArt, fixtureAssets, writeFixtureFolder } from './support/gump-art.ts';
import { scene } from './support/scene.ts';
import { testMetrics } from './support/test-metrics.ts';
import { errorsOf, everyOne } from './support/ui-checks.ts';

/**
 * The layout checker (scripts/game/_ui/checker.ts, and the server's side,
 * src/admin/window-checks.ts): a window made for each rule is found out by
 * it, and one made right is not; every preview the game declares, in every
 * theme, has no error (those listed below are the game's own windows as it
 * draws them, or the tests' made-up art); and, where there is a client
 * folder, the same against the client's own fonts and art.
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

const rules = (found: readonly Finding[]): CheckRule[] => found.map((f) => f.rule);
const sheetOf = (width = 200, height = 120, frame = 0): Sheet<string> =>
  new Sheet<string>({ width, height, frame });
const check = (sheet: Sheet<unknown>, options: CheckOptions = {}): Finding[] =>
  checkWindow({ canvas: sheet.canvas() }, options);
const only = (found: readonly Finding[], rule: CheckRule): Finding[] =>
  found.filter((f) => f.rule === rule);

describe('each rule finds what it is for', () => {
  test('overflow: a line of words wider than the box it was laid out in (an error), naming the box', () => {
    const laid = window({ width: 90, frame: 0 }, text('Words far too long for this'));
    const found = only(
      checkWindow({ canvas: laid.canvas(), boxes: laid.boxes, theme: laid.theme }),
      'overflow',
    );
    assert.equal(found.length, 1);
    assert.equal(found[0]?.severity, 'error');
    assert.equal(found[0]?.node, 'text');
    assert.equal(found[0]?.part, 0);
    assert.match(found[0]?.message ?? '', /are \d+ pixels wide in a box of 90/);
    // Cut short, or wrapped, it fits.
    const cropped = window(
      { width: 90, frame: 0 },
      text('Words far too long for this', { crop: true }),
    );
    assert.deepEqual(rules(checkWindow({ canvas: cropped.canvas(), boxes: cropped.boxes })), []);
    // Cut off by the client at its box (a cropped line), it reaches no further than the box.
    const clipped = sheetOf(200, 60).cropped(150, 10, 40, 17, 'Words far too long for this');
    assert.deepEqual(rules(check(clipped)), []);
    assert.deepEqual(rules(check(sheetOf(200, 60).text(150, 10, 'Words far too long for this'))), [
      'outside',
    ]);
  });

  test('cut-off: markup with more lines than its box shows (unless it scrolls); a line is 18', () => {
    const words = 'one two three four five six seven eight nine ten';
    const cut = check(sheetOf().html(0, 0, 60, 18, words));
    assert.deepEqual(rules(cut), ['cut-off']);
    assert.match(cut[0]?.message ?? '', /the client shows 1 and cuts the rest/);
    assert.deepEqual(rules(check(sheetOf().html(0, 0, 60, 18, words, { scroll: true }))), []);
    assert.deepEqual(rules(check(sheetOf().html(0, 0, 200, 18, 'one line'))), []);
  });

  test('colour-box: a box of one colour taller than the client fills; sheet.colour gives it the lines it needs', () => {
    const plain = check(
      sheetOf().add({ x: 0, y: 0, words: '<BODY BGCOLOR=#102030> </BODY>', width: 50, height: 40 }),
    );
    assert.deepEqual(rules(plain), ['colour-box']);
    assert.match(plain[0]?.message ?? '', /fills only its top 22 pixels/);
    assert.deepEqual(rules(check(sheetOf().colour(0, 0, 50, 40, '#102030'))), []);
    assert.deepEqual(rules(check(sheetOf().colour(0, 0, 50, 22, '#102030'))), []);
    assert.equal(colourMarkup('#102030', 22), '<BODY BGCOLOR=#102030> </BODY>');
    assert.equal(colourMarkup('#102030', 41), '<BODY BGCOLOR=#102030> <BR> <BR> </BODY>');
  });

  test("the client fills a colour box's backing behind its lines only: so many lines, filled to the foot", () => {
    const assets = fixtureAssets();
    const filled = (words: string, height: number): number => {
      const drawn = renderGump(`{ htmlgump 0 0 40 ${height} 0 0 0 }`, [words], assets, {
        width: 40,
        height,
      });
      let rows = 0;
      for (let y = 0; y < height; y++) if ((drawn.data[(y * 40 + 20) * 4 + 3] ?? 0) > 0) rows++;
      return rows;
    };
    assert.equal(filled('<BODY BGCOLOR=#00FF00> </BODY>', 60), 22, 'one line: 18 and 4');
    assert.equal(filled(colourMarkup('#00ff00', 60), 60), 60);
    assert.equal(filled(colourMarkup('#00ff00', 12), 12), 12);
  });

  test('overlap: things to press over one another (an error), seen together; on pages of their own they are not', () => {
    const found = check(sheetOf().button(10, 10, 'a').check(20, 15, 'b'));
    assert.deepEqual(rules(found), ['overlap', 'label']);
    assert.equal(found[0]?.other, 1);
    const paged = sheetOf()
      .page(1)
      .button(10, 10, 'a')
      .turn(60, 10, 2)
      .page(2)
      .button(10, 10, 'b')
      .turn(60, 10, 1);
    assert.deepEqual(
      rules(check(paged)).filter((r) => r === 'overlap'),
      [],
    );
  });

  test("outside and under-frame: past the window's edge (an error; art a warning), on its frame's border (a warning)", () => {
    assert.deepEqual(
      only(check(sheetOf().button(190, 10, 'a', undefined, { tooltip: 1 })), 'outside').map(
        (f) => f.severity,
      ),
      ['error'],
    );
    assert.deepEqual(
      only(check(sheetOf().picture(-10, 0, 4005)), 'outside').map((f) => f.severity),
      ['warning'],
    );
    const framed = check(sheetOf(200, 120, 5054).text(2, 2, 'Hi'));
    assert.deepEqual(rules(framed), ['under-frame']);
    assert.deepEqual(rules(check(sheetOf(200, 120, 5054).text(20, 20, 'Hi'))), []);
  });

  test('fade-order: words and buttons laid out before a see-through patch over them (ClassicUO fades them); after it, none', () => {
    const before_ = check(sheetOf().text(10, 10, 'Faded').alpha(0, 0, 100, 40));
    assert.deepEqual(rules(before_), ['fade-order']);
    assert.equal(before_[0]?.severity, 'error');
    assert.equal(before_[0]?.other, 1);
    assert.deepEqual(rules(check(sheetOf().alpha(0, 0, 100, 40).text(10, 10, 'Clear'))), []);
    assert.deepEqual(
      only(check(sheetOf().picture(0, 0, 4005).alpha(0, 0, 100, 40)), 'fade-order').map(
        (f) => f.severity,
      ),
      ['warning'],
    );
    // Markup is not faded by the client, nor is what is under a patch elsewhere.
    assert.deepEqual(
      rules(check(sheetOf().html(0, 0, 90, 18, 'Not faded').alpha(0, 0, 100, 40))),
      [],
    );
    assert.deepEqual(rules(check(sheetOf().text(10, 90, 'Apart').alpha(0, 0, 100, 40))), []);
  });

  test('radio-split, duplicate-id and turn-page', () => {
    const split = sheetOf()
      .radio(10, 10, 'a', { group: 1 })
      .radio(40, 10, 'b', { group: 2 })
      .radio(70, 10, 'c', { group: 1 });
    assert.deepEqual(rules(check(split)), ['radio-split']);
    const twice = sheetOf()
      .button(10, 10, 'a', undefined, { id: 5, tooltip: 1 })
      .button(10, 50, 'b', undefined, { id: 5, tooltip: 1 });
    assert.deepEqual(rules(check(twice)), ['duplicate-id']);
    // The numbers buttons say are set aside first, wherever drawn: one with no number before one
    // numbered 1 is sent as 2, as the server numbers them, so they share nothing.
    const taken = sheetOf()
      .button(10, 10, 'a', undefined, { tooltip: 1 })
      .button(10, 50, 'b', undefined, { id: 1, tooltip: 1 });
    assert.deepEqual(rules(check(taken)), []);
    // Two with no number before 1 and 2 take 3 and 4: still nothing shared.
    const around = sheetOf(200, 200)
      .button(10, 10, 'a', undefined, { tooltip: 1 })
      .button(10, 50, 'b', undefined, { tooltip: 1 })
      .button(10, 90, 'c', undefined, { id: 2, tooltip: 1 })
      .button(10, 130, 'd', undefined, { id: 1, tooltip: 1 });
    assert.deepEqual(rules(check(around)), []);
    // Numbered first, the one with no number takes the next.
    const apart = sheetOf()
      .button(10, 10, 'a', undefined, { id: 1, tooltip: 1 })
      .button(10, 50, 'b', undefined, { tooltip: 1 });
    assert.deepEqual(rules(check(apart)), []);
    // Numbered 0, each closes the window as a right-click does: any number of them mean the same.
    const closes = sheetOf()
      .button(10, 10, 'back', undefined, { id: 0, tooltip: 1 })
      .button(10, 50, 'keep', undefined, { id: 0, tooltip: 1 });
    assert.deepEqual(rules(check(closes)), []);
    const nowhere = sheetOf().text(40, 10, 'Next').turn(10, 10, 3).page(1).page(2);
    const found = check(nowhere);
    assert.deepEqual(rules(found), ['turn-page']);
    assert.match(found[0]?.message ?? '', /page 3, which the window does not have \(it has 1, 2\)/);
  });

  test('packet: too big for the compressed packet is an error; for the plain one, or near it, a warning', () => {
    const at = (sent: { plain: number; compressed: number }) =>
      check(sheetOf(), { sent }).map((f) => [f.rule, f.severity]);
    assert.deepEqual(at({ plain: 70_000, compressed: 66_000 }), [['packet', 'error']]);
    assert.deepEqual(at({ plain: 70_000, compressed: 9_000 }), [['packet', 'warning']]);
    assert.deepEqual(at({ plain: 50_000, compressed: 9_000 }), [['packet', 'warning']]);
    assert.deepEqual(at({ plain: 40_000, compressed: 9_000 }), []);
  });

  test('label: a button of a picture alone; words beside it, a tooltip or a picture of words is enough', () => {
    assert.deepEqual(rules(check(sheetOf().button(10, 10, 'a'))), ['label']);
    assert.deepEqual(rules(check(sheetOf().button(10, 10, 'a').text(43, 12, 'Go'))), []);
    assert.deepEqual(rules(check(sheetOf().text(10, 12, 'Go').button(40, 10, 'a'))), []);
    assert.deepEqual(
      rules(check(sheetOf().button(10, 10, 'a', undefined, { tooltip: 1011036 }))),
      [],
    );
    assert.deepEqual(rules(check(sheetOf().button(10, 10, 'a', [247, 248]))), [], 'OKAY is words');
    assert.deepEqual(rules(check(sheetOf().button(10, 10, 'a').text(150, 12, 'Far'))), ['label']);
  });

  test('short-line and tones', () => {
    assert.deepEqual(rules(check(sheetOf().html(0, 0, 100, 12, 'Short'))), ['short-line']);
    const busy = sheetOf()
      .text(10, 10, 'a', 0x21)
      .text(10, 30, 'b', 0x35)
      .text(10, 50, 'c', 0x44)
      .text(10, 70, 'd', 0x59);
    assert.deepEqual(rules(check(busy)), ['tones']);
    assert.deepEqual(rules(check(sheetOf().text(10, 10, 'a', 0x21).text(10, 30, 'b', 0x35))), []);
  });

  test('contrast: words on a colour box (from the window), or on the pixels under them (handed in); a bordered line counts its border', () => {
    const pale = check(
      sheetOf()
        .colour(0, 0, 200, 40, '#ffffff')
        .html(0, 0, 200, 18, '<BASEFONT COLOR=#eeeeee>Pale</BASEFONT>'),
    );
    assert.deepEqual(
      only(pale, 'contrast').map((f) => f.severity),
      ['error'],
    );
    const grey = check(
      sheetOf()
        .colour(0, 0, 200, 40, '#ffffff')
        .html(0, 0, 200, 18, '<BASEFONT COLOR=#888888>Grey</BASEFONT>'),
    );
    assert.deepEqual(
      only(grey, 'contrast').map((f) => f.severity),
      ['warning'],
    );
    assert.deepEqual(
      rules(check(sheetOf().colour(0, 0, 200, 40, '#ffffff').html(0, 0, 200, 18, 'Ink'))),
      [],
    );
    // A see-through patch over the colour darkens it by half.
    const dimmed = check(
      sheetOf().colour(0, 0, 200, 40, '#a0a0a0').alpha(0, 0, 200, 40).html(0, 0, 200, 18, 'Ink'),
    );
    assert.deepEqual(
      only(dimmed, 'contrast').map((f) => f.severity),
      ['warning'],
    );
    // A line of words of a light hue on white stands out by its black border.
    const bordered = sheetOf().colour(0, 0, 200, 40, '#ffffff').text(10, 10, 'Light', 0x481);
    assert.deepEqual(rules(check(bordered, { hueRgb: () => '#f0f0f0' })), []);
    // Markup that scrolls, with no backing and no colour of its own, the client draws in white: it reads on the dark.
    const dark = () => sheetOf().colour(0, 0, 200, 60, '#101010');
    assert.deepEqual(rules(check(dark().html(0, 0, 200, 40, 'Words', { scroll: true }))), []);
    assert.deepEqual(
      only(check(dark().cliloc(0, 0, 200, 40, 1011036, { scroll: true })), 'contrast'),
      [],
    );
    assert.deepEqual(
      only(check(dark().html(0, 0, 200, 40, 'Words')), 'contrast').map((f) => f.severity),
      ['error'],
      'without a scroll bar, in its ink',
    );
    assert.deepEqual(
      only(
        check(
          sheetOf().colour(0, 0, 200, 60, '#ffffff').html(0, 0, 200, 40, 'W', { scroll: true }),
        ),
        'contrast',
      ).map((f) => f.severity),
      ['error'],
      'white on white',
    );
    // The pixels under the words, handed in.
    const under = check(sheetOf().html(0, 0, 200, 18, 'Ink'), { backdrop: () => '#050505' });
    assert.deepEqual(
      only(under, 'contrast').map((f) => f.severity),
      ['error'],
    );
    assert.equal(Math.round(contrast('#000000', '#ffffff')), 21);
  });

  test("theme-tone: a theme's tone whose hue the client draws unlike its colour", () => {
    const off = standard.extend({
      name: 'ui test off',
      tones: { warn: { hue: 5, rgb: '#ff0000' } },
    });
    const found = checkTheme(off, { hueRgb: (hue) => (hue === 5 ? '#0000ff' : undefined) });
    assert.deepEqual(
      found.map((f) => [f.rule, f.node]),
      [['theme-tone', 'tone "warn"']],
    );
    assert.deepEqual(checkTheme(off), [], 'nothing without the client hues');
    assert.deepEqual(checkTheme(off, { hueRgb: (hue) => (hue === 5 ? '#f01010' : undefined) }), []);
  });
});

describe('the server side: the packets, and the client art', () => {
  previews('ui test checker', {
    'dark under ink': () => {
      const sheet = new Sheet<string>({ width: 220, height: 120 });
      sheet.tiled(10, 10, 200, 60, 2624).html(20, 20, 180, 18, 'Ink on the dark tile');
      sheet.picture(20, 80, 12345).cliloc(20, 96, 30, 18, 1060658, { args: 'Gold\t5000' });
      return sheet;
    },
    // A script's part may have more to it than is drawn, such as a function: it is checked like any.
    'a part with a function of its own': () => {
      const sheet = new Sheet<string>({ width: 220, height: 120 });
      const part = { x: 20, y: 20, picture: 12345, then: () => undefined };
      return sheet.add(part);
    },
    'ink on its own backing': () =>
      new Sheet<string>({ width: 220, height: 120 })
        .tiled(10, 10, 200, 60, 2624)
        .html(20, 20, 180, 40, 'Ink on a backing of its own', { back: true }),
  });

  test('every finding of the scripts, and with art: contrast on the pixels under the words, pictures the client has not, its words cut off', () => {
    const plain = checkWindowPreview('ui test checker', 'dark under ink');
    assert.equal(plain.withArt, false);
    assert.ok(plain.bytes.plain > 0 && plain.bytes.compressed > 0);
    assert.deepEqual(
      plain.findings.filter((f) => f.rule === 'contrast' || f.rule === 'missing-art'),
      [],
    );
    const art = checkWindowPreview('ui test checker', 'dark under ink', {
      assets: fixtureAssets(),
    });
    assert.equal(art.withArt, true);
    const of = (rule: string) => art.findings.filter((f) => f.rule === rule);
    assert.deepEqual(
      of('contrast').map((f) => f.severity),
      ['error'],
      'near black on the dark tile',
    );
    // Words on a backing of their own are read against it: drawn with the window, words left out.
    const backed = checkWindowPreview('ui test checker', 'ink on its own backing', {
      assets: fixtureAssets(),
    });
    assert.deepEqual(
      backed.findings.filter((f) => f.rule === 'contrast'),
      [],
      'the backing drawn under the words, not the dark tile',
    );
    assert.deepEqual(
      of('missing-art').map((f) => f.message.match(/picture (\d+)/)?.[1]),
      ['12345'],
    );
    assert.deepEqual(
      of('cut-off').map((f) => f.part),
      [3],
      "'Gold: 5000' takes two lines in 30 pixels",
    );
    assert.equal(art.errors, art.findings.filter((f) => f.severity === 'error').length);
  });

  test('the hue colour: the 31st shade of the entry numbered as said', () => {
    const hues = fixtureAssets().hues() as Uint16Array;
    assert.equal(hueColour(hues, 3000), undefined);
    assert.match(hueColour(hues, 5) ?? '', /^#[0-9a-f]{6}$/);
    assert.notEqual(hueColour(hues, 5), hueColour(hues, 6));
  });

  test('the read: one preview, or every one with totals; mistakes said', async () => {
    const ctx = { config: {}, world: { era: 'ej' } } as unknown as ServerContext;
    const read = buildWindowChecksApi({ ctx }).reads['/api/windows/checks'] as (
      admin: string,
      query: URLSearchParams,
    ) => Promise<unknown>;
    const one = (await read('admin', new URLSearchParams('window=notice&preview=words&art=0'))) as {
      window: string;
      findings: unknown[];
      bytes: { plain: number };
    };
    assert.equal(one.window, 'notice');
    assert.ok(Array.isArray(one.findings) && one.bytes.plain > 0);
    const all = (await read('admin', new URLSearchParams('art=0&theme=stone'))) as {
      checks: { window: string }[];
      errors: number;
    };
    assert.equal(all.checks.length, previewSets().flatMap((s) => s.previews).length);
    await assert.rejects(
      () => read('admin', new URLSearchParams('window=nothing&preview=x&art=0')),
      /no window "nothing"/,
    );
    await assert.rejects(
      () => read('admin', new URLSearchParams('window=notice&preview=x&art=0')),
      /no preview "x"/,
    );
    await assert.rejects(
      () => read('admin', new URLSearchParams('window=notice&art=0')),
      /Say which preview/,
    );
    await assert.rejects(
      () => read('admin', new URLSearchParams('theme=nope&art=0')),
      /no theme "nope"/,
    );
  });

  test("drawn on the pictures' own thread, every preview is found the same of", async () => {
    const folder = await mkdtemp(join(tmpdir(), 'uojs-checks-'));
    try {
      writeFixtureFolder(folder);
      const assets = new ClientArt(folder);
      let ofArt = 0;
      for (const set of previewSets())
        for (const { name } of set.previews) {
          const here = checkWindowPreview(set.window, name, { assets });
          assert.deepEqual(await checkWindowPreviewAside(set.window, name, { folder }), here);
          ofArt += here.findings.filter((f) => /missing-art|cut-off|contrast/.test(f.rule)).length;
        }
      assert.ok(ofArt > 0, 'something is found with the art');
      const themed = { theme: 'stone' };
      assert.deepEqual(
        await checkWindowPreviewAside('notice', 'words', { ...themed, folder }),
        checkWindowPreview('notice', 'words', { ...themed, assets }),
      );
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  test("what is made with the client's words: those that others name too, and without a folder", async () => {
    const folder = await mkdtemp(join(tmpdir(), 'uojs-words-'));
    try {
      writeFixtureFolder(folder);
      const [[first, words], [second, others]] = [...fixtureArt().clilocs] as [
        [number, string],
        [number, string],
      ];
      // The second is asked for only once the first is known.
      const make = (cliloc: (id: number) => string | undefined): unknown[] => [
        cliloc(first),
        cliloc(first) === undefined ? undefined : cliloc(second),
        cliloc(7),
      ];
      assert.deepEqual(await withClientWords(folder, make), [words, others, undefined]);
      assert.deepEqual(await withClientWords(null, make), [undefined, undefined, undefined]);
      assert.deepEqual(await withClientWords(join(folder, 'none'), make), [
        undefined,
        undefined,
        undefined,
      ]);
    } finally {
      await rm(folder, { recursive: true });
    }
  });

  test('the bridge has the checker beside the previews', () => {
    const bridge = (globalThis as Record<symbol, { check?: unknown; checkTheme?: unknown }>)[
      WINDOWS_BRIDGE
    ];
    assert.equal(typeof bridge?.check, 'function');
    assert.equal(typeof bridge?.checkTheme, 'function');
    assert.deepEqual(
      checkPreview('notice', 'words').findings,
      checkAll().find((c) => c.window === 'notice')?.findings,
    );
  });
});

describe('every preview in every theme', () => {
  test('has no error (the known ones listed); its warnings are listed', (t) => {
    const checks = everyOne((w, p, theme) =>
      checkWindowPreview(w, p, theme !== undefined ? { theme } : {}),
    );
    assert.ok(checks.length > 100);
    assert.deepEqual(errorsOf(checks, 'made-up'), []);
    const warnings = new Map<string, number>();
    for (const c of checks)
      for (const f of c.findings)
        if (f.severity === 'warning') warnings.set(f.rule, (warnings.get(f.rule) ?? 0) + 1);
    t.diagnostic(`warnings: ${[...warnings].map(([rule, n]) => `${rule} ${n}`).join(', ')}`);
  });

  test("the skill picker offers the world's era's skills unless told which", () => {
    const lbr = { atLeast: (era: string) => ['t2a', 'uor', 'td', 'lbr'].includes(era) };
    const before = skillsOfEra(lbr);
    assert.equal(before.length, 49);
    assert.ok(before.includes('Remove Trap') && !before.includes('Necromancy'));
    const se = { atLeast: (era: string) => ['t2a', 'uor', 'td', 'lbr', 'aos', 'se'].includes(era) };
    assert.deepEqual(skillsOfEra(se).slice(49), [
      'Necromancy',
      'Focus',
      'Chivalry',
      'Bushido',
      'Ninjitsu',
    ]);
    // A picker drawn with no one to show it to: the era the windows system says, or every skill.
    useWorldEra(undefined);
    assert.ok(skillGroups({}).some((g) => g.skills.includes('Throwing')));
    useWorldEra(() => lbr);
    try {
      assert.ok(!skillGroups({}).some((g) => g.skills.includes('Necromancy')));
      assert.ok(
        skillGroups({ skills: ['Necromancy'] }).some((g) => g.skills.includes('Necromancy')),
      );
    } finally {
      useWorldEra(undefined);
    }
    // Shown to someone: their world's era.
    const s = scene();
    s.world.setEra('lbr', { by: 'a test', backup: null });
    const pat = s.person(1, 'Pat', 30, 30);
    void pickSkill(s.scripts.being(pat));
    const sent = readGump(s.packets(pat, 0xb0).at(-1) ?? assert.fail('no window was sent'));
    assert.ok(sent.lines.includes('Magery') && sent.lines.includes('Remove Trap'));
    assert.ok(!sent.lines.includes('Necromancy') && !sent.lines.includes('Throwing'));
  });
});
