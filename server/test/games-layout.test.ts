import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, Spot, Thing } from '../src/scripting/index.ts';
import type { Game, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import {
  BLOCKER,
  FAR,
  lay,
  layouts,
  plan,
  type Layout,
  type LayoutItem,
  type TileKind,
} from '../scripts/game/games/_layout.ts';
import { KEEPS, SIDE, YARD_ENTRY } from '../../hosting/sample-scripts/siege-of-the-keep/_data.ts';
import {
  BRIDGE,
  GATE,
  OPEN,
  ROAD,
  groundOf,
  onField,
  tileOf,
  xOf,
  yOf,
  type Dressing,
  type Ground,
} from '../../hosting/sample-scripts/siege-of-the-keep/_ground.ts';
import {
  FIELD_DRESSING,
  FIELD_PERIMETERS,
} from '../../hosting/sample-scripts/britannian-survivors/_field.ts';
import {
  BRAZIER,
  BRAZIER_EVERY,
  FIELD_HEIGHT,
  FIELD_WIDTH,
} from '../../hosting/sample-scripts/britannian-survivors/_data.ts';

// ---- plain fakes of the world -------------------------------------------------------------------

/** The ground's height on a tile: a little uneven, and nowhere to stand on some. */
const heightAt = ({ x, y }: { x: number; y: number }): number | undefined =>
  (x * 7 + y * 3) % 11 === 0 ? undefined : (x * 7 + y * 3) % 5;
const engine = { standableZ: heightAt } as unknown as Engine;

interface Made {
  kind: string | number;
  at: Spot;
  hue: number | undefined;
  hidden: boolean;
  removed: boolean;
}

/** An instance that makes things as the real one does, on its room's map, and keeps a list. */
function instanceOn(map: number) {
  const made: Made[] = [];
  const instance = {
    create(kind: string | number, at: Spot, options: { hue?: number } = {}) {
      const one: Made = {
        kind,
        at: { map, ...at },
        hue: options.hue,
        hidden: false,
        removed: false,
      };
      made.push(one);
      return {
        setHidden: (on: boolean) => void (one.hidden = on),
        remove: () => void (one.removed = true),
      } as unknown as Thing;
    },
  };
  return { instance, made };
}

// ---- Siege of the Keep's grounds, fed in as they are --------------------------------------------

const SIEGE_KINDS: readonly TileKind[] = [
  'open',
  'road',
  'rock',
  'water',
  'bridge',
  'wall',
  'yard',
  'gate',
];
const dressed = (one: Dressing): LayoutItem => ({
  x: one.x,
  y: one.y,
  art: one.graphic,
  ...(one.z !== undefined ? { z: one.z } : {}),
  ...(one.hue !== undefined ? { hue: one.hue } : {}),
  ...(one.blocker ? { blocker: true } : {}),
});
function siegeLayout(ground: Ground): Layout {
  return {
    name: ground.keep,
    width: SIDE,
    height: SIDE,
    start: { x: YARD_ENTRY[0], y: YARD_ENTRY[1] },
    tiles: (x, y) => SIEGE_KINDS[ground.terrain[y * SIDE + x]!],
    build: (x, y) => ground.buildable[y * SIDE + x] === 1,
    items: ground.dressing.map(dressed),
    rim: ground.edge.map(dressed),
  };
}

describe('the field builder', () => {
  test('rows and a legend: kinds, gates, the start, walking and building', () => {
    const field = plan({
      width: 6,
      height: 4,
      start: { x: 1, y: 1 },
      grid: ['######', '#....#', '#..~~#', '##G###'],
      legend: { '#': { kind: 'wall', art: 0x0080 } },
    });
    assert.equal(field.kind(0, 0), 'wall');
    assert.equal(field.kind(3, 2), 'water');
    assert.equal(field.kind(1, 1), 'open');
    assert.equal(field.kind(9, 9), undefined);
    assert.equal(field.walkable(1, 1), true);
    assert.equal(field.walkable(0, 0), false);
    assert.equal(field.walkable(3, 2), false);
    assert.equal(field.walkable(2, 2), true);
    assert.equal(field.buildable(1, 1), true);
    assert.equal(field.buildable(2, 3), false);
    assert.deepEqual(field.gates, [field.tile(2, 3)]);
    // The wall's art is laid; the water, with nothing of its own, is a hidden blocker.
    const walls = field.items.filter((one) => one.art === 0x0080);
    assert.equal(walls.length, 6 + 2 + 2 + 5);
    assert.ok(walls.every((one) => !one.blocker));
    const water = field.items.filter((one) => one.y === 2 && (one.x === 3 || one.x === 4));
    assert.deepEqual(
      water.map((one) => [one.art, one.hidden]),
      [
        [BLOCKER, true],
        [BLOCKER, true],
      ],
    );
    assert.deepEqual(field.preview(), ['######', '#S...#', '#..~~#', '##G###']);
    assert.equal(field.key()['~'], 'water');
    assert.deepEqual(field.reach().unreachable, []);
  });

  test('a floor and an edge, the same for the same seed', () => {
    const layout: Layout = {
      width: 5,
      height: 3,
      start: { x: 0, y: 0 },
      grid: ['..#..'],
      legend: { '#': { kind: 'rock', art: 0x1363 } },
      floor: { art: [0x0516, 0x0517], hue: 5 },
      edge: { art: [0x0cda, 0x134f] },
    };
    const field = plan(layout, 4);
    // Every walked tile floored; the rock has its own art and no floor.
    assert.equal(field.items.filter((one) => one.hue === 5).length, 14);
    assert.ok(!field.items.some((one) => one.x === 2 && one.y === 0 && one.hue === 5));
    // The edge rings the field, each tile of it once.
    assert.equal(field.rim.length, 2 * 7 + 2 * 3);
    assert.equal(new Set(field.rim.map((one) => `${one.x},${one.y}`)).size, field.rim.length);
    assert.ok(field.rim.every((one) => one.x === -1 || one.y === -1 || one.x === 5 || one.y === 3));
    // Worked out once, and the same again for the same seed.
    assert.equal(plan(layout, 4), field);
    assert.deepEqual(plan({ ...layout }, 4).items, field.items);
  });

  test('pieces at their spots, and things strewn by the seed, kept clear and never shutting anyone off', () => {
    const layout: Layout = {
      width: 30,
      height: 20,
      start: { x: 15, y: 10 },
      grid: ['', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '', '....G'],
      pieces: {
        cart: {
          items: [
            { x: 0, y: 0, art: 0x0e7e },
            { x: 1, y: 0, art: 0x0e7f },
          ],
          blocks: true,
        },
        oak: {
          items: [
            { x: 0, y: 0, art: 0x0cda },
            { x: 0, y: 0, art: 0x0cdb },
          ],
        },
      },
      place: [{ piece: 'cart', x: 2, y: 2 }],
      scatter: [
        { piece: 'oak', count: 40, blocks: true, keepClear: 3 },
        { art: [0x1771, 0x1773], count: 25 },
      ],
    };
    const one = plan(layout, 1);
    assert.equal(one.blocked(2, 2), true);
    assert.equal(one.blocked(3, 2), true);
    assert.equal(one.walkable(2, 2), false);
    const oaks = one.items.filter((item) => item.art === 0x0cda);
    const stones = one.items.filter((item) => item.art === 0x1771 || item.art === 0x1773);
    assert.equal(oaks.length, 40);
    assert.equal(stones.length, 25);
    // Each oak's leaves on its trunk's tile, and none near the start or the gate.
    assert.equal(one.items.filter((item) => item.art === 0x0cdb).length, 40);
    for (const oak of oaks) {
      assert.ok(Math.max(Math.abs(oak.x - 15), Math.abs(oak.y - 10)) > 3);
      assert.ok(Math.max(Math.abs(oak.x - 4), Math.abs(oak.y - 19)) > 3);
      assert.equal(one.walkable(oak.x, oak.y), false);
    }
    // Nothing strewn on another, nor on the cart.
    const strewn = [...oaks, ...stones].map((item) => `${item.x},${item.y}`);
    assert.equal(new Set(strewn).size, strewn.length);
    assert.ok(!strewn.includes('2,2') && !strewn.includes('3,2'));
    assert.deepEqual(one.reach().unreachable, []);
    // The same seed the same; another seed another.
    assert.deepEqual(plan({ ...layout }, 1).items, one.items);
    assert.notDeepEqual(plan(layout, 2).items, one.items);
  });

  test('a thick wood strewn about still leaves every walked tile reached', () => {
    const field = plan(
      {
        width: 24,
        height: 24,
        start: { x: 0, y: 0 },
        scatter: [{ art: 0x0cda, count: 400, blocks: true }],
      },
      9,
    );
    assert.ok(field.items.length > 150);
    assert.deepEqual(field.reach().unreachable, []);
  });

  test('the reach check finds ground walled off from the start', () => {
    const field = plan({
      name: 'the pocket',
      width: 7,
      height: 5,
      start: { x: 0, y: 0 },
      grid: ['.......', '...###.', '...#.#.', '...###.', '.......'],
    });
    assert.deepEqual(field.reach().unreachable, [field.tile(4, 2)]);
    assert.equal(field.preview()[2], '...#!#.');
    const view = field.view();
    assert.equal(view.unreachable, 1);
    assert.deepEqual(view.faults, [{ x: 4, y: 2 }]);
    assert.equal(view.walked, 7 * 5 - 8);
  });

  test('two corners shut the way between them, for walking and for the horde', () => {
    const field = plan({
      width: 2,
      height: 2,
      start: { x: 0, y: 0 },
      grid: ['.#', '#G'],
    });
    assert.deepEqual(field.reach().unreachable, [field.tile(1, 1)]);
    assert.equal(field.flow()[field.tile(0, 0)], FAR);
  });

  test('a road is quicker going, and the horde steps the best way first', () => {
    const field = plan({
      width: 5,
      height: 3,
      start: { x: 0, y: 1 },
      grid: ['.....', '.:::G', '.....'],
    });
    const distance = field.flow();
    // Onto each road tile 10, onto open ground 14.
    assert.equal(distance[field.tile(3, 1)], 14);
    assert.equal(distance[field.tile(2, 1)], 24);
    assert.equal(distance[field.tile(1, 1)], 34);
    assert.equal(distance[field.tile(0, 1)], 44);
    assert.deepEqual(field.steps(distance, field.tile(0, 1)).slice(0, 1), [2]);
    assert.equal(field.next(distance, field.tile(0, 1)), field.tile(1, 1));
    // Shut a tile of the road and the way goes round.
    const round = field.flow(undefined, (tile) => tile === field.tile(2, 1));
    assert.ok(round[field.tile(0, 1)]! > distance[field.tile(0, 1)]!);
  });

  test("Siege of the Keep's grounds path exactly as Siege does", () => {
    for (const keep of KEEPS) {
      const ground = groundOf(keep);
      const field = plan(siegeLayout(ground));
      assert.deepEqual(field.gates, ground.goals);
      for (let tile = 0; tile < SIDE * SIDE; tile++)
        assert.equal(
          field.buildable(tile % SIDE, Math.floor(tile / SIDE)),
          ground.buildable[tile] === 1,
        );
      // Open, then with walls built across the way, a few at a time.
      const walls = new Set<number>();
      const tries: ReadonlySet<number>[] = [new Set()];
      for (let i = 0; i < SIDE * SIDE && walls.size < 60; i += 67)
        if (ground.buildable[i]) {
          walls.add(i);
          if (walls.size % 15 === 0) tries.push(new Set(walls));
        }
      for (const built of tries) {
        const blocked = (tile: number) => built.has(tile);
        const theirs = siegeFlow(ground, blocked);
        const ours = field.flow(ground.goals, blocked);
        assert.deepEqual(ours, theirs, `${keep.key}, ${built.size} built`);
        for (let tile = 0; tile < SIDE * SIDE; tile++)
          assert.deepEqual(
            field.steps(ours, tile, blocked),
            stepsFrom(ground, theirs, blocked, tile),
          );
      }
    }
  });

  test("Siege of the Keep's fields are laid exactly as Siege lays them", () => {
    const [bx, by] = [5000, 600];
    for (const keep of KEEPS) {
      const ground = groundOf(keep);
      const field = plan(siegeLayout(ground));
      // Siege's own laying, as it does it now.
      const theirs = instanceOn(1);
      for (const one of [...ground.dressing, ...ground.edge]) {
        const spot = { map: 1, x: bx + one.x, y: by + one.y };
        const z = engine.standableZ(spot) ?? 0;
        theirs.instance.create(
          one.graphic,
          { ...spot, z: z + (one.z ?? 0) },
          one.hue === undefined ? {} : { hue: one.hue },
        );
        if (one.blocker) theirs.instance.create(BLOCKER, { ...spot, z })?.setHidden(true);
      }
      const ours = instanceOn(1);
      const laid = lay(engine, ours.instance, { map: 1, x: bx, y: by }, field.items);
      laid.put(field.rim);
      assert.deepEqual(ours.made, theirs.made, keep.key);
      assert.equal(laid.things.length, theirs.made.length);
      laid.clear();
      assert.ok(ours.made.every((one) => one.removed));
    }
  });

  test("Britannian Survivors' scenery is laid exactly as Survivors lays it", () => {
    const [bx, by] = [5200, 1200];
    const stage = 'meadow' as const;
    const width = FIELD_WIDTH;
    const height = FIELD_HEIGHT;
    // Survivors' own laying, as it does it now: the lit edge, the dressing, the perimeter.
    const theirs = instanceOn(1);
    const perimeter = FIELD_PERIMETERS[stage];
    const rocks = new Set(perimeter.map(([x, y]) => `${x},${y}`));
    const braziers: [number, number][] = [];
    const light = (x: number, y: number): void => {
      if (!rocks.has(`${x},${y}`)) braziers.push([x, y]);
    };
    for (const x of [0, width - 1]) for (const y of [0, height - 1]) light(x, y);
    for (let d = BRAZIER_EVERY; d < width - 1; d += BRAZIER_EVERY) {
      light(d, 0);
      light(d, height - 1);
    }
    for (let d = BRAZIER_EVERY; d < height - 1; d += BRAZIER_EVERY) {
      light(0, d);
      light(width - 1, d);
    }
    for (const [x, y] of braziers) theirs.instance.create(BRAZIER, { x: bx + x, y: by + y });
    const heights = new Map<number, number>();
    for (const { x, y, graphic, hue, height: up, blocksWalking } of FIELD_DRESSING[stage]) {
      const tile = y * width + x;
      const spot = { map: 1, x: bx + x, y: by + y };
      let z = heights.get(tile);
      if (z === undefined) {
        z = engine.standableZ(spot) ?? 0;
        heights.set(tile, z);
      }
      theirs.instance.create(graphic, { ...spot, z: z + up }, hue === undefined ? {} : { hue });
      if (blocksWalking) theirs.instance.create(0x21a4, { ...spot, z })?.setHidden(true);
    }
    for (const [dx, dy, graphic, hue] of perimeter)
      theirs.instance.create(graphic, { x: bx + dx, y: by + dy }, { hue });

    // The same as a layout: the braziers and the dressing on the field, the perimeter round it.
    const field = plan({
      name: 'the meadow',
      width,
      height,
      start: { x: width >> 1, y: height >> 1 },
      items: [
        ...braziers.map(([x, y]): LayoutItem => ({ x, y, art: BRAZIER, rest: true })),
        ...FIELD_DRESSING[stage].map((one): LayoutItem => ({
          x: one.x,
          y: one.y,
          art: one.graphic,
          z: one.height,
          ...(one.hue !== undefined ? { hue: one.hue } : {}),
          ...(one.blocksWalking ? { blocker: true } : {}),
          layer: one.layer,
        })),
      ],
      rim: perimeter.map(([x, y, art, hue]): LayoutItem => ({
        x,
        y,
        art,
        rest: true,
        ...(hue !== undefined ? { hue } : {}),
      })),
    });
    const ours = instanceOn(1);
    const laid = lay(engine, ours.instance, { map: 1, x: bx, y: by }, field.items);
    laid.put(field.rim);
    assert.deepEqual(ours.made, theirs.made);
  });

  test('a game takes it up: laid as a run begins, shown, checked, and let go as it ends', () => {
    const parts: GamePart<GameRun>[] = [];
    const runs = new Map<number, GameRun>();
    const g = {
      tools: { engine },
      spec: { fields: { edge: 1, rooms: [[100, 200, 12, 8] as const] } },
      part: (part: GamePart<GameRun>) => void parts.push(part),
      run: (id: number) => runs.get(id),
      runs,
    } as unknown as Game<GameRun, GameRun['holders'][number], string>;
    const pocket: Layout = {
      name: 'the pocket',
      width: 10,
      height: 6,
      start: { x: 0, y: 0 },
      grid: ['', '...###', '...#.#', '...###'],
      legend: { '#': { kind: 'wall', art: 0x0080 } },
      floor: 0x0516,
      scatter: [{ art: 0x1771, count: 5 }],
    };
    const { instance, made } = instanceOn(0);
    const run = {
      id: 7,
      field: { number: 1 },
      instance: { ...instance, room: { map: 0, x: 100, y: 200, width: 12, height: 8 } },
      holders: [],
      began: 0,
      ending: false,
    } as unknown as GameRun;
    runs.set(run.id, run);
    let around = 0;
    const field = layouts(g, {
      layout: () => pocket,
      named: () => ({ pocket }),
      around: (_run, laid, origin) => {
        around = made.length;
        assert.deepEqual(origin, { map: 0, x: 101, y: 201 });
        laid.put([{ x: -1, y: -1, art: 0x0e31, rest: true }]);
      },
    });
    const built = field.build(run);
    assert.equal(built.seed, 7);
    assert.equal(field.plan(run), built);
    // Laid from the room's corner within its edge, at the ground's height; the game's own before the rim.
    assert.equal(around, built.items.length);
    const first = built.items[0]!;
    assert.deepEqual(made[0]!.at, {
      map: 0,
      x: 101 + first.x,
      y: 201 + first.y,
      z: heightAt({ x: 101 + first.x, y: 201 + first.y }) ?? 0,
    });
    assert.deepEqual(made.at(-1)!.at, { map: 0, x: 100, y: 200 });

    const part = parts.find((one) => one.name === 'layout')!;
    assert.equal(part.line!(run), `the pocket: ${made.length} things laid`);
    assert.deepEqual(part.view!(run), {
      name: 'the pocket',
      width: 10,
      height: 6,
      seed: 7,
      things: made.length,
    });
    // The check: the pocket's middle is walked and not reached.
    assert.deepEqual(field.check(), [
      {
        key: 'pocket',
        name: 'the pocket',
        walked: 60 - 8,
        unreachable: 1,
        faults: [{ x: 4, y: 2 }],
      },
    ]);
    assert.deepEqual(field.ground(1), [
      { x: 105, y: 203, why: 'the pocket: walked, but not reached from the start' },
    ]);
    assert.deepEqual(field.ground(2), []);
    // The read: the list, a run's, a named one.
    const list = field.read.read({}) as { layouts: { key: string }[]; runs: unknown[] };
    assert.equal(list.layouts.length, 1);
    // Each listed layout's key is what the read takes to draw it.
    assert.equal(
      (field.read.read({ name: list.layouts[0]!.key }) as { name: string }).name,
      'the pocket',
    );
    assert.deepEqual(list.runs, [{ run: 7, field: 1, name: 'the pocket' }]);
    const drawn = field.read.read({ run: 7 }) as { rows: string[]; run: number };
    assert.equal(drawn.run, 7);
    assert.equal(drawn.rows[2], built.preview()[2]);
    const byName = field.read.read({ name: 'pocket' }) as { rows: string[]; seed: number };
    assert.equal(byName.seed, 0);
    assert.equal(byName.rows[2]!.slice(0, 6), '...#!#');
    assert.equal(field.read.read({ run: 99 }), null);
    // Ended: let go (what was laid is the instance's, taken away with it).
    part.ended!(run);
    assert.equal(field.plan(run), undefined);
    assert.ok(made.every((one) => !one.removed));
  });
});

// ---- Siege's own pathing, as it was before it moved onto the field builder ------------------------
// Kept here as the measure the builder's pathing is held to: the same distances and the same steps.

/** The eight ways, as the client numbers them: north, then round clockwise. */
const SIEGE_WAYS: readonly (readonly [dx: number, dy: number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

const walkable = (what: number): boolean =>
  what === OPEN || what === ROAD || what === BRIDGE || what === GATE;

/** The cost of a step onto a tile, straight: a road is quicker going. */
const stepCost = (what: number): number => (what === ROAD || what === BRIDGE ? 10 : 14);

/**
 * How far every tile is from the keep's gate, for the horde: the least cost of the steps from it,
 * going round whatever stands in the way (`blocked`, the defences that wall a tile). A diagonal step
 * is taken only where neither tile beside it is blocked, as the game lets no one squeeze between
 * two corners. FAR where there is no way at all.
 */
function siegeFlow(ground: Ground, blocked: (tile: number) => boolean): Int32Array {
  const distance = new Int32Array(SIDE * SIDE).fill(FAR);
  const open = (tile: number): boolean => walkable(ground.terrain[tile]!) && !blocked(tile);
  // A heap of tiles by distance: the nearest out first.
  const heap: number[] = [];
  const push = (tile: number): void => {
    heap.push(tile);
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (distance[heap[parent]!]! <= distance[tile]!) break;
      heap[i] = heap[parent]!;
      i = parent;
    }
    heap[i] = tile;
  };
  const pop = (): number => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length > 0) {
      let i = 0;
      for (;;) {
        const left = 2 * i + 1;
        if (left >= heap.length) break;
        const right = left + 1;
        const child =
          right < heap.length && distance[heap[right]!]! < distance[heap[left]!]! ? right : left;
        if (distance[heap[child]!]! >= distance[last]!) break;
        heap[i] = heap[child]!;
        i = child;
      }
      heap[i] = last;
    }
    return top;
  };
  for (const goal of ground.goals) {
    distance[goal] = 0;
    push(goal);
  }
  const done = new Uint8Array(SIDE * SIDE);
  while (heap.length > 0) {
    const tile = pop();
    if (done[tile]) continue;
    done[tile] = 1;
    const x = xOf(tile);
    const y = yOf(tile);
    // Stepping from a neighbour onto this tile: the cost is this tile's ground.
    for (let way = 0; way < 8; way++) {
      const [dx, dy] = SIEGE_WAYS[way]!;
      const nx = x + dx;
      const ny = y + dy;
      if (!onField(nx, ny)) continue;
      const next = tileOf(nx, ny);
      if (done[next] || !open(next)) continue;
      if (dx !== 0 && dy !== 0 && (!open(tileOf(nx, y)) || !open(tileOf(x, ny)))) continue;
      const base = stepCost(ground.terrain[tile]!);
      const cost = distance[tile]! + (dx !== 0 && dy !== 0 ? Math.round(base * 1.41) : base);
      if (cost < distance[next]!) {
        distance[next] = cost;
        push(next);
      }
    }
  }
  return distance;
}

/**
 * The ways one of the horde may step from a tile, the best first: each to a tile nearer the gate,
 * by how much nearer. Empty where it is at the gate, or shut in.
 */
function stepsFrom(
  ground: Ground,
  distance: Int32Array,
  blocked: (tile: number) => boolean,
  tile: number,
): number[] {
  const x = xOf(tile);
  const y = yOf(tile);
  const here = distance[tile]!;
  const open = (t: number): boolean => walkable(ground.terrain[t]!) && !blocked(t);
  const ways: { way: number; to: number }[] = [];
  for (let way = 0; way < 8; way++) {
    const [dx, dy] = SIEGE_WAYS[way]!;
    const nx = x + dx;
    const ny = y + dy;
    if (!onField(nx, ny)) continue;
    const next = tileOf(nx, ny);
    if (!open(next) || distance[next]! >= here) continue;
    if (dx !== 0 && dy !== 0 && (!open(tileOf(nx, y)) || !open(tileOf(x, ny)))) continue;
    ways.push({ way, to: distance[next]! });
  }
  return ways.sort((a, b) => a.to - b.to).map((one) => one.way);
}
