import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import {
  apart,
  attacks,
  fan,
  patchTiles,
  wayTowards,
  within,
  type AttackKind,
  type AttacksSpec,
  type Effect,
  type Harming,
  type PickOptions,
} from '../scripts/game/games/_attacks.ts';

type Run = GameRun<GameHolder>;

interface FakeBeing {
  serial: number;
  name: string;
  x: number;
  y: number;
  z: number;
  map: number;
  hits: number;
  hitsMax: number;
  gone: boolean;
  dead: boolean;
  facing: number;
}
/** A run's creature, as a game keeps it. */
interface Foe {
  serial: number;
  creature: FakeBeing;
  /** How far it has still to go to the keep. */
  left: number;
  flies?: boolean;
}

interface Made {
  serial: number;
  graphic: number;
  x: number;
  y: number;
  z: number;
  exists: boolean;
  fixed: boolean;
}

/** The game's clock, the shard, a run and its foes: all the block touches of the world. */
function world() {
  let now = 0;
  const timers: { at: number; every?: number; run: () => void }[] = [];
  const advance = (seconds: number): void => {
    const until = now + seconds;
    for (;;) {
      const next = timers.filter((t) => t.at <= until + 1e-9).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      now = Math.max(now, next.at);
      if (next.every !== undefined) next.at += next.every;
      else timers.splice(timers.indexOf(next), 1);
      next.run();
    }
    now = until;
  };
  const effects: unknown[] = [];
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
    effect: (specs: unknown[]) => void effects.push(...specs),
    soundAt: () => {},
    later: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
    standableZ: () => 0,
    lineOfSight: () => true,
  } as unknown as Engine;
  const beings = new Map<number, FakeBeing>();
  const made: Made[] = [];
  let nextThing = 0x40000000;
  const shard = {
    being: (serial: number) => {
      const one = beings.get(serial);
      return one && !one.gone ? one : undefined;
    },
    create: (graphic: number, at: { x: number; y: number; z?: number }) => {
      const thing: Made = {
        serial: nextThing++,
        graphic,
        x: at.x,
        y: at.y,
        z: at.z ?? 0,
        exists: true,
        fixed: false,
      };
      made.push(thing);
      return {
        get serial() {
          return thing.serial;
        },
        get exists() {
          return thing.exists;
        },
        setFixed: (fixed: boolean) => void (thing.fixed = fixed),
        remove: () => void (thing.exists = false),
      };
    },
  } as unknown as Shard;
  const tools = {
    engine,
    shard,
    every: (seconds: number, run: () => void) =>
      void timers.push({ at: now + seconds, every: seconds, run }),
  } as unknown as SystemTools;
  const run: Run = {
    id: 1,
    field: { number: 1 },
    instance: { room: { map: 0 } } as unknown as Run['instance'],
    holders: [],
    began: 0,
    ending: false,
  };
  const parts: GamePart<Run>[] = [];
  const g = {
    spec: { system: 'test' },
    tools,
    runs: new Map([[1, run]]),
    part: (part: GamePart<Run>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
  } as unknown as Game<Run, GameHolder, string>;

  let nextSerial = 100;
  const foes = new Map<number, Foe>();
  const being = (x: number, y: number, hits = 50, serial = nextSerial++): FakeBeing => {
    const one: FakeBeing = {
      serial,
      name: `Being ${serial}`,
      x,
      y,
      z: 0,
      map: 0,
      hits,
      hitsMax: hits,
      gone: false,
      dead: false,
      facing: 2,
    };
    beings.set(serial, one);
    return one;
  };
  const foe = (
    x: number,
    y: number,
    more: { hits?: number; left?: number; flies?: boolean } = {},
  ) => {
    const creature = being(x, y, more.hits ?? 50);
    const one: Foe = { serial: creature.serial, creature, left: more.left ?? 0 };
    if (more.flies) one.flies = true;
    foes.set(one.serial, one);
    return one;
  };
  const join = (serial: number, x: number, y: number) => {
    const one = being(x, y, 100, serial);
    const holder: GameHolder = { serial, name: one.name, owner: `account ${serial}` };
    run.holders.push(holder);
    return { being: one, holder };
  };
  const leave = (holder: GameHolder): void => {
    holder.left = 'gave up';
    for (const part of parts) part.left?.(run, holder);
  };
  const end = (): void => {
    run.ending = true;
    for (const part of parts) part.ended?.(run);
  };

  /** What was harmed and laid, in order. */
  const log: string[] = [];
  const hows: Harming<unknown>[] = [];
  /** Harm as a game's foes take it: slain (and forgotten) at 0. */
  const harm = (_run: Run, t: Foe, amount: number, how: Harming<unknown>): number => {
    log.push(`${t.serial}-${amount}${how.kind ? `:${how.kind}` : ''}`);
    hows.push(how);
    if (!foes.has(t.serial)) return 0;
    const done = Math.min(amount, t.creature.hits);
    t.creature.hits -= done;
    if (t.creature.hits <= 0) {
      t.creature.gone = true;
      foes.delete(t.serial);
    }
    return done;
  };
  const afflicted: string[] = [];
  const base = {
    targets: () => foes.values(),
    creature: (t: Foe) => t.creature as unknown as Being,
    harm,
    afflict: (_run: Run, t: Foe, effect: Effect, how: Harming<unknown>) =>
      void afflicted.push(
        `${t.serial} ${effect.kind} ${effect.amount ?? '-'} ${effect.lasts} ${how.source}`,
      ),
    progress: (_run: Run, t: Foe) => t.left,
  } satisfies Partial<AttacksSpec<Run, Foe, unknown>>;
  return {
    g,
    run,
    advance,
    now: () => now,
    foes,
    foe,
    being,
    join,
    leave,
    end,
    log,
    hows,
    afflicted,
    made,
    effects,
    parts,
    base,
  };
}

type W = ReturnType<typeof world>;
type Kind = AttackKind<Run, Foe, unknown>;

const make = (w: W, kinds: Kind[], more: Partial<AttacksSpec<Run, Foe, unknown>> = {}) =>
  attacks<Run, GameHolder, string, Foe, unknown>(w.g, { ...w.base, kinds, ...more });

/** A kind that strikes the first it picks for so much. */
const single = (key: string, amount: number, more: Partial<Kind> = {}): Kind => ({
  key,
  every: 1,
  strike: (s) => {
    const [t] = s.pick({ count: 1 });
    if (t) s.harm(t, amount);
  },
  ...more,
});

describe('attacks: striking as each is ready', () => {
  test('strikes when ready, its turn used before it strikes, in the order armed', () => {
    const w = world();
    const a = make(w, [single('arrow', 5, { every: 1 }), single('axe', 7, { every: 2 })]);
    const { being } = w.join(1, 0, 0);
    const f = w.foe(2, 0);
    a.arm(w.run, 'axe', 'axe', { owner: 1 });
    a.arm(w.run, 'arrow', 'arrow', { owner: 1, readyIn: 0.5 });
    w.advance(0.25); // axe ready at once; the arrow not yet
    assert.deepEqual(w.log, [`${f.serial}-7`]);
    w.advance(0.25); // the arrow, half a second in
    assert.deepEqual(w.log.slice(1), [`${f.serial}-5`]);
    assert.equal(a.get(w.run, 'arrow')!.readyAt, 1.5);
    assert.equal(a.get(w.run, 'axe')!.readyAt, 2.25);
    w.advance(1.75); // to 2.25: arrow at 1.5, axe at 2.25 (armed first, so first), arrow again none (2.5)
    assert.deepEqual(w.log.slice(2), [`${f.serial}-5`, `${f.serial}-7`]);
    assert.equal(a.get(w.run, 'axe')!.struck, 2);
    assert.equal(a.get(w.run, 'axe')!.dealt, 14);
    void being;
  });

  test('spent even with nothing in reach, by default; a waiting kind stays ready', () => {
    const w = world();
    const a = make(
      w,
      [
        single('arrow', 5, { reach: 3 }),
        {
          key: 'tower',
          every: 2,
          idle: 'wait',
          reach: 3,
          strike: (s) => {
            const [t] = s.pick({ count: 1 });
            if (!t) return;
            s.spend();
            s.harm(t, 9);
          },
        },
      ],
      { pace: false },
    );
    w.join(1, 0, 0);
    a.arm(w.run, 'arrow', 'arrow', { owner: 1 });
    a.arm(w.run, 'tower', 'tower', { owner: 1 });
    a.tick(w.run, { now: 0 });
    assert.equal(a.get(w.run, 'arrow')!.readyAt, 1);
    assert.equal(a.get(w.run, 'tower')!.readyAt, 0);
    const f = w.foe(3, 0);
    a.tick(w.run, { now: 0.5 });
    assert.deepEqual(w.log, [`${f.serial}-9`]);
    assert.equal(a.get(w.run, 'tower')!.readyAt, 2.5);
    assert.equal(a.ready(w.run, 'tower', 2.4), false);
    assert.equal(a.ready(w.run, 'tower', 2.5), true);
  });

  test('haste multiplies the seconds between, unless the kind is not hasted; `every` by level', () => {
    const w = world();
    const a = make(
      w,
      [
        single('arrow', 1, { every: (_r, at) => 2 / at.level }),
        single('blades', 1, { every: 2, hasted: false }),
      ],
      { pace: false, haste: () => 0.5 },
    );
    w.join(1, 0, 0);
    w.foe(1, 0, { hits: 1000 });
    a.arm(w.run, 'a', 'arrow', { owner: 1, level: 2 });
    a.arm(w.run, 'b', 'blades', { owner: 1 });
    a.tick(w.run, { now: 10 });
    assert.equal(a.get(w.run, 'a')!.readyAt, 10.5);
    assert.equal(a.get(w.run, 'b')!.readyAt, 12);
  });

  test('a continuous kind strikes every tick; one owner’s only; the patches not burned then', () => {
    const w = world();
    let ticks = 0;
    const a = make(
      w,
      [{ key: 'spin', continuous: true, strike: () => void ticks++ }, single('arrow', 1)],
      { pace: false },
    );
    w.join(1, 0, 0);
    w.join(2, 5, 5);
    const f = w.foe(1, 0, { hits: 1000 });
    a.arm(w.run, 's', 'spin', { owner: 1 });
    a.arm(w.run, 'x', 'arrow', { owner: 2 });
    a.lay(w.run, undefined, {
      key: 'fire',
      tiles: [{ x: 1, y: 0 }],
      graphic: 1,
      z: 0,
      amount: 3,
      lasts: 5,
    });
    a.tick(w.run, { now: 0, owner: 1 });
    a.tick(w.run, { now: 0.25, owner: 1 });
    assert.equal(ticks, 2);
    assert.deepEqual(w.log, []);
    a.tick(w.run, { now: 0.5 });
    assert.equal(ticks, 3);
    assert.deepEqual(w.log, [`${f.serial}-1`, `${f.serial}-3`]);
  });

  test('stops as the run ends; nothing strikes for one that may not, nor with nowhere to strike from', () => {
    const w = world();
    let can = false;
    const a = make(
      w,
      [
        {
          key: 'last',
          strike: (s) => {
            s.harm(s.pick({ count: 1 })[0]!, 1);
            w.run.ending = true;
          },
        },
        single('after', 1),
      ],
      { pace: false, can: () => can },
    );
    w.join(1, 0, 0);
    const f = w.foe(1, 0);
    a.arm(w.run, 'l', 'last', { owner: 1 });
    a.arm(w.run, 'a', 'after', { owner: 1 });
    a.arm(w.run, 'n', 'after', { owner: 999 });
    a.tick(w.run, { now: 0 });
    assert.deepEqual(w.log, []);
    can = true;
    a.tick(w.run, { now: 0 });
    assert.deepEqual(w.log, [`${f.serial}-1`]);
  });

  test('its own pace, held still while the field is', () => {
    const w = world();
    let still = false;
    const a = make(w, [single('arrow', 1, { every: 0.5 })], { still: () => still });
    w.join(1, 0, 0);
    w.foe(1, 0, { hits: 1000 });
    a.arm(w.run, 'a', 'arrow', { owner: 1 });
    w.advance(1);
    assert.equal(w.log.length, 2); // 0.25, 0.75
    still = true;
    w.advance(1);
    assert.equal(w.log.length, 2);
    still = false;
    w.advance(0.25);
    assert.equal(w.log.length, 3);
  });

  test('strikeNow, ready or not; spending its turn or not', () => {
    const w = world();
    const a = make(w, [single('arrow', 1, { every: 4 })], { pace: false });
    w.join(1, 0, 0);
    w.foe(1, 0, { hits: 1000 });
    a.arm(w.run, 'a', 'arrow', { owner: 1, readyAt: 100 });
    assert.equal(a.strikeNow(w.run, 'a', { now: 1, spend: false }), true);
    assert.equal(a.get(w.run, 'a')!.readyAt, 100);
    assert.equal(a.strikeNow(w.run, 'a', { now: 1 }), true);
    assert.equal(a.get(w.run, 'a')!.readyAt, 5);
    assert.equal(a.strikeNow(w.run, 'nothing'), false);
  });
});

describe('attacks: arming', () => {
  test('arm again changes it in its place and keeps its time; disarm; of by owner', () => {
    const w = world();
    const a = make(w, [single('arrow', 1), single('storm', 1)], { pace: false });
    a.arm(w.run, 'x', 'arrow', { owner: 1, readyAt: 3 });
    a.arm(w.run, 'y', 'arrow', { owner: 2 });
    a.arm(w.run, 'z', 'arrow', { owner: 1 });
    const changed = a.arm(w.run, 'x', 'storm', { level: 4 });
    assert.equal(changed!.key, 'storm');
    assert.equal(changed!.level, 4);
    assert.equal(changed!.readyAt, 3);
    assert.equal(changed!.owner, 1);
    assert.deepEqual(
      a.of(w.run, 1).map((x) => x.id),
      ['x', 'z'],
    );
    a.set(w.run, 'x', { readyAt: 9, aim: 'strongest' });
    assert.equal(a.get(w.run, 'x')!.readyAt, 9);
    assert.equal(a.get(w.run, 'x')!.aim, 'strongest');
    assert.equal(a.disarm(w.run, 'x')!.id, 'x');
    assert.deepEqual(
      a.of(w.run).map((x) => x.id),
      ['y', 'z'],
    );
    assert.equal(a.arm(w.run, 'q', 'no such kind'), undefined);
  });

  test('one leaving: theirs taken away, or kept if the game says', () => {
    const w = world();
    const a = make(w, [single('arrow', 1)], { pace: false });
    const { holder } = w.join(1, 0, 0);
    a.arm(w.run, 'x', 'arrow', { owner: 1 });
    w.leave(holder);
    assert.equal(a.of(w.run).length, 0);

    const w2 = world();
    const b = make(w2, [single('arrow', 1)], { pace: false, leave: 'keep' });
    const two = w2.join(1, 0, 0);
    b.arm(w2.run, 'x', 'arrow', { owner: 1 });
    w2.leave(two.holder);
    assert.equal(b.of(w2.run).length, 1);
  });

  test('the run ended: all let go, the patches’ things taken away; nothing armed on an ending run', () => {
    const w = world();
    const a = make(w, [single('arrow', 1)], { pace: false });
    a.arm(w.run, 'x', 'arrow');
    a.lay(w.run, undefined, {
      key: 'fire',
      tiles: patchTiles({ x: 0, y: 0 }, 1, false),
      graphic: 0x398c,
      z: 0,
      amount: 1,
      lasts: 9,
    });
    assert.equal(w.made.length, 5);
    assert.ok(w.made.every((m) => m.fixed && m.exists));
    w.end();
    assert.ok(w.made.every((m) => !m.exists));
    assert.equal(a.of(w.run).length, 0);
    assert.equal(a.arm(w.run, 'y', 'arrow'), undefined);
  });
});

describe('attacks: whom it aims at', () => {
  /** A tower at 0,0 and foes about it. */
  function field() {
    const w = world();
    const near = w.foe(1, 1, { hits: 30, left: 50 });
    const far = w.foe(4, 0, { hits: 80, left: 10 });
    const mid = w.foe(0, 2, { hits: 30, left: 20 });
    const gone = w.foe(1, 0, { hits: 999 });
    gone.creature.gone = true;
    return { w, near, far, mid };
  }

  /** Picks as a tower at 0,0 would, by its strike. */
  function picks(f: ReturnType<typeof field>, options: PickOptions<Run, Foe, unknown>): number[] {
    let out: Foe[] = [];
    const kinds: Kind[] = [{ key: 'probe', strike: (s) => void (out = s.pick(options)) }];
    const b = make(f.w, kinds, { pace: false, at: () => ({ x: 0, y: 0 }), random: seeded() });
    b.arm(f.w.run, 'p', 'probe');
    b.strikeNow(f.w.run, 'p');
    return out.map((t) => t.serial);
  }

  /** The same rolls each time. */
  const seeded = () => {
    const rolls = [0.9, 0.1, 0.5, 0.3];
    let i = 0;
    return () => rolls[i++ % rolls.length]!;
  };

  test('nearest (square), the gone left out; farthest; count; least and most', () => {
    const f = field();
    assert.deepEqual(picks(f, {}), [f.near.serial, f.mid.serial, f.far.serial]);
    assert.deepEqual(picks(f, { aim: 'farthest' }), [f.far.serial, f.mid.serial, f.near.serial]);
    assert.deepEqual(picks(f, { count: 1 }), [f.near.serial]);
    assert.deepEqual(picks(f, { most: 2, least: 2 }), [f.mid.serial]);
  });

  test('round measure: straight-line, with half a tile allowed', () => {
    const f = field();
    // 1,1 is 1.41 away: within 1 round too, as half a tile is allowed (1.5).
    assert.deepEqual(picks(f, { most: 1, measure: 'round' }), [f.near.serial]);
    f.near.creature.x = 2;
    f.near.creature.y = 2; // 2.83 away: within 2 square, not 2.5 round
    assert.deepEqual(picks(f, { most: 2 }), [f.near.serial, f.mid.serial]);
    assert.deepEqual(picks(f, { most: 2, measure: 'round' }), [f.mid.serial]);
  });

  test('strongest and weakest, ties by nearness or by the way; first and last along the way', () => {
    const f = field();
    assert.deepEqual(picks(f, { aim: 'strongest' }), [f.far.serial, f.near.serial, f.mid.serial]);
    assert.deepEqual(picks(f, { aim: 'weakest' }), [f.near.serial, f.mid.serial, f.far.serial]);
    assert.deepEqual(picks(f, { aim: 'weakest', ties: 'first' }), [
      f.mid.serial,
      f.near.serial,
      f.far.serial,
    ]);
    assert.deepEqual(picks(f, { aim: 'first' }), [f.far.serial, f.mid.serial, f.near.serial]);
    assert.deepEqual(picks(f, { aim: 'last' }), [f.near.serial, f.mid.serial, f.far.serial]);
  });

  test('random: those in reach, nearest first, shuffled by the rolls; the game’s own aim', () => {
    const f = field();
    // [near, mid, far]: i=2 roll 0.9 → j=2; i=1 roll 0.1 → j=0: [mid, near, far].
    assert.deepEqual(picks(f, { aim: 'random' }), [f.mid.serial, f.near.serial, f.far.serial]);
    assert.deepEqual(picks(f, { aim: (_r, near) => [...near].reverse() }), [
      f.far.serial,
      f.mid.serial,
      f.near.serial,
    ]);
  });

  test('the attacker’s own aim over its kind’s; the kind’s filter', () => {
    const w = world();
    let out: number[] = [];
    const a = make(
      w,
      [
        {
          key: 'archer',
          reach: 6,
          aim: 'nearest',
          filter: (_r, t) => !t.flies,
          strike: (s) => void (out = s.pick().map((t) => t.serial)),
        },
      ],
      { pace: false, at: () => ({ x: 0, y: 0 }) },
    );
    const weak = w.foe(3, 0, { hits: 5 });
    const strong = w.foe(2, 0, { hits: 60 });
    const bird = w.foe(1, 0, { hits: 90, flies: true });
    void bird;
    a.arm(w.run, 'x', 'archer', { aim: 'weakest' });
    a.strikeNow(w.run, 'x');
    assert.deepEqual(out, [weak.serial, strong.serial]);
  });
});

describe('attacks: the ways a strike goes', () => {
  test('near and around: nearest first, or in the game’s own order; on tiles', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    const x = w.foe(2, 2);
    const y = w.foe(0, 1);
    const z = w.foe(9, 9);
    assert.deepEqual(
      a.near(w.run, { x: 0, y: 0 }, 3).map((t) => t.serial),
      [y.serial, x.serial],
    );
    assert.deepEqual(
      a.around(w.run, { x: 0, y: 0 }, 3, { order: 'listed' }).map((t) => t.serial),
      [x.serial, y.serial],
    );
    assert.deepEqual(
      a.around(w.run, { x: 0, y: 0 }, 3, { filter: (t) => t !== y }).map((t) => t.serial),
      [x.serial],
    );
    assert.deepEqual(
      a
        .on(w.run, [
          { x: 9, y: 9 },
          { x: 0, y: 1 },
        ])
        .map((t) => t.serial),
      [y.serial, z.serial],
    );
  });

  test('crowds: where they stand thickest, each apart from the others', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    const lone = w.foe(1, 0);
    const pack = [w.foe(5, 5), w.foe(5, 6), w.foe(6, 5)];
    const pair = [w.foe(-5, -5), w.foe(-5, -4)];
    const found = a.crowds(w.run, { x: 0, y: 0 }, 10, 1, 2);
    assert.equal(found.length, 2);
    assert.ok(pack.includes(found[0]!));
    assert.ok(pair.includes(found[1]!));
    assert.ok(!found.includes(lone));
  });

  test('line: every one along it, nearest first, and the farthest along', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    const one = w.foe(2, 0);
    const two = w.foe(5, 0);
    const off = w.foe(3, 2);
    const back = w.foe(-2, 0);
    void off;
    void back;
    const { along, last } = a.line(w.run, { x: 0, y: 0 }, one, 8);
    assert.deepEqual(
      along.map((t) => t.serial),
      [one.serial, two.serial],
    );
    assert.equal(last, two);
  });

  test('chain: struck as reached, or chosen first; never the same twice', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    const f1 = w.foe(0, 0, { hits: 5 });
    const f2 = w.foe(2, 0);
    const f3 = w.foe(4, 0);
    w.foe(20, 0);
    const order: string[] = [];
    const struck = a.chain(w.run, f1, { count: 5, leap: 2 }, (t, i) => {
      order.push(`${t.serial}#${i}`);
      a.harm(w.run, undefined, t, 5);
    });
    assert.deepEqual(
      struck.map((t) => t.serial),
      [f1.serial, f2.serial, f3.serial],
    );
    assert.deepEqual(order, [`${f1.serial}#0`, `${f2.serial}#1`, `${f3.serial}#2`]);

    // Chosen first: a creature born of the first's death is not leapt to.
    const w2 = world();
    const b = make(w2, [], { pace: false });
    const g1 = w2.foe(0, 0, { hits: 1 });
    const g2 = w2.foe(3, 0);
    let born: Foe | undefined;
    const chosen = b.chain(w2.run, g1, { count: 3, leap: 3, chooseFirst: true }, (t) => {
      b.harm(w2.run, undefined, t, 1);
      born ??= w2.foe(0, 1);
    });
    assert.deepEqual(
      chosen.map((t) => t.serial),
      [g1.serial, g2.serial],
    );
    assert.ok(born);
  });

  test('orbit: blades go round, each foe cut once a cooldown', () => {
    const w = world();
    const spots: string[] = [];
    const a = make(
      w,
      [
        {
          key: 'blades',
          continuous: true,
          strike: (s) =>
            s.attacks.orbit(s, {
              count: 2,
              radius: 2,
              period: 1,
              cooldown: 1,
              amount: 4,
              look: (at) => spots.push(`${at.x},${at.y}`),
            }),
        },
      ],
      { pace: false },
    );
    w.join(1, 0, 0);
    const f = w.foe(-2, 0, { hits: 100 });
    a.arm(w.run, 'b', 'blades', { owner: 1, orbit: { angle: 0, cut: new Map() } });
    a.tick(w.run, { now: 0, dt: 0.25 }); // a quarter turn: blades at (0,2) and (0,-2)
    assert.deepEqual(spots, ['0,2', '0,-2']);
    assert.deepEqual(w.log, []);
    a.tick(w.run, { now: 0.25, dt: 0.25 }); // half a turn: (-2,0) and (2,0)
    assert.deepEqual(spots.slice(2), ['-2,0', '2,0']);
    assert.deepEqual(w.log, [`${f.serial}-4`]);
    a.tick(w.run, { now: 1.0, dt: 1 }); // a whole turn: still at the foe, cut again only once its cooldown is past
    assert.deepEqual(w.log, [`${f.serial}-4`]);
    a.tick(w.run, { now: 1.25, dt: 1 });
    assert.deepEqual(w.log, [`${f.serial}-4`, `${f.serial}-4`]);
    assert.equal(a.get(w.run, 'b')!.orbit.cut.get(f.serial), 2.25);
  });

  test('harm and effects carry the attacker, its kind’s harm and its key; a power has none', () => {
    const w = world();
    const a = make(
      w,
      [
        {
          key: 'flask',
          harm: 'poison',
          strike: (s) => {
            const [t] = s.pick({ count: 1 });
            if (t) s.afflict(t, { kind: 'poison', amount: 6, lasts: 4 });
          },
        },
        single('mage', 10, { harm: 'magic' }),
      ],
      { pace: false },
    );
    w.join(1, 0, 0);
    const f = w.foe(1, 0, { hits: 100 });
    const flask = a.arm(w.run, 'f', 'flask', { owner: 1 })!;
    a.arm(w.run, 'm', 'mage', { owner: 1 });
    a.tick(w.run, { now: 0 });
    assert.deepEqual(w.afflicted, [`${f.serial} poison 6 4 flask`]);
    assert.deepEqual(w.log, [`${f.serial}-10:magic`]);
    assert.equal(w.hows[0]!.by?.id, 'm');
    assert.equal(w.hows[0]!.source, 'mage');
    assert.equal(flask.struck, 1);
    a.harm(w.run, undefined, f, 3, { kind: 'magic', source: 'meteor' });
    assert.equal(w.hows[1]!.by, undefined);
    assert.equal(w.hows[1]!.source, 'meteor');
    a.afflict(w.run, undefined, f, { kind: 'slow', amount: 0.5, lasts: 5 });
    assert.equal(w.afflicted[1], `${f.serial} slow 0.5 5 power`);
  });
});

describe('attacks: patches, powers and looks', () => {
  test('a patch burns what stands on it at once, then every half second, and goes out', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    const on = w.foe(1, 0, { hits: 100 });
    w.foe(5, 5, { hits: 100 });
    const patch = a.lay(w.run, undefined, {
      key: 'fire-field',
      tiles: [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
      ],
      graphic: 0x398c,
      z: 5,
      amount: 3,
      lasts: 1.2,
      now: 0,
    });
    assert.deepEqual(
      w.made.map((m) => [m.graphic, m.x, m.y, m.z]),
      [
        [0x398c, 0, 0, 5],
        [0x398c, 1, 0, 5],
      ],
    );
    a.burn(w.run, 0);
    a.burn(w.run, 0.25);
    a.burn(w.run, 0.5);
    a.burn(w.run, 1);
    assert.deepEqual(w.log, [`${on.serial}-3`, `${on.serial}-3`, `${on.serial}-3`]);
    assert.equal(w.hows[0]!.source, 'fire-field');
    assert.equal(a.patches(w.run).length, 1);
    a.burn(w.run, 1.2);
    assert.equal(a.patches(w.run).length, 0);
    assert.ok(patch.things.every((t) => !t.exists));
    assert.equal(w.log.length, 3);
  });

  test('powers rest a while', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    assert.equal(a.readyAgain(w.run, 1, 'meteor'), 0);
    a.rest(w.run, 1, 'meteor', 45, 10);
    assert.equal(a.readyAgain(w.run, 1, 'meteor'), 55);
    assert.equal(a.readyAgain(w.run, 2, 'meteor'), 0);
  });

  test('lob: a missile falling onto a spot, bursting into fire', () => {
    const w = world();
    const a = make(w, [], { pace: false });
    a.lob(
      { map: 0, x: 10, y: 10, z: 0 },
      { graphic: 0x36d4, speed: 6, duration: 10, from: { dx: -3, dy: -3, dz: 60 }, burst: 2 },
    );
    w.advance(3);
    assert.ok(w.effects.length > 1);
    assert.equal((w.effects[0] as { graphic?: number }).graphic, 0x36d4);
  });

  test('the panel’s line and view', () => {
    const w = world();
    const a = make(w, [single('arrow', 1, { every: 0.5 })]);
    const part = w.parts.find((p) => p.name === 'attacks')!;
    assert.equal(part.line!(w.run), null);
    w.join(1, 0, 0);
    w.foe(1, 0, { hits: 1000 });
    a.arm(w.run, 'a', 'arrow', { owner: 1 });
    a.arm(w.run, 'b', 'arrow', { owner: 1 });
    w.advance(5);
    assert.equal(part.line!(w.run), '2 striking, 4 strikes a second');
    assert.deepEqual(part.view!(w.run), {
      attackers: 2,
      kinds: { arrow: 2 },
      strikesASecond: 4,
      patches: 0,
    });
  });
});

describe('attacks: small helpers', () => {
  test('ways, fans, a facing’s front, a patch’s tiles', () => {
    assert.equal(wayTowards(0, -1), 0);
    assert.equal(wayTowards(1, 0), 2);
    assert.equal(wayTowards(-1, -1), 7);
    // The same as the games' own reckonings, everywhere about.
    for (let dx = -6; dx <= 6; dx++)
      for (let dy = -6; dy <= 6; dy++) {
        if (dx === 0 && dy === 0) continue;
        const survivors =
          ((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8;
        assert.equal(wayTowards(dx, dy), survivors, `${dx},${dy}`);
      }
    assert.deepEqual(fan(2, 3), [2, 3, 1]);
    assert.deepEqual(fan(0, 8), [0, 1, 7, 2, 6, 3, 5, 4]);
    assert.equal(within(0, 7), true);
    assert.equal(within(0, 2), false);
    assert.equal(patchTiles({ x: 0, y: 0 }, 1, false).length, 5);
    assert.equal(patchTiles({ x: 0, y: 0 }, 1, true).length, 9);
    assert.equal(apart({ x: 0, y: 0 }, { x: 3, y: -4 }), 4);
  });
});
