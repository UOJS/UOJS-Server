import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import {
  QUEST_COLOURS,
  button,
  conversationOffer,
  mlQuestConversation,
  mlQuestSheet,
  offerAccepted,
  questConversation,
  questCount,
  questItemInfo,
  questLog,
  questLogUpdated,
  questOffer,
  questWords,
  raw,
  windowSlot,
  type QuestMessage,
  type Sheet,
  type SlotPress,
} from '../scripts/game/_ui/index.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The quest windows of the window library (scripts/game/_ui/quest-windows.ts),
 * each held to the window the quest scripts built by hand: the old code's
 * canvas, copied here from quests/quests.ts, quests/ml-quests.ts,
 * quests/cloak-of-humility.ts and the collector's impresario, and the
 * library's, sent to the client as the same layout, the same lines, at the
 * same place, of the same kind. So a quest window moved onto one is sent
 * exactly as before. The quest lines' own progress in the log (the
 * collector's, the doom summoning's) is drawn in the log's place as boxes,
 * a slot's among them, and sent as the parts the hooks handed over.
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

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

// The quest scripts' own colours and their message part, as they had them.
const WHITE = 0x7fff,
  DARK_GREEN = 10000,
  LIGHT_GREEN = 90000,
  BLUE = 19777215;
function html(
  x: number,
  y: number,
  width: number,
  height: number,
  message: QuestMessage,
  color: number,
  scroll = false,
): CanvasPart {
  if (typeof message === 'number')
    return { x, y, cliloc: message, width, height, color: color & 0x7fff, scroll };
  const c = color & 0x7fff;
  const rgb = (((c >> 10) & 0x1f) << 19) | (((c >> 5) & 0x1f) << 11) | ((c & 0x1f) << 3);
  return {
    x,
    y,
    words: `<BASEFONT COLOR=#${rgb.toString(16).padStart(6, '0').toUpperCase()}>${message}</BASEFONT>`,
    width,
    height,
    scroll,
  };
}

describe('the quest engine of the eras before Mondain’s Legacy', () => {
  test('a message: the client’s words in their 15 bits, the script’s as markup in the same colour', () => {
    for (const message of [1050026, 'Bring <I>bones</I>.'] as const)
      for (const color of [WHITE, DARK_GREEN, LIGHT_GREEN, BLUE, 1153])
        assert.deepEqual(
          questWords(70, 130, 300, 100, message, color, true),
          html(70, 130, 300, 100, message, color, true),
        );
    assert.deepEqual(QUEST_COLOURS, {
      black: 0,
      white: WHITE,
      darkGreen: DARK_GREEN,
      lightGreen: LIGHT_GREEN,
      blue: BLUE,
    });
  });

  test('the offer of a quest: as quests.ts built it, its name and offer either words', () => {
    const old = (name: QuestMessage, offer: QuestMessage, picture: number): Canvas => ({
      kind: 0x51,
      at: [75, 25],
      width: 470,
      height: 440,
      frame: 0,
      closable: false,
      parts: [
        { x: 50, y: 20, tiled: 2624, width: 400, height: 400 },
        { x: 50, y: 20, alpha: [400, 400] },
        { x: 90, y: 33, picture: 9005 },
        { x: 130, y: 45, cliloc: 1049010, width: 270, height: 20, color: WHITE },
        { x: 130, y: 65, tiled: 9101, width: 175, height: 1 },
        { x: 140, y: 110, picture: 1209 },
        html(160, 108, 250, 20, name, DARK_GREEN),
        html(98, 140, 312, 200, offer, LIGHT_GREEN, true),
        { x: 85, y: 350, radio: 'accept', on: true, art: [9720, 9723] },
        { x: 120, y: 356, cliloc: 1049011, width: 280, height: 20, color: WHITE },
        { x: 85, y: 385, radio: 'decline', art: [9720, 9723] },
        { x: 120, y: 391, cliloc: 1049012, width: 280, height: 20, color: WHITE },
        { x: 340, y: 390, button: 'okay', art: [247, 248] },
        { x: 50, y: 29, tiled: 10460, width: 30, height: 390 },
        { x: 34, y: 140, tiled: 9263, width: 17, height: 279 },
        { x: 48, y: 135, picture: 10411 },
        { x: -16, y: 285, picture: 10402 },
        { x: 0, y: 10, picture: 10421 },
        { x: 25, y: 0, picture: 10420 },
        { x: 83, y: 15, tiled: 10250, width: 350, height: 15 },
        { x: 34, y: 419, picture: 10306 },
        { x: 442, y: 419, picture: 10304 },
        { x: 51, y: 419, tiled: 10101, width: 392, height: 17 },
        { x: 415, y: 29, tiled: 2605, width: 44, height: 390 },
        { x: 415, y: 29, tiled: 10460, width: 30, height: 390 },
        { x: 425, y: 0, picture: 10441 },
        { x: 370, y: 50, picture: 1417 },
        { x: 379, y: 60, picture },
      ],
    });
    const cases = [
      [1050025, 1050020, 0x15b5], // the Summoning
      ['The Solen Matriarch', 'Help the <I>colony</I>.', 0x15c9],
    ] as const;
    for (const [name, offer, picture] of cases) {
      const made = questOffer({ kind: 0x51, name, offer, picture });
      same(made, old(name, offer, picture));
      assert.equal(pressed(made, 1), 'okay');
    }
    const answer = (checked: string[]) =>
      questOffer({ name: 1, offer: 2, picture: 3 }).read({ button: '\u00010', text: {}, checked });
    assert.equal(offerAccepted(answer(['accept'])), true);
    assert.equal(offerAccepted(answer(['decline'])), false);
    assert.equal(offerAccepted(undefined), false);
  });

  /** The conversations window as quests.ts built it, the newest first. */
  const oldConversations = (messages: readonly QuestMessage[]): Canvas => {
    const parts: CanvasPart[] = [
      { x: 349, y: 10, picture: 9392 },
      { x: 149, y: 10, tiled: 9394, width: 200, height: 260 },
      { x: 349, y: 130, tiled: 9395, width: 114, height: 120 },
      { x: 149, y: 10, tiled: 9391, width: 200, height: 140 },
      { x: 149, y: 250, tiled: 9397, width: 200, height: 140 },
      { x: 349, y: 250, picture: 9398 },
      { x: 35, y: 10, picture: 9390 },
      { x: 35, y: 130, tiled: 9393, width: 114, height: 120 },
      { x: 35, y: 250, picture: 9396 },
      { x: 110, y: 60, cliloc: 1049069, width: 200, height: 20, color: WHITE },
      { x: 65, y: 14, picture: 10102 },
      { x: 81, y: 14, tiled: 10101, width: 349, height: 17 },
      { x: 426, y: 14, picture: 10104 },
      { x: 55, y: 40, tiled: 2624, width: 388, height: 323 },
      { x: 55, y: 40, alpha: [388, 323] },
      { x: 75, y: 90, tiled: 9101, width: 200, height: 1 },
      { x: 75, y: 58, picture: 9781 },
      { x: 380, y: 45, picture: 223 },
      { x: 220, y: 335, button: 'okay', art: [2313, 2312] },
      { x: 0, y: 0, picture: 10440 },
      { page: 1 },
    ];
    messages.forEach((message, i) => {
      if (i > 0)
        parts.push(
          { x: 65, y: 366, turn: 1 + i, art: [9909, 9911] },
          { x: 90, y: 367, cliloc: 1043354, width: 50, height: 20, color: 0 },
          { page: 1 + i },
        );
      parts.push(html(70, 110, 365, 220, message, LIGHT_GREEN, true));
      if (i > 0)
        parts.push(
          { x: 420, y: 366, turn: i, art: [9903, 9905] },
          { x: 370, y: 367, cliloc: 1043353, width: 50, height: 20, color: 0 },
        );
    });
    return { kind: 0x55, at: [30, 50], width: 470, height: 400, frame: 0, closable: false, parts };
  };

  test('the conversations: one, and three a page each with Previous and Next', () => {
    for (const pages of [[1050027], [1054073, 'Splendid! Gather <B>fungus</B>.', 1054061]]) {
      const made = questConversation({ kind: 0x55, closable: false, pages });
      same(made, oldConversations(pages));
      assert.equal(pressed(made, 1), 'okay');
    }
  });

  test("an NPC's offer in the conversation's frame: the impresario's, as the collector built it", () => {
    same(conversationOffer({ kind: 0x0c01, text: 1055107 }), {
      kind: 0x0c01,
      at: [75, 25],
      width: 470,
      height: 440,
      frame: 0,
      closable: false,
      parts: [
        { x: 349, y: 10, picture: 0x24b0 },
        { x: 349, y: 130, tiled: 0x24b3, width: 100, height: 120 },
        { x: 149, y: 10, tiled: 0x24af, width: 200, height: 140 },
        { x: 149, y: 300, tiled: 0x24b5, width: 200, height: 140 },
        { x: 349, y: 300, picture: 0x24b6 },
        { x: 35, y: 10, picture: 0x24ae },
        { x: 35, y: 150, tiled: 0x24b1, width: 120, height: 100 },
        { x: 35, y: 300, picture: 0x24b4 },
        { x: 110, y: 60, cliloc: 1049069, width: 200, height: 20, color: WHITE },
        { x: 65, y: 14, picture: 0x2776 },
        { x: 81, y: 14, tiled: 0x2775, width: 349, height: 17 },
        { x: 426, y: 14, picture: 0x2778 },
        { x: 50, y: 37, tiled: 0xa40, width: 400, height: 376 },
        { x: 50, y: 37, alpha: [400, 376] },
        { x: 0, y: 0, picture: 0x28c8 },
        { x: 75, y: 90, tiled: 0x238d, width: 200, height: 1 },
        { x: 75, y: 58, picture: 0x2635 },
        { x: 380, y: 45, picture: 0xdf },
        {
          x: 98,
          y: 140,
          cliloc: 1055107,
          width: 312,
          height: 200,
          color: LIGHT_GREEN & 0x7fff,
          scroll: true,
        },
        { x: 85, y: 350, radio: 'accept', on: true, art: [0x25f8, 0x25fb] },
        { x: 120, y: 356, cliloc: 1014088, width: 280, height: 20, color: WHITE },
        { x: 85, y: 385, radio: 'decline', art: [0x25f8, 0x25fb] },
        { x: 120, y: 391, cliloc: 1049012, width: 280, height: 20, color: WHITE },
        { x: 340, y: 390, button: 'okay', art: [0xf7, 0xf8] },
      ],
    });
  });

  /** One objective's page as quests.ts built it: its hooks' parts, or the game's words. */
  type OldPage = { message?: readonly CanvasPart[]; progress?: readonly CanvasPart[] };
  const oldLog = (pages: readonly (OldPage & { words: number; done: boolean })[]): Canvas => {
    const parts: CanvasPart[] = [
      { x: 0, y: 0, picture: 3600 },
      { x: 0, y: 14, tiled: 3603, width: 15, height: 375 },
      { x: 380, y: 14, tiled: 3605, width: 14, height: 375 },
      { x: 0, y: 376, picture: 3606 },
      { x: 15, y: 376, tiled: 3607, width: 370, height: 16 },
      { x: 15, y: 0, tiled: 3601, width: 370, height: 16 },
      { x: 380, y: 0, picture: 3602 },
      { x: 380, y: 376, picture: 3608 },
      { x: 15, y: 15, tiled: 2624, width: 365, height: 365 },
      { x: 15, y: 15, alpha: [365, 365] },
      { x: 20, y: 87, picture: 1231 },
      { x: 75, y: 62, picture: 9307 },
      { x: 117, y: 35, cliloc: 1046026, width: 230, height: 20, color: BLUE & 0x7fff },
      { x: 77, y: 33, picture: 9781 },
      { x: 65, y: 110, picture: 2104 },
      { x: 79, y: 106, cliloc: 1049073, width: 230, height: 20, color: BLUE & 0x7fff },
      { x: 68, y: 125, tiled: 9101, width: 120, height: 1 },
      { x: 65, y: 240, picture: 2104 },
      { x: 79, y: 237, cliloc: 1049076, width: 230, height: 20, color: BLUE & 0x7fff },
      { x: 68, y: 255, tiled: 9101, width: 120, height: 1 },
      { x: 175, y: 355, button: 'okay', art: [2313, 2312] },
      { x: 341, y: 15, picture: 10450 },
      { x: 341, y: 330, picture: 10450 },
      { x: 15, y: 330, picture: 10450 },
      { x: 15, y: 15, picture: 10450 },
      { page: 1 },
    ];
    pages.forEach((one, i) => {
      if (i > 0)
        parts.push(
          { x: 55, y: 346, turn: 1 + i, art: [9909, 9911] },
          { x: 82, y: 347, cliloc: 1043354, width: 50, height: 20, color: WHITE },
          { page: 1 + i },
        );
      parts.push(...(one.message ?? [html(70, 130, 300, 100, one.words, BLUE)]));
      parts.push(
        ...(one.progress ?? [html(70, 260, 270, 100, one.done ? 1049077 : 1049078, BLUE)]),
      );
      if (i > 0)
        parts.push(
          { x: 317, y: 346, turn: i, art: [9903, 9905] },
          { x: 278, y: 347, cliloc: 1043353, width: 50, height: 20, color: WHITE },
        );
    });
    return { kind: 0x54, at: [90, 50], width: 400, height: 400, frame: 0, closable: false, parts };
  };

  test("the quest log: the game's words, and a quest line's own progress drawn in its place", () => {
    // The doom summoning's bones, part given: its message and its count, as its hooks handed them.
    const bones: OldPage = {
      message: [html(70, 130, 300, 100, 1050028, BLUE)],
      progress: [
        html(70, 260, 270, 100, 1050019, BLUE),
        { x: 70, y: 280, text: '300', hue: 100 },
        { x: 100, y: 280, text: '/', hue: 100 },
        { x: 130, y: 280, text: '1000', hue: 100 },
      ],
    };
    // Uzeraan's horde minions: a count with no most.
    const minions: OldPage = {
      progress: [html(70, 260, 270, 100, 1049090, BLUE), { x: 70, y: 280, text: '2', hue: 0x64 }],
    };
    // The collector's images: a row for each, done or not.
    const imageRows = (names: readonly number[], done: readonly boolean[]): CanvasPart[] =>
      names.flatMap((name, i): CanvasPart[] => [
        html(70, 260 + 20 * i, 200, 100, name, BLUE),
        { x: 200, y: 260 + 20 * i, text: ' : ', hue: 0x64 },
        html(220, 260 + 20 * i, 100, 100, done[i] ? 1055121 : 1055122, BLUE),
      ]);
    const images: OldPage = { progress: imageRows([1029734, 1029615], [true, false]) };
    const old = oldLog([
      { ...bones, words: 1050026, done: false },
      { ...minions, words: 1049089, done: false },
      { ...images, words: 1055120, done: false },
      { words: 1055088, done: true },
    ]);
    const made = questLog({
      kind: 0x54,
      closable: false,
      pages: [
        {
          message: 1050028,
          progress: questCount({ heading: 1050019, count: 300, of: 1000, hue: 100 }),
        },
        { message: 1049089, progress: questCount({ heading: 1049090, count: 2 }) },
        {
          message: 1055120,
          // Placed from the box's corner (70, 260).
          progress: raw(
            imageRows([1029734, 1029615], [true, false]).map((part) =>
              'x' in part ? { ...part, x: part.x - 70, y: part.y - 260 } : part,
            ),
          ),
        },
        { message: 1055088, progress: 1049077 },
      ],
    });
    same(made, old);
    assert.equal(pressed(made, 1), 'okay');
  });

  test('the quest log: a slot one quest line fills, drawn by that line alone, its button answered', () => {
    const progress = windowSlot<{ count: number }>('quest log progress (test)');
    const said: unknown[] = [];
    progress.fill('the summoning', {
      draw: (view) => questCount({ heading: 1050019, count: view.count, of: 1000 }),
    });
    progress.fill('another line', {
      draw: (_view, press) => button(press('why'), { art: [5575, 5576] }),
      answer: (value) => void said.push(value),
    });
    try {
      // A line that has not filled it, or draws nothing, is nothing; the game's words go there instead.
      assert.equal(progress.drawBy('nobody', { count: 1 }), undefined);
      progress.fill('empty line', { draw: () => [false, undefined] });
      assert.equal(progress.drawBy('empty line', { count: 1 }), undefined);
      const made = questLog<SlotPress>({
        kind: 0x54,
        closable: false,
        pages: [
          { message: 1050026, progress: progress.drawBy('the summoning', { count: 7 }) ?? 1049078 },
          { message: 1050026, progress: progress.drawBy('another line', { count: 7 }) ?? 1049078 },
        ],
      });
      const first = oldLog([
        {
          words: 1050026,
          done: false,
          progress: [
            html(70, 260, 270, 100, 1050019, BLUE),
            { x: 70, y: 280, text: '7', hue: 0x64 },
            { x: 100, y: 280, text: '/', hue: 0x64 },
            { x: 130, y: 280, text: '1000', hue: 0x64 },
          ],
        },
        {
          words: 1050026,
          done: false,
          progress: [{ x: 70, y: 260, button: 'why', art: [5575, 5576] }],
        },
      ]);
      same(made, first);
      // The other line's button is its own: the slot tells it, and the log's OKAY is the log's.
      const why = pressed(made, 2);
      assert.equal(progress.answer(why, { count: 7 }), true);
      assert.deepEqual(said, ['why']);
      assert.equal(pressed(made, 1), 'okay');
      assert.equal(progress.answer(pressed(made, 1), { count: 7 }), false);
    } finally {
      for (const by of ['the summoning', 'another line', 'empty line']) progress.clear(by);
    }
  });

  test('the "Quest Log Updated" button and the pictures of what is wanted', () => {
    const updated = questLogUpdated({ kind: 0x53 });
    same(updated, {
      kind: 0x53,
      at: [3, 30],
      width: 130,
      height: 120,
      frame: 0,
      parts: [
        { x: 20, y: 5, picture: 1417 },
        { x: 0, y: 78, cliloc: 1049079, width: 120, height: 40, color: WHITE },
        { x: 0, y: 78, tiled: 2624, width: 120, height: 40 },
        { x: 0, y: 78, alpha: [120, 40] },
        { x: 30, y: 15, button: 'log', art: [5575, 5576] },
      ],
    });
    assert.equal(pressed(updated, 1), 'log');
    const info = [
      { name: 1015016, item: 0xf88 }, // Nightshade
      { name: 'Zoogi fungus', item: 0x26b7 },
    ] as const;
    const height = 100 + info.length * 75;
    const parts: CanvasPart[] = [
      { x: 5, y: 10, panel: [145, height], art: 5054 },
      { x: 13, y: 20, tiled: 2624, width: 125, height: 10 },
      { x: 13, y: 20, alpha: [125, 10] },
      { x: 13, y: height - 10, tiled: 2624, width: 128, height: 10 },
      { x: 13, y: height - 10, alpha: [128, 10] },
      { x: 13, y: 20, tiled: 2624, width: 10, height: height - 30 },
      { x: 13, y: 20, alpha: [10, height - 30] },
      { x: 131, y: 20, tiled: 2624, width: 10, height: height - 30 },
      { x: 131, y: 20, alpha: [10, height - 30] },
      { x: 67, y: 35, cliloc: 1011233, width: 120, height: 20, color: WHITE },
      { x: 62, y: 52, picture: 9157 },
      { x: 72, y: 52, picture: 9157 },
      { x: 82, y: 52, picture: 9157 },
      { x: 25, y: 31, button: 'info', art: [1209, 1210] },
      { page: 1 },
    ];
    info.forEach((one, i) =>
      parts.push(html(25, 65 + i * 75, 110, 20, one.name, 1153), {
        x: 45,
        y: 85 + i * 75,
        item: one.item,
      }),
    );
    same(questItemInfo({ kind: 0x56, items: info }), {
      kind: 0x56,
      at: [485, 75],
      width: 160,
      height: height + 20,
      frame: 0,
      parts,
    });
  });
});

describe("Mondain's Legacy's quest window", () => {
  /** The frame as ml-quests.ts and cloak-of-humility.ts built it, `seal` the part at 379, 60. */
  const oldFrame = (height: number, seal: CanvasPart): CanvasPart[] => {
    const h = height;
    return [
      { x: 50, y: 20, tiled: 0x1404, width: 400, height: h - 40 },
      { x: 50, y: 29, tiled: 0x28dc, width: 30, height: h - 50 },
      { x: 34, y: 140, tiled: 0x242f, width: 17, height: h - 161 },
      { x: 48, y: 135, picture: 0x28ab },
      { x: -16, y: 285, picture: 0x28a2 },
      { x: 0, y: 10, picture: 0x28b5 },
      { x: 25, y: 0, picture: 0x28b4 },
      { x: 83, y: 15, tiled: 0x280a, width: 350, height: 15 },
      { x: 34, y: h - 21, picture: 0x2842 },
      { x: 442, y: h - 21, picture: 0x2840 },
      { x: 51, y: h - 21, tiled: 0x2775, width: 392, height: 17 },
      { x: 415, y: 29, tiled: 0xa2d, width: 44, height: h - 50 },
      { x: 415, y: 29, tiled: 0x28dc, width: 30, height: h - 50 },
      { x: 370, y: 50, picture: 0x589 },
      seal,
      { x: 425, y: 0, picture: 0x28c9 },
      { x: 90, y: 33, picture: 0x232d },
      { x: 130, y: 65, tiled: 0x238d, width: 175, height: 1 },
    ];
  };

  test("the quest window's frame at 500, its seal a quest's picture, none's, or the staff's button", () => {
    const window = (seal: CanvasPart): Canvas => ({
      kind: 0x6d51,
      at: [75, 25],
      width: 470,
      height: 500,
      frame: 0,
      closable: false,
      parts: [...oldFrame(500, seal), { x: 313, y: 455, button: 'close', art: [0x2eec, 0x2eee] }],
    });
    for (const emblem of [0x1580, 0x15a9]) {
      const made = mlQuestSheet<'close'>({ kind: 0x6d51, closable: false, height: 500, emblem });
      made.button(313, 455, 'close', [0x2eec, 0x2eee]);
      same(made, window({ x: 379, y: 60, picture: emblem }));
    }
    const staff = mlQuestSheet<'completeQuest' | 'close'>({
      kind: 0x6d51,
      closable: false,
      height: 500,
      emblem: { value: 'completeQuest', id: 9 },
    }).button(313, 455, 'close', [0x2eec, 0x2eee]);
    same(staff, window({ x: 379, y: 60, button: 'completeQuest', art: [0x15a9, 0x15a9], id: 9 }));
    assert.deepEqual([pressed(staff, 1), pressed(staff, 2)], ['completeQuest', 'close']);
  });

  test('a conversation on it: a quest refused, as ml-quests.ts drew it', () => {
    const made = mlQuestConversation(
      mlQuestSheet<'close'>({ kind: 0x6d51, closable: false, height: 500, emblem: 0x1580 }),
      { title: 1074953, text: 1074965 },
    ).button(313, 455, 'close', [0x2ee6, 0x2ee8], { id: 0 });
    same(made, {
      kind: 0x6d51,
      at: [75, 25],
      width: 470,
      height: 500,
      frame: 0,
      closable: false,
      parts: [
        ...oldFrame(500, { x: 379, y: 60, picture: 0x1580 }),
        { x: 130, y: 45, cliloc: 3006156, width: 270, height: 16, color: 0xffffff & 0x7fff },
        { x: 140, y: 110, picture: 0x4b9 },
        html(160, 70, 200, 40, 1074953, DARK_GREEN),
        html(98, 140, 312, 180, 1074965, LIGHT_GREEN, true),
        { x: 313, y: 455, button: 'close', art: [0x2ee6, 0x2ee8], id: 0 },
      ],
    });
  });

  test("a quest's words alone, at 440: the Test of Humility's, as cloak-of-humility.ts drew it", () => {
    const made = mlQuestSheet<'close'>({ kind: 0x7a90, at: [0, 0], height: 440 })
      .add(
        questWords(160, 108, 330, 16, 1075781, DARK_GREEN),
        questWords(98, 156, 312, 180, 1075675, LIGHT_GREEN, true),
      )
      .button(313, 395, 'close', [0x2eec, 0x2eee], { id: 0 });
    same(made, {
      kind: 0x7a90,
      at: [0, 0],
      width: 470,
      height: 440,
      frame: 0,
      parts: [
        ...oldFrame(440, { x: 379, y: 60, picture: 0x15a9 }),
        html(160, 108, 330, 16, 1075781, DARK_GREEN),
        html(98, 156, 312, 180, 1075675, LIGHT_GREEN, true),
        { x: 313, y: 395, button: 'close', art: [0x2eec, 0x2eee], id: 0 },
      ],
    });
  });
});
