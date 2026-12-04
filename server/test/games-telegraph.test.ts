import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, SystemTools } from '../src/scripting/index.ts';
import { lineBetween } from '../scripts/game/_fx/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import {
  breath,
  glow,
  lane,
  laneTiles,
  stomp,
  telegraphs,
  warnedStrike,
  WARNED_HARM,
  type Placed,
} from '../scripts/game/games/_telegraph.ts';

/** The game's clock, and the effects sent: all a warned strike needs of the world. */
function world() {
  let now = 0;
  const timers: { at: number; run: () => void }[] = [];
  const sent: unknown[][] = [];
  const advance = (seconds: number): void => {
    const until = now + seconds;
    for (;;) {
      const next = timers.filter((t) => t.at <= until + 1e-9).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = Math.max(now, next.at);
      timers.splice(timers.indexOf(next), 1);
      next.run();
    }
    now = until;
  };
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
    later: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
    standableZ: () => 0,
    lineOfSight: () => true,
    effect: (specs: unknown[]) => void sent.push(specs),
    soundAt: () => {},
  } as unknown as Engine;
  return { engine, advance, sent };
}

const AT = { map: 0, x: 10, y: 10, z: 0 };
const who = (serial: number, x: number, y: number): Placed => ({ serial, x, y, map: 0 });

describe('telegraphs', () => {
  test('a stomp strikes only those still on its disc as it lands, each once', () => {
    const { engine, advance, sent } = world();
    const centre = who(1, 10, 10);
    const edge = who(2, 12, 10);
    const stepsAway = who(3, 10, 12);
    const far = who(4, 13, 10);
    const hit: number[] = [];
    warnedStrike(engine, {
      at: AT,
      fx: stomp(2, 1),
      label: 'a stomp',
      targets: () => [centre, edge, stepsAway, far],
      hit: (one) => hit.push(one.serial),
    });
    // The warning is shown at once, and harms nobody.
    assert.ok(sent.length > 0);
    advance(0.9);
    assert.deepEqual(hit, []);
    stepsAway.x = 15;
    advance(2);
    assert.deepEqual(
      hit.sort((a, b) => a - b),
      [1, 2],
    );
  });

  test('a strike stopped before it lands strikes nobody', () => {
    const { engine, advance } = world();
    let slain = false;
    const hit: number[] = [];
    const playing = warnedStrike(engine, {
      at: AT,
      fx: stomp(2, 1),
      label: 'a stomp',
      targets: () => [who(1, 10, 10)],
      hit: (one) => hit.push(one.serial),
      stopped: () => slain,
    });
    slain = true;
    advance(3);
    assert.deepEqual(hit, []);
    assert.equal(playing.stopped, true);
  });

  test('a lane runs toward its aim, so long; aimed at its own spot, the way it faces', () => {
    assert.deepEqual(
      laneTiles(5, 0, 3),
      [1, 2, 3].map((dx) => ({ dx, dy: 0 })),
    );
    assert.deepEqual(laneTiles(0, 0, 2, 4), [
      { dx: 0, dy: 1 },
      { dx: 0, dy: 2 },
    ]);
    assert.deepEqual(lane(0, -3, 2)({ facing: 0, random: Math.random }), [
      [{ dx: 0, dy: -1 }],
      [{ dx: 0, dy: -2 }],
    ]);
  });

  test("a breath's lane runs two tiles past whoever it is aimed at, never more than twelve", () => {
    for (const [dx, dy] of [
      [3, 4],
      [1, 0],
      [-7, 2],
      [20, 20],
    ] as const) {
      // As the breath was always worked out: the far end scaled to the reach, the line to it.
      const far = Math.max(Math.abs(dx), Math.abs(dy), 1);
      const reach = Math.min(12, far + 2);
      const end = { dx: Math.round((dx * reach) / far), dy: Math.round((dy * reach) / far) };
      const was = lineBetween({ dx: 0, dy: 0 }, end)
        .slice(1)
        .map((t) => ({ dx: t.dx, dy: t.dy }));
      const made = breath(dx, dy, 1.5);
      assert.deepEqual(made.tiles, was);
      assert.deepEqual(made.end, was.at(-1));
    }
  });

  test('a breath strikes the one on its lane, and not the one beside it', () => {
    const { engine, advance } = world();
    const onLane = who(1, 13, 10);
    const beside = who(2, 13, 11);
    const hit: number[] = [];
    warnedStrike(engine, {
      at: AT,
      fx: breath(3, 0, 1.5).fx,
      label: 'a breath',
      targets: () => [onLane, beside],
      hit: (one) => hit.push(one.serial),
    });
    advance(1.4);
    assert.deepEqual(hit, []);
    advance(2);
    assert.deepEqual(hit, [1]);
    assert.equal(WARNED_HARM, 1.2);
  });

  test("a summoning's glow is shown, and lasts as long as it warns", () => {
    const { engine, sent } = world();
    glow(engine, AT, 2, 1.5);
    const shots = sent.flat() as { graphic: number; hue: number; duration: number }[];
    assert.ok(shots.length >= 13);
    assert.ok(shots.every((s) => s.graphic === 0x376a && s.hue === 0x0013 && s.duration === 30));
  });

  test("a game's strikes stop as its run ends, and are counted while they play", () => {
    const { engine, advance } = world();
    type Run = GameRun<GameHolder>;
    const run = { id: 1, field: { number: 1 }, ending: false, holders: [] } as unknown as Run;
    const parts: GamePart<Run>[] = [];
    const g = {
      spec: { system: 'test' },
      tools: { engine } as unknown as SystemTools,
      runs: new Map([[1, run]]),
      part: (part: GamePart<Run>) => void parts.push(part),
    } as unknown as Game<Run, GameHolder, string>;
    const t = telegraphs(g);
    const hit: number[] = [];
    const strike = {
      at: AT,
      fx: stomp(2, 1),
      label: 'a stomp',
      targets: () => [who(1, 10, 10)],
      hit: (one: Placed) => hit.push(one.serial),
    };
    t.strike(run, strike);
    assert.ok(t.glow(run, AT, 2, 1));
    assert.equal(t.playing(run), 1);
    assert.deepEqual(parts[0]!.view!(run), { playing: 1 });
    // One run lands; it ends before the next does.
    advance(3);
    assert.deepEqual(hit, [1]);
    assert.equal(t.playing(run), 0);
    t.strike(run, strike);
    run.ending = true;
    assert.equal(t.glow(run, AT, 2, 1), undefined);
    advance(3);
    assert.deepEqual(hit, [1]);
    // The run's end stops what still plays.
    run.ending = false;
    const last = t.strike(run, strike);
    parts[0]!.ended!(run);
    assert.equal(last.stopped, true);
    assert.equal(t.playing(run), 0);
  });
});
