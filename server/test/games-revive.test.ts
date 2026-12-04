import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { revive, type ReviveSpec } from '../scripts/game/games/_revive.ts';

/** A game's clock and the little of the world falling and reviving touch, with one run on it. */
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
    later: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
    standableZ: () => 0,
    lineOfSight: () => true,
    effect: () => {},
    soundAt: () => {},
  } as unknown as Engine;
  type Person = Omit<Being, 'x'> & { x: number; told: string[]; frozen: boolean; body: number };
  const beings = new Map<number, Person>();
  const person = (serial: number, x: number, y: number) => {
    const one = {
      serial,
      name: `Person ${serial}`,
      x,
      y,
      z: 0,
      map: 0,
      hits: 50,
      facing: 0,
      gone: false,
      dead: false,
      ghostBody: 0x192,
      body: 0x190,
      frozen: false,
      told: [] as string[],
      tell(words: string) {
        this.told.push(words);
      },
      setBody(body?: number) {
        this.body = body ?? 0x190;
      },
      setFrozen(on: boolean) {
        this.frozen = on;
      },
    };
    beings.set(serial, one as unknown as Person);
    return beings.get(serial)!;
  };
  const shard = { being: (serial: number) => beings.get(serial) } as unknown as Shard;
  const tools = {
    engine,
    shard,
    every: (seconds: number, run: () => void) =>
      void timers.push({ at: now + seconds, every: seconds, run }),
    after: (seconds: number, run: () => void) => {
      const timer = { at: now + seconds, run };
      timers.push(timer);
      return () => timers.splice(timers.indexOf(timer), 1);
    },
  } as unknown as SystemTools;

  type Run = GameRun<GameHolder>;
  const run: Run = {
    id: 1,
    field: { number: 1 },
    instance: { room: { map: 0 } } as unknown as Run['instance'],
    holders: [],
    began: 0,
    ending: false,
  };
  const runs = new Map([[1, run]]);
  const parts: GamePart<Run, GameHolder>[] = [];
  const endings: string[] = [];
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    end: (r: Run, outcome: string) => {
      r.ending = true;
      endings.push(outcome);
      for (const h of r.holders) h.left ??= outcome;
      for (const part of parts) part.ended?.(r);
      runs.delete(r.id);
    },
    leave: (r: Run, holder: GameHolder, outcome: string) => {
      holder.left = outcome;
      for (const part of parts) part.left?.(r, holder);
    },
  } as unknown as Game<Run, GameHolder, string> & {
    leave(r: Run, holder: GameHolder, outcome: string): void;
  };
  const join = (serial: number, x: number, y: number) => {
    const being = person(serial, x, y);
    const holder: GameHolder = { serial, name: being.name, owner: `account ${serial}` };
    run.holders.push(holder);
    return { being, holder };
  };
  return { g, run, join, advance, parts, endings };
}

const make = (
  w: ReturnType<typeof world>,
  more: Partial<ReviveSpec<GameRun<GameHolder>, GameHolder, string>> = {},
) => revive(w.g, { lost: 'fallen', ...more });

describe('falling and reviving', () => {
  test('one who falls is a ghost held fast, told a companion can raise them, and shown on the panel', () => {
    const w = world();
    const fell: number[] = [];
    const r = make(w, { fell: (_run, h) => fell.push(h.serial) });
    const a = w.join(1, 10, 10);
    w.join(2, 20, 20);
    r.fall(w.run, a.holder);
    assert.equal(r.down(w.run, 1), true);
    assert.equal(a.being.body, 0x192);
    assert.equal(a.being.frozen, true);
    assert.deepEqual(a.being.told, [
      'You have fallen. A companion standing beside you for three seconds raises you.',
    ]);
    assert.deepEqual(fell, [1]);
    assert.deepEqual(
      r.standing(w.run).map((h) => h.serial),
      [2],
    );
    const part = w.parts.find((p) => p.name === 'revive')!;
    assert.equal(part.line!(w.run), '1 fallen');
    assert.deepEqual(part.view!(w.run), { fallen: [{ serial: 1, name: 'Person 1', raising: 0 }] });
    // Falling again changes nothing.
    r.fall(w.run, a.holder);
    assert.deepEqual(fell, [1]);
  });

  test('a companion beside them for three seconds raises them; stepping away begins it again', () => {
    const w = world();
    const rose: string[] = [];
    const r = make(w, { rose: (_run, h, _who, why) => rose.push(`${h.serial} ${why}`) });
    const a = w.join(1, 10, 10);
    const b = w.join(2, 11, 11);
    r.fall(w.run, a.holder);
    w.advance(2);
    assert.ok(r.raising(w.run, 1) > 0.5 && r.raising(w.run, 1) < 1);
    // Away before it is done: the raising is lost.
    b.being.x = 15;
    w.advance(0.5);
    assert.equal(r.raising(w.run, 1), 0);
    b.being.x = 10;
    w.advance(2.5);
    assert.equal(r.down(w.run, 1), true);
    w.advance(0.75);
    assert.equal(r.down(w.run, 1), false);
    assert.deepEqual(rose, ['1 raised']);
    assert.equal(a.being.body, 0x190);
    assert.equal(a.being.frozen, false);
    assert.equal(a.being.told.at(-1), 'You are raised, and fight on!');
  });

  test('nothing is raised while the field holds still', () => {
    const w = world();
    let still = true;
    const r = make(w, { still: () => still });
    const a = w.join(1, 10, 10);
    w.join(2, 10, 11);
    r.fall(w.run, a.holder);
    w.advance(5);
    assert.equal(r.down(w.run, 1), true);
    assert.equal(r.raising(w.run, 1), 0);
    still = false;
    w.advance(3.25);
    assert.equal(r.down(w.run, 1), false);
  });

  test('every one fallen: the run is lost a moment after the last falls', () => {
    const w = world();
    const r = make(w);
    const a = w.join(1, 10, 10);
    const b = w.join(2, 30, 30);
    r.fall(w.run, a.holder);
    r.fall(w.run, b.holder);
    assert.equal(w.run.ending, true);
    w.advance(1.4);
    assert.deepEqual(w.endings, []);
    w.advance(0.2);
    assert.deepEqual(w.endings, ['fallen']);
    // The run's end gives them their bodies back, and lets them go.
    assert.equal(a.being.body, 0x190);
    assert.equal(b.being.frozen, false);
  });

  test('alone on the run, the fall is told plainly; the game raises one with its own reason', () => {
    const w = world();
    const rose: string[] = [];
    const r = make(w, { rose: (_run, _h, _who, why) => rose.push(why), pause: 10 });
    const a = w.join(1, 10, 10);
    r.fall(w.run, a.holder);
    assert.deepEqual(a.being.told, ['You have fallen.']);
    r.rise(w.run, a.holder, 'ankh');
    assert.deepEqual(rose, ['ankh']);
    // Rising one who stands does nothing.
    r.rise(w.run, a.holder);
    assert.deepEqual(rose, ['ankh']);
  });

  test('the last standing leaves: those fallen lose the run; one fallen who leaves is let go', () => {
    const w = world();
    const r = make(w);
    const a = w.join(1, 10, 10);
    const b = w.join(2, 11, 10);
    w.join(3, 12, 10);
    r.fall(w.run, a.holder);
    w.g.leave(w.run, a.holder, 'gave up');
    assert.equal(a.being.body, 0x190);
    assert.equal(a.being.frozen, false);
    assert.equal(w.run.ending, false);
    r.fall(w.run, b.holder);
    assert.equal(w.run.ending, false);
    w.g.leave(w.run, w.run.holders[2]!, 'gave up');
    assert.equal(w.run.ending, true);
    w.advance(2);
    assert.deepEqual(w.endings, ['fallen']);
  });

  test('a game that ticks raising itself, with words, reach and time of its own and no ghost or holding', () => {
    const w = world();
    const r = make(w, {
      pace: false,
      seconds: 2,
      range: 2,
      ghost: false,
      freeze: false,
      words: { fallen: 'Down!', raised: false },
    });
    const a = w.join(1, 10, 10);
    w.join(2, 12, 10);
    r.fall(w.run, a.holder);
    assert.equal(a.being.body, 0x190);
    assert.equal(a.being.frozen, false);
    assert.deepEqual(a.being.told, ['Down!']);
    w.advance(5);
    assert.equal(r.down(w.run, 1), true);
    r.tick(w.run, 1);
    r.tick(w.run, 1);
    assert.equal(r.down(w.run, 1), false);
    assert.deepEqual(a.being.told, ['Down!']);
  });

  test('the default words follow the time and reach', () => {
    const w = world();
    const r = make(w, { seconds: 5, range: 3 });
    const a = w.join(1, 10, 10);
    w.join(2, 30, 30);
    r.fall(w.run, a.holder);
    assert.deepEqual(a.being.told, [
      'You have fallen. A companion standing within three tiles of you for five seconds raises you.',
    ]);
  });
});
