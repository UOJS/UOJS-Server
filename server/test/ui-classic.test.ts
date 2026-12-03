import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import {
  accessWindow,
  categoriesWindow,
  circuitPad,
  classicConfirm,
  drawCircuit,
  facingSheet,
  itemLore,
  judgeStep,
  offerConfirm,
  optionMenu,
  pictureWindow,
  questionConfirm,
  quitChosen,
  quitConfirm,
  reader,
  rewardsList,
  selectList,
  selectionGrid,
  stepCell,
  stoneConfirm,
  titledConfirm,
  valueConfirm,
  Sheet,
  type CircuitWay,
  type QuitChoice,
} from '../scripts/game/_ui/index.ts';
import { ANIMAL_FORMS, animalFormWindow } from '../scripts/game/magic/_animal-forms.ts';
import { ENCHANTMENTS, TRIGGERED } from '../scripts/game/magic/mysticism.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The classic looks of the window library (scripts/game/_ui/classic.ts,
 * and accessWindow's `plain`), each held to the window the game's scripts
 * build by hand today: the old code's canvas, copied here from its script
 * (or, where the script exports it, called), and the look's, sent to the
 * client as the same layout, the same lines, at the same place, of the same
 * kind. So a window moved onto a look is sent exactly as before.
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

/** What the client is sent of a window: its layout and lines, where it opens, its kind, whether it closes. */
function sent(canvas: Canvas) {
  const { layout } = canvasLayout(canvas, undefined);
  return {
    layout: layout.toString(),
    lines: [...layout.lines],
    at: canvas.at,
    kind: canvas.kind,
    closable: canvas.closable,
  };
}
const same = (made: Sheet<unknown>, old: Canvas): void =>
  assert.deepEqual(sent(made.canvas()), sent(old));
/** What the button the client numbers `n` stands for. */
const pressed = <T>(sheet: Sheet<T>, n: number): T | undefined =>
  sheet.read({ button: `\u0001${n - 1}`, text: {}, checked: [] })?.pressed;

describe('the confirmations', () => {
  test("stone: the Underworld's Puzzle Room timer and its gem, as they are built", () => {
    const old = (title: number): Canvas => ({
      kind: 0x7a03,
      at: [50, 50],
      width: 297,
      height: 115,
      frame: 9200,
      parts: [
        { x: 10, y: 15, cliloc: title, width: 275, height: 25, color: 0x7fff },
        { x: 10, y: 40, cliloc: 1113391, width: 275, height: 40, color: 0x7fff },
        { x: 5, y: 85, button: 'cancel', art: [4017, 4018] },
        { x: 40, y: 87, cliloc: 1011012, width: 80, height: 25, color: 0x7fff },
        { x: 215, y: 85, button: 'ok', art: [4023, 4024] },
        { x: 250, y: 87, cliloc: 1006044, width: 80, height: 25, color: 0x7fff },
      ],
    });
    for (const title of [1113390, 1113407]) {
      const made = stoneConfirm({
        kind: 0x7a03,
        at: [50, 50],
        title: { cliloc: title },
        text: { cliloc: 1113391 },
      });
      same(made, old(title));
      assert.deepEqual([pressed(made, 1), pressed(made, 2)], [false, true]);
    }
  });

  test("question: Embrace Honor's (its frame the canvas's) and a peerless key's (a panel), alike", () => {
    same(
      questionConfirm({
        at: [150, 50],
        text: 'Are you sure you want to use honor points on yourself?',
      }),
      {
        width: 245,
        height: 145,
        frame: 9250,
        at: [150, 50],
        parts: [
          {
            x: 21,
            y: 20,
            words: 'Are you sure you want to use honor points on yourself?',
            width: 203,
            height: 70,
          },
          { x: 157, y: 101, button: 'yes', art: [247, 248] },
          { x: 81, y: 100, button: 'no', art: [241, 248] },
        ],
      },
    );
    same(questionConfirm({ kind: 0x7d12, at: [50, 50], text: { cliloc: 1072525 }, ids: [1, 2] }), {
      width: 245,
      height: 145,
      frame: 0,
      at: [50, 50],
      kind: 0x7d12,
      parts: [
        { x: 0, y: 0, panel: [245, 145], art: 9250 },
        { x: 21, y: 20, cliloc: 1072525, width: 203, height: 70 },
        { x: 157, y: 101, button: 'ok', art: [247, 248], id: 1 },
        { x: 81, y: 100, button: 'cancel', art: [241, 248], id: 2 },
      ],
    });
  });

  test("offer: a race change's (its words' colour 0, Close numbered 0) and a lair's join", () => {
    const heritage = offerConfirm({
      kind: 0x7b01,
      at: [50, 50],
      text: { cliloc: 1073643 },
      color: 0,
      ids: [1, 0],
    });
    same(heritage, {
      kind: 0x7b01,
      at: [50, 50],
      width: 240,
      height: 135,
      frame: 0x2422,
      parts: [
        { x: 15, y: 15, cliloc: 1073643, width: 210, height: 75, color: 0 },
        { x: 160, y: 95, button: 'okay', art: [0xf7, 0xf8], id: 1 },
        { x: 90, y: 95, button: 'close', art: [0xf2, 0xf1], id: 0 },
      ],
    });
    assert.equal(heritage.read({ button: '\u00010', text: {}, checked: [] })?.pressed, true);
    same(offerConfirm({ kind: 0x7b02, at: [50, 50], text: { cliloc: 1072525 }, ids: [1, 2] }), {
      width: 240,
      height: 135,
      frame: 0,
      at: [50, 50],
      kind: 0x7b02,
      parts: [
        { x: 0, y: 0, panel: [240, 135], art: 0x2422 },
        { x: 15, y: 15, cliloc: 1072525, width: 210, height: 75 },
        { x: 160, y: 95, button: 'ok', art: [0xf7, 0xf8], id: 1 },
        { x: 90, y: 95, button: 'cancel', art: [0xf2, 0xf1], id: 2 },
      ],
    });
  });

  test("titled: the anniversary furniture's Confirm (1049004)", () => {
    same(titledConfirm({ kind: 0x7f, at: [200, 200], text: { cliloc: 1076597 } }), {
      width: 291,
      height: 159,
      frame: 0,
      kind: 0x7f,
      at: [200, 200],
      parts: [
        { x: 0, y: 0, panel: [291, 159], art: 0x13be },
        { x: 9, y: 8, cliloc: 1049004, width: 280, height: 20, color: 0x7fff },
        { x: 9, y: 35, cliloc: 1076597, width: 272, height: 100, color: 0x7fff },
        { x: 190, y: 133, button: 'ok', art: [0xfb7, 0xfb8] },
        { x: 225, y: 135, cliloc: 1006044, width: 90, height: 20, color: 0x7fff },
        { x: 5, y: 133, button: 'cancel', art: [0xfb1, 0xfb2] },
        { x: 40, y: 135, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
      ],
    });
  });

  /** A canvas made a confirmation: its buttons named `ok` (or what `yes` names) agreeing. */
  const asConfirm = (old: Canvas, yes = 'ok') =>
    classicConfirm({
      width: old.width,
      height: old.height,
      ...(old.frame !== undefined ? { frame: old.frame } : {}),
      ...(old.kind !== undefined ? { kind: old.kind } : {}),
      ...(old.at !== undefined ? { at: old.at } : {}),
      parts: old.parts.map((part) =>
        'button' in part
          ? {
              x: part.x,
              y: part.y,
              agree: part.button === yes,
              art: part.art ?? [4005, 4007],
              ...(part.id !== undefined ? { id: part.id } : {}),
            }
          : part,
      ),
    });

  test('placed by hand: every other confirmation of the game, each as it is built', () => {
    const windows: [string, Canvas, string?][] = [
      [
        "a city's banner",
        {
          kind: 0x7b70,
          width: 300,
          height: 180,
          at: [100, 100],
          parts: [
            { x: 10, y: 10, cliloc: 1049004, width: 280, height: 20 },
            {
              x: 10,
              y: 35,
              cliloc: 1152365,
              args: '#1152355\t200,000',
              width: 280,
              height: 90,
              back: true,
            },
            { x: 20, y: 140, button: 'ok', art: [0xfb7, 0xfb8] },
            { x: 55, y: 142, cliloc: 1006044, width: 80, height: 20 },
            { x: 160, y: 140, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 195, y: 142, cliloc: 1060051, width: 80, height: 20 },
          ],
        },
      ],
      [
        'a trade order cancelled',
        {
          kind: 0x7b80,
          width: 291,
          height: 93,
          at: [100, 100],
          frame: 0x13be,
          parts: [
            { x: 9, y: 9, cliloc: 1151728, width: 272, height: 60, color: 0x7fff },
            { x: 160, y: 67, button: 'ok', art: [0xfb7, 0xfb8] },
            { x: 195, y: 69, cliloc: 1006044, width: 120, height: 20, color: 0x7fff },
            { x: 5, y: 67, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 40, y: 69, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
          ],
        },
      ],
      [
        'a heritage token redeemed',
        {
          width: 291,
          height: 99,
          frame: 0x13be,
          at: [60, 36],
          kind: 0x7b90,
          parts: [
            { x: 5, y: 6, tiled: 0xa40, width: 280, height: 20 },
            { x: 9, y: 8, cliloc: 1070972, width: 280, height: 20, color: 0x7fff },
            { x: 5, y: 31, tiled: 0xa40, width: 280, height: 40 },
            { x: 9, y: 35, cliloc: 1075196, width: 272, height: 40, color: 0x7fff },
            { x: 180, y: 73, button: 'ok', art: [0xfb7, 0xfb8] },
            { x: 215, y: 75, cliloc: 1011036, width: 100, height: 20, color: 0x7fff },
            { x: 5, y: 73, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 40, y: 75, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
          ],
        },
      ],
      [
        "the Huntmaster's Confirm Selection",
        {
          kind: 0x7ba0,
          width: 300,
          height: 200,
          frame: 0,
          parts: [
            { x: 0, y: 0, panel: [300, 200], art: 0x2454 },
            { x: 20, y: 15, cliloc: 1074974, width: 260, height: 20, color: 0x7fff },
            { x: 20, y: 45, cliloc: 1074975, width: 260, height: 100, color: 0x7fff },
            { x: 40, y: 160, button: 'ok', art: [0xfb7, 0xfb9] },
            { x: 75, y: 162, cliloc: 1011036, width: 60, height: 20, color: 0x7fff },
            { x: 180, y: 160, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 215, y: 162, cliloc: 1011012, width: 60, height: 20, color: 0x7fff },
          ],
        },
      ],
      [
        'the stat reward offered',
        {
          width: 291,
          height: 173,
          frame: 0,
          kind: 0x193,
          at: [200, 200],
          parts: [
            { x: 0, y: 0, panel: [291, 173], art: 0x13be },
            { x: 5, y: 5, panel: [280, 140], art: 0xa40 },
            { x: 9, y: 9, cliloc: 1076664, width: 272, height: 140, color: 0x7fff },
            { x: 160, y: 147, button: 'ok', art: [0xfb7, 0xfb8] },
            { x: 195, y: 149, cliloc: 1006044, width: 120, height: 20, color: 0x7fff },
            { x: 5, y: 147, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 40, y: 149, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
          ],
        },
      ],
      [
        "the Color Guard's offer",
        {
          kind: 0x7e2,
          width: 420,
          height: 300,
          parts: [
            { x: 0, y: 0, panel: [420, 300], art: 9270 },
            { x: 20, y: 15, cliloc: 1151159, width: 380, height: 20, color: 0x7fff },
            { x: 20, y: 40, cliloc: 1151160, width: 380, height: 200, scroll: true, color: 0x7fff },
            { x: 20, y: 255, button: 'accept', art: [0xfa5, 0xfa7] },
            { x: 55, y: 257, cliloc: 1006044, width: 100, height: 20, color: 0x7fff },
            { x: 300, y: 255, button: 'cancel', art: [0xfb1, 0xfb2] },
            { x: 335, y: 257, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
          ],
        },
        'accept',
      ],
      [
        "a monster's lair rejoined",
        {
          width: 300,
          height: 100,
          frame: 0,
          at: [50, 50],
          kind: 0x7d21,
          parts: [
            { x: 0, y: 0, panel: [300, 100], art: 0x2436 },
            { x: 9, y: 8, cliloc: 1113737, width: 280, height: 20, color: 0x7fff },
            { x: 9, y: 35, cliloc: 1113738, width: 272, height: 40, color: 0x7fff },
            { x: 215, y: 75, button: 'ok', art: [0xfa5, 0xfa7], id: 1 },
            { x: 250, y: 75, cliloc: 1006044, width: 65, height: 20, color: 0x7fff },
            { x: 5, y: 75, button: 'cancel', art: [0xfb1, 0xfb3], id: 2 },
            { x: 40, y: 75, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
          ],
        },
      ],
    ];
    for (const [what, old, yes] of windows) {
      const made = asConfirm(old, yes);
      assert.deepEqual(sent(made.canvas()), sent(old), what);
      const agreeing = old.parts.filter((p) => 'button' in p).map((p) => 'button' in p && p.button);
      assert.deepEqual(
        agreeing.map((_, i) => pressed(made, i + 1)),
        agreeing.map((name) => name === (yes ?? 'ok')),
        `${what}: its yes agrees`,
      );
    }
  });

  test('quitting a quest: the quest engine’s Cancel and a Mondain’s Legacy quest’s Resign', () => {
    const border = (parts: readonly CanvasPart[]): CanvasPart[] => [
      { x: 0, y: 0, tiled: 2702, width: 348, height: 262 },
      { x: 0, y: 0, alpha: [348, 262] },
      { x: 0, y: 15, picture: 10152 },
      { x: 0, y: 30, tiled: 10151, width: 17, height: 200 },
      { x: 0, y: 230, picture: 10154 },
      { x: 15, y: 0, picture: 10252 },
      { x: 30, y: 0, tiled: 10250, width: 300, height: 17 },
      { x: 315, y: 0, picture: 10254 },
      { x: 15, y: 244, picture: 10252 },
      { x: 30, y: 244, tiled: 10250, width: 300, height: 17 },
      { x: 315, y: 244, picture: 10254 },
      { x: 330, y: 15, picture: 10152 },
      { x: 330, y: 30, tiled: 10151, width: 17, height: 200 },
      { x: 330, y: 230, picture: 10154 },
      { x: 333, y: 2, picture: 10006 },
      { x: 333, y: 248, picture: 10006 },
      { x: 2, y: 248, picture: 10006 },
      { x: 2, y: 2, picture: 10006 },
      { x: 25, y: 22, cliloc: 1049000, width: 200, height: 20, color: 32000 },
      { x: 25, y: 40, picture: 3007 },
      ...parts,
    ];
    // The quest engine's, of a quest that is not a tutorial: what is given up, then Quit or Stay.
    const body: CanvasPart[] = [
      { x: 25, y: 60, cliloc: 1049001, width: 300, height: 20, color: 0x7fff },
      { x: 25, y: 81, picture: 0x25e7 },
      { x: 48, y: 80, words: '<BASEFONT COLOR=#00FF00>A Quest</BASEFONT>', width: 280, height: 20 },
      { x: 25, y: 120, cliloc: 1049002, width: 280, height: 20, color: 0x7fff },
      { x: 25, y: 141, picture: 0x25e7 },
      { x: 48, y: 140, cliloc: 1049016, width: 280, height: 20, color: 0x7e0 },
    ];
    const cancel: QuitChoice[] = [
      { name: 'quit', cliloc: 1049005, y: 175, on: true },
      { name: 'stay', cliloc: 1049006, y: 210 },
    ];
    const made = quitConfirm({ kind: 0x7c90, body, choices: cancel });
    same(made, {
      kind: 0x7c90,
      at: [120, 50],
      width: 350,
      height: 265,
      frame: 0,
      closable: false,
      parts: border([
        ...body,
        { x: 25, y: 175, radio: 'quit', on: true, art: [9720, 9723] },
        { x: 60, y: 180, cliloc: 1049005, width: 280, height: 20, color: 0x7fff },
        { x: 25, y: 210, radio: 'stay', art: [9720, 9723] },
        { x: 60, y: 215, cliloc: 1049006, width: 280, height: 20, color: 0x7fff },
        { x: 265, y: 220, button: 'okay', art: [247, 248] },
      ]),
    });
    const answer = made.read({ button: '\u00010', text: {}, checked: ['stay'] });
    assert.equal(quitChosen(answer, cancel), 'stay');
    // Mondain's Legacy's, of a quest in a chain: three answers.
    const resign: QuitChoice[] = [
      { name: 'chain', cliloc: 1075023, y: 145 },
      { name: 'quest', cliloc: 1049005, y: 180, on: true },
      { name: 'none', cliloc: 1049006, y: 215 },
    ];
    const words: CanvasPart = {
      x: 25,
      y: 55,
      cliloc: 1060836,
      width: 300,
      height: 120,
      color: 0x7fff,
    };
    same(quitConfirm({ kind: 0x7c91, body: [words], choices: resign }), {
      kind: 0x7c91,
      at: [120, 50],
      width: 350,
      height: 265,
      frame: 0,
      closable: false,
      parts: border([
        words,
        { x: 25, y: 145, radio: 'chain', art: [0x25f8, 0x25fb] },
        { x: 60, y: 150, cliloc: 1075023, width: 280, height: 20, color: 0x7fff },
        { x: 25, y: 180, radio: 'quest', on: true, art: [0x25f8, 0x25fb] },
        { x: 60, y: 185, cliloc: 1049005, width: 280, height: 20, color: 0x7fff },
        { x: 25, y: 215, radio: 'none', art: [0x25f8, 0x25fb] },
        { x: 60, y: 220, cliloc: 1049006, width: 280, height: 20, color: 0x7fff },
        { x: 265, y: 220, button: 'okay', art: [0xf7, 0xf8] },
      ]),
    });
  });
});

describe('the readers', () => {
  test("an item's lore: the jolly roger's fragment, the medallion's, the forensics' and the gumshoe's evidence", () => {
    same(
      itemLore({
        kind: 0x4a01,
        item: { graphic: 0x1f13, hue: 0x21 },
        title: { cliloc: 1114513, args: '#1159025' },
        subtitle: { cliloc: 1114513, args: '#1159026' },
        body: { cliloc: 1159027, color: 0xc63, back: true, scroll: true },
      }),
      new Sheet<never>({ width: 454, height: 400, frame: 0x24a4, kind: 0x4a01 })
        .item(75, 120, 0x1f13, { hue: 0x21 })
        .cliloc(177, 50, 250, 18, 1114513, { args: '#1159025', color: 0x3442 })
        .cliloc(177, 77, 250, 36, 1114513, { args: '#1159026', color: 0x3442 })
        .cliloc(177, 122, 250, 228, 1159027, { color: 0xc63, back: true, scroll: true })
        .canvas(),
    );
    same(
      itemLore({
        at: [100, 100],
        item: { graphic: 0xa429, hue: 0 },
        title: { cliloc: 1159248 },
        subtitle: { cliloc: 1159033 },
        body: { cliloc: 1159247, color: 0xc63 },
      }),
      {
        width: 454,
        height: 400,
        frame: 0x24a4,
        at: [100, 100],
        parts: [
          { x: 75, y: 120, item: 0xa429, hue: 0 },
          { x: 177, y: 50, cliloc: 1159248, width: 250, height: 18, color: 0x3442 },
          { x: 177, y: 77, cliloc: 1159033, width: 250, height: 36, color: 0x3442 },
          { x: 177, y: 122, cliloc: 1159247, width: 250, height: 228, color: 0xc63 },
        ],
      },
    );
    same(
      itemLore({
        kind: 0x4a08,
        item: { graphic: 0xa52b, x: 30 },
        title: { cliloc: 1114513, args: '#1126303' },
        body: { cliloc: 1159356, color: 0xc63, back: true, scroll: true },
      }),
      new Sheet<never>({ width: 454, height: 400, frame: 0x24a4, kind: 0x4a08 })
        .item(30, 120, 0xa52b)
        .cliloc(177, 50, 250, 18, 1114513, { args: '#1126303', color: 0x3442 })
        .cliloc(177, 77, 250, 273, 1159356, { color: 0xc63, back: true, scroll: true })
        .canvas(),
    );
    // The gumshoe's: the scroll as a panel, the names lines of words in a hue, with a second line or without.
    for (const second of ['found in the cellar', undefined]) {
      const parts: CanvasPart[] = [
        { x: 0, y: 0, panel: [454, 400], art: 9380 },
        { x: 75, y: 120, item: 0x1f13, hue: 0 },
        { x: 177, y: 50, text: 'a bloodied note', hue: 0x26 },
      ];
      if (second) parts.push({ x: 177, y: 77, text: second, hue: 0x26 });
      parts.push({
        x: 177,
        y: second ? 122 : 77,
        cliloc: 1158637,
        width: 250,
        height: second ? 228 : 273,
        scroll: true,
      });
      same(
        itemLore({
          look: 'panel',
          at: [50, 50],
          item: { graphic: 0x1f13, hue: 0 },
          title: { text: 'a bloodied note', hue: 0x26 },
          ...(second ? { subtitle: { text: second, hue: 0x26 } } : {}),
          body: { cliloc: 1158637, scroll: true },
        }),
        { width: 454, height: 400, frame: 0, at: [50, 50], parts },
      );
    }
    // A second line of the script's own wraps in the 40 the game gives it, its words made safe for markup.
    const wrapped = itemLore({
      look: 'panel',
      item: { graphic: 0x1f13 },
      title: { text: 'a bloodied note', hue: 0x26 },
      subtitle: { text: 'found in the cellar of the inn, under a loose board', color: '#6b1010' },
      body: { cliloc: 1158637, scroll: true },
    });
    assert.deepEqual(wrapped.parts[3], {
      x: 177,
      y: 77,
      words:
        '<BASEFONT COLOR=#6B1010>found in the cellar of the inn, under a loose board</BASEFONT>',
      width: 250,
      height: 40,
    });
    const markup = itemLore({
      item: { graphic: 0x1f13 },
      title: { cliloc: 1159248 },
      subtitle: '<I>its markup</I>',
      body: { cliloc: 1158637 },
    });
    assert.deepEqual(markup.parts[2], {
      x: 177,
      y: 77,
      words: '<I>its markup</I>',
      width: 250,
      height: 40,
    });
  });

  test('a reader: a page with a picture, a portrait, a scroll with an author, a story tall and wide', () => {
    const cases: [Sheet<never>, Canvas][] = [
      [
        reader({
          width: 500,
          height: 660,
          frame: 0,
          kind: 0x4a07,
          picture: { picture: 0x761c, x: 0, y: 0 },
          body: {
            x: 115,
            y: 30,
            cliloc: 1159311,
            width: 350,
            height: 600,
            color: 0x1,
            scroll: true,
          },
        }),
        new Sheet<never>({ width: 500, height: 660, frame: 0, kind: 0x4a07 })
          .picture(0, 0, 0x761c)
          .cliloc(115, 30, 350, 600, 1159311, { color: 0x1, scroll: true })
          .canvas(),
      ],
      [
        reader({
          width: 570,
          height: 295,
          frame: 0x2454,
          kind: 0x4a09,
          picture: { picture: 0x9d3d, x: 0, y: 0 },
          body: {
            x: 335,
            y: 24,
            cliloc: 1159379,
            width: 223,
            height: 261,
            color: 0xc63,
            scroll: true,
          },
        }),
        new Sheet<never>({ width: 570, height: 295, frame: 0x2454, kind: 0x4a09 })
          .picture(0, 0, 0x9d3d)
          .cliloc(335, 24, 223, 261, 1159379, { color: 0xc63, scroll: true })
          .canvas(),
      ],
      [
        reader({
          width: 454,
          height: 640,
          frame: 0x24a4,
          kind: 0x4a0a,
          picture: { picture: 0x6d2, x: 60, y: 40 },
          title: {
            x: 27,
            y: 389,
            cliloc: 1114513,
            args: '#1159387',
            width: 398,
            height: 18,
            color: 0xc63,
          },
          body: {
            x: 27,
            y: 416,
            cliloc: 1159386,
            width: 398,
            height: 174,
            color: 0xc63,
            scroll: true,
          },
        }),
        new Sheet<never>({ width: 454, height: 640, frame: 0x24a4, kind: 0x4a0a })
          .picture(60, 40, 0x6d2)
          .cliloc(27, 389, 398, 18, 1114513, { args: '#1159387', color: 0xc63 })
          .cliloc(27, 416, 398, 174, 1159386, { color: 0xc63, scroll: true })
          .canvas(),
      ],
      [
        reader({
          width: 400,
          height: 340,
          frame: 0,
          panel: { art: 9380, x: 6, y: 11, width: 390, height: 324 },
          title: { x: 164, y: 61, cliloc: 1154330, width: 250, height: 24 },
          subtitle: { x: 180, y: 90, cliloc: 1154331, width: 250, height: 24 },
          body: { x: 42, y: 121, cliloc: 1154329, width: 323, height: 174, scroll: true },
        }),
        {
          width: 400,
          height: 340,
          frame: 0,
          parts: [
            { x: 6, y: 11, panel: [390, 324], art: 9380 },
            { x: 164, y: 61, cliloc: 1154330, width: 250, height: 24 },
            { x: 180, y: 90, cliloc: 1154331, width: 250, height: 24 },
            { x: 42, y: 121, cliloc: 1154329, width: 323, height: 174, scroll: true },
          ],
        },
      ],
      [
        reader({
          width: 400,
          height: 600,
          frame: 0,
          at: [50, 50],
          panel: { art: 9300 },
          picture: { picture: 0x9d6c, x: 58, y: 30 },
          title: { x: 0, y: 340, cliloc: 1158563, width: 400, height: 20 },
          body: { x: 5, y: 365, cliloc: 1158564, width: 390, height: 200, scroll: true },
        }),
        {
          width: 400,
          height: 600,
          frame: 0,
          at: [50, 50],
          parts: [
            { x: 0, y: 0, panel: [400, 600], art: 9300 },
            { x: 58, y: 30, picture: 0x9d6c },
            { x: 0, y: 340, cliloc: 1158563, width: 400, height: 20 },
            { x: 5, y: 365, cliloc: 1158564, width: 390, height: 200, scroll: true },
          ],
        },
      ],
    ];
    for (const [made, old] of cases) same(made, old);
  });

  test("pages of a conversation, each with its turns (Exploring the Deep's)", () => {
    const pages = [
      { words: 1154328, choices: [{ page: 2, words: 1154330 }] },
      { words: 1154329, choices: [] },
    ];
    const parts: CanvasPart[] = [
      { x: 0, y: 0, panel: [454, 400], art: 9380 },
      { x: 140, y: 45, cliloc: 1154327, width: 250, height: 24 },
    ];
    pages.forEach((one, i) => {
      parts.push({ page: i + 1 });
      parts.push({ x: 107, y: 140, cliloc: one.words, width: 300, height: 150, scroll: true });
      one.choices.forEach((choice, n) => {
        parts.push({ x: 110, y: 300 + n * 24, turn: choice.page, art: [0x4b9, 0x4ba] });
        parts.push({ x: 145, y: 300 + n * 24, cliloc: choice.words, width: 250, height: 24 });
      });
    });
    same(
      reader({
        width: 454,
        height: 400,
        frame: 0,
        kind: 0x7b31,
        panel: { art: 9380 },
        title: { x: 140, y: 45, cliloc: 1154327, width: 250, height: 24 },
        pages: pages.map((one) => ({
          body: { x: 107, y: 140, cliloc: one.words, width: 300, height: 150, scroll: true },
          turns: one.choices.map((choice, n) => ({
            page: choice.page,
            x: 110,
            y: 300 + n * 24,
            art: [0x4b9, 0x4ba] as const,
            label: { x: 145, y: 300 + n * 24, cliloc: choice.words, width: 250, height: 24 },
          })),
        })),
      }),
      { width: 454, height: 400, frame: 0, kind: 0x7b31, parts },
    );
  });

  test("pages on the dark see-through backing, each with its own OKAY: the Arch Zealot's account, as it was built", () => {
    const white = 0x7fff;
    const pages = [
      { words: 1153671, topics: [[1153672, 2] as const] },
      { words: 1153673, topics: [] },
    ];
    const parts: CanvasPart[] = [
      { x: 54, y: 33, tiled: 2624, width: 369, height: 400 },
      { x: 54, y: 33, alpha: [369, 400] },
      { x: 140, y: 60, cliloc: 1153670, width: 250, height: 24, color: white },
    ];
    pages.forEach((one, i) => {
      parts.push(
        { page: i + 1 },
        { x: 107, y: 110, cliloc: one.words, width: 300, height: 140, color: white, scroll: true },
      );
      for (const [cliloc, page] of one.topics)
        parts.push(
          { x: 125, y: 360, turn: page, art: [0x26b0, 0x26b1] },
          { x: 155, y: 360, cliloc, width: 250, height: 24, color: white },
        );
      parts.push({ x: 325, y: 390, button: 'ok', art: [0xf7, 0xf8] });
    });
    const made = reader<'ok'>({
      width: 470,
      height: 450,
      frame: 0,
      kind: 0x7b40,
      backing: { x: 54, y: 33, width: 369, height: 400 },
      title: { x: 140, y: 60, cliloc: 1153670, width: 250, height: 24, color: white },
      pages: pages.map((one) => ({
        body: {
          x: 107,
          y: 110,
          cliloc: one.words,
          width: 300,
          height: 140,
          color: white,
          scroll: true,
        },
        turns: one.topics.map(([cliloc, page]) => ({
          page,
          x: 125,
          y: 360,
          art: [0x26b0, 0x26b1] as const,
          label: { x: 155, y: 360, cliloc, width: 250, height: 24, color: white },
        })),
        button: { value: 'ok' as const, x: 325, y: 390, art: [0xf7, 0xf8] as const },
      })),
    });
    same(made, { width: 470, height: 450, frame: 0, kind: 0x7b40, parts });
    // Each page's OKAY is a button of its own, each standing for the same.
    assert.deepEqual([pressed(made, 1), pressed(made, 2)], ['ok', 'ok']);
  });

  test('a picture alone: the map of the known world (on the standard frame), a painting (on none)', () => {
    same(pictureWindow({ picture: 0x12b, width: 400, height: 400, at: [50, 50], frame: 5054 }), {
      width: 400,
      height: 400,
      at: [50, 50],
      parts: [{ x: 0, y: 0, picture: 0x12b }],
    });
    same(pictureWindow({ picture: 0x9d6c, width: 720, height: 285 }), {
      width: 720,
      height: 285,
      frame: 0,
      parts: [{ x: 0, y: 0, picture: 0x9d6c }],
    });
  });
});

describe('the selection grid, the small list, the rewards list', () => {
  test("the ninja's animal forms, as animalFormWindow builds them, at every skill", () => {
    for (const skill of [0, 50, 100, 120]) {
      const shown = ANIMAL_FORMS.map((form, i) => ({ form, i })).filter(
        ({ form }) => skill >= form.skill && !form.mastery && form.since === undefined,
      );
      const made = selectionGrid({
        title: 1063394,
        cancel: { value: 'cancel', cliloc: 1011012 },
        entries: shown.map(({ form, i }) => ({
          value: String(i),
          item: { graphic: form.art, hue: form.artHue, at: form.artAt },
          label: form.name,
          tooltip: form.tooltip,
        })),
      });
      same(made, animalFormWindow(skill));
    }
  });

  test('Spell Trigger: its three dark bands under the patch, CANCEL first and numbered 1, the spells from 100, a second page', () => {
    const offered = TRIGGERED.slice(0, 12);
    const spot = (i: number) => ({
      x: i % 2 === 0 ? 14 : 264,
      y: 44 + 64 * Math.trunc((i % 10) / 2),
    });
    const old: Canvas = {
      width: 520,
      height: 404,
      frame: 0x13be,
      at: [60, 36],
      parts: [
        { x: 10, y: 10, tiled: 0xa40, width: 500, height: 20 },
        { x: 10, y: 40, tiled: 0xa40, width: 500, height: 324 },
        { x: 10, y: 374, tiled: 0xa40, width: 500, height: 20 },
        { x: 10, y: 10, alpha: [500, 384] },
        { x: 10, y: 374, button: 'cancel', art: [0xfb1, 0xfb2], id: 1 },
        { x: 45, y: 376, cliloc: 1060051, width: 450, height: 20, color: 0x7fff },
        { x: 14, y: 12, cliloc: 1080151, width: 500, height: 20, color: 0x7fff },
        { page: 1 },
        ...offered.flatMap((one, i): CanvasPart[] => {
          const at = spot(i);
          return [
            ...(i === 10
              ? ([
                  { x: 400, y: 374, turn: 2, art: [0xfa5, 0xfa7] },
                  { x: 440, y: 376, cliloc: 1043353, width: 60, height: 20, color: 0x7fff },
                  { page: 2 },
                  { x: 300, y: 374, turn: 1, art: [0xfae, 0xfb0] },
                  { x: 340, y: 376, cliloc: 1011393, width: 60, height: 20, color: 0x7fff },
                ] as CanvasPart[])
              : []),
            {
              x: at.x,
              y: at.y,
              button: one.name,
              art: [0x918, 0x919],
              id: 100 + i,
              tooltip: one.tooltip,
            },
            { x: at.x + 15, y: at.y + 20, item: 0x2d9e + one.spell - 678 },
            { x: at.x + 84, y: at.y, cliloc: one.cliloc, width: 170, height: 60, color: 0x7fff },
          ];
        }),
      ],
    };
    same(
      selectionGrid({
        look: 'plain',
        at: [60, 36],
        title: 1080151,
        cancel: { value: 'cancel', cliloc: 1060051, id: 1 },
        entries: offered.map((one, i) => ({
          value: one.name,
          item: { graphic: 0x2d9e + one.spell - 678, at: [15, 20] as const },
          label: { cliloc: one.cliloc },
          labelWidth: 170,
          tooltip: one.tooltip,
          id: 100 + i,
        })),
      }),
      old,
    );
  });

  test("Ihara Soko's image tile buttons, over two pages and on none: as treasures-of-tokuno built them", () => {
    type Tile = { graphic: number; hue: number; label: number | string; tooltip?: number };
    // The window as the script built it by hand: CANCEL before the title, Back to the page before.
    const old = (list: readonly Tile[]): Canvas => {
      const x = 2 * 250;
      const y = 5 * 64;
      const sheet = new Sheet<number | 'cancel'>({
        kind: 0x72,
        at: [10, 10],
        width: x + 20,
        height: y + 84,
        frame: 0,
      })
        .panel(0, 0, x + 20, y + 84, 0x13be)
        .tiled(10, 10, x, 20, 0xa40)
        .tiled(10, 40, x, y + 4, 0xa40)
        .tiled(10, y + 54, x, 20, 0xa40)
        .alpha(10, 10, x, y + 64)
        .button(10, y + 54, 'cancel', [0xfb1, 0xfb2])
        .cliloc(45, y + 56, x - 50, 20, 1060051, 0x7fff)
        .cliloc(14, 12, x, 20, 1071012, 0x7fff)
        .page(1);
      list.forEach((tile, i) => {
        const position = i % 10;
        const innerX = (position % 2) * 250 + 14;
        const innerY = Math.floor(position / 2) * 64 + 44;
        const page = Math.floor(i / 10) + 1;
        if (position === 0 && i !== 0)
          sheet
            .turn(x - 100, y + 54, page, [0xfa5, 0xfa7])
            .cliloc(x - 60, y + 56, 60, 20, 1043353, 0x7fff)
            .page(page)
            .turn(x - 200, y + 54, page - 1, [0xfae, 0xfb0])
            .cliloc(x - 160, y + 56, 60, 20, 1011393, 0x7fff);
        sheet
          .button(innerX, innerY, i, [0x918, 0x919], tile.tooltip ? { tooltip: tile.tooltip } : {})
          .item(innerX + 15, innerY + 10, tile.graphic, { hue: tile.hue });
        if (typeof tile.label === 'number')
          sheet.cliloc(innerX + 84, innerY, 250, 60, tile.label, 0x7fff);
        else
          sheet.html(
            innerX + 84,
            innerY,
            250,
            60,
            `<BASEFONT COLOR=#FFFFFF>${tile.label}</BASEFONT>`,
          );
      });
      return sheet.canvas();
    };
    const made = (list: readonly Tile[]) =>
      selectionGrid<number, 'cancel'>({
        look: 'tokuno',
        kind: 0x72,
        at: [10, 10],
        title: 1071012,
        cancel: { value: 'cancel', cliloc: 1060051 },
        entries: list.map((tile, i) => ({
          value: i,
          item: { graphic: tile.graphic, hue: tile.hue, at: [15, 10] as const },
          label: typeof tile.label === 'number' ? { cliloc: tile.label } : tile.label,
          ...(tile.tooltip !== undefined ? { tooltip: tile.tooltip } : {}),
        })),
      });
    const tiles: Tile[] = Array.from({ length: 23 }, (_, i) => ({
      graphic: 0x2700 + i,
      hue: i % 2 ? 0x480 : 0,
      label: i % 3 ? 1070996 + i : `a treasure ${i}`,
      ...(i % 4 === 0 ? { tooltip: 1071000 + i } : {}),
    }));
    for (const list of [tiles, tiles.slice(0, 3), []]) same(made(list), old(list));
    assert.deepEqual([pressed(made(tiles), 1), pressed(made(tiles), 2)], ['cancel', 0]);
  });

  test("the menu of options: Dawn's Music Box's tracks over pages, as heritage-items built it, and a reward's choices on one", () => {
    const head = (title: number): CanvasPart[] => [
      { x: 10, y: 10, tiled: 0xa40, width: 253, height: 20 },
      { x: 10, y: 40, tiled: 0xa40, width: 253, height: 244 },
      { x: 10, y: 294, tiled: 0xa40, width: 253, height: 20 },
      { x: 10, y: 10, alpha: [253, 304] },
      { x: 10, y: 294, button: 'cancel', art: [0xfb1, 0xfb2] },
      { x: 45, y: 296, cliloc: 1060051, width: 450, height: 20, color: 0x7fff },
      { x: 14, y: 12, cliloc: title, width: 273, height: 20, color: 0x7fff },
    ];
    // The music box: its tracks and Stop Song, ten to a page.
    const tracks = Array.from({ length: 13 }, (_, i) => 1075152 + i);
    const songs = [...tracks, 1075207];
    const pages = Math.ceil(songs.length / 10);
    const parts = head(1075130);
    songs.forEach((cliloc, i) => {
      const [page, pos] = [Math.floor(i / 10) + 1, i % 10];
      if (pos === 0) {
        parts.push({ page });
        if (page > 1) parts.push({ x: 193, y: 294, turn: page - 1, art: [0xfae, 0xfaf] });
        if (page < pages) parts.push({ x: 228, y: 294, turn: page + 1, art: [0xfa5, 0xfa6] });
      }
      const y = 49 + pos * 24;
      parts.push(
        { x: 19, y, button: `song:${i}`, art: [0x845, 0x846] },
        { x: 44, y: y - 2, cliloc, width: 213, height: 20, color: 0x7fff },
      );
    });
    const music = optionMenu<number | 'stop', 'cancel'>({
      kind: 0x1a03,
      title: 1075130,
      cancel: { value: 'cancel' },
      perPage: 10,
      options: songs.map((cliloc, i) => ({
        value: i < tracks.length ? i : 'stop',
        label: { cliloc },
      })),
    });
    same(music, { width: 273, height: 324, kind: 0x1a03, at: [60, 36], parts });
    assert.deepEqual(
      [pressed(music, 1), pressed(music, 2), pressed(music, 15)],
      ['cancel', 0, 'stop'],
    );
    // A reward's choices, the client's words and a name, all on its one page.
    same(
      optionMenu({
        title: 1080392,
        cancel: { value: 'cancel', id: 0 },
        options: [
          { value: 'a', label: { cliloc: 1080393 }, id: 1 },
          { value: 'b', label: 'A banner', id: 2 },
        ],
      }),
      {
        width: 273,
        height: 324,
        at: [60, 36],
        parts: [
          ...head(1080392).map((part) => ('button' in part ? { ...part, id: 0 } : part)),
          { page: 1 },
          { x: 19, y: 49, button: 'a', art: [0x845, 0x846], id: 1 },
          { x: 44, y: 47, cliloc: 1080393, width: 213, height: 20, color: 0x7fff },
          { x: 19, y: 73, button: 'b', art: [0x845, 0x846], id: 2 },
          {
            x: 44,
            y: 71,
            words: '<BASEFONT COLOR=#FFFFFF>A banner</BASEFONT>',
            width: 213,
            height: 20,
          },
        ],
      },
    );
  });

  test('the small list: Select Enchant and Select Training, as they are built', () => {
    same(
      selectList({
        title: 1080133,
        entries: ENCHANTMENTS.map((one, i) => ({
          value: one.choice,
          cliloc: one.label,
          id: i + 1,
        })),
      }),
      {
        width: 260,
        height: 187,
        frame: 3600,
        at: [20, 20],
        parts: [
          { x: 5, y: 15, alpha: [242, 170] },
          { x: 220, y: 15, tiled: 10464, width: 30, height: 162 },
          { x: 0, y: 3, item: 6882 },
          { x: -8, y: 170, item: 6880 },
          { x: 185, y: 3, item: 6883 },
          { x: 192, y: 170, item: 6881 },
          { x: 20, y: 22, cliloc: 1080133, width: 150, height: 16, color: 0x07ff },
          ...ENCHANTMENTS.flatMap((one, i): CanvasPart[] => [
            { x: 20, y: 50 + i * 25, button: one.choice, art: [9702, 9703], id: i + 1 },
            { x: 45, y: 50 + i * 25, cliloc: one.label, width: 200, height: 16, color: 0x07ff },
          ]),
        ],
      },
    );
    const trainings = [1156109, 1153271, 1156108, 1157544];
    same(
      selectList({
        look: 'training',
        title: 1156113,
        entries: trainings.map((cliloc, i) => ({ value: i, cliloc })),
      }),
      {
        width: 260,
        height: 187,
        frame: 3600,
        at: [100, 100],
        parts: [
          { x: 10, y: 10, alpha: [240, 167] },
          { x: 220, y: 15, tiled: 10464, width: 30, height: 162 },
          { x: 20, y: 20, cliloc: 1156113, width: 150, height: 16, color: 0x07ff },
          ...trainings.flatMap((cliloc, i): CanvasPart[] => [
            { x: 20, y: 40 + i * 20, button: String(i), art: [9762, 9763] },
            { x: 43, y: 40 + i * 20, cliloc, width: 150, height: 16, color: 0x07ff },
          ]),
        ],
      },
    );
  });

  /** The rewards' scroll, as the collections' `frame()` draws it. */
  const scroll = (title: number): CanvasPart[] => [
    { x: 0, y: 0, picture: 0x1f40 },
    { x: 20, y: 37, tiled: 0x1f42, width: 300, height: 308 },
    { x: 20, y: 325, picture: 0x1f43 },
    { x: 35, y: 8, picture: 0x39 },
    { x: 65, y: 8, tiled: 0x3a, width: 257, height: 10 },
    { x: 290, y: 8, picture: 0x3b },
    { x: 32, y: 33, picture: 0x2635 },
    { x: 70, y: 55, tiled: 0x23c5, width: 230, height: 2 },
    { x: 70, y: 35, cliloc: title, width: 270, height: 20, color: 0x1 },
  ];
  const REWARDS = Array.from({ length: 8 }, (_, i) => ({
    graphic: 0x0f13 + i,
    hue: i % 3,
    points: 1000 * (i + 1),
    label: 1073136 + i,
  }));

  test("the rewards list: the community collection's (with Status), Clean Up Britannia's (ten to a page), the Huntmaster's", () => {
    const points = 4500;
    // The community collection's, as showRewards builds it (six to a page, Status on each).
    const loc = (x: number, y: number, cliloc: number, width = 150): CanvasPart => ({
      x,
      y,
      cliloc,
      width,
      height: 20,
      color: 0x1,
    });
    const parts = scroll(1072835);
    const book = [REWARDS.slice(0, 6), REWARDS.slice(6)];
    book.forEach((rows, p) => {
      parts.push({ page: p + 1 });
      parts.push(
        loc(50, 65, 1072843),
        { x: 230, y: 65, text: String(points), hue: 0x64 },
        { x: 35, y: 85, tiled: 0x23c5, width: 270, height: 2 },
        loc(35, 90, 1072844, 270),
      );
      rows.forEach((one, row) => {
        const i = p * 6 + row;
        const y = 110 + row * 30;
        const enough = points >= one.points;
        if (enough)
          parts.push({
            x: 35,
            y: y + 5,
            button: `reward:${i}`,
            art: [0x837, 0x838],
            id: 200 + i,
            tooltip: one.label,
          });
        parts.push({ x: 55, y, item: one.graphic, hue: enough ? one.hue : 0x3e9 });
        parts.push({ x: 115, y: y + 5, text: String(one.points), hue: enough ? 0x64 : 0x21 });
      });
      parts.push(
        { x: 50, y: 335, button: 'status', art: [0x15e3, 0x15e7], id: 2 },
        loc(75, 335, 1072845, 100),
      );
      if (p + 1 > 1)
        parts.push({ x: 150, y: 335, turn: p, art: [0x15e3, 0x15e7] }, loc(170, 335, 1074880, 60));
      if (p !== book.length - 1)
        parts.push(
          { x: 300, y: 335, turn: p + 2, art: [0x15e1, 0x15e5] },
          loc(240, 335, 1072854, 60),
        );
    });
    const entries = REWARDS.map((one, i) => ({
      value: i,
      graphic: one.graphic,
      hue: one.hue,
      points: one.points,
      tooltip: one.label,
      id: 200 + i,
    }));
    const made = rewardsList({
      kind: 0x7b40,
      at: [250, 50],
      title: 1072835,
      points,
      rewards: entries,
      status: { value: 'status' as const, id: 2 },
    });
    same(made, { kind: 0x7b40, width: 340, height: 370, frame: 0, at: [250, 50], parts });
    assert.equal(pressed(made, 1), 0);
    assert.equal(made.read({ button: '\u00014', text: {}, checked: [] })?.pressed, 'status');

    // Clean Up Britannia's, as cleanup-britannia's rewardsSheet built it: ten to a page, 22 apart,
    // no Status, its points written with commas, the whole of what they have.
    const had = 2500.75;
    const many = Array.from({ length: 12 }, (_, i) => ({
      graphic: 0x0f13 + i,
      hue: i % 3,
      points: 250 * (i + 1),
      label: 1151330 + i,
    }));
    const cleanup = scroll(1151316);
    for (let page = 0; page < 2; page++) {
      cleanup.push({ page: page + 1 });
      cleanup.push(
        { x: 50, y: 65, cliloc: 1072843, width: 150, height: 20, color: 0x1 },
        { x: 230, y: 65, text: String(Math.floor(had)), hue: 0x64 },
        { x: 35, y: 85, tiled: 0x23c5, width: 270, height: 2 },
        { x: 35, y: 90, cliloc: 1072844, width: 270, height: 20, color: 0x1 },
      );
      many.slice(page * 10, page * 10 + 10).forEach((reward, row) => {
        const i = page * 10 + row;
        const y = 110 + row * 22;
        const enough = had >= reward.points;
        if (enough)
          cleanup.push({
            x: 35,
            y: y + 5,
            button: `reward:${i}`,
            art: [0x837, 0x838],
            id: 200 + i,
            tooltip: reward.label,
          });
        cleanup.push({ x: 55, y, item: reward.graphic, hue: enough ? reward.hue : 0x3e9 });
        cleanup.push({
          x: 150,
          y: y + 5,
          text: reward.points.toLocaleString('en-US'),
          hue: enough ? 0x64 : 0x21,
        });
      });
      if (page > 0)
        cleanup.push(
          { x: 150, y: 335, turn: page, art: [0x15e3, 0x15e7] },
          { x: 170, y: 335, cliloc: 1074880, width: 60, height: 20, color: 0x1 },
        );
      if (page < 1)
        cleanup.push(
          { x: 300, y: 335, turn: page + 2, art: [0x15e1, 0x15e5] },
          { x: 240, y: 335, cliloc: 1072854, width: 60, height: 20, color: 0x1 },
        );
    }
    same(
      rewardsList({
        look: 'cleanup',
        kind: 0x7b41,
        title: 1151316,
        points: had,
        pointsText: (n) => String(Math.floor(n)),
        costText: (n) => n.toLocaleString('en-US'),
        rewards: many.map((one, i) => ({
          value: i,
          graphic: one.graphic,
          hue: one.hue,
          points: one.points,
          tooltip: one.label,
          id: 200 + i,
        })),
      }),
      { kind: 0x7b41, width: 340, height: 370, frame: 0, at: [50, 50], parts: cleanup },
    );

    // The Huntmaster's: the points once, five to a page 42 apart, a reward for a point.
    for (const mine of [0, 3]) {
      const hunt = [
        ...scroll(1155726),
        { x: 50, y: 65, cliloc: 1072843, width: 150, height: 20, color: 0x1 },
        { x: 230, y: 65, text: String(mine), hue: 0x64 },
        { x: 35, y: 85, tiled: 0x23c5, width: 270, height: 2 },
        { x: 35, y: 90, cliloc: 1072844, width: 270, height: 20, color: 0x1 },
      ] as CanvasPart[];
      for (let page = 0; page < 2; page++) {
        hunt.push({ page: page + 1 });
        REWARDS.slice(page * 5, (page + 1) * 5).forEach((reward, row) => {
          const y = 110 + row * 42;
          if (mine >= 1)
            hunt.push({
              x: 35,
              y: y + 10,
              button: `reward ${row}`,
              art: [0x837, 0x838],
              tooltip: reward.label,
            });
          hunt.push(
            { x: 60, y, item: reward.graphic, hue: mine >= 1 ? 0 : 0x3e9 },
            { x: 130, y: y + 10, text: '1', hue: mine >= 1 ? 0x64 : 0x21 },
          );
        });
        if (page > 0)
          hunt.push(
            { x: 150, y: 325, turn: page, art: [0x15e3, 0x15e7] },
            { x: 170, y: 325, cliloc: 1074880, width: 60, height: 20, color: 0x1 },
          );
        if (page < 1)
          hunt.push(
            { x: 300, y: 325, turn: page + 2, art: [0x15e1, 0x15e5] },
            { x: 240, y: 325, cliloc: 1072854, width: 60, height: 20, color: 0x1 },
          );
      }
      same(
        rewardsList({
          look: 'huntmaster',
          kind: 0x7b42,
          title: 1155726,
          points: mine,
          rewards: REWARDS.map((one, i) => ({
            value: i,
            graphic: one.graphic,
            points: 1,
            tooltip: one.label,
          })),
          affords: () => mine >= 1,
        }),
        { kind: 0x7b42, at: [50, 50], width: 340, height: 360, frame: 0, parts: hunt },
      );
    }
  });
});

describe('the categories window and the value confirmation', () => {
  /** Imbuing's dark backing, as its windows drew it by hand. */
  const backing = (sheet: Sheet<unknown>, lines: readonly number[]): Sheet<unknown> => {
    const { width, height } = sheet.options;
    sheet.tiled(10, 10, width - 20, height - 20, 2624);
    for (const y of lines) sheet.tiled(10, y, width - 20, 10, 5058);
    return sheet.alpha(10, 10, width - 20, height - 20);
  };
  const white = (
    sheet: Sheet<unknown>,
    x: number,
    y: number,
    cliloc: number,
    w: number,
    args?: string,
  ) =>
    sheet.cliloc(x, y, w, 20, cliloc, { color: 0x7fff, ...(args !== undefined ? { args } : {}) });
  const centred = (x: number, y: number, words: string): CanvasPart => ({
    x,
    y,
    words: `<CENTER>${words}</CENTER>`,
    width: 126,
    height: 18,
  });
  const WIDE = [0x9cc8, 0x9cc7] as const;

  test("imbuing's properties and animal training's menu, as each was built by hand; each button its value and number", () => {
    // Imbuing's, as its script built it.
    const old = backing(
      new Sheet({ width: 520, height: 520, kind: 0x494d, at: [50, 50] }),
      [30, 480],
    );
    old.tiled(230, 40, 10, 440, 5058);
    white(old, 10, 12, 1079588, 520);
    white(old, 10, 60, 1044010, 220);
    white(old, 240, 60, 1044011, 270);
    [1114248, 1114249].forEach((cliloc, i) => {
      old.button(15, 90 + i * 25, i, [4005, 4007], { id: 10001 + i });
      white(old, 50, 90 + i * 25, cliloc, 150);
    });
    [1061158, 1061159, 1061160].forEach((cliloc, i) => {
      old.button(250, 90 + i * 20, i, [4005, 4007], { id: 10100 + i });
      white(old, 295, 90 + i * 20, cliloc, 150);
    });
    old.button(15, 490, 'cancel', [4005, 4007], { id: 1 });
    white(old, 50, 490, 1011012, 150);
    const imbuing = categoriesWindow<{ category: number } | { property: number } | 'cancel'>({
      look: 'imbuing',
      kind: 0x494d,
      title: 1079588,
      categories: [1114248, 1114249].map((cliloc, i) => ({
        value: { category: i },
        cliloc,
        id: 10001 + i,
      })),
      selections: [1061158, 1061159, 1061160].map((cliloc, i) => ({
        value: { property: i },
        cliloc,
        id: 10100 + i,
      })),
      foot: [{ value: 'cancel', label: { cliloc: 1011012 }, id: 1 }],
    });
    same(imbuing, old.canvas());
    assert.deepEqual(
      [1, 4, 6].map((n) => pressed(imbuing, n)),
      [{ category: 0 }, { property: 1 }, 'cancel'],
    );

    // Animal training's, as its script built it.
    const train = new Sheet({ kind: 0x7b43, width: 574, height: 560, frame: 0, at: [40, 200] }).add(
      { x: 0, y: 0, panel: [574, 560], art: 0x24a4 },
      { x: 0, y: 11, cliloc: 1157485, width: 574, height: 18, color: 0 },
      { x: 35, y: 40, tiled: 2624, width: 220, height: 440 },
      { x: 37, y: 42, tiled: 3004, width: 216, height: 436 },
      { x: 265, y: 40, tiled: 2624, width: 270, height: 440 },
      { x: 267, y: 42, tiled: 3004, width: 266, height: 436 },
      { x: 35, y: 63, cliloc: 1044010, width: 220, height: 20, color: 0 },
      { x: 265, y: 63, cliloc: 1044011, width: 270, height: 20, color: 0 },
    );
    ['CANCEL', 'PLAN', 'INFO'].forEach((words, i) =>
      train
        .button([35, 220, 410][i] ?? 0, 490, words, WIDE)
        .add(centred([35, 220, 410][i] ?? 0, 493, words)),
    );
    [3010049, 1114254].forEach((cliloc, i) =>
      train
        .button(40, 90 + i * 24, i, [4005, 4007])
        .add({ x: 75, y: 92 + i * 24, cliloc, width: 180, height: 16, color: 0 }),
    );
    [1028335].forEach((cliloc, i) =>
      train
        .button(275, 90 + i * 22, i, [4005, 4007])
        .add({ x: 320, y: 92 + i * 22, cliloc, width: 215, height: 20, color: 0 }),
    );
    const menu = categoriesWindow<string | { category: number } | { point: number }>({
      look: 'training',
      kind: 0x7b43,
      title: 1157485,
      categories: [3010049, 1114254].map((cliloc, i) => ({ value: { category: i }, cliloc })),
      selections: [{ value: { point: 0 }, cliloc: 1028335 }],
      foot: ['CANCEL', 'PLAN', 'INFO'].map((words) => ({ value: words, label: words })),
    });
    same(menu, train.canvas());
    assert.deepEqual(
      [1, 3, 4, 6].map((n) => pressed(menu, n)),
      ['CANCEL', 'INFO', { category: 0 }, { point: 0 }],
    );
  });

  test("imbuing's confirmation and animal training's, as each was built by hand: the arrows where the value may be set, and pictures where it may not", () => {
    const ICE = 0x481;
    const imbued = (stepped: boolean): Sheet<unknown> => {
      const old = backing(
        new Sheet({ width: 520, height: 440, kind: 0x494d, at: [50, 50] }),
        [30, 180, 330, 400],
      );
      old.tiled(250, 40, 10, 290, 5058);
      white(old, 10, 12, 1079717, 520);
      white(old, 50, 50, 1114269, 200);
      white(old, 25, 80, 1114270, 80);
      white(old, 95, 80, 1114057, 150, '#1061159');
      white(old, 25, 100, 1114271, 80);
      white(old, 25, 120, 1114272, 80).text(95, 120, '1.0x', ICE);
      white(old, 25, 140, 1114273, 80).text(95, 140, '20%', ICE);
      old.cliloc(280, 55, 200, 110, 1112009, 0x7fff);
      white(old, 10, 200, 1044055, 245);
      white(old, 40, 230, 1031697, 180).text(210, 230, '1', ICE);
      white(old, 350, 200, 1113650, 150);
      white(old, 280, 220, 1113645, 150).text(430, 220, '1/5', 0x41);
      white(old, 300, 300, 1044057, 150).text(420, 300, '100.0%', ICE);
      if (stepped) {
        white(old, 235, 350, 1062300, 100).text(256, 370, '3%', ICE);
        [179, 199, 221, 280, 300, 320].forEach((x, i) =>
          old
            .button(x, 372, i, [0x1464, 0x1464], { id: 10053 + i })
            .text(x + 2, 370, ['<<<', '<<', '<', '>', '>>', '>>>'][i] ?? '', 0),
        );
      }
      old.button(15, 410, 'back', [4005, 4007], { id: 10099 });
      white(old, 50, 410, 1114268, 100).button(390, 410, 'imbue', [4005, 4007], { id: 10100 });
      return white(old, 425, 410, 1114267, 120);
    };
    const imbuing = (stepped: boolean) =>
      valueConfirm<number | 'back' | 'imbue'>({
        look: 'imbuing',
        kind: 0x494d,
        property: 1061159,
        weight: '1.0x',
        intensity: '20%',
        description: 1112009,
        needs: [{ cliloc: 1031697, value: '1', hue: ICE }],
        results: [{ cliloc: 1113645, value: '1/5', hue: 0x41 }],
        chance: { value: '100.0%', hue: ICE },
        value: '3%',
        ...(stepped ? { steps: [0, 1, 2, 3, 4, 5].map((i) => ({ value: i, id: 10053 + i })) } : {}),
        back: { value: 'back', label: { cliloc: 1114268 }, id: 10099 },
        go: { value: 'imbue', label: { cliloc: 1114267 }, id: 10100 },
      });
    for (const stepped of [true, false]) same(imbuing(stepped), imbued(stepped).canvas());
    assert.deepEqual(
      [1, 6, 7, 8].map((n) => pressed(imbuing(true), n)),
      [0, 5, 'back', 'imbue'],
    );

    const trained = (adjustable: boolean, needs: boolean): Sheet<unknown> => {
      const old = new Sheet({ kind: 0x7b44, width: 574, height: 470, frame: 0, at: [50, 200] }).add(
        { x: 0, y: 0, panel: [574, 470], art: 0x24a4 },
        { x: 0, y: 12, cliloc: 1157486, width: 574, height: 16, color: 0 },
      );
      for (const [x, y] of [
        [35, 40],
        [290, 40],
        [35, 190],
        [290, 190],
      ] as const)
        old.tiled(x, y, 245, 140, 2624).tiled(x + 2, y + 2, 241, 136, 3004);
      old.tiled(35, 340, 500, 60, 2624).tiled(37, 342, 496, 56, 3004);
      old.button(40, 410, 'back', WIDE).add(centred(40, 413, 'Back'));
      old
        .button(415, 410, 'train', WIDE)
        .add(
          centred(415, 413, 'Train Pet'),
          { x: 35, y: 55, cliloc: 1114513, width: 245, height: 20, args: '#1114269' },
          { x: 50, y: 85, cliloc: 1114270, width: 60, height: 16, color: 0 },
          { x: 50, y: 105, cliloc: 1114272, width: 60, height: 16, color: 0 },
          { x: 120, y: 85, cliloc: 1028335, width: 200, height: 16, color: 0 },
          { x: 120, y: 105, text: '1.0', hue: 0 },
          { x: 305, y: 55, cliloc: 1157503, width: 215, height: 115, back: true, scroll: true },
          { x: 290, y: 205, cliloc: 1114513, width: 245, height: 20, args: '#1113650' },
          { x: 35, y: 205, cliloc: 1114513, width: 245, height: 20, args: '#1157493' },
        );
      if (needs)
        old.add(
          { x: 45, y: 225, cliloc: 1157517, width: 190, height: 18, color: 0 },
          { x: 245, y: 225, text: '100', hue: 0x26 },
        );
      else
        old.add({
          x: 45,
          y: 225,
          cliloc: 1049640,
          width: 225,
          height: 60,
          args: '#1028335',
          color: 0,
        });
      old.add(
        { x: 305, y: 225, cliloc: 1157490, width: 145, height: 18, color: 0 },
        { x: 455, y: 225, text: '1201', hue: 0 },
        { x: 230, y: 352, cliloc: 1113586, width: 150, height: 18, color: 0 },
        { x: 267, y: 373, words: '<CENTER>300</CENTER>', width: 40, height: 18 },
      );
      [205, 225, 245, 305, 325, 345].forEach((x, i) => {
        if (adjustable) old.button(x, 375, i, [0x1464, 0x1464]);
        else old.picture(x, 375, 0x1464);
        old.text(x + 2, 373, ['<<<', '<<', '<', '>', '>>', '>>>'][i] ?? '', 0);
      });
      return old;
    };
    const training = (adjustable: boolean, needs: boolean) =>
      valueConfirm<number | 'back' | 'train'>({
        look: 'training',
        kind: 0x7b44,
        property: 1028335,
        weight: '1.0',
        description: 1157503,
        needs: needs ? [{ cliloc: 1157517, value: '100', hue: 0x26 }] : [],
        needsNote: { cliloc: 1049640, args: '#1028335' },
        results: [{ cliloc: 1157490, value: '1201', hue: 0 }],
        value: '300',
        ...(adjustable ? { steps: [0, 1, 2, 3, 4, 5].map((i) => ({ value: i })) } : {}),
        back: { value: 'back', label: 'Back' },
        go: { value: 'train', label: 'Train Pet' },
      });
    for (const adjustable of [true, false])
      for (const needs of [true, false])
        same(training(adjustable, needs), trained(adjustable, needs).canvas());
    assert.deepEqual(
      [1, 2, 3, 8].map((n) => pressed(training(true, true), n)),
      ['back', 'train', 0, 5],
    );
    assert.deepEqual(
      [1, 2, 3].map((n) => pressed(training(false, true), n)),
      ['back', 'train', undefined],
      'no arrows to press where the value may not be set',
    );
  });
});

describe('which way it faces, and Set Access in its plain look', () => {
  test("in words: the anvil's Choose Direction and the castle's Choose a Facing:", () => {
    const old = (title: number, words: [number, number], kind: number): Canvas => ({
      width: 273,
      height: 120,
      frame: 0,
      kind,
      at: [60, 36],
      parts: [
        { x: 0, y: 0, panel: [273, 120], art: 0x13be },
        { x: 14, y: 12, cliloc: title, width: 250, height: 20, color: 0x7fff },
        { x: 19, y: 49, button: 'south', art: [0x845, 0x846] },
        { x: 44, y: 47, cliloc: words[0], width: 213, height: 20, color: 0x7fff },
        { x: 19, y: 73, button: 'east', art: [0x845, 0x846] },
        { x: 44, y: 71, cliloc: words[1], width: 213, height: 20, color: 0x7fff },
      ],
    });
    for (const [title, words] of [
      [1076170, [1159443, 1159444]],
      [1154194, [1075386, 1075387]],
    ] as const) {
      const made = facingSheet({
        look: 'direction',
        kind: 0x7b50,
        title,
        facings: [
          { value: 'south', cliloc: words[0] },
          { value: 'east', cliloc: words[1] },
        ],
      });
      same(made, old(title, [...words], 0x7b50));
      assert.deepEqual([pressed(made, 1), pressed(made, 2)], ['south', 'east']);
    }
  });

  test("in pictures: a veteran's wall decoration (the items first) and stone ankh (each in turn)", () => {
    same(
      facingSheet({
        look: 'pictures',
        kind: 0x7605,
        facings: [
          { value: 'east', button: [50, 35], items: [{ graphic: 0x15d6, x: 90, y: 30 }] },
          { value: 'south', button: [145, 35], items: [{ graphic: 0x15d5, x: 180, y: 30 }] },
        ],
      }),
      {
        width: 300,
        height: 150,
        frame: 0xa28,
        kind: 0x7605,
        at: [150, 50],
        parts: [
          { x: 90, y: 30, item: 0x15d6 },
          { x: 180, y: 30, item: 0x15d5 },
          { x: 50, y: 35, button: 'east', art: [0x868, 0x869] },
          { x: 145, y: 35, button: 'south', art: [0x868, 0x869] },
        ],
      },
    );
    same(
      facingSheet({
        look: 'pictures',
        inTurn: true,
        kind: 0x7606,
        facings: [
          {
            value: 'south',
            button: [50, 35],
            art: [0x867, 0x869],
            items: [
              { graphic: 0x4, x: 90, y: 30 },
              { graphic: 0x5, x: 112, y: 30 },
            ],
          },
          {
            value: 'east',
            button: [145, 35],
            art: [0x867, 0x869],
            items: [
              { graphic: 0x2, x: 170, y: 30 },
              { graphic: 0x3, x: 192, y: 30 },
            ],
          },
        ],
      }),
      {
        width: 300,
        height: 150,
        frame: 0xa28,
        kind: 0x7606,
        at: [150, 50],
        parts: [
          { x: 90, y: 30, item: 0x4 },
          { x: 112, y: 30, item: 0x5 },
          { x: 50, y: 35, button: 'south', art: [0x867, 0x869] },
          { x: 170, y: 30, item: 0x2 },
          { x: 192, y: 30, item: 0x3 },
          { x: 145, y: 35, button: 'east', art: [0x867, 0x869] },
        ],
      },
    );
  });

  test("Set Access, plain: the hitching posts' and the store items', the level in force in gold", () => {
    const choices = [
      ['owner', 1061277],
      ['co-owner', 1061278],
      ['friend', 1061279],
      ['guild', 1063455],
      ['anyone', 1061626],
    ] as const;
    for (const now of ['owner', 'guild'] as const) {
      const made = accessWindow({ look: 'plain', kind: 0x7b60, choices, now });
      same(made, {
        width: 260,
        height: 165,
        frame: 0,
        kind: 0x7b60,
        at: [100, 100],
        parts: [
          { x: 0, y: 0, panel: [260, 165], art: 0x13be },
          ...choices.flatMap(([level, cliloc], i): CanvasPart[] => [
            { x: 15, y: 20 + i * 25, button: level, art: [0xfa5, 0xfa7] },
            {
              x: 50,
              y: 20 + i * 25,
              cliloc,
              width: 190,
              height: 20,
              color: level === now ? 0x7fe0 : 0x7fff,
            },
          ]),
        ],
      });
      assert.deepEqual(
        [1, 2, 3, 4, 5].map((n) => pressed(made, n)),
        choices.map(([level]) => level),
      );
    }
  });
});

describe('the circuit puzzle', () => {
  test("the trap kit's board and buttons, as it draws them", () => {
    const side = 4;
    const progress = [0, 1, 5];
    const old: CanvasPart[] = [];
    for (let i = 0; i < side * side; i++) {
      const line = Math.floor(i / side);
      const col = i % side;
      const x = 110 + col * 40;
      const y = 135 + line * 40;
      old.push({
        x,
        y,
        picture: i === side * side - 1 ? 0x9a8 : progress.includes(i) ? 0x868 : 0x25f8,
      });
      if (line + 1 < side) old.push({ x: x + 10, y: y + 27, picture: 0x13f9 });
      if (col + 1 < side) old.push({ x: x + 18, y: y + 12, picture: 0x13fd });
      if (i === progress[progress.length - 1]) old.push({ x: x + 8, y: y + 8, picture: 0x13a8 });
    }
    old.push(
      { x: 448, y: 185, button: 'up', art: [10700, 10701] },
      { x: 473, y: 222, button: 'right', art: [10710, 10711] },
      { x: 448, y: 243, button: 'down', art: [10720, 10721] },
      { x: 408, y: 222, button: 'left', art: [10730, 10731] },
    );
    const sheet = new Sheet<CircuitWay>({ width: 580, height: 410, frame: 0 });
    drawCircuit(sheet, { look: 'trap', side, x: 110, y: 135, stepped: progress });
    circuitPad(sheet, { look: 'trap', x: 408, y: 185, stands: (way) => way });
    same(sheet, { width: 580, height: 410, frame: 0, parts: old });
    assert.deepEqual(
      [1, 2, 3, 4].map((n) => pressed(sheet, n)),
      ['up', 'right', 'down', 'left'],
    );
  });

  test("the Valley of One's lock and the Underworld's generator: the cursor, the next shown, the ids", () => {
    const cells = [0, 4, 5];
    const lock: CanvasPart[] = [];
    for (let cell = 0; cell < 16; cell++) {
      const x = 110 + 40 * (cell % 4);
      const y = 195 + 40 * Math.floor(cell / 4);
      lock.push({ x, y, picture: cells.includes(cell) ? 2152 : 9720 });
      if (cell === 5) lock.push({ x: x + 8, y: y + 8, picture: 5032 });
      if (cell === 9) lock.push({ x: x + 8, y: y + 8, picture: 2361 });
    }
    lock.push(
      { x: 453, y: 245, button: 'up', art: [10700, 10701], id: 1 },
      { x: 478, y: 281, button: 'right', art: [10710, 10711], id: 2 },
      { x: 453, y: 305, button: 'down', art: [10720, 10721], id: 3 },
      { x: 413, y: 281, button: 'left', art: [10730, 10731], id: 4 },
    );
    const sheet = new Sheet<CircuitWay>({ width: 650, height: 500, frame: 0 });
    drawCircuit(sheet, { look: 'lock', side: 4, x: 110, y: 195, stepped: cells, hint: 9 });
    circuitPad(sheet, {
      look: 'lock',
      x: 413,
      y: 245,
      stands: (way) => way,
      ids: { up: 1, right: 2, down: 3, left: 4 },
    });
    same(sheet, { width: 650, height: 500, frame: 0, parts: lock });

    const progress = [0, 6];
    const generator: CanvasPart[] = [];
    for (let i = 0; i < 36; i++) {
      const x = 110 + (i % 6) * 40;
      const y = 135 + Math.floor(i / 6) * 40;
      generator.push({ x, y, picture: i === 35 ? 0x9a8 : progress.includes(i) ? 0x868 : 0x25f8 });
      if (i === 6) generator.push({ x: x + 8, y: y + 8, picture: 0x13a8 });
      if (i === 7) generator.push({ x: x + 8, y: y + 8, picture: 2361 });
    }
    const board = new Sheet<never>({ width: 600, height: 420, frame: 0 });
    drawCircuit(board, { look: 'generator', side: 6, x: 110, y: 135, stepped: progress, hint: 7 });
    same(board, { width: 600, height: 420, frame: 0, parts: generator });
  });

  test('the rules: a step off the edge, back over the path, on it, wrong, and to the last cell', () => {
    assert.equal(stepCell(0, 'up', 3), undefined);
    assert.equal(stepCell(2, 'right', 3), undefined);
    assert.equal(stepCell(3, 'left', 3), undefined);
    assert.equal(stepCell(4, 'down', 3), 7);
    const path = [0, 1, 4, 5, 8];
    assert.deepEqual(judgeStep({ path, stepped: [0] }, 'left', 3), { result: 'off' });
    assert.deepEqual(judgeStep({ path, stepped: [0] }, 'right', 3), { result: 'on', cell: 1 });
    assert.deepEqual(judgeStep({ path, stepped: [0] }, 'down', 3), { result: 'wrong', cell: 3 });
    assert.deepEqual(judgeStep({ path, stepped: [0, 1, 4, 5] }, 'down', 3), {
      result: 'done',
      cell: 8,
    });
    // Back onto a cell stepped: wrong for the trap, nothing for the lock.
    assert.deepEqual(judgeStep({ path, stepped: [0, 1] }, 'left', 3), { result: 'wrong', cell: 0 });
    assert.deepEqual(judgeStep({ path, stepped: [0, 1] }, 'left', 3, { revisit: 'off' }), {
      result: 'off',
    });
    // The generator's last cell may be reached from any cell of the path.
    assert.deepEqual(
      judgeStep({ path: [0, 1, 2, 5, 8], stepped: [0, 1, 2, 5, 4, 7] }, 'right', 3, {
        lastFromPath: true,
      }),
      { result: 'wrong', cell: 8 },
    );
    assert.deepEqual(
      judgeStep({ path: [0, 1, 2, 5, 4, 7, 8], stepped: [0, 1, 2, 5] }, 'down', 3, {
        lastFromPath: true,
      }),
      { result: 'done', cell: 8 },
    );
    assert.deepEqual(
      judgeStep({ path: [0, 3, 4, 5, 8], stepped: [0, 3, 4, 5] }, 'down', 3, {
        lastFromPath: true,
      }),
      { result: 'done', cell: 8 },
    );
  });
});
