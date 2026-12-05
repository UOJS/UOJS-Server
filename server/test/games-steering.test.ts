import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Spot } from '../src/scripting/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { foes as takeFoes, type Foes } from '../scripts/game/games/_foes.ts';
import { WAYS } from '../scripts/game/games/_layout.ts';
import {
  along,
  directionTowards,
  steering,
  type SteeringSpec,
} from '../scripts/game/games/_steering.ts';

type Run = GameRun<GameHolder>;

interface Thing {
  serial: number;
  map: number;
  x: number;
  y: number;
  z: number;
  facing: number;
  hits: number;
  hitsMax: number;
  gone: boolean;
  dead: boolean;
  data: Record<string, unknown>;
  steps: { dir: number; running: boolean }[];
  paths: number;
  path?: number[];
  setHits(n: number): void;
  setHitsMax(n: number): void;
  remove(): void;
  face(dir: number): void;
  step(dir: number, running?: boolean): boolean;
  pathTo(target: Being | { x: number; y: number }): number[] | undefined;
  moveTo(spot: Spot): boolean;
}

/**
 * A field of plain fakes: walls where nothing may step, the clock and ticks moved by hand. A way to
 * someone is the one the test sets (`path`), or none; a way to a tile is looked for round the walls.
 */
function setup(options: { party?: { x: number; y: number }[] } = {}) {
  let now = 0;
  let nextSerial = 1000;
  const ticks: { every: number; at: number; does: () => void }[] = [];
  const parts: GamePart<Run, GameHolder>[] = [];
  const walls = new Set<string>();
  /** Nothing may step anywhere. */
  let frozen = false;
  const woken: number[] = [];
  const things = new Map<number, Thing>();
  const make = (at: { x: number; y: number }, serial = nextSerial++): Thing => {
    const c: Thing = {
      serial,
      map: 0,
      x: at.x,
      y: at.y,
      z: 0,
      facing: 0,
      hits: 10,
      hitsMax: 10,
      gone: false,
      dead: false,
      data: {},
      steps: [],
      paths: 0,
      setHits(n) {
        this.hits = n;
      },
      setHitsMax(n) {
        this.hitsMax = n;
      },
      remove() {
        this.gone = true;
      },
      face(dir) {
        this.facing = dir;
      },
      step(dir, running = false) {
        const [dx, dy] = WAYS[dir]!;
        const to = `${this.x + dx},${this.y + dy}`;
        if (frozen || walls.has(to)) return false;
        // Nothing steps where something else stands.
        for (const other of things.values())
          if (!other.gone && other !== this && `${other.x},${other.y}` === to) return false;
        this.x += dx;
        this.y += dy;
        this.facing = dir;
        this.steps.push({ dir, running });
        return true;
      },
      pathTo(target) {
        this.paths++;
        if (this.path) return [...this.path];
        if ('serial' in target) return undefined;
        // A tile: the shortest way round the walls to stand beside it.
        const from = `${this.x},${this.y}`;
        const came = new Map<string, { from: string; dir: number }>([[from, { from, dir: -1 }]]);
        const queue = [{ x: this.x, y: this.y }];
        while (queue.length > 0) {
          const at = queue.shift()!;
          const here = `${at.x},${at.y}`;
          if (Math.max(Math.abs(at.x - target.x), Math.abs(at.y - target.y)) <= 1) {
            const dirs: number[] = [];
            for (let k = here; k !== from; k = came.get(k)!.from) dirs.unshift(came.get(k)!.dir);
            return dirs;
          }
          for (const [dir, [dx, dy]] of WAYS.entries()) {
            const next = { x: at.x + dx, y: at.y + dy };
            const k = `${next.x},${next.y}`;
            if (
              came.has(k) ||
              walls.has(k) ||
              next.x < 0 ||
              next.y < 0 ||
              next.x > 99 ||
              next.y > 99
            )
              continue;
            came.set(k, { from: here, dir });
            queue.push(next);
          }
        }
        return undefined;
      },
      moveTo(spot) {
        this.x = spot.x;
        this.y = spot.y;
        return true;
      },
    };
    things.set(serial, c);
    return c;
  };
  const run: Run = {
    id: 1,
    field: { number: 1 },
    holders: [],
    began: 0,
    ending: false,
    instance: {
      room: { map: 0, x: 0, y: 0, width: 100, height: 100 },
      spawn: (_kind: string, at: Spot) => [make(at)],
    } as unknown as Run['instance'],
  };
  for (const [i, at] of (options.party ?? [{ x: 50, y: 50 }]).entries()) {
    make(at, i + 1);
    run.holders.push({ serial: i + 1, name: `one ${i}`, owner: `account ${i}` });
  }
  const g = {
    spec: { system: 'test', fields: { edge: 1 } },
    tools: {
      engine: {
        now: () => now,
        standableZ: (at: Spot) => (walls.has(`${at.x},${at.y}`) ? undefined : 0),
        sparkle: () => {},
        attempt: <T>(_where: string, call: () => T): T => call(),
      },
      shard: { being: (serial: number) => things.get(serial) },
      every: (seconds: number, does: () => void) =>
        void ticks.push({ every: seconds, at: now + seconds, does }),
      use: (name: string) =>
        name === 'creatures' ? { wake: (c: Creature) => woken.push(c.serial) } : undefined,
    },
    runs: new Map([[1, run]]),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
  } as unknown as Game<Run, GameHolder, string>;
  const holder = (i = 0) => things.get(i + 1)!;
  return {
    g,
    run,
    parts,
    walls,
    woken,
    holder,
    freeze: () => void (frozen = true),
    make,
    now: () => now,
    /** The clock to a time, at once (the game's thinking is called by hand). */
    set(at: number) {
      now = at;
    },
    /** The clock on to a time, ticking the block's own timers on the way. */
    to(at: number) {
      for (;;) {
        const next = ticks.filter((t) => t.at <= at + 1e-9).sort((a, b) => a.at - b.at)[0];
        if (!next) break;
        now = Math.max(now, next.at);
        next.at += next.every;
        next.does();
      }
      now = at;
    },
    end() {
      run.ending = true;
      for (const part of parts) part.ended?.(run);
    },
  };
}

interface Data {
  name: string;
  stepMs: number;
}
const rat = (stepMs = 300): Data => ({ name: 'rat', stepMs });

function horde(
  t: ReturnType<typeof setup>,
  spec: Partial<SteeringSpec<Run, Data, undefined>> = {},
) {
  const f = takeFoes<Run, GameHolder, Data>(t.g, { escapeOnTick: false });
  const s = steering<Run, GameHolder, Data, undefined>(t.g, {
    foes: f as unknown as Foes<Run, Data, unknown>,
    step: (_run, m) => (m.foe ? m.foe.stepMs / 1000 : m.step),
    ...spec,
  });
  const spawn = (x: number, y: number, data = rat(), options = {}) =>
    f.spawn(t.run, 'rat', { map: 0, x, y }, data, options)!;
  const thing = (foe: { creature: Creature }) => foe.creature as unknown as Thing;
  return { f, s, spawn, thing };
}

describe('the games library: steering', () => {
  test('directions as the client numbers them', () => {
    assert.equal(directionTowards(0, -1), 0);
    assert.equal(directionTowards(1, -1), 1);
    assert.equal(directionTowards(1, 0), 2);
    assert.equal(directionTowards(0, 1), 4);
    assert.equal(directionTowards(-1, -1), 7);
  });

  test('a chaser steps straight at the nearest, at its pace, running when quick', () => {
    const t = setup({
      party: [
        { x: 50, y: 50 },
        { x: 10, y: 10 },
      ],
    });
    const { s, spawn, thing } = horde(t);
    const foe = spawn(14, 10);
    assert.equal(s.has(foe.serial), true);
    assert.equal(s.get(foe.serial)!.way, 'chase');
    assert.equal(s.steer(foe.creature), 300);
    assert.equal(thing(foe).x, 13);
    assert.deepEqual(thing(foe).steps, [{ dir: 6, running: true }]);
    const slow = spawn(14, 12, rat(500));
    assert.equal(s.steer(slow.creature), 500);
    assert.equal(thing(slow).steps[0]!.running, false);
  });

  test('blocked straight on, it tries either side and wider', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const { s, spawn, thing } = horde(t);
    const foe = spawn(14, 10);
    t.walls.add('13,10');
    t.walls.add('13,9');
    s.steer(foe.creature);
    // West blocked, north-west blocked: south-west.
    assert.equal(thing(foe).x, 13);
    assert.equal(thing(foe).y, 11);
  });

  test('beside its quarry: it faces them, and the game’s own doing says when it moves next', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const touched: string[] = [];
    const { s, spawn, thing } = horde(t, {
      reached: (_run, m, quarry, now) => {
        touched.push(`${m.serial} at ${quarry.serial} ${now}`);
        return now < 1 ? undefined : 0.5;
      },
    });
    const foe = spawn(11, 11);
    assert.equal(s.steer(foe.creature), 250);
    assert.equal(thing(foe).facing, 7);
    assert.deepEqual(thing(foe).steps, []);
    t.set(1);
    assert.equal(s.steer(foe.creature), 500);
    assert.deepEqual(touched, [`${foe.serial} at 1 0`, `${foe.serial} at 1 1`]);
  });

  test('held fast, or the field holding still: it waits, and is not stuck for it; nobody to chase: it waits longer', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    let still = false;
    let summoning = false;
    const { f, s, spawn, thing } = horde(t, { still: () => still, held: () => summoning });
    const foe = spawn(20, 10);
    f.hold(foe, 2);
    assert.equal(s.steer(foe.creature), 300);
    t.set(2);
    still = true;
    assert.equal(s.steer(foe.creature), 300);
    still = false;
    summoning = true;
    assert.equal(s.steer(foe.creature), 300);
    summoning = false;
    assert.deepEqual(thing(foe).steps, []);
    assert.equal(s.steer(foe.creature), 300);
    assert.equal(thing(foe).x, 19);
    t.holder().dead = true;
    assert.equal(s.steer(foe.creature), 800);
  });

  test('slowed by its foes’ slowness, or as the game paces it', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const { f, s, spawn } = horde(t);
    const foe = spawn(20, 10, rat(300));
    f.slow(foe, 0.5, 5);
    assert.equal(s.steer(foe.creature), 600);
    const u = setup({ party: [{ x: 10, y: 10 }] });
    const paced = horde(u, { pace: (_run, m) => Math.round(m.foe!.stepMs * 1.25) / 1000 });
    assert.equal(paced.s.steer(paced.spawn(20, 10, rat(301)).creature), 376);
  });

  test('getting nowhere for three seconds: a way round looked for and walked, twelve steps of it', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const { s, spawn, thing } = horde(t);
    const foe = spawn(20, 10);
    // Shut in on the west, the north and the south; the way round is east.
    for (let y = 0; y < 30; y++) t.walls.add(`19,${y}`);
    t.walls.add('20,9');
    t.walls.add('20,11');
    thing(foe).path = Array.from({ length: 20 }, () => 2);
    for (let i = 0; i <= 12; i++) {
      t.set(i * 0.25);
      s.steer(foe.creature);
    }
    assert.equal(thing(foe).paths, 1);
    assert.equal(thing(foe).x, 21);
    // The rest of the twelve walked step by step, then straight on again.
    for (let i = 0; i < 11; i++) {
      t.set(3.25 + i * 0.25);
      s.steer(foe.creature);
    }
    assert.equal(thing(foe).x, 32);
    assert.equal(thing(foe).paths, 1);
    assert.equal(s.get(foe.serial)!.way, 'chase');
  });

  test('looking for ways is shared out: eight of a run a second, bosses always', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const { s, spawn, thing } = horde(t);
    t.freeze();
    const many = Array.from({ length: 12 }, (_, i) => spawn(20, 20 + i));
    const boss = spawn(20, 32, rat(), { boss: true });
    for (const one of [...many, boss]) thing(one).path = [4];
    t.set(0);
    for (const one of [...many, boss]) s.steer(one.creature);
    t.set(3);
    for (const one of [...many, boss]) s.steer(one.creature);
    assert.equal(many.filter((one) => thing(one).paths === 1).length, 8);
    assert.equal(thing(boss).paths, 1);
    // The rest look again a moment later, in the next second.
    t.set(4);
    for (const one of many) s.steer(one.creature);
    assert.equal(many.filter((one) => thing(one).paths === 1).length, 12);
  });

  test('no way round: put back near the party and woken, or the game’s own (a boss stepping through)', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const stepped: number[] = [];
    const { s, spawn, thing } = horde(t, {
      unstick: (_run, m, quarry) => {
        if (!m.foe!.boss) return false;
        m.creature.moveTo({ x: quarry.x + 4, y: quarry.y });
        stepped.push(m.serial);
        return true;
      },
    });
    for (let y = 0; y < 100; y++) t.walls.add(`39,${y}`);
    const foe = spawn(40, 50);
    const boss = spawn(40, 52, rat(), { boss: true });
    for (const i of [0, 3]) {
      t.set(i);
      s.steer(foe.creature);
      s.steer(boss.creature);
    }
    assert.deepEqual(stepped, [boss.serial]);
    assert.equal(thing(boss).x, 54);
    const far = Math.max(Math.abs(thing(foe).x - 50), Math.abs(thing(foe).y - 50));
    assert.ok(far >= 6 && far <= 18, `put back ${far} away`);
    assert.deepEqual(t.woken, [foe.serial]);
  });

  test('shut out with no way round: it batters what the game says it may break, facing it, until it falls; nothing to break, put back', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const struck: string[] = [];
    const hits = new Map<string, number>([['41,50', 3]]);
    const { s, spawn, thing } = horde(t, {
      breaks: {
        at: (_run, _m, spot) => hits.has(`${spot.x},${spot.y}`),
        strike: (_run, m, spot) => {
          const key = `${spot.x},${spot.y}`;
          struck.push(`${m.serial} ${key}`);
          const left = hits.get(key)! - 1;
          if (left > 0) hits.set(key, left);
          else {
            hits.delete(key);
            t.walls.delete(key);
          }
        },
        every: () => 2,
      },
    });
    for (let y = 0; y < 100; y++) t.walls.add(`41,${y}`);
    const foe = spawn(40, 50);
    t.set(0);
    assert.equal(s.steer(foe.creature), 2000, 'strikes again in the game’s seconds (ms)');
    assert.equal(thing(foe).facing, 2, 'facing what it batters');
    t.set(2);
    s.steer(foe.creature);
    t.set(4);
    s.steer(foe.creature);
    assert.deepEqual(struck, Array(3).fill(`${foe.serial} 41,50`));
    assert.equal(hits.size, 0);
    // Broken: through, on to its quarry.
    t.set(6);
    s.steer(foe.creature);
    assert.equal(thing(foe).x, 41);
    // Shut in again with nothing it may break: put back as any other.
    const other = spawn(40, 60);
    for (const i of [7, 10]) {
      t.set(i);
      s.steer(other.creature);
    }
    assert.equal(struck.length, 3);
    assert.deepEqual(t.woken, [other.serial]);
  });

  test('shut in by walls with nothing before it to break: it walks round to the way in the game gives, and batters it there until it falls', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const struck: string[] = [];
    let door = 6;
    const doorAt = { x: 50, y: 52 };
    const { s, spawn, thing } = horde(t, {
      breaks: {
        at: (_run, _m, spot) => door > 0 && spot.x === doorAt.x && spot.y === doorAt.y,
        strike: (_run, _m, spot) => {
          struck.push(`${spot.x},${spot.y}`);
          if (--door === 0) t.walls.delete(`${doorAt.x},${doorAt.y}`);
        },
        every: () => 1,
        recheck: 2,
        // The quarry in the hut, its door standing: that is the way in.
        wayIn: (_run, _m, quarry) =>
          door > 0 && Math.abs(quarry.x - 50) <= 1 && Math.abs(quarry.y - 50) <= 1
            ? doorAt
            : undefined,
      },
    });
    // A hut round the quarry, its door in its south wall; the hunter comes from the north.
    for (let i = 48; i <= 52; i++)
      for (const k of [`${i},48`, `${i},52`, `48,${i}`, `52,${i}`]) t.walls.add(k);
    const foe = spawn(50, 44);
    let now = 0;
    for (; now <= 30 && struck.length === 0; now += 0.5) {
      t.set(now);
      s.steer(foe.creature);
    }
    assert.equal(struck.length, 1, 'it found the door');
    const c = thing(foe);
    assert.ok(Math.max(Math.abs(c.x - 50), Math.abs(c.y - 52)) <= 1, `beside it, at ${c.x},${c.y}`);
    assert.ok(c.y > 52, 'outside the hut');
    assert.equal(c.facing, directionTowards(50 - c.x, 52 - c.y), 'facing it');
    assert.deepEqual(t.woken, [], 'never put back');
    // It batters on past its looks for a way (none), until the door falls; then in, to its quarry.
    for (; now <= 60 && door > 0; now += 1) {
      t.set(now);
      s.steer(foe.creature);
    }
    assert.equal(struck.length, 6);
    for (let i = 0; i < 20 && Math.max(Math.abs(c.x - 50), Math.abs(c.y - 50)) > 1; i++) {
      now += 0.5;
      t.set(now);
      s.steer(foe.creature);
    }
    assert.ok(Math.max(Math.abs(c.x - 50), Math.abs(c.y - 50)) <= 1, 'beside its quarry');
  });

  test('a way in no longer given (its quarry out again): it lets go of it and chases', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    let inside = true;
    const { s, spawn, thing } = horde(t, {
      breaks: {
        at: (_run, _m, spot) => spot.x === 50 && spot.y === 52,
        strike: () => {},
        wayIn: () => (inside ? { x: 50, y: 52 } : undefined),
      },
    });
    for (let i = 48; i <= 52; i++)
      for (const k of [`${i},48`, `${i},52`, `48,${i}`, `52,${i}`]) t.walls.add(k);
    const foe = spawn(50, 44);
    for (let now = 0; now <= 4; now += 0.5) {
      t.set(now);
      s.steer(foe.creature);
    }
    // On its way round: the quarry steps out to the north, beside where it began.
    inside = false;
    const quarry = t.holder();
    quarry.x = 50;
    quarry.y = 46;
    for (let now = 4.5; now <= 10; now += 0.5) {
      t.set(now);
      s.steer(foe.creature);
    }
    const c = thing(foe);
    assert.ok(Math.max(Math.abs(c.x - 50), Math.abs(c.y - 46)) <= 1, `after it, at ${c.x},${c.y}`);
  });

  test('far from everyone as it steps: brought nearer, waiting its own step (not slowed)', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const { f, s, spawn, thing } = horde(t);
    const foe = spawn(80, 50, rat(300));
    f.slow(foe, 0.5, 10);
    assert.equal(s.steer(foe.creature), 300);
    assert.ok(Math.abs(thing(foe).x - 50) <= 18);
  });

  test('one that gets away flees the nearest, and is away when its time comes', () => {
    const t = setup({ party: [{ x: 10, y: 10 }] });
    const away: number[] = [];
    const f = takeFoes<Run, GameHolder, Data>(t.g, {
      escapeOnTick: false,
      escaped: (_r, foe) => away.push(foe.serial),
    });
    const s = steering<Run, GameHolder, Data>(t.g, {
      foes: f as unknown as Foes<Run, Data, unknown>,
      step: (_run, m) => m.foe!.stepMs / 1000,
    });
    const imp = f.spawn(t.run, 'imp', { map: 0, x: 12, y: 10 }, rat(260), { escapes: 25 })!;
    assert.equal(s.get(imp.serial)!.way, 'flee');
    assert.equal(s.steer(imp.creature), 260);
    assert.equal((imp.creature as unknown as Thing).x, 13);
    t.set(25);
    assert.equal(s.steer(imp.creature), 1000);
    assert.deepEqual(away, [imp.serial]);
    assert.equal(s.has(imp.serial), false);
    assert.equal(imp.creature.gone, true);
  });

  test('the sweep: the gone let go, those whose time is up away, those far from all brought round, but those that stay', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    let stays = 0;
    const { f, s, spawn, thing } = horde(t, { stays: (_r, m) => m.serial === stays });
    const gone = spawn(50, 55);
    const far = spawn(80, 80);
    const staying = spawn(80, 20);
    stays = staying.serial;
    const near = spawn(60, 60);
    const imp = spawn(55, 55, rat(), { escapes: 1 });
    // It was made chasing (the game said so): the sweep sees it away as its time is up, all the same.
    assert.equal(s.get(imp.serial)!.way, 'flee');
    gone.creature.remove();
    t.to(2);
    assert.equal(f.has(gone.serial), false);
    assert.equal(s.has(gone.serial), false);
    assert.equal(f.has(imp.serial), false);
    assert.ok(Math.abs(thing(far).x - 50) <= 18 && Math.abs(thing(far).y - 50) <= 18);
    assert.deepEqual([thing(staying).x, thing(staying).y], [80, 20]);
    assert.deepEqual([thing(near).x, thing(near).y], [60, 60]);
  });

  test('the sweep called by the game, with its own quarries', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const { s, spawn, thing } = horde(t, { sweep: { every: false } });
    const far = spawn(80, 80);
    t.to(10);
    assert.deepEqual([thing(far).x, thing(far).y], [80, 80]);
    s.sweep(t.run, [t.holder() as unknown as Being]);
    assert.notDeepEqual([thing(far).x, thing(far).y], [80, 80]);
  });

  /** A field like Siege's: a column of tiles down to a gate at y = 10, x = 5 the way. */
  function siege(t: ReturnType<typeof setup>, log: string[]) {
    const f = takeFoes<Run, GameHolder, Data & { flies?: boolean }>(t.g, { escapeOnTick: false });
    const s = steering<Run, GameHolder, Data & { flies?: boolean }>(t.g, {
      foes: f as unknown as Foes<Run, Data & { flies?: boolean }, unknown>,
      drive: 'walk',
      way: () => 'route',
      flies: (_r, foe) => foe.flies === true,
      step: (_r, m) => m.foe!.stepMs / 1000,
      route: {
        at: (_r, m) => (m.creature.x >= 0 && m.creature.x < 20 ? m.creature.y : undefined),
        off: (_r, m) => {
          log.push(`off ${m.serial}`);
          m.creature.moveTo({ x: 5, y: 0 });
        },
        ended: (_r, _m, y) => y >= 10,
        end: (run, m) => {
          log.push(`in ${m.serial}`);
          f.forget(run, m.foe!);
        },
        ways: (_r, m) => (m.creature.x === 5 ? [4, 3] : [directionTowards(5 - m.creature.x, 1)]),
        endsHeld: (_r, _m, y) => y === 9,
        toward: () => ({ x: 5, y: 10 }),
      },
    });
    return { f, s };
  }

  test('walking a route as the round calls it: each as its time comes, to the end', () => {
    const t = setup();
    const log: string[] = [];
    const { f, s } = siege(t, log);
    const foe = f.spawn(t.run, 'rat', { map: 0, x: 5, y: 7 }, rat(500))!;
    const c = foe.creature as unknown as Thing;
    assert.equal(s.steer(foe.creature), 2000);
    t.set(0.25);
    s.walk(t.run);
    assert.equal(c.y, 7);
    t.set(0.5);
    s.walk(t.run);
    assert.equal(c.y, 8);
    for (const at of [1, 1.5, 2]) {
      t.set(at);
      s.walk(t.run);
    }
    assert.deepEqual(log, [`in ${foe.serial}`]);
    assert.equal(f.has(foe.serial), false);
    assert.equal(s.has(foe.serial), false);
  });

  test('a route: held by someone, it pushes past in a moment; before the end it is in; shut in it waits; off it, put back', () => {
    const t = setup();
    const log: string[] = [];
    const { f, s } = siege(t, log);
    const foe = f.spawn(t.run, 'rat', { map: 0, x: 5, y: 3 }, rat(500))!;
    const c = foe.creature as unknown as Thing;
    t.walls.add('5,4');
    t.walls.add('6,4');
    for (const at of [0.5, 0.65, 0.8, 0.95, 1.1]) {
      t.set(at);
      s.walk(t.run);
    }
    // Held from 0.5; at 1.1 it pushes past, facing its way.
    assert.equal(c.y, 4);
    assert.equal(c.facing, 4);
    t.walls.clear();
    // Held just before the gate: in.
    c.y = 9;
    t.walls.add('5,10');
    t.walls.add('6,10');
    t.set(1.6);
    s.walk(t.run);
    assert.deepEqual(log, [`in ${foe.serial}`]);

    const two = f.spawn(t.run, 'rat', { map: 0, x: 30, y: 3 }, rat(500))!;
    t.set(2.1);
    s.walk(t.run);
    assert.deepEqual(log.slice(1), [`off ${two.serial}`]);
    assert.equal(two.creature.x, 5);
  });

  test('a flier goes straight over what lies between', () => {
    const t = setup();
    const { f, s } = siege(t, []);
    for (let x = 0; x < 20; x++) t.walls.add(`${x},5`);
    const bat = f.spawn(t.run, 'bat', { map: 0, x: 2, y: 3 }, { ...rat(500), flies: true })!;
    const c = bat.creature as unknown as Thing;
    for (const at of [0.5, 1, 1.5]) {
      t.set(at);
      s.walk(t.run);
    }
    assert.deepEqual([c.x, c.y], [5, 6]);
    assert.equal(c.facing, 3);
  });

  test('tiles in order: each reached in turn, the end told at the last', () => {
    const t = setup();
    const ends: number[] = [];
    const s = steering<Run, GameHolder, unknown, undefined>(t.g, {
      drive: 'walk',
      route: along(
        () => [
          { x: 3, y: 0 },
          { x: 3, y: 3 },
        ],
        (_r, m) => {
          ends.push(m.serial);
          s.remove(m.serial, true);
        },
      ),
    });
    const c = t.make({ x: 0, y: 0 });
    s.add(t.run, c as unknown as Creature, { way: 'route', step: 0.5 });
    for (let i = 1; i <= 8; i++) {
      t.set(i * 0.5);
      s.walk(t.run);
    }
    assert.deepEqual(ends, [c.serial]);
    assert.equal(c.gone, true);
    assert.deepEqual([c.x, c.y], [3, 3]);
  });

  test('a follower: beside its owner, hunting near them, back when it strays; gone with its owner', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    let owned = true;
    let prey: Being | undefined;
    const bites: number[] = [];
    const removed: number[] = [];
    const s = steering<Run, GameHolder, unknown, { owner: number }>(t.g, {
      follow: {
        owner: (_r, m) => (owned ? (t.holder(m.data.owner - 1) as unknown as Being) : undefined),
        prey: () => prey,
        reached: (_r, _m, p) => void bites.push(p.serial),
        gone: (_r, m) => m.data.owner === 0,
      },
      removed: (_r, m) => removed.push(m.serial),
    });
    const wolf = t.make({ x: 70, y: 50 });
    const m = s.add(t.run, wolf as unknown as Creature, { way: 'follow', data: { owner: 1 } })!;
    assert.equal(s.steer(wolf as unknown as Creature), 300);
    assert.deepEqual([wolf.x, wolf.y], [51, 50]);
    assert.equal(s.steer(wolf as unknown as Creature), 500);
    wolf.x = 54;
    assert.equal(s.steer(wolf as unknown as Creature), 300);
    assert.equal(wolf.x, 53);
    const rat = t.make({ x: 58, y: 50 });
    prey = rat as unknown as Being;
    assert.equal(s.steer(wolf as unknown as Creature), 260);
    assert.equal(wolf.x, 54);
    wolf.x = 57;
    assert.equal(s.steer(wolf as unknown as Creature), 250);
    assert.deepEqual(bites, [rat.serial]);
    assert.equal(wolf.facing, 2);
    owned = false;
    assert.equal(s.steer(wolf as unknown as Creature), 500);
    m.data.owner = 0;
    assert.equal(s.steer(wolf as unknown as Creature), 1000);
    assert.equal(wolf.gone, true);
    assert.deepEqual(removed, [wolf.serial]);
  });

  test('one not steered goes; one of a run ending goes, a foe through its foes', () => {
    const t = setup();
    const { f, s, spawn } = horde(t);
    const stray = t.make({ x: 1, y: 1 });
    assert.equal(s.steer(stray as unknown as Creature), 1000);
    assert.equal(stray.gone, true);
    const foe = spawn(5, 5);
    t.run.ending = true;
    assert.equal(s.steer(foe.creature), 1000);
    assert.equal(foe.creature.gone, true);
    assert.equal(f.has(foe.serial), false);
  });

  test('the part: a line and a view; as the run ends all are let go, those not foes out of the world', () => {
    const t = setup({ party: [{ x: 50, y: 50 }] });
    const { s, spawn } = horde(t, { follow: { owner: () => undefined } });
    spawn(60, 60);
    spawn(61, 60, rat(), { escapes: 30 });
    const wolf = t.make({ x: 51, y: 50 });
    s.add(t.run, wolf as unknown as Creature, { way: 'follow' });
    const part = t.parts.find((p) => p.name === 'steering')!;
    assert.equal(part.line!(t.run), '3 moving: 1 chasing, 1 fleeing, 1 following');
    assert.deepEqual(part.view!(t.run), {
      moving: 3,
      chase: 1,
      flee: 1,
      route: 0,
      follow: 1,
      findingWay: 0,
    });
    t.end();
    assert.equal(wolf.gone, true);
    assert.equal(s.of(t.run).size, 0);
    assert.equal(part.line!(t.run), null);
  });

  test('what a step costs: the quarries asked once, and ways looked for no more than the share', () => {
    const t = setup({
      party: [
        { x: 50, y: 50 },
        { x: 52, y: 50 },
      ],
    });
    let asked = 0;
    const quarries = (run: Run) => {
      asked++;
      return t.g.present(run).map((h) => t.holder(h.serial - 1) as unknown as Being);
    };
    const { s, spawn, thing } = horde(t, { quarries });
    t.freeze();
    const all = Array.from({ length: 200 }, (_, i) => spawn(71 + (i % 4), 26 + (i % 49)));
    for (const one of all) thing(one).path = [];
    let steps = 0;
    for (let i = 0; i < 40; i++) {
      t.set(i * 0.25);
      for (const one of all) {
        s.steer(one.creature);
        steps++;
      }
    }
    assert.equal(asked, steps);
    const looked = all.reduce((n, one) => n + thing(one).paths, 0);
    // Stuck from 3 s: at most eight a second for seconds 3 to 9.
    assert.ok(looked <= 8 * 7, `${looked} ways looked for`);
  });
});
