import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { CanvasPart } from '../src/scripting/index.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { answerGump } from '../src/world/interaction.ts';
import {
  button,
  check,
  color15,
  colours,
  column,
  confirmSheet,
  defaultTheme,
  divider,
  entry,
  extendTheme,
  fill,
  html,
  mlQuestFrame,
  option,
  panel,
  progress,
  registerTheme,
  rgbOf15,
  row,
  standard,
  text,
  themeData,
  themeNamed,
  themeOf,
  themes,
  useDefaultTheme,
  window,
  withTheme,
  type Laid,
  type LookName,
  type SurfaceName,
  type ToneName,
} from '../scripts/game/_ui/index.ts';
import { scene } from './support/scene.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * Themes (scripts/game/_ui/theme.ts): named tokens over the client's art
 * and colours, applied by the layout engine to every box. Measured in the
 * tests' made-up font and art (support/test-metrics.ts: letters 6 wide,
 * capitals 7, `l` 3, 12 tall; parchment's corners 10 by 10, the other
 * frames unknown, so their insets are nothing).
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => {
  useClientMetrics(before_);
  useDefaultTheme(undefined);
});

const placed = (laid: { parts: readonly CanvasPart[] }): Extract<CanvasPart, { x: number }>[] =>
  laid.parts.filter((part): part is Extract<CanvasPart, { x: number }> => 'x' in part);
const boxOf = (laid: Laid<unknown>, name: string) => {
  const found = laid.boxes.find((one) => one.name === name);
  assert.ok(found, `no box named ${name}`);
  return found;
};

const TONES: readonly ToneName[] = [
  'body',
  'title',
  'heading',
  'muted',
  'label',
  'link',
  'lit',
  'good',
  'bad',
  'warn',
  'gold',
];
const SURFACES: readonly SurfaceName[] = [
  'inset',
  'dark',
  'header',
  'stripe',
  'selected',
  'track',
  'fill',
  'divider',
  'band',
  'rail',
  'well',
];
const LOOKS: readonly LookName[] = [
  'okay',
  'cancel',
  'pick',
  'lit',
  'next',
  'back',
  'close',
  'small',
  'gem',
  'up',
  'down',
  'expand',
  'collapse',
  'danger',
  'link',
];

describe('colours', () => {
  test('a colour of red, green and blue as the 15 bits the client takes, and back', () => {
    assert.equal(color15('#ffffff'), 0x7fff);
    assert.equal(color15('#000000'), 0);
    // Mondain's Legacy's quest window's words, titles and red, as its engine sends them.
    assert.equal(color15(colours.leaf.rgb), 90000 & 0x7fff);
    assert.equal(color15(colours.moss.rgb), 10000);
    assert.equal(color15(colours.rust.rgb), 0x3c00);
    assert.equal(color15(colours.oxblood.rgb), 0x3442);
    assert.equal(color15(colours.soot.rgb), 0x0c63);
    assert.equal(color15(colours.maroon.rgb), 0x4000);
    for (const n of [0, 0x7fff, 0x2710, 0x5f90, 0x3442, 0x1234])
      assert.equal(color15(rgbOf15(n)), n);
  });

  test('every colour has a hue and a colour of red, green and blue', () => {
    for (const [name, colour] of Object.entries(colours)) {
      assert.match(colour.rgb, /^#[0-9a-f]{6}$/, name);
      assert.ok(Number.isInteger(colour.hue) && colour.hue >= 0 && colour.hue < 3000, name);
    }
  });
});

describe('the themes', () => {
  test('the game has its ten, each with every tone, surface and look, as plain data for the panel', () => {
    assert.deepEqual(
      themes()
        .map((one) => one.name)
        .slice(0, 10),
      [
        'standard',
        'parchment',
        'scroll',
        'stone',
        'gold',
        'dark',
        'highSeas',
        'slate',
        'gilded',
        'mlQuest',
      ],
    );
    for (const one of themes()) {
      for (const tone of TONES) assert.ok(one.tones[tone], `${one.name} has the tone ${tone}`);
      for (const surface of SURFACES)
        assert.ok(one.surfaces[surface], `${one.name} has the surface ${surface}`);
      for (const look of LOOKS)
        assert.equal(one.buttons[look]?.length, 2, `${one.name} has the look ${look}`);
      for (const space of ['xs', 's', 'm', 'l', 'xl'] as const) assert.ok(one.space[space] > 0);
      assert.ok(one.description.length > 0);
      const data = themeData(one);
      assert.deepEqual(JSON.parse(JSON.stringify(data)), data, `${one.name} is plain data`);
      for (const tone of Object.values(data.tones)) assert.equal(tone.color15, color15(tone.rgb));
    }
    assert.deepEqual(
      themes().map((one) => [one.name, typeof one.frame === 'number' ? one.frame : 'composed']),
      [
        ['standard', 5054],
        ['parchment', 9300],
        ['scroll', 9380],
        ['stone', 9200],
        ['gold', 302],
        ['dark', 9270],
        ['highSeas', 0x7752],
        ['slate', 40000],
        ['gilded', 39925],
        ['mlQuest', 'composed'],
      ],
    );
  });

  test('a window in layers has its header on the band, its rail beside its well, and its footer under them', () => {
    const w = window(
      {
        width: 400,
        height: 300,
        header: text('who', { name: 'who' }),
        rail: text('groups', { name: 'groups' }),
        footer: text('count', { name: 'count' }),
      },
      text('table', { name: 'table' }),
    );
    const box = (name: string) => w.boxes.find((one) => one.name === name)!;
    const [header, side, inWell, footer] = ['header', 'rail', 'well', 'footer'].map(box);
    // Each part on its surface: the band and rail the light box, the well light paper.
    const panels = (w.parts as { panel?: unknown; art?: number }[]).filter((part) => part.panel);
    assert.deepEqual(
      panels.map((part) => part.art),
      [9350, 9350, 3000],
    );
    assert.ok(header!.y + header!.height <= side!.y, 'the header is above the rail');
    assert.equal(side!.y, inWell!.y, 'the rail and the well side by side');
    assert.ok(side!.x + side!.width < inWell!.x);
    assert.equal(inWell!.x + inWell!.width, header!.x + header!.width, 'the well reaches across');
    assert.ok(inWell!.y + inWell!.height <= footer!.y, 'the footer under them');
    for (const [name, part] of [
      ['who', header],
      ['groups', side],
      ['table', inWell],
    ] as const) {
      const inner = box(name);
      assert.ok(inner.x > part!.x && inner.y > part!.y, `${name} is inside its surface`);
    }
    // `well: true` alone: what it holds on the well, and nothing else.
    const plain = window({ width: 200, well: true }, text('a'));
    assert.deepEqual(
      plain.boxes.filter((one) => one.name !== undefined).map((one) => one.name),
      ['body', 'well'],
    );
  });

  test('a theme extended is another by its name, with what is said changed and the rest its base', () => {
    const night = extendTheme(standard, {
      name: 'night',
      tones: { body: colours.white },
      buttons: { okay: [1, 2] },
      space: { m: 9 },
    });
    assert.equal(night.name, 'night');
    assert.deepEqual(night.tones.body, colours.white);
    assert.deepEqual(night.tones.muted, standard.tones.muted);
    assert.deepEqual(night.buttons.okay, [1, 2]);
    assert.deepEqual(night.buttons.cancel, standard.buttons.cancel);
    assert.deepEqual(night.space, { ...standard.space, m: 9 });
    assert.equal(night.frame, 5054);
    assert.deepEqual(standard.extend({ name: 'x' }).tones, standard.tones);
    assert.ok(Object.isFrozen(night));
  });

  test('made known by its name, a theme takes the place of one of that name; one not known is a mistake', () => {
    assert.equal(themeNamed('ui test'), undefined);
    const mine = registerTheme(standard.extend({ name: 'ui test', frame: 3000 }));
    assert.equal(themeOf('ui test'), mine);
    assert.equal(window({ theme: 'ui test' }).options.frame, 3000);
    const again = registerTheme(standard.extend({ name: 'ui test', frame: 3500 }));
    assert.equal(themeOf('ui test'), again);
    assert.throws(() => themeOf('no such'), /no window theme called "no such"/);
    assert.throws(() => window({}, text('a', { tone: 'nope' })), /no tone called "nope"/);
  });
});

describe('which theme a window is in', () => {
  test("one that names none is in the shard's, or the standard; withTheme draws in one for a while", () => {
    assert.equal(defaultTheme().name, 'standard');
    try {
      useDefaultTheme(() => 'stone');
      const w = window({}, text('Hello'));
      assert.equal(w.theme, 'stone');
      assert.equal(w.options.frame, 9200);
      assert.deepEqual(w.parts, [{ x: 8, y: 8, text: 'Hello', hue: 0x481 }], 'white on the stone');
      assert.equal(
        window({ theme: 'standard' }).options.frame,
        undefined,
        'one naming its own keeps it',
      );
      useDefaultTheme(() => 'gone');
      assert.equal(defaultTheme().name, 'standard', 'a name no longer known is the standard');
      useDefaultTheme(() => 'stone');
      assert.equal(
        withTheme('dark', () => window({}).theme),
        'dark',
      );
      assert.throws(() => withTheme('parchment', () => assert.fail('drawn')));
      assert.equal(defaultTheme().name, 'stone', 'withTheme lets go after, thrown or not');
    } finally {
      useDefaultTheme(undefined);
    }
  });

  test("the shard's is the windows system's setting", () => {
    const s = scene();
    try {
      assert.equal(defaultTheme().name, 'standard');
      s.scripts.setSetting('system:windows', 'theme', 'parchment');
      assert.equal(defaultTheme().name, 'parchment');
      assert.equal(window({}).options.frame, 9300);
      const offered = s.scripts.settingsFor('system:windows')?.settings as {
        key: string;
        options?: string[];
      }[];
      assert.ok(offered.find((one) => one.key === 'theme')?.options?.includes('mlQuest'));
    } finally {
      s.scripts.setSetting('system:windows', 'theme', 'standard');
      useDefaultTheme(undefined);
    }
  });

  test('the classic looks keep their art whatever the shard has chosen', () => {
    const shapes = (): unknown[] => [
      confirmSheet({ text: 'Sure?', title: 'Asked', item: { graphic: 0x0eed } }).canvas(),
      confirmSheet({ look: 'accept', text: 'Pay?' }).canvas(),
      confirmSheet({ look: 'reward', text: 'Pick', bordered: true }).canvas(),
    ];
    const plain = shapes();
    try {
      for (const one of themes()) {
        useDefaultTheme(() => one.name);
        assert.deepEqual(shapes(), plain, one.name);
      }
    } finally {
      useDefaultTheme(undefined);
    }
  });

  test('a box may put what is in it in another theme; the layout report says so', () => {
    const w = window(
      { frame: 0, pad: 0 },
      text('a'),
      column({ theme: 'dark', name: 'inner' }, text('b')),
    );
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, text: 'a' },
      { x: 0, y: 12, text: 'b', hue: 0x481 },
    ]);
    assert.equal(boxOf(w, 'inner').theme, 'dark');
    assert.equal(w.boxes[0]?.theme, 'standard');
  });
});

describe('tokens', () => {
  test('room by name: gaps and padding', () => {
    const w = window(
      { frame: 0, pad: 'l', gap: 'm' },
      text('a', { name: 'a' }),
      row(
        { gap: 'xl', pad: { x: 's', y: 'xs' }, name: 'r' },
        text('b', { name: 'b' }),
        text('c', { name: 'c' }),
      ),
    );
    assert.deepEqual([boxOf(w, 'a').x, boxOf(w, 'a').y], [12, 12]);
    assert.deepEqual(
      [boxOf(w, 'r').y, boxOf(w, 'b').x, boxOf(w, 'b').y],
      [12 + 12 + 8, 12 + 4, 32 + 2],
    );
    assert.equal(boxOf(w, 'c').x, 16 + 6 + 20);
  });

  test("words in a tone: a line in its hue, markup and the client's words in its colour; the client's own colour sends none", () => {
    const w = window(
      { frame: 0, pad: 0, theme: 'parchment', width: 200 },
      text('a', { tone: 'title' }),
      text('b'),
      text('wrapped words', { wrap: true, tone: 'bad' }),
      text({ cliloc: 1011036 }, { tone: 'heading' }),
      text({ cliloc: 1011012 }),
      text('c', { tone: 'muted', hue: 5 }),
      html('<B>own</B>', { tone: 'good' }),
      html('<B>as written</B>'),
    );
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, text: 'a', hue: colours.oxblood.hue },
      { x: 0, y: 12, text: 'b' },
      {
        x: 0,
        y: 24,
        words: `<BASEFONT COLOR=${colours.maroon.rgb}>wrapped words</BASEFONT>`,
        width: 200,
        height: 18,
      },
      { x: 0, y: 42, cliloc: 1011036, width: 200, height: 18, color: 0x3442 },
      { x: 0, y: 60, cliloc: 1011012, width: 200, height: 18 },
      { x: 0, y: 78, text: 'c', hue: 5 },
      // As wide as they measure: `<B>` is a pixel wider a letter.
      {
        x: 0,
        y: 90,
        words: '<BASEFONT COLOR=#106b10><B>own</B></BASEFONT>',
        width: 24,
        height: 18,
      },
      { x: 0, y: 108, words: '<B>as written</B>', width: 71, height: 18 },
    ]);
  });

  test("on a dark theme even markup said with no tone is in the body's colour", () => {
    const w = window({ frame: 0, pad: 0, theme: 'dark' }, html('plain'));
    assert.equal(
      (placed(w)[0] as { words: string }).words,
      '<BASEFONT COLOR=#ffffff>plain</BASEFONT>',
    );
  });

  test('words big or small are markup in that font, measured so', () => {
    const w = window(
      { frame: 0, pad: 0 },
      text('Big', { size: 'big', name: 'big' }),
      text('small', { size: 'small', tone: 'muted', name: 'small' }),
    );
    // Font 0 is a pixel wider a letter (8 + 4 + 7), font 2 a pixel narrower.
    assert.deepEqual([boxOf(w, 'big').width, boxOf(w, 'big').height], [19, 18]);
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, words: '<BIG>Big</BIG>', width: 19, height: 18 },
      {
        x: 0,
        y: 18,
        words: `<BASEFONT COLOR=${colours.grey.rgb}><SMALL>small</SMALL></BASEFONT>`,
        width: 22,
        height: 18,
      },
    ]);
  });

  test('wrapped words no more than so many lines tall', () => {
    const w = window(
      { frame: 0, pad: 0, width: 30 },
      text('aaa bbb ccc ddd', { wrap: true, maxLines: 2, name: 'capped' }),
    );
    assert.equal(boxOf(w, 'capped').height, 36);
  });

  test("buttons in the theme's looks; ticks and round buttons in its pictures, said only where they are not the client's own", () => {
    const mine = registerTheme(
      standard.extend({ name: 'ui looks', check: [9721, 9724], radio: [9727, 9730] }),
    );
    const w = window<'yes' | 'no'>(
      { frame: 0, pad: 0, theme: mine },
      button('yes', { look: 'okay' }),
      button('no', { look: 'cancel', art: [1, 2] }),
      check('sure'),
      option('size', 'big'),
    );
    const parts = placed(w);
    assert.deepEqual((parts[0] as { art: unknown }).art, [4023, 4025]);
    assert.deepEqual((parts[1] as { art: unknown }).art, [1, 2], 'its own art before its look');
    // Pictures of no size known take no room: the second button's and the tick box's.
    assert.deepEqual(parts[2], { x: 0, y: 20, check: 'sure', art: [9721, 9724] });
    assert.deepEqual((parts[3] as { art: unknown }).art, [9727, 9730]);
    const plain = window({ frame: 0, pad: 0 }, check('sure'), option('size', 'big'));
    assert.equal('art' in (placed(plain)[0] as object), false);
    assert.equal('art' in (placed(plain)[1] as object), false);
    assert.deepEqual(
      (placed(window({ theme: 'highSeas' }, button(1, { look: 'okay' })))[0] as { art: unknown })
        .art,
      [0x7746, 0x7746],
    );
  });

  test("surfaces by name: the theme's inset, a box of one colour, a line, a bar of progress", () => {
    const w = window(
      { frame: 0, pad: 0, width: 100 },
      panel({ surface: 'inset', name: 'inset' }, text('a')),
      fill({ color: '#102030' }, { width: 20, height: 5 }),
      divider(),
      progress(3, 10, { label: 'count' }),
      progress(20, 10, { width: 40 }),
    );
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, panel: [12, 18], art: 3000 },
      { x: 3, y: 3, text: 'a' },
      { x: 0, y: 18, words: '<BODY BGCOLOR=#102030> </BODY>', width: 20, height: 5 },
      { x: 0, y: 23, words: '<BODY BGCOLOR=#4a4a4a> </BODY>', width: 100, height: 1 },
      { x: 0, y: 24, words: '<BODY BGCOLOR=#303030> </BODY>', width: 100, height: 12 },
      { x: 0, y: 24, words: '<BODY BGCOLOR=#42c642> </BODY>', width: 30, height: 12 },
      // The words a line of the client's in white (bordered in black), centred: '3 / 10' is 40 wide, 12 tall.
      { x: 30, y: 24, text: '3 / 10', hue: 0x481 },
      { x: 0, y: 36, words: '<BODY BGCOLOR=#303030> </BODY>', width: 40, height: 12 },
      { x: 0, y: 36, words: '<BODY BGCOLOR=#42c642> </BODY>', width: 40, height: 12 },
    ]);
  });

  test("a box to type in on the theme's entry frame, in its hue, with a limit", () => {
    const mine = registerTheme(
      standard.extend({ name: 'ui entry', entry: { frame: 3000, hue: 0x481, inset: [3, 2] } }),
    );
    const w = window(
      { frame: 0, pad: 0, theme: mine, width: 100 },
      entry('name', { value: 'Pat', limit: 12 }),
    );
    assert.deepEqual(placed(w), [
      { x: 0, y: 0, panel: [100, 24], art: 3000 },
      { x: 3, y: 2, entry: 'name', width: 94, value: 'Pat', hue: 0x481, limit: 12 },
    ]);
  });
});

describe('a frame of many pictures', () => {
  test("Mondain's Legacy's quest window: its frame at 470 by 500 is the quest engine's, its title where the engine puts it", () => {
    // The quest engine's frame (quests/ml-quests.ts), less the picture of the quest's state it draws among them.
    const engine: CanvasPart[] = [
      { x: 50, y: 20, tiled: 0x1404, width: 400, height: 460 },
      { x: 50, y: 29, tiled: 0x28dc, width: 30, height: 450 },
      { x: 34, y: 140, tiled: 0x242f, width: 17, height: 339 },
      { x: 48, y: 135, picture: 0x28ab },
      { x: -16, y: 285, picture: 0x28a2 },
      { x: 0, y: 10, picture: 0x28b5 },
      { x: 25, y: 0, picture: 0x28b4 },
      { x: 83, y: 15, tiled: 0x280a, width: 350, height: 15 },
      { x: 34, y: 479, picture: 0x2842 },
      { x: 442, y: 479, picture: 0x2840 },
      { x: 51, y: 479, tiled: 0x2775, width: 392, height: 17 },
      { x: 415, y: 29, tiled: 0xa2d, width: 44, height: 450 },
      { x: 415, y: 29, tiled: 0x28dc, width: 30, height: 450 },
      { x: 370, y: 50, picture: 0x589 },
      { x: 425, y: 0, picture: 0x28c9 },
      { x: 90, y: 33, picture: 0x232d },
      { x: 130, y: 65, tiled: 0x238d, width: 175, height: 1 },
    ];
    assert.deepEqual(mlQuestFrame(470, 500), engine);
    const w = window(
      { theme: 'mlQuest', width: 470, height: 500, title: { cliloc: 1046026 } }, // Quest Log
      text('Words of the quest.', { wrap: true, name: 'words' }),
    );
    assert.equal(w.options.frame, 0);
    assert.deepEqual(w.parts.slice(0, engine.length), engine);
    assert.deepEqual(w.parts.slice(engine.length), [
      { x: 130, y: 45, cliloc: 1046026, width: 270, height: 16, color: 0x7fff },
      {
        x: 98,
        y: 70,
        words: `<BASEFONT COLOR=${colours.leaf.rgb}>Words of the quest.</BASEFONT>`,
        width: 312,
        height: 18,
      },
    ]);
    // Stretched with the window: wider by 100, the paper and the right side move with it.
    const wide = mlQuestFrame(570, 500);
    assert.deepEqual(wide[0], { x: 50, y: 20, tiled: 0x1404, width: 500, height: 460 });
    assert.deepEqual(wide[11], { x: 515, y: 29, tiled: 0xa2d, width: 44, height: 450 });
  });

  test('a window asked narrower than its least is laid out at the least, as it is drawn', () => {
    const narrow = window<'yes' | 'no'>(
      { theme: 'mlQuest', width: 320, title: 'Report a murder', gap: 'm' },
      text('Words of the quest, long enough to wrap onto more lines than one.', {
        wrap: true,
        name: 'words',
      }),
      row(
        { justify: 'between', width: 'grow', name: 'answers' },
        button('yes', { look: 'okay', label: 'Yes' }),
        button('no', { look: 'cancel', label: 'No' }),
      ),
    );
    assert.deepEqual([narrow.options.width, narrow.options.height], [430, 320]);
    // Inside the frame's room at 430 (98 in at the left, 60 at the right), not at 320's.
    for (const name of ['words', 'answers']) {
      const box = narrow.boxes.find((one) => one.name === name);
      assert.deepEqual([box?.x, box?.width], [98, 430 - 98 - 60], name);
    }
  });
});

describe('what the client is sent', () => {
  function setup() {
    const s = scene();
    const pat = s.person(1, 'Pat', 30, 30);
    const who = s.scripts.being(pat);
    const last = () => {
      const packet = s.packets(pat, 0xb0).at(-1);
      assert.ok(packet, 'no window was sent');
      return readGump(packet);
    };
    const press = (
      button: number,
      switches: number[] = [],
      text: [number, string][] = [],
    ): void => {
      const [serial, open] = [...pat.gumps.entries()].at(-1) ?? assert.fail('no window is open');
      answerGump(pat, serial, open.typeId, { button, switches, text: new Map(text) });
    };
    return { who, last, press };
  }

  test("a tick box's pictures, a box to type in's hue and limit; what is typed past the limit is cut off", async () => {
    const t = setup();
    const mine = registerTheme(standard.extend({ name: 'ui sent', check: [9721, 9724] }));
    const w = window<'go'>(
      { theme: mine, frame: 0, pad: 0, width: 200 },
      check('sure', { on: true }),
      entry('name', { value: 'Pat', limit: 5, hue: 0x35 }),
      button('go'),
    );
    const answered = w.show(t.who);
    const { layout } = t.last();
    assert.match(layout, /\{ checkbox 0 0 9721 9724 1 1 \}/);
    // The tick box's pictures have no size in the tests' art: the box to type in is at the top.
    assert.match(layout, /\{ textentrylimited 2 1 196 20 53 1 0 5 \}/);
    t.press(1, [1], [[1, 'Patricia']]);
    const answer = await answered;
    assert.equal(answer?.typed('name'), 'Patri');
    assert.equal(answer?.on('sure'), true);
  });

  test('options answer with the value of the one on, by group', async () => {
    const t = setup();
    const w = window<'go'>(
      { frame: 0, pad: 0 },
      option('size', { size: 'small' }),
      option('size', { size: 'large' }, { on: true }),
      option('colour', 'red'),
      option('colour', 'blue'),
      button('go'),
    );
    const radios = placed(w).filter(
      (part): part is Extract<CanvasPart, { radio: string }> => 'radio' in part,
    );
    assert.deepEqual(
      radios.map((part) => part.group),
      [0x4000, 0x4000, 0x4001, 0x4001],
    );
    const answered = w.show(t.who);
    assert.match(t.last().layout, /\{ group 16384 \}.*\{ group 16385 \}/);
    t.press(1, [2, 3]);
    const answer = await answered;
    assert.deepEqual(answer?.choice('size'), { size: 'large' });
    assert.equal(answer?.choice('colour'), 'red');
    assert.equal(answer?.choice('nothing'), undefined);
  });
});
