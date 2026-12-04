import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { zones, type Zone, type ZonesSpec } from '../scripts/game/games/_zones.ts';

type Run = GameRun<GameHolder>;
interface FakeBeing {
  serial: number;
  name: string;
  x: number;
  y: number;
  map: number;
  gone: boolean;
  dead: boolean;
}

/** The game's clock, the shard's beings and one run: all zones touch of the world. */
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
  const engine = {
    now: () => now,
    attempt: <T>(_label: string, call: () => T) => call(),
  } as unknown as Engine;
  const beings = new Map<number, FakeBeing>();
  const shard = {
    being: (serial: number) => {
      const one = beings.get(serial);
      return one && !one.gone ? one : undefined;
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
  const runs = new Map([[1, run]]);
  const parts: GamePart<Run>[] = [];
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
  } as unknown as Game<Run, GameHolder, string>;
  const being = (serial: number, x: number, y: number): FakeBeing => {
    const one = { serial, name: `Being ${serial}`, x, y, map: 0, gone: false, dead: false };
    beings.set(serial, one);
    return one;
  };
  const join = (serial: number, x: number, y: number) => {
    const one = being(serial, x, y);
    const holder: GameHolder = { serial, name: one.name, owner: `account ${serial}` };
    run.holders.push(holder);
    return { being: one, holder };
  };
  /** Someone leaves the run, as the game tells its parts. */
  const leave = (holder: GameHolder): void => {
    holder.left = 'gave up';
    for (const part of parts) part.left?.(run, holder);
  };
  /** The run ends, as the game tells its parts. */
  const end = (): void => {
    run.ending = true;
    for (const part of parts) part.ended?.(run);
  };
  return { g, run, join, being, leave, end, advance, parts };
}

type W = ReturnType<typeof world>;

/** A log of what a zone was told. */
function logged(key: string, area: Zone<Run, GameHolder>['area'], log: string[], more = {}) {
  return {
    key,
    area,
    enter: (_r: Run, who: Being, h: GameHolder | undefined) =>
      log.push(`enter ${who.serial}${h ? ' h' : ''}`),
    leave: (_r: Run, who: Being, h: GameHolder | undefined) =>
      log.push(`leave ${who.serial}${h ? ' h' : ''}`),
    inside: (_r: Run, who: Being) => log.push(`inside ${who.serial}`),
    ...more,
  } satisfies Zone<Run, GameHolder>;
}

const make = (w: W, spec: ZonesSpec<Run> = {}) => zones(w.g, spec);

describe('zones', () => {
  test('a box: enter, inside each pace, leave', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    const a = w.join(1, 0, 0);
    z.add(w.run, logged('trap', { box: [10, 10, 5, 5] }, log));
    w.advance(0.25);
    assert.deepEqual(log, []);
    a.being.x = 10;
    a.being.y = 14;
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h', 'inside 1']);
    assert.deepEqual(
      z.inside(w.run, 'trap').map((b) => b.serial),
      [1],
    );
    w.advance(0.5);
    assert.deepEqual(log, ['enter 1 h', 'inside 1', 'inside 1', 'inside 1']);
    a.being.x = 15; // just past the box's edge
    w.advance(0.25);
    assert.deepEqual(log.slice(4), ['leave 1 h']);
    assert.deepEqual(z.inside(w.run, 'trap'), []);
    w.advance(1);
    assert.equal(log.length, 5);
  });

  test('a circle counts as a step counts; tiles are the game’s own', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    const a = w.join(1, 23, 23);
    const b = w.join(2, 24, 20);
    z.add(w.run, logged('ring', { around: { x: 20, y: 20 }, radius: 3 }, log));
    z.add(w.run, logged('even', { tiles: (x, y) => x % 2 === 0 && y === 20 }, log));
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h', 'inside 1', 'enter 2 h', 'inside 2']);
    log.length = 0;
    a.being.x = 24; // four away
    b.being.x = 25; // odd
    w.advance(0.25);
    assert.deepEqual(log, ['leave 1 h', 'leave 2 h']);
  });

  test('another map is out of the zone', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    const a = w.join(1, 10, 10);
    z.add(w.run, logged('box', { box: [0, 0, 20, 20] }, log, { inside: undefined }));
    w.advance(0.25);
    a.being.map = 1;
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h', 'leave 1 h']);
  });

  test('outside: told each look for one out of it, never in before, until they are back', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    const a = w.join(1, 50, 50); // outside from the start
    const b = w.join(2, 5, 5);
    let sendBack = false;
    z.add(
      w.run,
      logged('field', { box: [0, 0, 20, 20] }, log, {
        inside: undefined,
        outside: (_r: Run, who: Being, h: GameHolder | undefined) => {
          log.push(`outside ${who.serial}${h ? ' h' : ''}`);
          if (sendBack) Object.assign(a.being, { x: 10, y: 10 });
        },
      }),
    );
    w.advance(0.25);
    assert.deepEqual(log, ['enter 2 h', 'outside 1 h']);
    w.advance(0.25);
    assert.deepEqual(log.slice(2), ['outside 1 h']); // asked again: the last send failed
    sendBack = true;
    w.advance(0.25);
    w.advance(0.25);
    assert.deepEqual(log.slice(3), ['outside 1 h', 'enter 1 h']);
    log.length = 0;
    b.being.dead = true; // the dead in it are neither in it nor outside
    w.advance(0.25);
    assert.deepEqual(log, ['leave 2 h']);
    b.being.map = 1; // but off the map they are outside, alive or dead
    w.advance(0.25);
    assert.deepEqual(log, ['leave 2 h', 'outside 2 h']);
    log.length = 0;
    b.being.gone = true; // gone from the world: neither
    w.advance(0.25);
    assert.deepEqual(log, []);
  });

  test('once: the first one in sets it off, and it is gone', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    w.join(1, 5, 5);
    w.join(2, 5, 6);
    z.add(w.run, logged('rune', { box: [0, 0, 10, 10] }, log, { once: true }));
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h', 'inside 1']);
    w.advance(1);
    assert.equal(log.length, 2);
    assert.equal(w.parts[0]!.line!(w.run), null);
  });

  test('creatures the game lists set it off, with no holder', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    w.join(1, 50, 50);
    const foe = w.being(90, 0, 0);
    const listed: FakeBeing[] = [foe];
    z.add(
      w.run,
      logged('gate', { box: [50, 50, 3, 1] }, log, {
        inside: undefined,
        who: () => listed as unknown as Being[],
      }),
    );
    w.advance(0.25);
    assert.deepEqual(log, []); // the one on the run stands in it, but is not listed
    foe.x = 51;
    foe.y = 50;
    w.advance(0.25);
    assert.deepEqual(log, ['enter 90']);
    listed.length = 0; // no longer listed: out
    w.advance(0.25);
    assert.deepEqual(log, ['enter 90', 'leave 90']);
  });

  test('one leaving the run leaves at once; dying or going out of the world at the next look', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    const a = w.join(1, 1, 1);
    const b = w.join(2, 2, 2);
    const c = w.join(3, 3, 3);
    z.add(w.run, logged('one', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    z.add(w.run, logged('two', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    w.advance(0.25);
    log.length = 0;
    w.leave(a.holder);
    assert.deepEqual(log, ['leave 1 h', 'leave 1 h']);
    log.length = 0;
    b.being.dead = true;
    c.being.gone = true;
    w.advance(0.25);
    assert.deepEqual(log, ['leave 2 h', 'leave 3 h', 'leave 2 h', 'leave 3 h']);
    log.length = 0;
    // Brought back to life inside, one comes in again.
    b.being.dead = false;
    w.advance(0.25);
    assert.deepEqual(log, ['enter 2 h', 'enter 2 h']);
  });

  test('a zone taken away, or the run ended, tells no one of leaving', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    w.join(1, 1, 1);
    z.add(w.run, logged('one', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    z.add(w.run, logged('two', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    w.advance(0.25);
    log.length = 0;
    assert.equal(z.remove(w.run, 'one'), true);
    assert.equal(z.remove(w.run, 'one'), false);
    let fired = 0;
    z.after(w.run, 1, () => fired++);
    w.end();
    w.advance(5);
    assert.deepEqual(log, []);
    assert.equal(fired, 0);
    assert.equal(w.parts[0]!.line!(w.run), null);
    // Nothing more is taken up for a run ending.
    z.add(w.run, logged('three', { box: [0, 0, 10, 10] }, log));
    assert.equal(w.parts[0]!.view!(w.run), null);
  });

  test('watch: told once as it dies, once as it is gone', () => {
    const w = world();
    const z = make(w);
    const slain: string[] = [];
    const lich = w.being(80, 0, 0);
    const imp = w.being(81, 0, 0);
    z.watch(w.run, lich as unknown as Being, () => slain.push('lich'));
    z.watch(w.run, imp as unknown as Being, () => slain.push('imp'));
    const stop = z.watch(w.run, imp as unknown as Being, () => slain.push('never'));
    stop();
    w.advance(1);
    assert.deepEqual(slain, []);
    lich.dead = true;
    w.advance(0.25);
    lich.gone = true;
    w.advance(0.25);
    assert.deepEqual(slain, ['lich']);
    imp.gone = true;
    w.advance(1);
    assert.deepEqual(slain, ['lich', 'imp']);
    assert.equal(w.parts[0]!.line!(w.run), null);
  });

  test('after and every by the run’s clock, held while the field holds still', () => {
    const w = world();
    let still = false;
    const z = make(w, { still: () => still });
    const fired: string[] = [];
    z.after(w.run, 1, () => fired.push('after'));
    z.every(w.run, 0.5, () => fired.push('every'));
    const off = z.after(w.run, 0.75, () => fired.push('called off'));
    off();
    w.advance(0.5);
    assert.deepEqual(fired, ['every']);
    still = true;
    w.advance(10);
    assert.deepEqual(fired, ['every']);
    still = false;
    w.advance(0.25); // the run's clock at 0.75
    assert.deepEqual(fired, ['every']);
    w.advance(0.25); // at 1
    assert.deepEqual(fired, ['every', 'after', 'every']);
    w.advance(1);
    assert.deepEqual(fired, ['every', 'after', 'every', 'every', 'every']);
    assert.equal(w.parts[0]!.line!(w.run), '1 timer');
  });

  test('nothing is set off while the field holds still', () => {
    const w = world();
    let still = true;
    const z = make(w, { still: () => still });
    const log: string[] = [];
    w.join(1, 1, 1);
    z.add(w.run, logged('box', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    w.advance(1);
    assert.deepEqual(log, []);
    still = false;
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h']);
  });

  test('pace false: only the game’s own check looks, by the time gone by', () => {
    const w = world();
    const z = make(w, { pace: false });
    const log: string[] = [];
    const fired: string[] = [];
    w.join(1, 1, 1);
    z.add(w.run, logged('box', { box: [0, 0, 10, 10] }, log));
    z.after(w.run, 2, () => fired.push('after'));
    w.advance(5);
    assert.deepEqual(log, []);
    assert.deepEqual(fired, []);
    z.check(w.run);
    assert.deepEqual(log, ['enter 1 h', 'inside 1']);
    assert.deepEqual(fired, ['after']);
  });

  test('the part’s line and view', () => {
    const w = world();
    const z = make(w);
    w.join(1, 1, 1);
    w.join(2, 2, 2);
    assert.equal(w.parts[0]!.name, 'zones');
    assert.equal(w.parts[0]!.line!(w.run), null);
    z.add(w.run, { key: 'a', area: { box: [0, 0, 10, 10] } });
    z.add(w.run, { key: 'b', area: { box: [2, 2, 1, 1] } });
    z.watch(w.run, w.being(70, 0, 0) as unknown as Being, () => {});
    z.after(w.run, 5, () => {});
    z.every(w.run, 5, () => {});
    z.after(w.run, 9, () => {});
    w.advance(0.25);
    assert.equal(w.parts[0]!.line!(w.run), '2 zones, 1 creature watched, 3 timers');
    assert.deepEqual(w.parts[0]!.view!(w.run), {
      zones: [
        { key: 'a', inside: 2 },
        { key: 'b', inside: 1 },
      ],
      watched: 1,
      timers: 3,
    });
  });

  test('a zone added in place of one of the same key; one taking itself away stops its look', () => {
    const w = world();
    const z = make(w);
    const log: string[] = [];
    w.join(1, 1, 1);
    w.join(2, 1, 2);
    z.add(w.run, logged('k', { box: [0, 0, 10, 10] }, log, { inside: undefined }));
    w.advance(0.25);
    assert.deepEqual(log, ['enter 1 h', 'enter 2 h']);
    log.length = 0;
    z.add(w.run, {
      key: 'k',
      area: { box: [0, 0, 10, 10] },
      enter: (run, who) => {
        log.push(`new ${who.serial}`);
        z.remove(run, 'k');
      },
    });
    w.advance(0.25);
    assert.deepEqual(log, ['new 1']);
  });
});
