import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import type { Being, Picked, Spot } from '../src/scripting/index.ts';
import { button, text, window, type Sheet } from '../scripts/game/_ui/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import {
  building,
  type BuildKind,
  type BuildMenuPress,
  type BuildSpec,
  type Built,
  type StructurePress,
  type StructureView,
} from '../scripts/game/games/_build.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The games library's building (scripts/game/games/_build.ts): structures put on a run's field on
 * the tiles allowed, one to a tile, paid from the game's purse; refused in the order the sample
 * siege refuses; raised, mended, sold back for a share, undone for all within so many seconds,
 * aimed and credited; shared with the run or its builder's own; its menu and each one's window
 * answered; and let go as the run ends. With a made-up
 * game: a clock, people who are told things and given cursors, an instance that makes things.
 */

let was: ClientMetrics;
before(() => void (was = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(was));

interface Holder extends GameHolder {
  built?: number;
}
type Run = GameRun<Holder> & { gold: number; walls: Set<number> };

interface Kind extends BuildKind {
  key: 'wall' | 'tower' | 'archer' | 'locked';
  costs: number[];
  hired?: boolean;
  blocks?: boolean;
}
const KINDS: readonly Kind[] = [
  { key: 'wall', name: 'Palisade', costs: [5], blocks: true },
  { key: 'tower', name: 'Tower', costs: [30, 50, 80] },
  { key: 'archer', name: 'Archer', costs: [40, 60], hired: true },
  { key: 'locked', name: 'Bombard', costs: [70] },
];
const kind = (key: Kind['key']): Kind => KINDS.find((k) => k.key === key)!;
type Aim = 'first' | 'strongest' | 'weakest';

/** A window drawn: what it was drawn from, and a way to press its buttons. */
interface Shown<V, P> {
  view: V;
  open: boolean;
  press(pressed: P): void;
  close(): void;
}

function world() {
  let now = 0;
  let serials = 1000;
  const told = new Map<number, string[]>();
  const cursors = new Map<
    number,
    { prompt?: string; then: (picked: Picked | undefined) => void }
  >();
  const beings = new Map<number, Being>();
  const made: { serial: number; kind: string; spot: Spot; removed: boolean; faced?: number }[] = [];
  const kept: number[] = [];
  const uses: ((by: Being, target: Being) => boolean | void)[] = [];
  const parts: GamePart<Run, Holder>[] = [];
  const attempts: string[] = [];
  const engine = {
    now: () => now,
    attempt: <T>(where: string, call: () => T): T | undefined => {
      attempts.push(where);
      try {
        return call();
      } catch {
        return undefined;
      }
    },
    later: () => {},
  };
  const person = (serial: number): Being => {
    const one = {
      serial,
      name: `P${serial}`,
      gone: false,
      engine,
      tell: (words: string) => void told.set(serial, [...(told.get(serial) ?? []), words]),
      pickThen: (then: (picked: Picked | undefined) => void, prompt?: string) =>
        void cursors.set(serial, { ...(prompt !== undefined ? { prompt } : {}), then }),
    } as unknown as Being;
    beings.set(serial, one);
    return one;
  };
  let failMaking = false;
  const instance = {
    room: { map: 1, x: 100, y: 200, width: 10, height: 10 },
    spawn(kindName: string, at: Spot) {
      if (failMaking) return [];
      const one = {
        serial: serials++,
        kind: kindName,
        spot: at,
        removed: false,
      } as (typeof made)[0];
      made.push(one);
      return [
        {
          serial: one.serial,
          isPlayer: false,
          x: at.x,
          y: at.y,
          get gone() {
            return one.removed;
          },
          face: (way: number) => void (one.faced = way),
          remove: () => void (one.removed = true),
        },
      ];
    },
    create(kindName: string, at: Spot) {
      if (failMaking) return undefined;
      const one = { serial: serials++, kind: kindName, spot: at, removed: false };
      made.push(one);
      return {
        serial: one.serial,
        spot: at,
        get exists() {
          return !one.removed;
        },
        remove: () => void (one.removed = true),
      };
    },
    keep: (one: { serial: number }) => void kept.push(one.serial),
  };
  const runs = new Map<number, Run>();
  const onRun = new Map<number, { run: Run; holder: Holder }>();
  const g = {
    spec: { system: 'test' },
    tools: {
      engine,
      shard: { being: (serial: number) => beings.get(serial) },
      onUseBeing: (handler: (by: Being, target: Being) => boolean | void) =>
        void uses.push(handler),
    },
    runs,
    part: (part: GamePart<Run, Holder>) => void parts.push(part),
    holderOf: (who: Being | number) => onRun.get(typeof who === 'number' ? who : who.serial),
  } as unknown as Game<Run, Holder>;
  const run = (gold = 100): Run => {
    const one = {
      id: runs.size + 1,
      field: { number: runs.size + 1 },
      instance,
      holders: [],
      began: 0,
      ending: false,
      gold,
      walls: new Set<number>(),
    } as unknown as Run;
    runs.set(one.id, one);
    return one;
  };
  const join = (r: Run, serial: number): { who: Being; holder: Holder } => {
    const who = person(serial);
    const holder: Holder = { serial, name: `P${serial}`, owner: `a${serial}` };
    r.holders.push(holder);
    onRun.set(serial, { run: r, holder });
    return { who, holder };
  };
  const leave = (r: Run, holder: Holder): void => {
    holder.left = 'gave up';
    onRun.delete(holder.serial);
    for (const part of parts) part.left?.(r, holder);
  };
  const end = (r: Run): void => {
    r.ending = true;
    for (const h of r.holders) onRun.delete(h.serial);
    for (const part of parts) part.ended?.(r);
  };
  /** Someone answers their cursor: a spot of ground, or nothing (put away). */
  const pick = (serial: number, at?: { x: number; y: number }): void => {
    const cursor = cursors.get(serial);
    assert.ok(cursor, `a cursor out for ${serial}`);
    cursors.delete(serial);
    cursor.then(at ? { spot: { map: 1, z: 0, ...at } } : undefined);
  };
  /** A double-click on a creature, as the shard tells the systems. */
  const doubleClick = (by: Being, serial: number): boolean =>
    uses.some((use) => use(by, { serial } as Being) === true);
  return {
    g,
    run,
    join,
    leave,
    end,
    pick,
    doubleClick,
    told: (serial: number) => told.get(serial) ?? [],
    cursor: (serial: number) => cursors.get(serial),
    made,
    kept,
    parts,
    attempts,
    pass: (seconds: number) => void (now += seconds),
    failMaking: (fail: boolean) => void (failMaking = fail),
    person,
  };
}
type W = ReturnType<typeof world>;

/** A fake window: kept for the test to read and press, as `live` shows it. */
function windows<V, P>() {
  const all: Shown<V, P>[] = [];
  const draw = (view: V): Sheet<P> =>
    ({
      options: { kind: 7 },
      showThen(_who: Being, then: (answer: { pressed: P } | undefined) => void) {
        const one: Shown<V, P> = {
          view,
          open: true,
          press: (pressed) => {
            if (!one.open) return;
            one.open = false;
            then({ pressed });
          },
          close: () => {
            if (!one.open) return;
            one.open = false;
            then(undefined);
          },
        };
        // One of a kind at a time: the client puts the new one in place of the one before.
        for (const before of all) before.open = false;
        all.push(one);
        return () => void (one.open = false);
      },
    }) as unknown as Sheet<P>;
  const last = (): Shown<V, P> | undefined => all.filter((one) => one.open).at(-1);
  return { all, draw, last };
}

/** Building as the sample siege takes it up: its words, its purse, its walls. */
function siegeLike(
  w: W,
  more: Partial<BuildSpec<Run, Holder, Kind, Aim, { readyAt: number }>> = {},
) {
  const log: string[] = [];
  const spec: BuildSpec<Run, Holder, Kind, Aim, { readyAt: number }> = {
    kinds: KINDS,
    made: (k) => (k.hired ? { creature: `siege ${k.key}`, face: 0 } : { thing: `siege ${k.key}` }),
    ranks: (k) => k.costs.length,
    cost: (_run, k, rank) => k.costs[rank - 1]!,
    purse: {
      have: (run) => run.gold,
      spend: (run, _h, amount, why) => {
        run.gold -= amount;
        log.push(`spend ${amount} ${why}`);
      },
      refund: (run, _h, amount, why) => {
        run.gold += amount;
        log.push(`refund ${amount} ${why}`);
      },
    },
    open: (_run, k) => k.key !== 'locked',
    // Two columns of the room may not be built on.
    where: () => ({ tiles: (x) => x !== 100 && x !== 109 }),
    claim: (run, _h, k, tile) => {
      if (!k.blocks) return undefined;
      if (tile === 55)
        return 'That would shut the horde off from the keep: leave it a way, however long.';
      run.walls.add(tile);
      log.push(`claim ${tile}`);
      return undefined;
    },
    freed: (run, k, tile) => {
      if (!k.blocks) return;
      run.walls.delete(tile);
      log.push(`freed ${tile}`);
    },
    data: () => ({ readyAt: 0.5 }),
    aims: { all: ['first', 'strongest', 'weakest'], first: 'first' },
    sellBack: () => 75,
    built: (_run, b, holder) => {
      holder.built = (holder.built ?? 0) + 1;
      log.push(`built ${b.kind.key} ${b.tile}`);
    },
    raised: (_run, b) => void log.push(`raised ${b.kind.key} ${b.rank}`),
    sold: (_run, b, _h, back, why) => void log.push(`${why} ${b.kind.key} ${back}`),
    words: {
      shut: (k) => `The ${k.name.toLowerCase()} is not open to this siege.`,
      short: (cost, have) => `That costs ${cost} gold: the party has ${have}.`,
      where: (k, cost) => `Where is the ${k.name.toLowerCase()} to go? (${cost} gold)`,
      most: () => '',
      sold: (back) => `Sold for ${back} gold.`,
      notYours: 'That is not of your keep.',
    },
    ...more,
  };
  return { b: building(w.g, spec), log };
}

/** A map spot of the room from its own tile x, y. */
const at = (x: number, y: number) => ({ map: 1, x: 100 + x, y: 200 + y, z: 0 });

describe('building', () => {
  test('built on a tile: paid for, made, counted, told; a creature faces the way said', () => {
    const w = world();
    const { b, log } = siegeLike(w);
    const r = w.run(100);
    const { holder } = w.join(r, 1);
    assert.equal(b.build(r, holder, kind('tower'), at(3, 4)), undefined);
    assert.equal(r.gold, 70);
    const tower = b.at(r, 43)!;
    assert.equal(tower.kind.key, 'tower');
    assert.deepEqual(tower.spot, at(3, 4));
    assert.equal(tower.rank, 1);
    assert.equal(tower.spent, 30);
    assert.equal(tower.kills, 0);
    assert.equal(tower.aim, 'first');
    assert.equal(tower.by, 1);
    assert.deepEqual(tower.data, { readyAt: 0.5 });
    assert.ok(tower.thing && !tower.creature);
    assert.deepEqual(w.made[0], {
      serial: tower.serial,
      kind: 'siege tower',
      spot: at(3, 4),
      removed: false,
    });
    assert.ok(b.owns(tower.serial));
    assert.equal(b.bySerial(tower.serial)!.built, tower);

    assert.equal(b.build(r, holder, kind('archer'), at(5, 5)), undefined);
    const archer = b.at(r, 55)!;
    assert.ok(archer.creature && !archer.thing);
    assert.equal(w.made[1]!.faced, 0);
    assert.equal(r.gold, 30);
    assert.deepEqual(log, [
      'spend 30 build',
      'built tower 43',
      'spend 40 build',
      'built archer 55',
    ]);
    assert.deepEqual(b.counts(r), { tower: 1, archer: 1 });
    assert.equal(b.total(r), 2);
    assert.equal(b.count(holder), 2);
    assert.equal(holder.built, 2);
    assert.deepEqual(
      b.of(r).map((one) => one.kind.key),
      ['tower', 'archer'],
    );
  });

  test('refusals, each in the siege’s order and words', () => {
    const w = world();
    const { b, log } = siegeLike(w);
    const r = w.run(35);
    const { holder } = w.join(r, 1);
    // Off the room, and on another map.
    assert.equal(b.build(r, holder, kind('tower'), at(10, 0)), 'That is not on the field.');
    assert.equal(
      b.build(r, holder, kind('tower'), { ...at(1, 1), map: 2 }),
      'That is not on the field.',
    );
    // A spot the game allows no building on: before anything else is asked (even shut, too dear).
    assert.equal(b.build(r, holder, kind('locked'), at(0, 1)), 'Nothing can be built there.');
    assert.equal(b.build(r, holder, kind('tower'), at(1, 1)), undefined);
    // Taken: before whether the kind is open, or the purse.
    assert.equal(b.build(r, holder, kind('locked'), at(1, 1)), 'Something is built there already.');
    // Shut: before the purse.
    assert.equal(
      b.build(r, holder, kind('locked'), at(2, 2)),
      'The bombard is not open to this siege.',
    );
    // The purse: before the game's last word (its claim is not asked).
    assert.equal(
      b.build(r, holder, kind('archer'), at(2, 2)),
      'That costs 40 gold: the party has 5.',
    );
    // The game's last word.
    assert.equal(
      b.build(r, holder, kind('wall'), at(5, 5)),
      'That would shut the horde off from the keep: leave it a way, however long.',
    );
    assert.deepEqual(log, ['spend 30 build', 'built tower 11']);
    assert.equal(r.gold, 5);
    // The making fails after the tile was claimed: let go, nothing paid.
    w.failMaking(true);
    assert.equal(b.build(r, holder, kind('wall'), at(4, 4)), 'It could not be built there.');
    assert.deepEqual(log.slice(2), ['claim 44', 'freed 44']);
    assert.deepEqual([...r.walls], []);
    assert.equal(r.gold, 5);
    assert.equal(b.at(r, 44), undefined);
    w.failMaking(false);
    assert.equal(b.build(r, holder, kind('wall'), at(4, 4)), undefined);
    assert.deepEqual([...r.walls], [44]);
    assert.equal(r.gold, 0);
  });

  test('the default words, the room’s tiles, anywhere and free without a purse', () => {
    const w = world();
    const b = building(w.g, {
      kinds: KINDS,
      made: (k) => ({ thing: k.key }),
      open: (_r, k) => k.key !== 'locked',
    });
    const r = w.run();
    const { holder } = w.join(r, 1);
    assert.equal(b.tile(r, { x: 109, y: 209 }), 99);
    assert.equal(b.tile(r, { x: 99, y: 200 }), undefined);
    assert.deepEqual(b.spot(r, 12), { map: 1, x: 102, y: 201, z: 0 });
    assert.equal(
      b.build(r, holder, kind('locked'), at(0, 0)),
      'The bombard is not open to you here.',
    );
    assert.equal(b.build(r, holder, kind('archer'), at(0, 0)), undefined);
    assert.equal(b.build(r, holder, kind('archer'), at(0, 0)), 'Something is built there already.');
    const one = b.at(r, 0)!;
    assert.equal(one.spent, 0);
    assert.equal(one.aim, '');
    assert.equal(one.data, undefined);
    // One rank only: at its height; sold for all it cost (nothing).
    assert.equal(b.raise(r, one, holder), 'The archer is at its highest rank.');
    assert.equal(b.sell(r, one, holder), 0);
    assert.equal(b.at(r, 0), undefined);
  });

  test('a grid of the game’s own', () => {
    const w = world();
    const b = building(w.g, {
      kinds: KINDS,
      made: (k) => ({ thing: k.key }),
      grid: {
        tile: (_r, p) => (p.x >= 0 && p.x < 4 && p.y >= 0 && p.y < 4 ? p.x * 4 + p.y : undefined),
        spot: (_r, t) => ({ map: 1, x: Math.floor(t / 4), y: t % 4, z: 5 }),
      },
    });
    const r = w.run();
    const { holder } = w.join(r, 1);
    assert.equal(b.build(r, holder, kind('tower'), { x: 1, y: 2 }), undefined);
    assert.deepEqual(b.at(r, 6)!.spot, { map: 1, x: 1, y: 2, z: 5 });
    assert.equal(b.build(r, holder, kind('tower'), { x: 4, y: 2 }), 'That is not on the field.');
  });

  test('raised a rank at a time: what each rank costs, the purse short, the height said or not', () => {
    const w = world();
    const { b, log } = siegeLike(w);
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    b.build(r, holder, kind('tower'), at(3, 3));
    const tower = b.at(r, 33)!;
    log.length = 0;
    assert.equal(b.raise(r, tower, holder), undefined);
    assert.equal(tower.rank, 2);
    assert.equal(tower.spent, 80);
    assert.equal(r.gold, 120);
    r.gold = 40;
    assert.equal(b.raise(r, tower, holder), 'That costs 80 gold: the party has 40.');
    assert.equal(tower.rank, 2);
    r.gold = 80;
    assert.equal(b.raise(r, tower, holder), undefined);
    assert.equal(tower.spent, 160);
    // The siege says nothing at the height.
    assert.equal(b.raise(r, tower, holder), '');
    assert.deepEqual(log, ['spend 50 raise', 'raised tower 2', 'spend 80 raise', 'raised tower 3']);
  });

  test('sold for a share of all it cost, never more than all; its tile let go, its thing taken away', () => {
    const w = world();
    let share = 75;
    const { b, log } = siegeLike(w, { sellBack: () => share });
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    b.build(r, holder, kind('tower'), at(3, 3));
    b.build(r, holder, kind('wall'), at(4, 4));
    const tower = b.at(r, 33)!;
    b.raise(r, tower, holder); // 80 spent
    assert.equal(b.sellsFor(r, tower), 60);
    share = 33;
    assert.equal(b.sellsFor(r, tower), 26); // 26.4, rounded down
    share = 150;
    assert.equal(b.sellsFor(r, tower), 80);
    share = 75;
    log.length = 0;
    const gold = r.gold;
    assert.equal(b.sell(r, tower, holder), 60);
    assert.equal(r.gold, gold + 60);
    assert.equal(b.at(r, 33), undefined);
    assert.ok(!b.owns(tower.serial));
    assert.ok(w.made.find((m) => m.serial === tower.serial)!.removed);
    const wall = b.at(r, 44)!;
    assert.equal(b.sell(r, wall, holder), 3);
    assert.deepEqual(log, [
      'refund 60 sell',
      'sell tower 60',
      'freed 44',
      'refund 3 sell',
      'sell wall 3',
    ]);
    assert.deepEqual([...r.walls], []);
    // Gone already: nothing.
    assert.equal(b.sell(r, tower, holder), 0);
    assert.deepEqual(b.counts(r), {});
    assert.equal(b.total(r), 2, 'built all told, sold too');
    // Built again where it stood.
    assert.equal(b.build(r, holder, kind('tower'), at(3, 3)), undefined);
  });

  test('undone for all it cost within so many seconds; too late after', () => {
    const w = world();
    const { b, log } = siegeLike(w, { undo: 5 });
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    b.build(r, holder, kind('tower'), at(3, 3));
    b.build(r, holder, kind('archer'), at(6, 6));
    const tower = b.at(r, 33)!;
    const archer = b.at(r, 66)!;
    w.pass(2);
    assert.equal(b.undoable(tower), 3);
    b.raise(r, tower, holder);
    log.length = 0;
    assert.equal(b.undo(r, tower, holder), undefined);
    assert.equal(r.gold, 200 - 40);
    assert.deepEqual(w.told(1), ['Undone: 80 back.']);
    assert.deepEqual(log, ['refund 80 undo', 'undo tower 80']);
    w.pass(3);
    assert.equal(b.undoable(archer), 0);
    assert.equal(b.undo(r, archer, holder), 'It has stood too long to be undone.');
    assert.ok(b.at(r, 66));
    // None without the setting.
    const w2 = world();
    const { b: b2 } = siegeLike(w2);
    const r2 = w2.run();
    const h2 = w2.join(r2, 1).holder;
    b2.build(r2, h2, kind('tower'), at(1, 1));
    assert.equal(b2.undoable(b2.at(r2, 11)!), 0);
    assert.equal(b2.undo(r2, b2.at(r2, 11)!, h2), 'It has stood too long to be undone.');
  });

  test('aimed: the game’s aims only; the first aim by kind; credited with what it slays', () => {
    const w = world();
    const { b } = siegeLike(w, {
      aims: {
        all: ['first', 'strongest', 'weakest'],
        first: (k) => (k.hired ? 'strongest' : 'first'),
      },
    });
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    b.build(r, holder, kind('archer'), at(2, 2));
    b.build(r, holder, kind('tower'), at(3, 3));
    const archer = b.at(r, 22)!;
    assert.equal(archer.aim, 'strongest');
    assert.equal(b.at(r, 33)!.aim, 'first');
    assert.equal(b.aim(archer, 'weakest'), true);
    assert.equal(archer.aim, 'weakest');
    assert.equal(b.aim(archer, 'nearest' as Aim), false);
    assert.equal(archer.aim, 'weakest');
    b.credit(archer);
    b.credit(archer, 3);
    b.credit(archer, -2);
    assert.equal(archer.kills, 4);
  });

  test('struck: hits by rank, raised adds what the rank adds, mended to its most, broken at nothing; what is faced', () => {
    const w = world();
    const struck: string[] = [];
    const { b } = siegeLike(w, {
      hits: (_run, k, rank) => (k.key === 'tower' ? [20, 50, 90][rank - 1]! : 0),
      struck: (_run, one, harm, by) =>
        void struck.push(`${one.kind.key} ${harm} ${by?.name ?? '-'}`),
      broken: (_run, one, by) => void struck.push(`broken ${one.kind.key} ${by?.name ?? '-'}`),
    });
    const r = w.run(300);
    const { holder, who: being } = w.join(r, 1);
    assert.equal(b.build(r, holder, kind('tower'), at(3, 4)), undefined);
    assert.equal(b.build(r, holder, kind('wall'), at(3, 5)), undefined);
    const tower = b.at(r, 43)!;
    const wall = b.at(r, 53)!;
    assert.equal(tower.hits, 20);
    assert.equal(tower.hitsMax, 20);
    // One that takes no striking has no hits, and is not struck.
    assert.equal(wall.hits, undefined);
    assert.equal(b.strike(r, wall, 10), 0);
    assert.equal(b.strike(r, tower, 0), 0);
    assert.equal(b.strike(r, tower, 7.4, being), 7);
    assert.equal(tower.hits, 13);
    // Raised: what the new rank adds, on top of what it has left.
    assert.equal(b.raise(r, tower, holder), undefined);
    assert.equal(tower.hitsMax, 50);
    assert.equal(tower.hits, 43);
    assert.equal(b.mend(r, tower, 100), 7);
    assert.equal(tower.hits, 50);
    assert.equal(b.mend(r, wall, 5), 0);
    // What stands before someone, the way they face (south) or a way said (east: nothing).
    assert.equal(b.facing(r, { x: 103, y: 203, facing: 4 }), tower);
    assert.equal(b.facing(r, { x: 103, y: 203 }, 2), undefined);
    assert.equal(b.facing(r, { x: 103, y: 205, facing: 0 }), tower);
    // Struck to nothing: broken, taken away, its tile free; striking it again does nothing.
    assert.equal(b.strike(r, tower, 80, being), 50);
    assert.deepEqual(struck, ['tower 7 P1', 'broken tower P1']);
    assert.equal(b.at(r, 43), undefined);
    assert.ok(w.made[0]!.removed);
    assert.equal(b.strike(r, tower, 5), 0);
    assert.equal(b.mend(r, tower, 5), 0);
    // The part's view adds up the hits of what stands.
    assert.equal(b.build(r, holder, kind('tower'), at(6, 6)), undefined);
    assert.equal(b.build(r, holder, kind('tower'), at(7, 7)), undefined);
    b.strike(r, b.at(r, 66)!, 5);
    const view = w.parts.at(-1)!.view!(r) as { hits?: number; hitsMax?: number };
    assert.equal(view.hits, 35);
    assert.equal(view.hitsMax, 40);
  });

  test('taken away with nothing back; a game hook that fails undoes nothing', () => {
    const w = world();
    const { b } = siegeLike(w, {
      built: () => {
        throw new Error('the game’s own fault');
      },
    });
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    assert.equal(b.build(r, holder, kind('wall'), at(2, 2)), undefined);
    assert.ok(w.attempts.some((a) => a === 'test building, field 1, built'));
    const wall = b.at(r, 22)!;
    assert.equal(r.gold, 195);
    assert.equal(b.remove(r, wall), true);
    assert.equal(b.remove(r, wall), false);
    assert.equal(r.gold, 195);
    assert.deepEqual([...r.walls], []);
    assert.ok(w.made[0]!.removed);
  });

  test('the cursor: again while the purse holds out, the menu as it is put away or runs short', () => {
    const w = world();
    const menu = windows<unknown, BuildMenuPress<Kind>>();
    const { b } = siegeLike(w, { menu: { draw: menu.draw } });
    const r = w.run(12);
    const { holder } = w.join(r, 1);
    b.place(r, holder, kind('locked'));
    assert.deepEqual(w.told(1), ['The bombard is not open to this siege.']);
    assert.equal(w.cursor(1), undefined);
    b.place(r, holder, kind('wall'));
    assert.equal(w.cursor(1)!.prompt, 'Where is the palisade to go? (5 gold)');
    w.pick(1, at(1, 1));
    assert.equal(r.gold, 7);
    // Again: still enough.
    assert.ok(w.cursor(1));
    w.pick(1, at(1, 1));
    assert.deepEqual(w.told(1).slice(1), ['Something is built there already.']);
    assert.ok(w.cursor(1), 'refused, and out again while the purse holds');
    w.pick(1, at(2, 2));
    assert.equal(r.gold, 2);
    assert.equal(w.cursor(1), undefined, 'too little left: the menu instead');
    assert.equal(menu.all.length, 1);
    assert.ok(menu.last());
    // Put away: the menu.
    r.gold = 50;
    b.place(r, holder, kind('wall'));
    w.pick(1);
    assert.equal(menu.all.length, 2);
    // Nothing once the run has ended or they have left.
    b.place(r, holder, kind('wall'));
    w.end(r);
    w.pick(1, at(5, 5));
    assert.equal(menu.all.length, 2);
  });

  test('the menu: drawn from the purse and the kinds; Build gives a cursor; drawn again, closed as they leave', () => {
    const w = world();
    const menu = windows<
      { have: number; kinds: readonly { key: string; cost: number; open: boolean }[] },
      BuildMenuPress<Kind>
    >();
    const { b } = siegeLike(w, { menu: { draw: menu.draw } });
    const r = w.run(60);
    const { holder } = w.join(r, 1);
    b.menu(r, holder);
    const first = menu.last()!;
    assert.equal(first.view.have, 60);
    assert.deepEqual(
      first.view.kinds.map((k) => [k.key, k.cost, k.open]),
      [
        ['wall', 5, true],
        ['tower', 30, true],
        ['archer', 40, true],
        ['locked', 70, false],
      ],
    );
    first.press({ build: 'tower' });
    assert.equal(w.cursor(1)!.prompt, 'Where is the tower to go? (30 gold)');
    assert.equal(menu.last(), undefined, 'the menu closed while the cursor is out');
    w.pick(1, at(3, 3));
    w.pick(1); // put away
    const again = menu.last()!;
    assert.equal(again.view.have, 30);
    r.gold = 10;
    b.redraw(r);
    assert.equal(menu.last()!.view.have, 10);
    // Done: closed; drawn again, nothing.
    menu.last()!.press('close');
    assert.equal(menu.last(), undefined);
    b.redraw(r);
    assert.equal(menu.last(), undefined);
    // Open, and they leave: closed.
    b.menu(r, holder);
    assert.ok(menu.last());
    w.leave(r, holder);
    assert.equal(menu.last(), undefined);
    // An unknown key: nothing.
    const other = w.join(r, 2).holder;
    b.menu(r, other);
    menu.last()!.press({ build: 'nothing' as Kind['key'] });
    assert.equal(w.cursor(2), undefined);
    // Open as the run ends: closed.
    b.menu(r, other);
    w.end(r);
    assert.equal(menu.last(), undefined);
  });

  test('its own window: double-clicked; aimed, raised, sold, undone; not for another run', () => {
    const w = world();
    const own = windows<
      {
        built: Built<Kind, Aim, { readyAt: number }>;
        have: number;
        sellsFor: number;
        next: number | undefined;
        undo: number;
      },
      StructurePress<Aim>
    >();
    const { b, log } = siegeLike(w, { window: { draw: own.draw }, undo: 10 });
    const r = w.run(200);
    const { who, holder } = w.join(r, 1);
    b.build(r, holder, kind('archer'), at(2, 2));
    const archer = b.at(r, 22)!;
    // A creature built, double-clicked: the block answers for it.
    assert.equal(w.doubleClick(who, archer.serial), true);
    assert.equal(w.doubleClick(who, 4242), false);
    let shown = own.last()!;
    assert.deepEqual(
      {
        have: shown.view.have,
        sellsFor: shown.view.sellsFor,
        next: shown.view.next,
        undo: shown.view.undo,
      },
      { have: 160, sellsFor: 30, next: 60, undo: 10 },
    );
    assert.equal(shown.view.built, archer);
    shown.press({ aim: 'weakest' });
    assert.equal(archer.aim, 'weakest');
    shown = own.last()!;
    shown.press('raise');
    assert.equal(archer.rank, 2);
    shown = own.last()!;
    assert.deepEqual([shown.view.have, shown.view.sellsFor, shown.view.next], [100, 75, undefined]);
    // At its height: nothing said, the window stays.
    shown.press('raise');
    assert.deepEqual(w.told(1), []);
    shown = own.last()!;
    r.gold = 0;
    log.length = 0;
    shown.press('sell');
    assert.deepEqual(w.told(1), ['Sold for 75 gold.']);
    assert.equal(r.gold, 75);
    assert.equal(own.last(), undefined);
    assert.deepEqual(log, ['refund 75 sell', 'sell archer 75']);

    // Too dear to raise: said, the window stays.
    b.build(r, holder, kind('tower'), at(3, 3));
    const tower = b.at(r, 33)!;
    b.use(tower.thing!, who);
    own.last()!.press('raise');
    assert.deepEqual(w.told(1).slice(1), ['That costs 50 gold: the party has 45.']);
    // Undone.
    own.last()!.press('undo');
    assert.deepEqual(w.told(1).slice(2), ['Undone: 30 back.']);
    assert.equal(r.gold, 75);
    assert.equal(own.last(), undefined);
    // Too late to undo: said, the window stays.
    b.build(r, holder, kind('tower'), at(3, 3));
    b.use(b.at(r, 33)!.serial, who);
    w.pass(11);
    own.last()!.press('undo');
    assert.equal(w.told(1).at(-1), 'It has stood too long to be undone.');
    assert.ok(own.last());
    // Taken away while the window is up: pressing does nothing.
    const stale = own.last()!;
    b.remove(r, b.at(r, 33)!);
    stale.press('sell');
    assert.equal(r.gold, 45);

    // Another run's, or one on no run: not theirs.
    b.build(r, holder, kind('tower'), at(4, 4));
    const r2 = w.run();
    const stranger = w.join(r2, 2).who;
    b.use(b.at(r, 44)!.serial, stranger);
    assert.deepEqual(w.told(2), ['That is not of your keep.']);
    b.use(b.at(r, 44)!.serial, w.person(3));
    assert.deepEqual(w.told(3), ['That is not of your keep.']);
  });

  test('mended from its window: so many hits for so much, a rest between; whole, resting, short or not mended, said; the game told', () => {
    const w = world();
    const own = windows<StructureView<Kind, Aim, { readyAt: number }>, StructurePress<Aim>>();
    const mended: string[] = [];
    const { b, log } = siegeLike(w, {
      window: { draw: own.draw },
      hits: (_run, k) => (k.key === 'tower' ? 50 : 0),
      repair: (_run, one) =>
        one.kind.key === 'tower' ? { hits: 20, cost: 4, rest: 2 } : undefined,
      mended: (_run, one, h, hits) => void mended.push(`${one.kind.key} ${hits} P${h.serial}`),
    });
    const r = w.run(100);
    const { who, holder } = w.join(r, 1);
    b.build(r, holder, kind('tower'), at(3, 3));
    const tower = b.at(r, 33)!;
    // Whole: nothing offered, and nothing done.
    b.use(tower.serial, who);
    assert.equal(own.last()!.view.mend, undefined);
    assert.equal(own.last()!.view.yours, true, 'anyone’s own, without `shared`');
    own.last()!.press('mend');
    assert.deepEqual(w.told(1), ['It needs no mending.']);
    // Battered: a mending offered, ready; pressed, paid for and done, the game told.
    b.strike(r, tower, 30);
    b.use(tower.serial, who);
    assert.deepEqual(own.last()!.view.mend, { hits: 20, cost: 4, ready: true });
    log.length = 0;
    own.last()!.press('mend');
    assert.equal(tower.hits, 40);
    assert.equal(r.gold, 66);
    assert.deepEqual(log, ['spend 4 mend']);
    assert.deepEqual(mended, ['tower 20 P1']);
    assert.equal(tower.spent, 30, 'mending is not counted in what it brings back');
    // Resting: shown so, and said; no more than it lacks after.
    assert.deepEqual(own.last()!.view.mend, { hits: 10, cost: 4, ready: false });
    own.last()!.press('mend');
    assert.equal(w.told(1).at(-1), 'It was mended a moment ago: 2 more seconds.');
    w.pass(2);
    assert.equal(b.mendFor(r, tower, holder), undefined);
    assert.equal(tower.hits, 50);
    assert.deepEqual(mended, ['tower 20 P1', 'tower 10 P1']);
    // Short of the money.
    b.strike(r, tower, 30);
    w.pass(2);
    r.gold = 3;
    assert.equal(b.mendFor(r, tower, holder), 'That costs 4 gold: the party has 3.');
    assert.equal(tower.hits, 20);
    // A kind that takes no striking, or that the game does not mend.
    r.gold = 100;
    b.build(r, holder, kind('wall'), at(6, 6));
    assert.equal(b.mendFor(r, b.at(r, 66)!, holder), 'It needs no mending.');
  });

  test('a rest each mender’s own (`each`): two of the run mend the same one in turn, each resting after', () => {
    const w = world();
    const { b } = siegeLike(w, {
      shared: (_run, k) => k.key === 'tower',
      hits: (_run, k) => (k.key === 'tower' ? 100 : 0),
      repair: () => ({ hits: 20, cost: 4, rest: 2, each: true }),
    });
    const r = w.run(100);
    const one = w.join(r, 1);
    const two = w.join(r, 2);
    b.build(r, one.holder, kind('tower'), at(3, 3));
    const tower = b.at(r, 33)!;
    b.strike(r, tower, 80);
    assert.equal(b.mendFor(r, tower, one.holder), undefined);
    assert.equal(b.mendFor(r, tower, two.holder), undefined, 'not resting for the other');
    assert.equal(tower.hits, 60);
    assert.equal(b.mendFor(r, tower, one.holder), 'It was mended a moment ago: 2 more seconds.');
    w.pass(2);
    assert.equal(b.mendFor(r, tower, one.holder), undefined);
    assert.equal(tower.hits, 80);
  });

  test('shared: others of the run open a shared kind’s window, raise and mend it; selling and undoing stay with its builder', () => {
    const w = world();
    const own = windows<StructureView<Kind, Aim, { readyAt: number }>, StructurePress<Aim>>();
    const { b, log } = siegeLike(w, {
      window: { draw: own.draw },
      undo: 10,
      shared: (_run, k) => k.key === 'tower',
      hits: (_run, k) => (k.key === 'tower' ? 50 : 0),
      repair: () => ({ hits: 20, cost: 4 }),
      words: { notBuilder: 'That is theirs to sell.' },
    });
    const r = w.run(300);
    const one = w.join(r, 1);
    const two = w.join(r, 2);
    b.build(r, one.holder, kind('tower'), at(3, 3));
    b.build(r, one.holder, kind('archer'), at(4, 4));
    const tower = b.at(r, 33)!;
    const archer = b.at(r, 44)!;
    assert.deepEqual([b.yours(tower, one.holder), b.yours(tower, two.holder)], [true, false]);
    // Another of the run: the tower's window, not theirs; no selling or undoing it.
    b.use(tower.serial, two.who);
    assert.equal(own.last()!.view.yours, false);
    log.length = 0;
    own.last()!.press('undo');
    own.last()!.press('sell');
    assert.deepEqual(w.told(2), ['That is theirs to sell.', 'That is theirs to sell.']);
    assert.ok(b.at(r, 33));
    assert.deepEqual(log, []);
    // But raised and mended by them.
    own.last()!.press('raise');
    assert.equal(tower.rank, 2);
    b.strike(r, tower, 10);
    assert.equal(b.mendFor(r, tower, two.holder), undefined);
    assert.equal(tower.hits, 50);
    // A kind not shared: its window is its builder's alone.
    const windowsBefore = own.all.length;
    b.use(archer.serial, two.who);
    assert.equal(own.all.length, windowsBefore);
    assert.equal(w.told(2).at(-1), 'That is theirs to sell.');
    // Its builder: theirs, undone for all it cost.
    b.use(tower.serial, one.who);
    assert.equal(own.last()!.view.yours, true);
    own.last()!.press('undo');
    assert.equal(b.at(r, 33), undefined);
    assert.deepEqual(w.told(1), ['Undone: 80 back.']);
  });

  test('no window: double-clicks are not answered', () => {
    const w = world();
    const { b } = siegeLike(w);
    const r = w.run();
    const { who, holder } = w.join(r, 1);
    b.build(r, holder, kind('archer'), at(2, 2));
    assert.equal(w.doubleClick(who, b.at(r, 22)!.serial), false);
  });

  test('adopted: free, its spent worked out from its ranks; not on a taken tile or off the field', () => {
    const w = world();
    const { b, log } = siegeLike(w, { undo: 10 });
    const r = w.run(0);
    const { holder } = w.join(r, 1);
    const made = r.instance.create('siege tower', at(5, 5))!;
    const one = b.adopt(r, kind('tower'), made, { rank: 2, kills: 7, by: holder, aim: 'weakest' });
    assert.ok(typeof one !== 'string');
    assert.equal(one.tile, 55);
    assert.equal(one.rank, 2);
    assert.equal(one.spent, 80);
    assert.equal(one.kills, 7);
    assert.equal(one.aim, 'weakest');
    assert.deepEqual(one.data, { readyAt: 0.5 });
    assert.equal(b.undoable(one), 0, 'never undone for money not spent');
    assert.ok(w.kept.includes(made.serial));
    assert.equal(r.gold, 0);
    assert.deepEqual(log, []);
    assert.equal(b.count(holder), 1);
    const creature = r.instance.spawn('siege archer', at(5, 5))[0]!;
    assert.equal(b.adopt(r, kind('archer'), creature), 'Something is built there already.');
    const far = r.instance.spawn('siege archer', at(20, 5))[0]!;
    assert.equal(b.adopt(r, kind('archer'), far), 'That is not on the field.');
    const near = r.instance.spawn('siege archer', at(6, 5))[0]!;
    const archer = b.adopt(r, kind('archer'), near, { rank: 9, spent: 12, aim: 'nowhere' as Aim });
    assert.ok(typeof archer !== 'string');
    assert.equal(archer.rank, 2);
    assert.equal(archer.spent, 12);
    assert.equal(archer.aim, 'first');
    assert.ok(archer.creature);
    assert.ok(b.owns(near.serial));
  });

  test('the run’s end: everything let go; nothing more built; the part’s line and view', () => {
    const w = world();
    const { b } = siegeLike(w);
    const r = w.run(200);
    const { holder } = w.join(r, 1);
    const part = w.parts.find((p) => p.name === 'building')!;
    assert.equal(part.line!(r), null);
    b.build(r, holder, kind('wall'), at(1, 1));
    b.build(r, holder, kind('wall'), at(2, 2));
    b.build(r, holder, kind('archer'), at(3, 3));
    b.sell(r, b.at(r, 22)!, holder);
    assert.equal(part.line!(r), '2 built: 1 palisade, 1 archer');
    assert.deepEqual(part.view!(r), { standing: 2, built: 3, kinds: { wall: 1, archer: 1 } });
    const serial = b.at(r, 33)!.serial;
    w.end(r);
    assert.ok(!b.owns(serial));
    assert.equal(b.bySerial(serial), undefined);
    assert.deepEqual(b.of(r), []);
    assert.equal(part.view!(r), null);
    assert.equal(b.build(r, holder, kind('wall'), at(5, 5)), 'That is not on the field.');
    assert.deepEqual(b.of(r), []);
    // The things themselves are the instance's to take away as the field ends.
    assert.equal(w.made.filter((m) => !m.removed).length, 2);
    // A holder's count outlasts the run, for the reckoning.
    assert.equal(b.count(holder), 3);
  });

  test('the siege’s own windows fit: a menu and a structure window of its presses', () => {
    type SiegePress = { build: Kind['key'] } | 'close';
    type DefencePress = 'raise' | 'sell' | 'close' | { aim: Aim };
    const menuWindow = () =>
      window<SiegePress>(
        { title: 'Build', width: 300 },
        button<SiegePress>({ build: 'tower' }, { label: 'Build' }),
      );
    const defenceWindow = () =>
      window<DefencePress>(
        { title: 'A defence', width: 300 },
        text('Rank 1'),
        button<DefencePress>({ aim: 'first' }, { label: 'First' }),
      );
    const w = world();
    const b = building(w.g, {
      kinds: KINDS,
      made: (k) => ({ thing: k.key }),
      aims: { all: ['first', 'strongest', 'weakest'] as const, first: 'first' as Aim },
      menu: { draw: () => menuWindow() },
      window: { draw: () => defenceWindow() },
    });
    assert.equal(typeof b.menu, 'function');
  });
});
