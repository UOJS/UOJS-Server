import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import '../src/scripting/own-packages.ts';
import { useClientMetrics, type ClientMetrics } from '../src/world/client-metrics.ts';
import { button, row, text, window } from '../scripts/game/_ui/index.ts';
import {
  apart,
  fieldMap,
  FELUCCA,
  inArea,
  inBox,
  TRAMMEL,
  wayTowards,
} from '../scripts/game/games/_area.ts';
import { placeHash, placeMix } from '../scripts/game/games/_layout.ts';
import { linePiece } from '../scripts/game/games/_pages.ts';
import { ordinal } from '../scripts/game/games/_seasons.ts';
import { capital, clock, placeNumber, plural, weighted } from '../scripts/game/games/_words.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * What every game says and counts the same way (games/_words.ts, games/_area.ts), and the line on
 * a gate (`linePiece`).
 */

let was: ClientMetrics | undefined;
before(() => void (was = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(was));

describe('words', () => {
  test('counts with their nouns', () => {
    assert.equal(plural(1, 'wave'), '1 wave');
    assert.equal(plural(0, 'wave'), '0 waves');
    assert.equal(plural(3, 'life', 'lives'), '3 lives');
    assert.equal(plural(1, 'life', 'lives'), '1 life');
    assert.equal(plural(1000, 'rush', 'rushes'), '1000 rushes');
  });

  test('a capital first letter', () => {
    assert.equal(capital('the Siege Gate'), 'The Siege Gate');
    assert.equal(capital(''), '');
  });

  test('minutes and seconds: whole, and none below nothing', () => {
    assert.equal(clock(0), '0:00');
    assert.equal(clock(65), '1:05');
    assert.equal(clock(605.9), '10:05');
    assert.equal(clock(-3), '0:00');
  });

  test('places in words', () => {
    assert.deepEqual([1, 2, 3, 4].map(ordinal), ['first', 'second', 'third', 'number 4']);
  });
});

describe('tiles and ways', () => {
  test('tiles apart, as a step goes', () => {
    assert.equal(apart({ x: 0, y: 0 }, { x: 3, y: -5 }), 5);
    assert.equal(apart({ x: 2, y: 2 }, { x: 2, y: 2 }), 0);
  });

  test('the way towards: 0 north round by the east, the same as every game turned its creatures', () => {
    assert.deepEqual(
      [
        [0, -1],
        [1, -1],
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
        [-1, 0],
        [-1, -1],
      ].map(([dx, dy]) => wayTowards(dx!, dy!)),
      [0, 1, 2, 3, 4, 5, 6, 7],
    );
    assert.equal(wayTowards(0, 0), 2);
    // The other way of reckoning it, by a quarter turn first, gives the same for every tile near.
    const quarter = (dx: number, dy: number): number =>
      ((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8;
    for (let dx = -40; dx <= 40; dx++)
      for (let dy = -40; dy <= 40; dy++) assert.equal(wayTowards(dx, dy), quarter(dx, dy));
  });
});

describe('the line on a gate', () => {
  /** The row each game drew for itself before the library's. */
  const theirs = (line: { place?: number }, place: (n: number) => string) =>
    row<'line' | 'leave line'>(
      { gap: 's', align: 'center', width: 'grow' },
      text(
        line.place !== undefined
          ? `You are ${place(line.place)} in line, and will be told when a field is free.`
          : 'You may wait in line, and be told when a field is free.',
        { tone: 'muted', size: 'small', wrap: true, width: 'grow' },
      ),
      line.place !== undefined
        ? button<'line' | 'leave line'>('leave line', { look: 'small', label: 'Leave the line' })
        : button<'line' | 'leave line'>('line', { look: 'small', label: 'Wait in line' }),
    );
  const laid = (child: ReturnType<typeof theirs> | undefined) =>
    window<'line' | 'leave line'>({ width: 300 }, text('The gate'), child);

  test('the same as each game drew: waiting, and not yet', () => {
    const st = (n: number): string => `${n}${n === 1 ? 'st' : 'th'}`;
    for (const [line, place] of [
      [{}, ordinal],
      [{ place: 2 }, ordinal],
      [{ place: 1 }, st],
    ] as const) {
      const ours = laid(linePiece(line, place === ordinal ? {} : { place }));
      const before = laid(theirs(line, place));
      assert.deepEqual(ours.canvas(), before.canvas());
      assert.deepEqual([...ours.buttonValues()], [...before.buttonValues()]);
    }
  });

  test('nothing where there is no line to show', () => {
    assert.equal(linePiece(undefined), undefined);
  });
});

describe('more words', () => {
  test('plural with the thousands set apart', () => {
    assert.equal(plural(1200, 'siege', 'sieges', { grouped: true }), '1,200 sieges');
    assert.equal(plural(1, 'siege', 'sieges', { grouped: true }), '1 siege');
    assert.equal(plural(1200, 'siege'), '1200 sieges');
  });

  test('a place in figures', () => {
    assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(placeNumber), [
      '1st',
      '2nd',
      '3rd',
      '4th',
      '11th',
      '12th',
      '13th',
      '21st',
      '22nd',
      '23rd',
      '101st',
      '111th',
      '112th',
    ]);
  });

  test('weighted: as heavy as its weight, nothing for none', (t) => {
    const list = [
      ['a', 1],
      ['b', 0],
      ['c', 3],
    ] as const;
    t.mock.method(Math, 'random', () => 0);
    assert.equal(weighted(list), 'a');
    t.mock.method(Math, 'random', () => 0.25);
    assert.equal(weighted(list), 'c');
    t.mock.method(Math, 'random', () => 0.999999);
    assert.equal(weighted(list), 'c');
  });
});

describe('the map of the fields', () => {
  const world = (trammelOpen: boolean) => ({
    maps: () => [
      { id: FELUCCA, open: true },
      { id: TRAMMEL, open: trammelOpen },
    ],
  });
  test('Trammel where it is open, unless the game asks for Felucca', () => {
    assert.equal(fieldMap(world(true)), TRAMMEL);
    assert.equal(fieldMap(world(true), true), FELUCCA);
  });
  test('Felucca where Trammel is not open yet', () => {
    assert.equal(fieldMap(world(false)), FELUCCA);
    assert.equal(fieldMap({ maps: () => [{ id: FELUCCA, open: true }] }), FELUCCA);
  });
});

describe('boxes and numbers from a place', () => {
  test('in a box: its north-west corner in, its east and south edges out, as inArea has it', () => {
    const box = [10, 20, 5, 3] as const;
    assert.ok(inBox(box, { x: 10, y: 20 }));
    assert.ok(inBox(box, { x: 14, y: 22 }));
    assert.ok(!inBox(box, { x: 15, y: 22 }));
    assert.ok(!inBox(box, { x: 14, y: 23 }));
    assert.ok(!inBox(box, { x: 9, y: 21 }));
    for (let x = 5; x < 20; x++)
      for (let y = 15; y < 30; y++) assert.equal(inBox(box, { x, y }), inArea({ box }, { x, y }));
  });

  test('placeMix: the pieces mixed as Survivors and Siege of the Keep mixed them', () => {
    // Each game's own, as it was written.
    const survivors = (x: number, y: number) => (x * 73) ^ (y * 257) ^ (x * y * 17);
    const siege = (x: number, y: number) => Math.abs((x * 73) ^ (y * 257) ^ (x * y * 17));
    for (const [x, y] of [
      [0, 0],
      [1, 1],
      [64, 3],
      [5888, 512],
      [7167, 4095],
    ] as const) {
      assert.equal(placeMix(x, y), survivors(x, y));
      assert.equal(Math.abs(placeMix(x, y)), siege(x, y));
      assert.ok(placeMix(x, y) >= 0, 'never below 0 on the maps');
    }
    assert.equal(placeMix(2, 3), (2 * 73) ^ (3 * 257) ^ (2 * 3 * 17));
  });

  test('placeHash: well scattered, the same every time, whole and never below 0', () => {
    // Siege of the Keep's scatter, as it was written.
    const scatter = (x: number, y: number, salt: number): number => {
      let h = Math.imul(x + 0x9e37 * salt, 0x27d4eb2d) ^ Math.imul(y + 0x85eb, 0x165667b1);
      h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
      h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
      return (h ^ (h >>> 15)) >>> 0;
    };
    const seen = new Set<number>();
    for (let x = 0; x < 40; x++)
      for (let y = 0; y < 40; y++)
        for (const salt of [0, 1, 4]) {
          const n = placeHash(x, y, salt);
          assert.equal(n, scatter(x, y, salt));
          assert.ok(Number.isInteger(n) && n >= 0 && n < 2 ** 32);
          seen.add(n);
        }
    assert.ok(seen.size > 4790, 'hardly ever the same twice');
  });
});
