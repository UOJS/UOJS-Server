import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import { checkPreview, previewSets, themes, window } from '../scripts/game/_ui/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { phaseBar, phases, type Phase } from '../scripts/game/games/_phases.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The games library's phases (scripts/game/games/_phases.ts): a run as stages, one after another;
 * a stage held out won as its time runs out, any other lost if its time runs out first; the run
 * ended by the library with the game's outcome; the line and bar a run's window shows; and the
 * clock standing still while the game holds its field. With a made-up game and a clock.
 */

let was: ClientMetrics;
before(() => void (was = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(was));

type Run = GameRun<GameHolder> & { slain: boolean; still: boolean };
type Outcome = 'won' | 'lost' | 'lost the hold' | 'ended';

function world() {
  let now = 0;
  const tickers: { seconds: number; run: () => void; next: number }[] = [];
  const parts: GamePart<Run, GameHolder>[] = [];
  const runs = new Map<number, Run>();
  const ended: [number, Outcome][] = [];
  const told: string[] = [];
  const engine = {
    now: () => now,
    attempt: <T>(_where: string, call: () => T): T => call(),
  };
  const g = {
    spec: { system: 'test', run: ['rush', 'rushes'] },
    tools: {
      engine,
      every(seconds: number, run: () => void) {
        tickers.push({ seconds, run, next: now + seconds });
      },
      after: () => () => undefined,
    },
    runs,
    tell: (_run: Run, words: string) => void told.push(words),
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
    end(run: Run, outcome: Outcome) {
      if (run.ending) return;
      run.ending = true;
      runs.delete(run.id);
      ended.push([run.id, outcome]);
      for (const part of parts) part.ended?.(run);
    },
  } as unknown as Game<Run, GameHolder, Outcome>;
  /** The clock moved on, a little at a time, each ticker run as its time comes. */
  const pass = (seconds: number): void => {
    const until = now + seconds;
    while (true) {
      const due = tickers.filter((t) => t.next <= until).sort((a, b) => a.next - b.next)[0];
      if (!due) break;
      now = due.next;
      due.next += due.seconds;
      due.run();
    }
    now = until;
  };
  const run = (): Run => {
    const made = {
      id: runs.size + 1,
      field: { number: 1 },
      instance: {},
      holders: [],
      began: now,
      ending: false,
      slain: false,
      still: false,
    } as unknown as Run;
    runs.set(made.id, made);
    return made;
  };
  return { g, parts, pass, run, ended, told };
}

describe('phases', () => {
  test('held out: the line and bar run down, and the run is won as time runs out', () => {
    const w = world();
    const p = phases(w.g, {
      phases: () => [
        { kind: 'hold', name: 'Find the gems', seconds: 120, says: 'The rush is on.' },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run();
    p.start(run);
    assert.deepEqual(w.told, ['The rush is on.']);
    w.pass(37);
    assert.deepEqual(p.hud(run), { line: 'Find the gems: 1:23', bar: { value: 83, max: 120 } });
    assert.equal(w.parts[0]!.line!(run), 'Find the gems: 1:23 left', 'no "phase 1 of 1"');
    assert.deepEqual(w.parts[0]!.view!(run), {
      index: 0,
      of: 1,
      name: 'Find the gems',
      kind: 'hold',
      progress: null,
      secondsLeft: 83,
    });
    w.pass(82);
    assert.deepEqual(w.ended, []);
    w.pass(1);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
    assert.equal(p.of(run), undefined, 'let go as it ends');
    assert.equal(p.hud(run), undefined);
  });

  test('stage after stage: hooks told, a collect counted, a slay done when the game says', () => {
    const w = world();
    const seen: string[] = [];
    const list: Phase<Run>[] = [
      {
        kind: 'collect',
        name: 'Collect the relics',
        need: (r) => (r.id === 1 ? 20 : 5),
        seconds: 60,
      },
      { kind: 'slay', name: 'Slay the lich', done: (r) => r.slain },
      {
        kind: 'custom',
        name: 'Escape',
        done: () => false,
        progress: () => [1, 4],
      },
    ];
    const p = phases(w.g, {
      phases: () => list,
      won: 'won',
      lost: 'lost',
      entered: (_r, phase, i) => void seen.push(`in ${i} ${phase.name}`),
      done: (_r, phase, i) => void seen.push(`done ${i} ${phase.name}`),
    });
    const run = w.run();
    p.start(run);
    p.count(run, 12);
    w.pass(19);
    assert.deepEqual(p.hud(run), {
      line: 'Collect the relics: 12 of 20, 0:41',
      bar: { value: 12, max: 20 },
    });
    assert.equal(w.parts[0]!.line!(run), 'Phase 1 of 3: Collect the relics: 12 of 20, 0:41 left');
    p.count(run, 8);
    assert.equal(p.of(run)!.index, 1, 'on as soon as it is counted');
    assert.deepEqual(p.hud(run), { line: 'Slay the lich', bar: null });
    p.count(run, 3);
    assert.equal(p.of(run)!.index, 1, 'counting does nothing in a stage that does not collect');
    w.pass(600);
    assert.equal(p.of(run)!.index, 1, 'no time to it: it waits');
    run.slain = true;
    w.pass(0.25);
    assert.equal(p.of(run)!.index, 2);
    assert.deepEqual(p.hud(run), { line: 'Escape: 1 of 4', bar: { value: 1, max: 4 } });
    p.next(run);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
    assert.deepEqual(seen, [
      'in 0 Collect the relics',
      'done 0 Collect the relics',
      'in 1 Slay the lich',
      'done 1 Slay the lich',
      'in 2 Escape',
      'done 2 Escape',
    ]);
  });

  test("time running out on a stage not held out loses the run, with the game's outcome for it", () => {
    const w = world();
    const p = phases(w.g, {
      phases: () => [
        { kind: 'hold', name: 'Hold out', seconds: 10 },
        { kind: 'collect', name: 'Collect', need: 5, seconds: 30 },
      ],
      won: 'won',
      lost: (_run, phase, index) => (index === 1 && phase.kind === 'collect' ? 'lost' : 'ended'),
    });
    const run = w.run();
    p.start(run);
    w.pass(10);
    assert.equal(p.of(run)!.index, 1);
    p.count(run, 4);
    p.addTime(run, 5);
    w.pass(34);
    assert.deepEqual(w.ended, []);
    w.pass(1);
    assert.deepEqual(w.ended, [[run.id, 'lost']]);
  });

  test('the clock stands still while the game holds its field', () => {
    const w = world();
    const p = phases(w.g, {
      phases: () => [{ kind: 'hold', name: 'Hold out', seconds: 60 }],
      won: 'won',
      lost: 'lost',
      held: (run) => run.still,
    });
    const run = w.run();
    p.start(run);
    w.pass(20);
    run.still = true;
    w.pass(100);
    assert.equal(Math.round(p.of(run)!.secondsLeft!), 40);
    run.still = false;
    w.pass(39);
    assert.deepEqual(w.ended, []);
    w.pass(1);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
  });

  test('a run ended another way, or stopped, has its stages let go', () => {
    const w = world();
    const p = phases(w.g, {
      phases: () => [{ kind: 'hold', name: 'Hold out', seconds: 10 }],
      won: 'won',
      lost: 'lost',
    });
    const a = w.run();
    const b = w.run();
    p.start(a);
    p.start(b);
    w.g.end(a, 'ended');
    p.stop(b);
    w.pass(20);
    assert.deepEqual(w.ended, [[a.id, 'ended']]);
    assert.equal(p.of(b), undefined);
    // No stages: nothing begins.
    const none = phases(w.g, { phases: () => [], won: 'won', lost: 'lost' });
    const c = w.run();
    none.start(c);
    assert.equal(none.of(c), undefined);
  });
});

describe('the phase bar', () => {
  test('a line and a bar; the line alone where there is nothing to fill one; nothing for no stage', () => {
    assert.equal(phaseBar(undefined), false);
    const laid = window<never>(
      { width: 240 },
      phaseBar({ line: 'Hold out: 1:23', bar: { value: 83, max: 120 } }),
    );
    assert.ok(laid.boxes.some((b) => b.kind === 'progress'));
    const plain = window<never>({ width: 240 }, phaseBar({ line: 'Slay the lich', bar: null }));
    assert.ok(!plain.boxes.some((b) => b.kind === 'progress'));
  });

  test('its previews are laid out without a fault, in every theme', () => {
    const set = previewSets().find((one) => one.window === 'games phase');
    assert.ok(set, 'previews declared');
    const faults = set.previews.flatMap((one) =>
      [undefined, ...themes().map((t) => t.name)].flatMap((theme) => {
        const check = checkPreview(set.window, one.name, theme !== undefined ? { theme } : {});
        return check.findings
          .filter((f) => f.severity === 'error')
          .map((f) => `${one.name} (${theme ?? 'its own'}): ${f.message}`);
      }),
    );
    assert.deepEqual(faults, []);
  });
});

// ---- the stages that look at the field: protect, capture, escort, carry ---------------------------

const WAYS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** Someone, or a creature, standing on the made-up field. */
interface Fake {
  serial: number;
  name: string;
  x: number;
  y: number;
  z: number;
  map: number;
  dead: boolean;
  gone: boolean;
  hits: number;
  hitsMax: number;
  hue: number;
  /** The steps it took, as [direction, running]. */
  steps: [number, boolean][];
  /** The way round it finds, where it is asked. */
  path: number[] | undefined;
  /** Directions it may not step in. */
  blocked: Set<number>;
  setHue(hue?: number): void;
  step(direction: number, running?: boolean): boolean;
  pathTo(): number[] | undefined;
}
interface FakeThing {
  serial: number;
  kind: string | number;
  hue: number | undefined;
  exists: boolean;
  fixed: boolean;
  spot: { x: number; y: number; z?: number } | undefined;
  map: number | undefined;
  remove(): void;
  setFixed(on: boolean): void;
}

/** The made-up game, with a shard of beings and fields that make things. */
function field() {
  const w = world();
  const beings = new Map<number, Fake>();
  const made: FakeThing[] = [];
  let serials = 0x4000_0000;
  const g = w.g as unknown as {
    tools: { shard: unknown };
    present: (run: Run) => GameHolder[];
  };
  g.tools.shard = { being: (serial: number) => beings.get(serial) };
  g.present = (run) => run.holders.filter((h) => !h.left);
  const being = (serial: number, name: string, x: number, y: number): Fake => {
    const one: Fake = {
      serial,
      name,
      x,
      y,
      z: 0,
      map: 0,
      dead: false,
      gone: false,
      hits: 50,
      hitsMax: 60,
      hue: 0,
      steps: [],
      path: undefined,
      blocked: new Set(),
      setHue(hue) {
        this.hue = hue ?? 0;
      },
      step(direction, running = false) {
        if (this.blocked.has(direction)) return false;
        const [dx, dy] = WAYS[direction & 7]!;
        this.x += dx;
        this.y += dy;
        this.steps.push([direction & 7, running]);
        return true;
      },
      pathTo() {
        return this.path;
      },
    };
    beings.set(serial, one);
    return one;
  };
  /** A run with these on it. */
  const run = (...on: Fake[]): Run => {
    const made_ = w.run();
    (made_ as unknown as { instance: unknown }).instance = {
      room: { map: 0 },
      create(
        kind: string | number,
        at: { x: number; y: number; z?: number; map?: number },
        options: { hue?: number } = {},
      ) {
        const thing: FakeThing = {
          serial: ++serials,
          kind,
          hue: options.hue,
          exists: true,
          fixed: false,
          spot: { x: at.x, y: at.y, ...(at.z !== undefined ? { z: at.z } : {}) },
          map: at.map,
          remove() {
            this.exists = false;
            this.spot = undefined;
          },
          setFixed(fixed) {
            this.fixed = fixed;
          },
        };
        made.push(thing);
        return thing;
      },
    };
    made_.holders.push(
      ...on.map((one) => ({ serial: one.serial, name: one.name, owner: one.name })),
    );
    return made_;
  };
  const lying = (): FakeThing[] => made.filter((t) => t.exists);
  return { ...w, being, run, made, lying };
}

describe('protecting', () => {
  test('lives taken by hit: shown in the line, bar and view; won as its time runs out', () => {
    const w = field();
    const p = phases(w.g, {
      phases: () => [
        { kind: 'protect', name: 'Hold the gate', lives: (r) => (r.id === 1 ? 5 : 2), seconds: 90 },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run();
    p.start(run);
    assert.equal(p.hit(run), 4);
    assert.equal(p.hit(run, 2), 2);
    w.pass(18);
    assert.deepEqual(p.hud(run), {
      line: 'Hold the gate: 2 of 5 lives, 1:12',
      bar: { value: 2, max: 5 },
    });
    assert.equal(w.parts[0]!.line!(run), 'Hold the gate: 2 of 5 lives, 1:12 left');
    assert.deepEqual(w.parts[0]!.view!(run), {
      index: 0,
      of: 1,
      name: 'Hold the gate',
      kind: 'protect',
      progress: [2, 5],
      secondsLeft: 72,
      objective: { kind: 'protect', lives: 2, livesMax: 5, target: null },
    });
    w.pass(72);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
  });

  test('lives spent lose the run at once; hit does nothing outside a stage with lives', () => {
    const w = field();
    const p = phases(w.g, {
      phases: () => [
        { kind: 'hold', name: 'Build', seconds: 10 },
        { kind: 'protect', name: 'Hold the gate', lives: 2 },
      ],
      won: 'won',
      lost: (_run, phase) => (phase.kind === 'protect' ? 'lost the hold' : 'lost'),
    });
    const run = w.run();
    p.start(run);
    assert.equal(p.hit(run), undefined, 'not while building');
    w.pass(10);
    assert.equal(p.of(run)!.phase.kind, 'protect');
    assert.equal(p.hud(run)!.line, 'Hold the gate: 2 of 2 lives');
    w.pass(600);
    assert.deepEqual(w.ended, [], 'no time to it: it waits for the game');
    assert.equal(p.hit(run), 1);
    assert.equal(p.hud(run)!.line, 'Hold the gate: 1 of 2 lives');
    assert.equal(p.hit(run, 3), 0);
    assert.deepEqual(w.ended, [[run.id, 'lost the hold']], 'at once, not at the next pace');
    assert.equal(p.hit(run), undefined, 'let go');
  });

  test('a creature kept alive: its health shown; lost when it dies or is gone', () => {
    const w = field();
    const healer = w.being(900, 'the healer', 10, 10);
    let target: Fake | undefined = healer;
    const p = phases(w.g, {
      phases: () => [
        { kind: 'protect', name: 'Guard', seconds: 60, target: () => target as never },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run();
    p.start(run);
    w.pass(30);
    assert.deepEqual(p.hud(run), {
      line: 'Guard: The healer 50 of 60, 0:30',
      bar: { value: 50, max: 60 },
    });
    assert.deepEqual(p.of(run)!.objective, {
      kind: 'protect',
      lives: null,
      livesMax: null,
      target: { serial: 900, name: 'the healer', hits: 50, hitsMax: 60, x: 10, y: 10 },
    });
    healer.dead = true;
    w.pass(0.25);
    assert.deepEqual(w.ended, [[run.id, 'lost']]);
    // Gone (nothing given) loses as well.
    const other = w.run();
    target = undefined;
    p.start(other);
    w.pass(0.25);
    assert.deepEqual(w.ended.at(-1), [other.id, 'lost']);
  });
});

describe('failed', () => {
  test('any stage is lost the moment the game says it is failed, its own outcome given', () => {
    const w = field();
    let fallen = false;
    const seen: string[] = [];
    const p = phases(w.g, {
      phases: () => [
        { kind: 'hold', name: 'Hold out', seconds: 60, failed: () => fallen },
        { kind: 'hold', name: 'Again', seconds: 60 },
      ],
      won: 'won',
      lost: (_run, phase, index) => {
        seen.push(`${index} ${phase.name}`);
        return 'lost';
      },
    });
    const run = w.run();
    p.start(run);
    w.pass(30);
    assert.deepEqual(w.ended, []);
    fallen = true;
    w.pass(0.25);
    assert.deepEqual(w.ended, [[run.id, 'lost']]);
    assert.deepEqual(seen, ['0 Hold out']);
  });
});

describe('taking a place', () => {
  const altar = { box: [100, 100, 3, 3] as const };

  test('held while someone stands in it, and not otherwise; the fallen do not count; won at its seconds', () => {
    const w = field();
    const a = w.being(1, 'Ardan', 90, 90);
    const b = w.being(2, 'Bren', 90, 91);
    const down = new Set<number>();
    const p = phases(w.g, {
      phases: () => [{ kind: 'capture', name: 'Take the altar', area: altar, seconds: 20 }],
      won: 'won',
      lost: 'lost',
      down: (_run, holder) => down.has(holder.serial),
    });
    const run = w.run(a, b);
    p.start(run);
    w.pass(10);
    assert.deepEqual(p.of(run)!.progress, [0, 20], 'nobody in it');
    a.x = 101;
    a.y = 101;
    w.pass(8);
    assert.deepEqual(p.hud(run), {
      line: 'Take the altar: 0:08 of 0:20',
      bar: { value: 8, max: 20 },
    });
    assert.equal(w.parts[0]!.line!(run), 'Take the altar: 0:08 of 0:20');
    assert.deepEqual(w.parts[0]!.view!(run), {
      index: 0,
      of: 1,
      name: 'Take the altar',
      kind: 'capture',
      progress: [8, 20],
      secondsLeft: null,
      objective: {
        kind: 'capture',
        area: 'a box of 3 by 3 at 100, 100',
        seconds: 20,
        held: { '': 8 },
        holding: '',
        contested: false,
      },
    });
    down.add(1);
    w.pass(30);
    assert.deepEqual(p.of(run)!.progress, [8, 20], 'one fallen holds nothing');
    down.delete(1);
    w.pass(11.75);
    assert.deepEqual(w.ended, []);
    w.pass(0.25);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
  });

  test('with sides: one side alone builds its own time, two contest it and it stands still; the winner told', () => {
    const w = field();
    const vice = w.being(1, 'Ardan', 101, 101);
    const virtue = w.being(2, 'Bren', 90, 90);
    const sides: Record<number, string> = { 1: 'Vice', 2: 'Virtue' };
    const winners: (string | undefined)[] = [];
    const p = phases(w.g, {
      phases: () => [
        {
          kind: 'capture',
          name: 'Take the altar',
          area: altar,
          seconds: 30,
          sideOf: (_run, holder) => sides[holder.serial],
        },
      ],
      won: 'won',
      lost: 'lost',
      done: (_run, _phase, _index, winner) => void winners.push(winner),
    });
    const run = w.run(vice, virtue);
    p.start(run);
    w.pass(12);
    assert.equal(p.hud(run)!.line, 'Take the altar: Vice 0:12 of 0:30');
    virtue.x = 100;
    virtue.y = 100;
    w.pass(10);
    assert.equal(p.hud(run)!.line, 'Take the altar: contested');
    assert.deepEqual(p.of(run)!.objective, {
      kind: 'capture',
      area: 'a box of 3 by 3 at 100, 100',
      seconds: 30,
      held: { Vice: 12 },
      holding: null,
      contested: true,
    });
    vice.x = 90;
    w.pass(5);
    assert.equal(p.hud(run)!.line, 'Take the altar: Vice 0:12 of 0:30', 'the longest held leads');
    assert.deepEqual((p.of(run)!.objective as { held: unknown }).held, { Vice: 12, Virtue: 5 });
    vice.x = 101;
    virtue.x = 90;
    w.pass(18);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
    assert.deepEqual(winners, ['Vice']);
  });

  test('contested with reset: every side begins again; with a time to take it in, lost as it runs out', () => {
    const w = field();
    const a = w.being(1, 'Ardan', 101, 101);
    const b = w.being(2, 'Bren', 90, 90);
    const p = phases(w.g, {
      phases: () => [
        {
          kind: 'capture',
          name: 'Take the altar',
          area: altar,
          seconds: 30,
          within: 40,
          contested: 'reset',
          sideOf: (_run, holder) => (holder.serial === 1 ? 'red' : 'blue'),
        },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run(a, b);
    p.start(run);
    w.pass(20);
    assert.deepEqual(p.of(run)!.progress, [20, 30]);
    b.x = 100;
    b.y = 100;
    w.pass(1);
    assert.deepEqual((p.of(run)!.objective as { held: unknown }).held, {});
    b.x = 90;
    w.pass(5);
    assert.equal(p.hud(run)!.line, 'Take the altar: red 0:05 of 0:30, 0:14');
    w.pass(14);
    assert.deepEqual(w.ended, [[run.id, 'lost']]);
  });
});

describe('escorting', () => {
  const home = { around: { x: 50, y: 50 }, radius: 2 };

  test('won when it stands in the area; its place and distance in the line and view', () => {
    const w = field();
    const healer = w.being(900, 'the healer', 40, 50);
    const p = phases(w.g, {
      phases: () => [
        {
          kind: 'escort',
          name: 'Bring the healer home',
          who: () => healer as never,
          to: home,
          seconds: 120,
        },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run();
    p.start(run);
    w.pass(5);
    assert.deepEqual(p.hud(run), {
      line: 'Bring the healer home: 8 tiles to go, 1:55',
      bar: { value: 115, max: 120 },
    });
    assert.deepEqual(w.parts[0]!.view!(run), {
      index: 0,
      of: 1,
      name: 'Bring the healer home',
      kind: 'escort',
      progress: null,
      secondsLeft: 115,
      objective: {
        kind: 'escort',
        to: 'within 2 of 50, 50',
        who: { serial: 900, name: 'the healer', hits: 50, hitsMax: 60, x: 40, y: 50, map: 0 },
        away: 8,
        following: null,
      },
    });
    healer.x = 48;
    w.pass(0.25);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
  });

  test('lost when it dies, when it is gone, or when its time runs out', () => {
    const w = field();
    const healer = w.being(900, 'the healer', 40, 50);
    let who: Fake | undefined = healer;
    const p = phases(w.g, {
      phases: () => [
        { kind: 'escort', name: 'Escort', who: () => who as never, to: home, seconds: 30 },
      ],
      won: 'won',
      lost: 'lost',
    });
    const a = w.run();
    p.start(a);
    healer.dead = true;
    w.pass(0.25);
    assert.deepEqual(w.ended, [[a.id, 'lost']]);
    healer.dead = false;
    healer.gone = true;
    const b = w.run();
    p.start(b);
    w.pass(0.25);
    assert.deepEqual(w.ended.at(-1), [b.id, 'lost']);
    healer.gone = false;
    who = undefined;
    const c = w.run();
    p.start(c);
    w.pass(0.25);
    assert.deepEqual(w.ended.at(-1), [c.id, 'lost']);
    who = healer;
    const d = w.run();
    p.start(d);
    w.pass(29.75);
    assert.equal(w.ended.length, 3);
    w.pass(0.25);
    assert.deepEqual(w.ended.at(-1), [d.id, 'lost']);
  });

  test('following: it walks after the nearest within 12 tiles by the way round, runs when far, stops beside them', () => {
    const w = field();
    const healer = w.being(900, 'the healer', 20, 20);
    const near = w.being(1, 'Ardan', 26, 20);
    const far = w.being(2, 'Bren', 20, 40);
    const p = phases(w.g, {
      phases: () => [
        { kind: 'escort', name: 'Escort', who: () => healer as never, to: home, follow: true },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run(far, near);
    p.start(run);
    healer.path = [3, 2, 2];
    w.pass(0.25);
    assert.deepEqual(
      healer.steps,
      [[3, true]],
      'the first step of the way round, running when far',
    );
    assert.deepEqual((p.of(run)!.objective as { following: unknown }).following, {
      serial: 1,
      name: 'Ardan',
    });
    healer.path = undefined;
    w.pass(0.25);
    assert.equal(healer.steps.length, 2, 'running: a step each pace');
    assert.deepEqual(healer.steps[1], [1, true], 'no way round: straight at them');
    assert.deepEqual([healer.x, healer.y], [22, 20]);
    // Near now: it walks, a step taking longer than a pace.
    healer.x = 24;
    healer.y = 20;
    const before = healer.steps.length;
    w.pass(0.25);
    w.pass(0.25);
    assert.equal(healer.steps.length, before + 1, 'walking: not every pace');
    assert.deepEqual(healer.steps.at(-1), [2, false]);
    // Beside them, it stands.
    w.pass(2);
    assert.equal(apartOf(healer, near), 1);
    const standing = healer.steps.length;
    w.pass(2);
    assert.equal(healer.steps.length, standing);
    // Blocked straight ahead: it turns aside.
    near.x = 30;
    healer.blocked.add(2);
    w.pass(0.25);
    assert.deepEqual(healer.steps.at(-1), [3, true]);
    healer.blocked.clear();
    // Nobody within 12 tiles: it waits.
    near.x = 60;
    near.y = 90;
    const waiting = healer.steps.length;
    w.pass(3);
    assert.equal(healer.steps.length, waiting);
    assert.equal((p.of(run)!.objective as { following: unknown }).following, null);
  });
});

function apartOf(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
}

describe('carrying', () => {
  const camp = { box: [200, 200, 5, 5] as const };
  const from = { x: 150, y: 150, z: 0 };

  test('a flag laid, taken up by walking onto it, the carrier marked; brought in, counted, a new one laid, done at need', () => {
    const w = field();
    const a = w.being(1, 'Ardan', 140, 140);
    const seen: string[] = [];
    const p = phases(w.g, {
      phases: () => [
        {
          kind: 'carry',
          name: 'Bring in the flags',
          from,
          to: camp,
          need: 2,
          hue: 0x21,
          taken: (_run, holder) => void seen.push(`taken ${holder.name}`),
          brought: (_run, holder, n) => void seen.push(`brought ${holder.name} ${n}`),
        },
      ],
      won: 'won',
      lost: 'lost',
    });
    const run = w.run(a);
    p.start(run);
    assert.equal(w.lying().length, 1);
    const flag = w.lying()[0]!;
    assert.deepEqual(
      [flag.kind, flag.hue, flag.fixed, flag.map, flag.spot],
      [0x160b, 0x21, true, 0, from],
    );
    assert.deepEqual(p.hud(run), { line: 'Bring in the flags: 0 of 2', bar: { value: 0, max: 2 } });
    a.x = 150;
    a.y = 150;
    w.pass(0.25);
    assert.equal(flag.exists, false, 'off the ground');
    assert.equal(a.hue, 1161, 'marked');
    assert.equal(w.told.at(-1), 'Ardan has the flag!');
    assert.equal(p.hud(run)!.line, 'Bring in the flags: 0 of 2, carried by Ardan');
    assert.equal(w.parts[0]!.line!(run), 'Bring in the flags: 0 of 2, carried by Ardan');
    assert.deepEqual(w.parts[0]!.view!(run), {
      index: 0,
      of: 1,
      name: 'Bring in the flags',
      kind: 'carry',
      progress: [0, 2],
      secondsLeft: null,
      objective: {
        kind: 'carry',
        to: 'a box of 5 by 5 at 200, 200',
        brought: 0,
        need: 2,
        carrier: { serial: 1, name: 'Ardan' },
        lying: null,
      },
    });
    a.x = 202;
    a.y = 202;
    w.pass(0.25);
    assert.equal(a.hue, 0, 'shown as they are again');
    assert.equal(w.told.at(-1), 'Ardan brings in the flag: 1 of 2.');
    assert.equal(w.lying().length, 1, 'a new one laid');
    assert.deepEqual(w.lying()[0]!.spot, from);
    assert.deepEqual((p.of(run)!.objective as { lying: unknown }).lying, { x: 150, y: 150 });
    a.x = 150;
    a.y = 150;
    w.pass(0.25);
    a.x = 200;
    a.y = 204;
    w.pass(0.25);
    assert.deepEqual(w.ended, [[run.id, 'won']]);
    assert.equal(w.lying().length, 0, 'no flag laid past the need');
    assert.deepEqual(seen, ['taken Ardan', 'brought Ardan 1', 'taken Ardan', 'brought Ardan 2']);
  });

  test('a carrier who falls, leaves or goes out of the world drops it where they were', () => {
    const w = field();
    const a = w.being(1, 'Ardan', 150, 150);
    const b = w.being(2, 'Bren', 0, 0);
    const down = new Set<number>();
    const dropped: string[] = [];
    const p = phases(w.g, {
      phases: () => [
        {
          kind: 'carry',
          name: 'Bring in the banner',
          from,
          to: camp,
          called: 'the banner',
          mark: 0x35,
          seconds: 300,
          dropped: (_run, holder) => void dropped.push(holder.name),
        },
      ],
      won: 'won',
      lost: 'lost',
      down: (_run, holder) => down.has(holder.serial),
    });
    const run = w.run(a, b);
    p.start(run);
    w.pass(0.25);
    assert.equal(a.hue, 0x35);
    // Falls on the way: dropped where they fell, and they are shown as they are.
    a.x = 170;
    a.y = 171;
    w.pass(0.25);
    down.add(1);
    w.pass(0.25);
    assert.equal(a.hue, 0);
    assert.equal(w.told.at(-1), 'Ardan drops the banner.');
    assert.deepEqual(
      w.lying().map((t) => t.spot),
      [{ x: 170, y: 171, z: 0 }],
    );
    // Taken up there by another, who leaves the run.
    b.x = 170;
    b.y = 171;
    w.pass(0.25);
    assert.equal(p.hud(run)!.line, 'Bring in the banner: 0 of 1, carried by Bren, 4:59');
    b.x = 180;
    w.pass(0.25);
    run.holders[1]!.left = 'gave up';
    w.pass(0.25);
    assert.deepEqual(
      w.lying().map((t) => t.spot),
      [{ x: 180, y: 171, z: 0 }],
    );
    // Taken up by the first, risen; who goes out of the world.
    down.delete(1);
    a.x = 180;
    w.pass(0.25);
    a.x = 185;
    w.pass(0.25);
    run.holders[0]!.offline = true;
    w.pass(0.25);
    assert.deepEqual(
      w.lying().map((t) => t.spot),
      [{ x: 185, y: 171, z: 0 }],
    );
    run.holders[0]!.offline = false;
    a.x = 185;
    w.pass(0.25);
    a.x = 190;
    a.gone = true;
    w.pass(0.25);
    assert.deepEqual(
      w.lying().map((t) => t.spot),
      [{ x: 185, y: 171, z: 0 }],
      'where last seen',
    );
    assert.deepEqual(dropped, ['Ardan', 'Bren', 'Ardan', 'Ardan']);
    assert.deepEqual(w.ended, []);
  });

  test('flags and the mark taken away as the run ends, as it is stopped, and as the stage moves on', () => {
    const w = field();
    const a = w.being(1, 'Ardan', 150, 150);
    const p = phases(w.g, {
      phases: () => [
        { kind: 'carry', name: 'Carry', from, to: camp },
        { kind: 'hold', name: 'Hold out', seconds: 10 },
      ],
      won: 'won',
      lost: 'lost',
    });
    const one = w.run(a);
    p.start(one);
    w.g.end(one, 'ended');
    assert.equal(w.lying().length, 0, 'lying: taken away as the run ends');
    const two = w.run(a);
    p.start(two);
    w.pass(0.25);
    assert.equal(a.hue, 1161);
    p.stop(two);
    assert.equal(a.hue, 0, 'carried: the mark taken off as it stops');
    const three = w.run();
    p.start(three);
    assert.equal(w.lying().length, 1);
    p.next(three);
    assert.equal(w.lying().length, 0, 'the stage done by the game');
    assert.equal(p.of(three)!.phase.name, 'Hold out');
    // One taken away by something else is laid again.
    const four = w.run();
    p.start(four);
    w.lying()[0]!.remove();
    w.pass(0.25);
    assert.equal(w.lying().length, 1);
  });
});

describe('the phase previews', () => {
  test('one for each kind of stage that shows something of its own', () => {
    const set = previewSets().find((one) => one.window === 'games phase')!;
    for (const name of ['protecting', 'taking a place, with sides', 'escorting', 'carrying'])
      assert.ok(
        set.previews.some((one) => one.name === name),
        name,
      );
  });
});
