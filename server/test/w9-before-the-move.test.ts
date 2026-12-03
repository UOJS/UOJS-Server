import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import type { Canvas, CanvasPart } from '../src/scripting/index.ts';
import { canvasLayout } from '../src/scripting/runtime.ts';
import { useClientMetrics } from '../src/world/client-metrics.ts';
import { renderPreview, sample } from '../scripts/game/_ui/index.ts';
import { DEFAULT_RULES } from '../scripts/game/features/arenas/_data.ts';
import '../scripts/game/features/arenas/index.ts';
import '../scripts/game/features/store-items/index.ts';
import '../scripts/game/features/store-items/anvil-of-artifacts.ts';
import '../scripts/game/features/store-items/transmogrification.ts';
import '../scripts/game/features/veteran-rewards/index.ts';
import '../scripts/game/features/veteran-rewards/reward-items.ts';
import '../scripts/game/features/veteran-rewards/addons.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The windows of wave 9 that no test's flow shows, held to the canvases
 * their scripts built by hand before they moved onto the window library:
 * each old canvas is written out here as the script had it, with the
 * values its preview draws, and the window the preview draws now must be
 * sent exactly as it was (the same layout, lines, place and kind).
 */

let metricsBefore: ReturnType<typeof useClientMetrics>;
before(() => void (metricsBefore = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(metricsBefore));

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
/** The preview, as the client is sent it, is the old canvas. */
const same = (window: string, preview: string, old: Canvas): void =>
  assert.deepEqual(sent(renderPreview(window, preview).canvas), sent(old));

describe("the veterans' rewards", () => {
  test('a wall decoration in a corner: which wall, by its two looks', () => {
    const look = 0x15ae + 3 * 2;
    same('veteran wall decoration', 'facing', {
      width: 300,
      height: 150,
      frame: 0xa28,
      kind: 0x7605,
      at: [150, 50],
      parts: [
        { x: 90, y: 30, item: look + 1 },
        { x: 180, y: 30, item: look },
        { x: 50, y: 35, button: 'east', art: [0x868, 0x869] },
        { x: 145, y: 35, button: 'south', art: [0x868, 0x869] },
      ],
    });
  });

  test("a statue's plinth", () => {
    same('character statue maker', 'plinth', {
      width: 260,
      height: 160,
      frame: 0,
      kind: 0x7617,
      at: [60, 30],
      parts: [
        { x: 0, y: 0, picture: 0x24f4 },
        { x: 55, y: 50, text: sample.name(4), hue: 0 },
        { x: 55, y: 75, text: 'Sun, 15 Feb 2026 12:00:00 GMT', hue: 0 },
        { x: 55, y: 100, cliloc: 1076180, width: 150, height: 20, color: 0 },
      ],
    });
  });

  test("a crystal portal's Set Access", () => {
    const choices: [string, number][] = [
      ['owner', 1061277],
      ['co-owner', 1061278],
      ['friend', 1061279],
      ['guild', 1063455],
      ['anyone', 1061626],
    ];
    same('veteran reward set access', 'owner only', {
      width: 220,
      height: 180,
      kind: 0x761a,
      at: [50, 50],
      parts: [
        { x: 0, y: 0, panel: [220, 180], art: 5054 },
        { x: 10, y: 10, cliloc: 1061276, width: 200, height: 20, color: 0x7fff },
        ...choices.flatMap(([level, cliloc], i): CanvasPart[] => [
          { x: 10, y: 40 + i * 25, button: level, art: [level === 'owner' ? 4006 : 4005, 4007] },
          {
            x: 45,
            y: 40 + i * 25,
            cliloc,
            width: 150,
            height: 20,
            color: level === 'owner' ? 0x7f18 : 0x7fff,
          },
        ]),
      ],
    });
  });

  test("the repair bench's charges of a trade cleared", () => {
    same('repair bench', 'cleared', {
      width: 291,
      height: 113,
      frame: 0,
      kind: 0x7d16,
      at: [340, 340],
      parts: [
        { x: 0, y: 0, panel: [291, 113], art: 0x13be },
        { x: 5, y: 5, tiled: 0xa40, width: 280, height: 80 },
        { x: 9, y: 9, cliloc: 1158874, args: '#1044067', width: 272, height: 80, color: 0x7fff },
        { x: 5, y: 87, button: 'cancel', art: [0xfb1, 0xfb2] },
        { x: 40, y: 89, cliloc: 1060051, width: 100, height: 20, color: 0x7fff },
        { x: 160, y: 87, button: 'ok', art: [0xfb7, 0xfb8] },
        { x: 195, y: 89, cliloc: 1006044, width: 120, height: 20, color: 0x7fff },
      ],
    });
  });
});

describe('the store items', () => {
  test('a decorative guildstone', () => {
    const graphic = 0x0edd;
    same('decorative guildstone', 'linked', {
      width: 520,
      height: 245,
      frame: 0,
      kind: 0x7e51,
      at: [100, 100],
      parts: [
        { x: 0, y: 0, panel: [520, 245], art: 0x6db },
        {
          x: 10,
          y: 10,
          cliloc: 1114513,
          args: 'The Order of the Silver Serpent',
          width: 500,
          height: 18,
          color: 0x7fff,
        },
        { x: 10, y: 30, cliloc: 1114513, args: 'OSS', width: 500, height: 18, color: 0x7fff },
        {
          x: 10,
          y: 50,
          cliloc: 1114513,
          args: 'A Guild Created On UOJS',
          width: 500,
          height: 18,
          color: 0x7fff,
        },
        {
          x: 10,
          y: 150,
          cliloc: 1114513,
          args: sample.name(5),
          width: 500,
          height: 18,
          color: 0x1745,
        },
        { x: 30, y: 150, item: graphic },
        { x: 450, y: 150, item: graphic },
        { x: 5, y: 0, picture: 0x15a0 },
        { x: 425, y: 0, picture: 0x15a0 },
      ],
    });
  });

  test("a store item's Set Access, and the pet castle's facing", () => {
    const choices: [string, number][] = [
      ['owner', 1061277],
      ['co-owner', 1061278],
      ['friend', 1061279],
      ['guild', 1063455],
      ['anyone', 1061626],
    ];
    same('store item set access', 'friends', {
      width: 260,
      height: 165,
      frame: 0,
      kind: 0x7e50,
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
            color: level === 'friend' ? 0x7fe0 : 0x7fff,
          },
        ]),
      ],
    });
    same('pet castle facing', 'asked', {
      width: 273,
      height: 120,
      frame: 0,
      kind: 0x7e53,
      at: [60, 36],
      parts: [
        { x: 0, y: 0, panel: [273, 120], art: 0x13be },
        { x: 14, y: 12, cliloc: 1154194, width: 250, height: 20, color: 0x7fff },
        { x: 19, y: 49, button: 'look0', art: [0x845, 0x846] },
        { x: 44, y: 47, cliloc: 1075386, width: 213, height: 20, color: 0x7fff },
        { x: 19, y: 73, button: 'look1', art: [0x845, 0x846] },
        { x: 44, y: 71, cliloc: 1075387, width: 213, height: 20, color: 0x7fff },
      ],
    });
  });

  test('the Anvil of Artifacts: its facing, its set and the buff in force', () => {
    same('anvil of artifacts', 'facing', {
      width: 273,
      height: 120,
      frame: 0,
      kind: 0x7e81,
      at: [60, 36],
      parts: [
        { x: 0, y: 0, panel: [273, 120], art: 0x13be },
        { x: 14, y: 12, cliloc: 1076170, width: 250, height: 20, color: 0x7fff },
        { x: 19, y: 49, button: 'south', art: [0x845, 0x846] },
        { x: 44, y: 47, cliloc: 1159443, width: 213, height: 20, color: 0x7fff },
        { x: 19, y: 73, button: 'east', art: [0x845, 0x846] },
        { x: 44, y: 71, cliloc: 1159444, width: 213, height: 20, color: 0x7fff },
      ],
    });
    const KINDS = ['physical', 'fire', 'cold', 'poison', 'energy'];
    const table = (
      parts: CanvasPart[],
      y: number,
      title: number,
      total: number | undefined,
      values: Record<string, number>,
      prefix: string | undefined,
    ): void => {
      parts.push({
        x: 60,
        y,
        cliloc: 1114513,
        args: `#${title}`,
        width: 125,
        height: 18,
        color: 0x6b55,
      });
      if (total !== undefined)
        parts.push({
          x: 60,
          y: y + 18,
          cliloc: 1152355,
          args: String(total),
          width: 125,
          height: 18,
          color: 0x6b55,
        });
      KINDS.forEach((kind, i) => {
        const row = y + (total !== undefined ? 36 : 18) + 18 * i;
        parts.push({
          x: 60,
          y: row,
          cliloc: 1114514,
          args: `#${1061158 + i}`,
          width: 125,
          height: 18,
          color: 0x6b45,
        });
        if (prefix)
          parts.push({
            x: 187,
            y: row,
            entry: `${prefix}${kind}`,
            width: 26,
            value: String(values[kind] ?? 0),
          });
        else parts.push({ x: 185, y: row, text: String(values[kind] ?? 0), hue: 0x9c2 });
      });
    };
    const set: CanvasPart[] = [
      { x: 0, y: 0, panel: [410, 470], art: 0x13be },
      { x: 5, y: 8, cliloc: 1113302, args: '#1159437', width: 400, height: 25, color: 0x7fff },
      { x: 10, y: 40, cliloc: 1159447, width: 390, height: 125, color: 0x7fff },
      { x: 281, y: 170, button: 'okay', art: [0xfb7, 0xfb8] },
      { x: 316, y: 172, cliloc: 1149935, width: 88, height: 20, color: 0x7fff },
      { x: 281, y: 320, button: 'cancel', art: [0xfb1, 0xfb3] },
      { x: 316, y: 322, cliloc: 1060051, width: 88, height: 20, color: 0x7fff },
    ];
    table(set, 170, 1159451, 17, {}, 'e:');
    table(set, 314, 1159450, 8, {}, 'r:');
    same('anvil of artifacts', 'its set', {
      width: 410,
      height: 470,
      frame: 0,
      kind: 0x7e80,
      at: [100, 100],
      parts: set,
    });
    const buff = {
      exceptional: { physical: 5, fire: 4, cold: 3, poison: 2, energy: 3 },
      runic: { physical: 2, fire: 1, cold: 1, poison: 1, energy: 2 },
    };
    const shown: CanvasPart[] = [
      { x: 0, y: 0, panel: [410, 390], art: 0x13be },
      { x: 5, y: 8, cliloc: 1113302, args: '#1159437', width: 400, height: 25, color: 0x7fff },
      { x: 10, y: 40, cliloc: 1159446, width: 390, height: 52, color: 0x7fff },
      { x: 281, y: 97, button: 'remove', art: [0xfb7, 0xfb8] },
      { x: 316, y: 99, cliloc: 1149968, width: 88, height: 20, color: 0x7fff },
    ];
    table(shown, 97, 1159451, undefined, buff.exceptional, undefined);
    table(shown, 223, 1159450, undefined, buff.runic, undefined);
    same('anvil of artifacts', 'the buff in force', {
      width: 410,
      height: 390,
      frame: 0,
      kind: 0x7e80,
      at: [100, 100],
      parts: shown,
    });
  });

  test('the transmogrification potion, and its question', () => {
    const potion = (
      slot: { about: number; robe: boolean },
      source?: { graphic: number; hue: number; serial: number },
      destination?: { graphic: number; hue: number; serial: number },
    ): Canvas => {
      const { robe } = slot;
      const bottom = robe ? 339 : 411;
      return {
        width: 370,
        height: robe ? 520 : 570,
        frame: 0,
        kind: 0x7e70,
        at: [100, 100],
        parts: [
          { x: 0, y: 0, panel: [370, robe ? 520 : 570], art: 0x6db },
          {
            x: 85,
            y: 10,
            cliloc: 1114513,
            args: '#1159501',
            width: 200,
            height: 20,
            color: 0x67d5,
          },
          { x: 160, y: 50, item: 0x9d83 },
          { x: 145, y: 20, item: 0x376f },
          {
            x: 10,
            y: 150,
            cliloc: 1114513,
            args: `#${slot.about}`,
            width: 350,
            height: robe ? 180 : 252,
            color: 0x43ff,
          },
          { x: 10, y: bottom, button: 'source', art: [0x15e1, 0x15e5] },
          { x: 35, y: bottom, cliloc: 1159494, width: 150, height: 20, color: 0x7fff },
          { x: 185, y: bottom, button: 'destination', art: [0x15e1, 0x15e5] },
          { x: 210, y: bottom, cliloc: 1159495, width: 200, height: 20, color: 0x7fff },
          ...(source
            ? [
                {
                  x: 50,
                  y: robe ? 375 : 450,
                  item: source.graphic,
                  hue: source.hue,
                  properties: source.serial,
                },
              ]
            : []),
          ...(destination
            ? [
                {
                  x: 250,
                  y: robe ? 375 : 450,
                  item: destination.graphic,
                  hue: destination.hue,
                  properties: destination.serial,
                },
              ]
            : []),
          { x: 150, y: robe ? 465 : 515, button: 'convert', art: [0x47b, 0x47c] },
          {
            x: 137,
            y: robe ? 445 : 495,
            cliloc: 1114513,
            args: '#1159497',
            width: 100,
            height: 18,
            color: 0x7e00,
          },
        ],
      };
    };
    same('transmogrification potion', 'robe', potion({ about: 1159496, robe: true }));
    same(
      'transmogrification potion',
      'a helm, both chosen',
      potion(
        { about: 1159568, robe: false },
        { graphic: 0x1412, hue: 0x8a5, serial: 0x40002001 },
        { graphic: 0x140a, hue: 0, serial: 0x40002002 },
      ),
    );
    same('transmogrification potion', 'converted', {
      width: 330,
      height: 240,
      frame: 0,
      kind: 0x7e71,
      at: [100, 100],
      parts: [
        { x: 0, y: 0, panel: [330, 240], art: 0x6db },
        { x: 65, y: 10, cliloc: 1114513, args: '#1159501', width: 200, height: 20, color: 0x67d5 },
        { x: 15, y: 50, cliloc: 1159502, width: 295, height: 140, color: 0x72ed },
        { x: 30, y: 200, button: 'yes', art: [0x867, 0x869] },
        { x: 33, y: 180, cliloc: 1046362, width: 100, height: 50, color: 0x7fff },
        { x: 265, y: 200, button: 'no', art: [0x867, 0x869] },
        { x: 273, y: 180, cliloc: 1046363, width: 100, height: 50, color: 0x7fff },
      ],
    });
  });
});

describe('the arenas', () => {
  const box = (x: number, y: number, width: number, height: number): CanvasPart[] => [
    { x, y, tiled: 2624, width, height },
    { x, y, alpha: [width, height] },
  ];
  const label = (x: number, y: number, cliloc: number, width = 200, args?: string): CanvasPart => ({
    x,
    y,
    cliloc,
    width,
    height: 20,
    color: 0x7fff,
    ...(args !== undefined ? { args } : {}),
  });
  const button = (
    x: number,
    y: number,
    name: string,
    id: number,
    art: [number, number],
  ): CanvasPart => ({
    x,
    y,
    button: name,
    id,
    art,
  });
  const menu = (width: number, height: number, parts: CanvasPart[]): Canvas => ({
    kind: 0x1a0,
    at: [30, 30],
    width,
    height,
    frame: 0,
    parts,
  });

  test('Booking Status, Stats and the Rankings', () => {
    void DEFAULT_RULES;
    same(
      'arena',
      'booked',
      menu(310, 370, [
        { x: 0, y: 0, panel: [310, 370], art: 9200 },
        ...box(8, 8, 294, 25),
        label(12, 12, 1115926, 290),
        ...box(8, 40, 294, 295),
        label(10, 42, 1115785, 90),
        label(106, 42, 1115848, 200),
        { x: 15, y: 70, text: 'Haven', hue: 0x480 },
        { x: 106, y: 70, text: sample.name(4), hue: 0x480 },
        { x: 15, y: 95, text: 'Vesper', hue: 0x480 },
        { x: 106, y: 95, text: sample.name(6), hue: 0x480 },
        button(8, 343, 'back', 99, [4014, 4016]),
        label(45, 343, 1150154, 100),
      ]),
    );
    const stats: CanvasPart[] = [
      { x: 0, y: 0, panel: [580, 440], art: 9200 },
      ...box(8, 8, 564, 50),
      label(12, 12, 1115976, 560),
      label(12, 32, 1149602, 560, `${sample.name(5)}\tNone`),
      ...box(8, 64, 222, 340),
      ...box(232, 64, 340, 340),
      label(12, 66, 1115983, 218),
      label(15, 100, 1115977, 100),
      label(15, 125, 1115978, 100),
      label(15, 150, 1115979, 100),
      label(12, 182, 1116485, 218),
      label(15, 215, 1115977, 100),
      label(15, 240, 1115978, 100),
      label(15, 265, 1115979, 100),
      label(15, 298, 1116486, 218),
      label(15, 330, 1115980, 100),
      label(15, 355, 1115981, 100),
      label(15, 380, 1115982, 100),
      label(236, 66, 1115984, 330),
      { x: 128, y: 100, text: '3', hue: 0x480 },
      { x: 128, y: 125, text: '1', hue: 0x480 },
      { x: 128, y: 150, text: '0', hue: 0x480 },
      { x: 128, y: 215, text: '5', hue: 0x480 },
      { x: 128, y: 240, text: '4', hue: 0x480 },
      { x: 128, y: 265, text: '1', hue: 0x480 },
      { x: 128, y: 330, text: 'W-L-W', hue: 0x480 },
      { x: 128, y: 355, text: '12', hue: 0x480 },
      { x: 128, y: 380, text: '7', hue: 0x480 },
      { x: 237, y: 103, text: '1/15/2026', hue: 0x480 },
      label(340, 103, 1115986, 80),
      { x: 429, y: 103, text: sample.name(4), hue: 0x480 },
      { x: 237, y: 128, text: '1/14/2026', hue: 0x480 },
      label(340, 128, 1115987, 80),
      { x: 429, y: 128, text: sample.name(6), hue: 0x480 },
      button(8, 412, 'back', 99, [4014, 4016]),
      label(45, 412, 1150154, 100),
      button(408, 412, 'open', 1, [4014, 4016]),
      label(442, 412, 1149594, 130),
    ];
    same('arena', 'stats', menu(580, 440, stats));
    const rankings: CanvasPart[] = [
      { x: 0, y: 0, panel: [520, 395], art: 9200 },
      ...box(8, 8, 504, 25),
      label(12, 12, 1150130, 500),
      ...box(8, 38, 504, 322),
      button(10, 42, 'top', 1, [4005, 4007]),
      label(45, 42, 1150159, 100),
      button(143, 42, 'mine', 2, [4005, 4007]),
      label(178, 42, 1150160, 100),
      button(278, 42, 'view', 3, [4005, 4007]),
      label(313, 42, 1150133, 190),
      label(10, 70, 1150170, 50),
      label(60, 70, 1150171, 50),
      label(435, 70, 1150172, 75),
    ];
    sample.names(10).forEach((name, i) => {
      const y = 95 + i * 25;
      const hue = i === 3 ? 0x35 : 0x480;
      rankings.push(
        { x: 10, y, text: String(i + 1), hue },
        { x: 60, y, text: name, hue },
        { x: 435, y, text: String(10200 - i * 40), hue },
      );
    });
    // The first page of more than ten: the official next page button (4) and no previous one.
    rankings.push(
      button(462, 367, 'next', 4, [4005, 4007]),
      button(8, 367, 'back', 99, [4014, 4016]),
      label(45, 367, 1150154, 100),
    );
    same('arena', 'rankings', menu(520, 395, rankings));
  });
});
