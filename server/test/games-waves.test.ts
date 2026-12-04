import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature, Spot } from '../src/scripting/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { waves, type WavesSpec } from '../scripts/game/games/_waves.ts';

interface Run extends GameRun<GameHolder> {
  spawned: { kind: string; at: Spot }[];
}

/** A game of plain fakes: its clock moved by hand, its ticks called by hand. */
function setup(options: { party?: number; fails?: number } = {}) {
  let now = 0;
  let nextSerial = 1;
  const ticks: (() => void)[] = [];
  const parts: GamePart<Run, GameHolder>[] = [];
  let fails = options.fails ?? 0;
  const creatures: (Creature & { hits: number })[] = [];
  const run: Run = {
    id: 1,
    field: { number: 1 },
    holders: Array.from({ length: options.party ?? 1 }, (_, i) => ({
      serial: 100 + i,
      name: `one ${i}`,
      owner: `account ${i}`,
    })),
    began: 0,
    ending: false,
    spawned: [],
    instance: {
      room: { map: 0, x: 100, y: 200, width: 10, height: 8 },
      spawn: (kind: string, at: Spot) => {
        if (fails > 0) {
          fails--;
          return [];
        }
        run.spawned.push({ kind, at });
        const creature = {
          serial: nextSerial++,
          gone: false,
          hitsMax: 10,
          hits: 10,
          setHitsMax(n: number) {
            this.hitsMax = n;
          },
          setHits(n: number) {
            this.hits = n;
          },
        };
        creatures.push(creature as unknown as Creature & { hits: number });
        return [creature];
      },
    } as unknown as Run['instance'],
  };
  const runs = new Map([[1, run]]);
  const g = {
    spec: { system: 'test', fields: { edge: 1 } },
    tools: {
      engine: {
        now: () => now,
        standableZ: () => 5,
        attempt: <T>(_where: string, call: () => T): T => call(),
      },
      every: (_seconds: number, does: () => void) => void ticks.push(does),
    },
    runs,
    present: (r: Run) => r.holders.filter((h) => !h.left),
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
  } as unknown as Game<Run, GameHolder, string>;
  return {
    g,
    run,
    parts,
    ticks,
    creatures,
    /** The clock on to a time, ticking every quarter second on the way. */
    to(at: number) {
      while (now < at) {
        now = Math.min(at, now + 0.25);
        for (const tick of ticks) tick();
      }
    },
  };
}

const ONE_WAVE: WavesSpec<Run>['waves'] = (wave) =>
  wave === 1
    ? [
        { kind: 'rat', count: 3, gap: 1 },
        { kind: 'orc', count: 2, gap: 0.5, boss: true },
      ]
    : [];

describe('the games library: waves', () => {
  test('a wave comes group after group, each a little apart, and is held when none is left', () => {
    const t = setup();
    const said: string[] = [];
    const w = waves(t.g, {
      waves: ONE_WAVE,
      from: [{ x: 1, y: 1 }],
      started: (_run, wave, groups) => said.push(`wave ${wave}: ${groups.length} groups`),
      cleared: (_run, wave) => said.push(`held ${wave}`),
    });
    assert.equal(w.between(t.run), true);
    assert.equal(w.start(t.run), true);
    assert.deepEqual(said, ['wave 1: 2 groups']);
    assert.equal(w.wave(t.run), 1);
    assert.equal(w.coming(t.run), 5);
    // Rats at 1, 2 and 3 seconds; the orcs at 1 + 3 + 2 = 6 and 6.5.
    t.to(1);
    assert.equal(t.run.spawned.length, 1);
    t.to(3);
    assert.equal(t.run.spawned.length, 3);
    t.to(5.75);
    assert.equal(t.run.spawned.length, 3);
    t.to(6.5);
    assert.deepEqual(
      t.run.spawned.map((s) => s.kind),
      ['rat', 'rat', 'rat', 'orc', 'orc'],
    );
    assert.equal(w.coming(t.run), 0);
    assert.equal(w.onField(t.run), 5);
    assert.equal(w.between(t.run), false);
    assert.equal(t.parts[0]!.line!(t.run), 'Wave 1: 0 to come, 5 on the field');
    for (const c of t.creatures) (c as { gone: boolean }).gone = true;
    t.to(7);
    assert.deepEqual(said, ['wave 1: 2 groups', 'held 1']);
    assert.equal(w.between(t.run), true);
    assert.equal(t.parts[0]!.line!(t.run), 'Between waves (wave 1 held)');
    // There is no second wave.
    assert.equal(w.start(t.run), false);
    assert.equal(w.wave(t.run), 1);
  });

  test('the field holds no more than the most at once; the game may count the living itself', () => {
    const t = setup();
    let living = 0;
    const w = waves(t.g, {
      waves: () => [{ kind: 'rat', count: 6, gap: 0.25 }],
      from: [{ x: 1, y: 1 }],
      most: 2,
      alive: () => living,
      spawned: () => void living++,
    });
    w.start(t.run);
    t.to(4);
    assert.equal(t.run.spawned.length, 2);
    assert.equal(w.coming(t.run), 4);
    living = 0;
    t.to(4.25);
    assert.equal(t.run.spawned.length, 4, 'those waiting come at once as room is made');
  });

  test('rest between waves: the next begins by itself, or sooner when called', () => {
    const t = setup();
    const w = waves(t.g, {
      waves: (wave) => (wave <= 3 ? [{ kind: 'rat', count: 1 }] : []),
      from: [{ x: 1, y: 1 }],
      rest: 10,
    });
    w.wait(t.run, 5);
    assert.equal(w.restLeft(t.run), 5);
    assert.equal(t.parts[0]!.line!(t.run), 'Before the first wave, the next in 5s');
    t.to(4.75);
    assert.equal(w.wave(t.run), 0);
    t.to(5);
    assert.equal(w.wave(t.run), 1);
    assert.equal(w.restLeft(t.run), null);
    t.to(6);
    (t.creatures[0] as { gone: boolean }).gone = true;
    t.to(6.25);
    assert.equal(w.between(t.run), true);
    assert.equal(w.restLeft(t.run), 10);
    // Called on early.
    assert.equal(w.start(t.run), true);
    assert.equal(w.wave(t.run), 2);
    // Staff set the wave between waves only.
    assert.equal(w.set(t.run, 7), false);
    w.stop(t.run);
    assert.equal(w.coming(t.run), 0);
    assert.equal(w.set(t.run, 2), true);
    assert.equal(w.start(t.run), true);
    assert.equal(w.wave(t.run), 3);
  });

  test('toughness, and the party: more hits for each past the first, and more of each group if said', () => {
    const t = setup({ party: 3 });
    const w = waves(t.g, {
      waves: () => [{ kind: 'rat', count: 2, gap: 0 }],
      from: [{ x: 1, y: 1 }],
      toughness: (_run, wave) => wave,
      party: { count: 0.5 },
    });
    w.start(t.run, 2);
    assert.equal(w.coming(t.run), 4, 'two, and half again for each of two more');
    t.to(1);
    // 10 hits, times the wave's 2, times 1 + 0.5 * 2.
    assert.deepEqual(
      t.creatures.map((c) => [c.hitsMax, c.hits]),
      [
        [40, 40],
        [40, 40],
        [40, 40],
        [40, 40],
      ],
    );
  });

  test("the game's own spawn is told what comes, from where", () => {
    const t = setup();
    const asked: unknown[] = [];
    const w = waves(t.g, {
      waves: () => [
        { kind: 'rat', count: 3, gap: 0 },
        { kind: 'dragon', count: 1, boss: true, from: [{ x: 9, y: 9 }] },
      ],
      from: (_run, index) => ({ x: index % 2, y: 0 }),
      spawn: (run, kind, at, how) => {
        asked.push([kind, at.x, how.boss, how.index, how.wave]);
        return run.instance.spawn(kind, at)[0];
      },
    });
    w.start(t.run);
    t.to(5);
    assert.deepEqual(asked, [
      ['rat', 0, false, 0, 1],
      ['rat', 1, false, 1, 1],
      ['rat', 0, false, 2, 1],
      ['dragon', 9, true, 3, 1],
    ]);
  });

  test('round the edge: a spot on the rim within the tiles never stood on', () => {
    const t = setup();
    const w = waves(t.g, { waves: () => [{ kind: 'rat', count: 20, gap: 0 }] });
    w.start(t.run);
    t.to(1);
    assert.equal(t.run.spawned.length, 20);
    for (const { at } of t.run.spawned) {
      // The room is 100..109 by 200..207; its edge of 1 leaves 101..108 by 201..206.
      assert.ok(at.x >= 101 && at.x <= 108 && at.y >= 201 && at.y <= 206, `${at.x},${at.y}`);
      assert.ok(at.x === 101 || at.x === 108 || at.y === 201 || at.y === 206, `${at.x},${at.y}`);
      assert.equal(at.z, 5);
    }
  });

  test('one that cannot come is tried again a few times, then let go', () => {
    const t = setup({ fails: 2 });
    const w = waves(t.g, { waves: () => [{ kind: 'rat', count: 1 }], from: [{ x: 1, y: 1 }] });
    w.start(t.run);
    t.to(1);
    assert.equal(t.run.spawned.length, 0);
    t.to(2);
    assert.equal(t.run.spawned.length, 1);

    const never = setup({ fails: 99 });
    const held: number[] = [];
    const w2 = waves(never.g, {
      waves: () => [{ kind: 'rat', count: 1 }],
      from: [{ x: 1, y: 1 }],
      cleared: (_run, wave) => void held.push(wave),
    });
    w2.start(never.run);
    never.to(5);
    assert.equal(never.run.spawned.length, 0);
    assert.deepEqual(held, [1], 'let go, the wave is held');
  });

  test('words, the view, forgetting, and a game that ticks the waves itself', () => {
    const t = setup();
    const w = waves(t.g, {
      waves: ONE_WAVE,
      from: [{ x: 1, y: 1 }],
      pace: false,
      name: (kind, count) => `${count} ${kind}s`,
    });
    assert.equal(t.ticks.length, 0);
    assert.equal(w.words(w.groups(t.run, 1)), '3 rats, 2 orcs');
    w.start(t.run);
    t.to(3);
    assert.equal(t.run.spawned.length, 0, 'nothing comes until the game ticks');
    w.tick(t.run);
    assert.equal(t.run.spawned.length, 3);
    w.forget(t.run, t.creatures[0]!.serial);
    assert.deepEqual(t.parts[0]!.view!(t.run), {
      wave: 1,
      between: false,
      coming: 2,
      onField: 2,
      nextIn: null,
    });
    t.parts[0]!.ended!(t.run);
    assert.equal(w.wave(t.run), 0);
    assert.equal(t.parts[0]!.line!(t.run), null);
  });
});
