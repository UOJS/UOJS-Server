import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { selectList, selectionGrid, type Sheet } from '../scripts/game/_ui/index.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * Audit fixes (crafting, housing and world; windows): Spell Trigger's grid
 * with its three dark bands, and Select Enchant and Select Training with
 * their decorations, place and button numbers, each held to the official
 * window part for part.
 */

let before_: ClientMetrics;
before(() => void (before_ = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(before_));

/** What the client is sent of a window: its layout and lines, where it opens. */
function sent(canvas: Canvas) {
  const { layout } = canvasLayout(canvas, undefined);
  return { layout: layout.toString(), lines: [...layout.lines], at: canvas.at };
}
const same = (made: Sheet<unknown>, official: Canvas): void =>
  assert.deepEqual(sent(made.canvas()), sent(official));

describe("Spell Trigger's grid", () => {
  test('the three dark bands under the patch, CANCEL first, then the title', () => {
    const spells = [1031678, 1031679, 1031680];
    const made = selectionGrid({
      look: 'plain',
      at: [60, 36],
      title: 1080151,
      cancel: { value: 'cancel', cliloc: 1060051, id: 1 },
      entries: spells.map((cliloc, i) => ({
        value: String(i),
        item: { graphic: 0x2d9e + i, at: [15, 20] as const },
        label: { cliloc },
        labelWidth: 170,
        id: 100 + i,
      })),
    });
    const official: Canvas = {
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
        ...spells.flatMap((cliloc, i): CanvasPart[] => {
          const [x, y] = [i % 2 === 0 ? 14 : 264, 44 + 64 * Math.trunc(i / 2)];
          return [
            { x, y, button: String(i), art: [0x918, 0x919], id: 100 + i },
            { x: x + 15, y: y + 20, item: 0x2d9e + i },
            { x: x + 84, y, cliloc, width: 170, height: 60, color: 0x7fff },
          ];
        }),
      ],
    };
    same(made, official);
  });
});

describe('the small list', () => {
  test('Select Enchant: the strip down its right and an item at each corner', () => {
    const hits = [1079705, 1079703, 1079704, 1079706, 1079702];
    same(
      selectList({
        title: 1080133,
        entries: hits.map((cliloc, i) => ({ value: i, cliloc, id: i + 1 })),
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
          ...hits.flatMap((cliloc, i): CanvasPart[] => [
            { x: 20, y: 50 + i * 25, button: String(i), art: [9702, 9703], id: i + 1 },
            { x: 45, y: 50 + i * 25, cliloc, width: 200, height: 16, color: 0x07ff },
          ]),
        ],
      },
    );
  });

  test('Select Training: at 100, 100, the strip, and each training keeping its number when others are not offered', () => {
    // A tamer of the first mastery: Empowerment (1) and As One (4).
    const offered = [
      { cliloc: 1156109, id: 1 },
      { cliloc: 1157544, id: 4 },
    ];
    const made = selectList({
      look: 'training',
      title: 1156113,
      entries: offered.map((one) => ({ value: one.id, cliloc: one.cliloc, id: one.id })),
    });
    same(made, {
      width: 260,
      height: 187,
      frame: 3600,
      at: [100, 100],
      parts: [
        { x: 10, y: 10, alpha: [240, 167] },
        { x: 220, y: 15, tiled: 10464, width: 30, height: 162 },
        { x: 20, y: 20, cliloc: 1156113, width: 150, height: 16, color: 0x07ff },
        ...offered.flatMap((one, i): CanvasPart[] => [
          { x: 20, y: 40 + i * 20, button: String(one.id), art: [9762, 9763], id: one.id },
          { x: 43, y: 40 + i * 20, cliloc: one.cliloc, width: 150, height: 16, color: 0x07ff },
        ]),
      ],
    });
  });
});
