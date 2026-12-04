import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, Shard } from '../src/scripting/index.ts';
import {
  checkGround,
  findGround,
  findGroundSoon,
  groundRead,
} from '../scripts/game/games/_ground.ts';

/** A map of open grass at height 0, with what each test lays on it. */
function land(
  spots: {
    blocked?: [number, number][];
    heights?: [number, number, number][];
    fixtures?: [number, number][];
    houses?: [number, number][];
    things?: [number, number, number][];
  } = {},
  files = true,
): { engine: Engine; shard: Shard } {
  const at = (list: [number, number, ...number[]][] | undefined, x: number, y: number) =>
    list?.find(([sx, sy]) => sx === x && sy === y);
  const engine = {
    groundAt: ({ x, y }: { x: number; y: number }) =>
      files ? { fixtures: at(spots.fixtures, x, y) ? [0xcce] : [] } : undefined,
    standableZ: ({ x, y }: { x: number; y: number }) =>
      at(spots.blocked, x, y) ? undefined : (at(spots.heights, x, y)?.[2] ?? 0),
    houseAt: ({ x, y }: { x: number; y: number }) => at(spots.houses, x, y) !== undefined,
    mapSize: () => ({ width: 512, height: 512 }),
  } as unknown as Engine;
  const shard = {
    thingsAt: ({ x, y }: { x: number; y: number }) => {
      const thing = at(spots.things, x, y);
      return thing ? [{ serial: thing[2], name: 'a crate' }] : [];
    },
  } as unknown as Shard;
  return { engine, shard };
}

const ROOM = [100, 200, 6, 6] as const;

describe('the games ground check', () => {
  test('open, level, clear ground is fit', () => {
    const { engine, shard } = land();
    const [report] = checkGround(engine, shard, 0, [ROOM]);
    assert.equal(report!.fit, true);
    assert.equal(report!.checked, true);
    assert.deepEqual(report!.faults, []);
  });

  test('each fault is counted and named, and the edge is left out', () => {
    const { engine, shard } = land({
      blocked: [[101, 201]],
      heights: [[102, 202, 9]],
      fixtures: [[103, 203]],
      houses: [[104, 204]],
      things: [
        [102, 203, 0x4000_0001],
        [100, 200, 0x4000_0002],
      ],
    });
    const [report] = checkGround(engine, shard, 0, [ROOM], { edge: 1 });
    assert.equal(report!.fit, false);
    assert.deepEqual(
      [report!.blocked, report!.uneven, report!.fixtures, report!.houses, report!.things],
      [1, 1, 1, 1, 1],
    );
    assert.deepEqual(
      report!.faults.map((one) => one.why),
      [
        'nobody may stand here',
        'at height 9, not 0',
        'a crate lies here',
        "the map's own 0xcce",
        'a house',
      ],
    );
  });

  test("the game's own things are no fault", () => {
    const { engine, shard } = land({ things: [[102, 202, 7]] });
    const [report] = checkGround(engine, shard, 0, [ROOM], { owns: (serial) => serial === 7 });
    assert.equal(report!.fit, true);
  });

  test('without the map files nothing is known, and the read does not call that unfit', () => {
    const { engine, shard } = land({}, false);
    const read = groundRead(() => checkGround(engine, shard, 0, [ROOM, ROOM]));
    const value = read.read(new URLSearchParams() as never) as {
      fit: boolean;
      fields: { checked: boolean; field: number }[];
    };
    assert.equal(value.fit, true);
    assert.deepEqual(
      value.fields.map((one) => [one.field, one.checked]),
      [
        [1, false],
        [2, false],
      ],
    );
  });

  test('a search finds open ground nearest the start, passing over fields and what is in the way', () => {
    // Water over everything west of x 64: only the east is fit.
    const blocked: [number, number][] = [];
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) blocked.push([x, y]);
    const { engine, shard } = land({ blocked });
    const found = findGround(
      engine,
      shard,
      0,
      { width: 10, height: 10 },
      { near: { x: 40, y: 40 }, count: 2, avoid: [[64, 32, 10, 10]], within: 64 },
    );
    assert.equal(found.timedOut, false);
    assert.equal(found.spots.length, 2);
    for (const spot of found.spots) {
      assert.ok(spot.x >= 64, `${spot.x} is in the water`);
      // Not on the field to avoid, nor within its gap.
      assert.ok(spot.x >= 78 || spot.y >= 46 || spot.y + 10 <= 28, `${spot.x}, ${spot.y}`);
      assert.equal(checkGround(engine, shard, 0, [[spot.x, spot.y, 10, 10]])[0]!.fit, true);
    }
    // The two found do not overlap.
    const [a, b] = found.spots;
    assert.ok(a!.x + 10 <= b!.x || b!.x + 10 <= a!.x || a!.y + 10 <= b!.y || b!.y + 10 <= a!.y);
  });

  test('a search stops when its time is spent, saying so', () => {
    const { engine, shard } = land({}, true);
    let clock = 0;
    const found = findGround(
      engine,
      shard,
      0,
      { width: 10, height: 10 },
      { near: { x: 100, y: 100 }, count: 50, ms: 5, now: () => (clock += 1) },
    );
    assert.equal(found.timedOut, true);
    assert.ok(found.spots.length < 50);
  });

  test('a search a slice at a time lets the server run between slices, and finds the same', async () => {
    const blocked: [number, number][] = [];
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) blocked.push([x, y]);
    const { engine, shard } = land({ blocked });
    const ask = (now: () => number) =>
      [
        engine,
        shard,
        0,
        { width: 10, height: 10 },
        { near: { x: 40, y: 40 }, count: 3, within: 64, now },
      ] as const;
    // Each place looked at "takes" a millisecond: a slice is a few places.
    let clock = 0;
    let between = 0;
    const timer = setInterval(() => void between++, 0);
    const soon = await findGroundSoon(...ask(() => (clock += 1)));
    clearInterval(timer);
    clock = 0;
    const once = findGround(...ask(() => (clock += 1)));
    assert.deepEqual(soon, once);
    assert.equal(soon.spots.length, 3);
    assert.ok(between > 0, 'the server ran between slices');
  });
});
