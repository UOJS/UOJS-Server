import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Sheet } from '../scripts/game/_ui/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { huds, showResult, type HudsSpec } from '../scripts/game/games/_huds.ts';

/**
 * The run's own window (games/_huds.ts): open for each one on a run, drawn again every second and
 * when the game says, answered by the game or by giving up, and let go as they leave or the run ends.
 */

type Press = 'give up' | 'build';
/** A window shown: to whom, what it showed, how it is answered, and whether it was taken away. */
interface Shown {
  serial: number;
  label: string;
  then(answer: { pressed: Press } | undefined): void;
  taken: boolean;
}

function world() {
  let now = 0;
  const timers: { at: number; run: () => void }[] = [];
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
    later: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
  } as unknown as Engine;
  const redrawn: number[] = [];
  const beings = new Map<number, Being>();
  const person = (serial: number) => {
    const one = {
      serial,
      name: `Person ${serial}`,
      engine,
      redraw: () => void redrawn.push(serial),
    } as unknown as Being;
    beings.set(serial, one);
    return one;
  };
  const shard = { being: (serial: number) => beings.get(serial) } as unknown as Shard;
  const tools = {
    engine,
    shard,
    after: (seconds: number, run: () => void) => void timers.push({ at: now + seconds, run }),
  } as unknown as SystemTools;

  const shown: Shown[] = [];
  /** A window as the library's `live` sees one: its kind, and how it is shown. */
  const sheet = (label: string): Sheet<Press> =>
    ({
      options: { kind: 7 },
      showThen(who: Being, then: Shown['then']) {
        const one: Shown = { serial: who.serial, label, then, taken: false };
        shown.push(one);
        return () => {
          if (one.taken) return;
          one.taken = true;
          then(undefined);
        };
      },
    }) as unknown as Sheet<Press>;

  type Run = GameRun<GameHolder>;
  const run: Run = {
    id: 1,
    field: { number: 1 },
    instance: {} as Run['instance'],
    holders: [],
    began: 0,
    ending: false,
  };
  const parts: GamePart<Run, GameHolder>[] = [];
  const gaveUp: string[] = [];
  const g = {
    tools,
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    giveUp: (_r: Run, holder: GameHolder) => void gaveUp.push(holder.name),
    leave: (r: Run, holder: GameHolder, outcome: string) => {
      holder.left = outcome;
      for (const part of parts) part.left?.(r, holder);
    },
    end: (r: Run, outcome: string) => {
      r.ending = true;
      for (const h of r.holders) h.left ??= outcome;
      for (const part of parts) part.ended?.(r);
    },
  } as unknown as Game<Run, GameHolder, string> & {
    leave(r: Run, holder: GameHolder, outcome: string): void;
    end(r: Run, outcome: string): void;
  };
  const join = (serial: number): GameHolder => {
    person(serial);
    const holder: GameHolder = { serial, name: `Person ${serial}`, owner: `account ${serial}` };
    run.holders.push(holder);
    return holder;
  };
  /** The window each holder has open now (the last shown them, not taken away nor answered). */
  const showing = (serial: number): Shown | undefined =>
    shown.filter((one) => one.serial === serial).at(-1);
  return { g, run, join, advance, shown, sheet, showing, gaveUp, redrawn, parts };
}

const make = (
  w: ReturnType<typeof world>,
  more: Partial<HudsSpec<GameRun<GameHolder>, GameHolder, Press>> = {},
) => {
  let drawn = 0;
  const hud = huds(w.g, {
    draw: (_run, holder) => w.sheet(`${holder.name} ${++drawn}`),
    ...more,
  });
  return { hud, drawn: () => drawn };
};

describe('the run’s own window', () => {
  test('opened for one on the run, and drawn again every second', () => {
    const w = world();
    const a = w.join(1);
    const { hud, drawn } = make(w);
    hud.open(w.run, a);
    assert.equal(drawn(), 1);
    assert.equal(hud.isOpen(a), true);
    w.advance(3);
    assert.equal(drawn(), 4);
  });

  test('its own pace, where the game gives one', () => {
    const w = world();
    const a = w.join(1);
    const { hud, drawn } = make(w, { every: 2 });
    hud.open(w.run, a);
    w.advance(5);
    assert.equal(drawn(), 3);
  });

  test('opened again: closed and opened anew, or drawn again in place (`reuse`)', () => {
    const w = world();
    const a = w.join(1);
    const anew = make(w);
    anew.hud.open(w.run, a);
    const first = w.showing(1)!;
    anew.hud.open(w.run, a);
    assert.equal(first.taken, true, 'the old one taken away');
    const w2 = world();
    const b = w2.join(2);
    const reused = make(w2, { reuse: true });
    reused.hud.open(w2.run, b);
    const before = w2.showing(2)!;
    reused.hud.open(w2.run, b);
    assert.equal(
      before.taken,
      false,
      'drawn over in place: the client puts the new one where it was',
    );
    assert.equal(w2.shown.length, 2);
    // Once closed, `reuse` opens a fresh one.
    w2.showing(2)!.then(undefined);
    reused.hud.open(w2.run, b);
    assert.equal(w2.shown.length, 3);
    assert.equal(reused.hud.isOpen(b), true);
  });

  test('redrawn for the whole run: those open; with `reopen`, those closed by their holder too', () => {
    const w = world();
    const a = w.join(1);
    const b = w.join(2);
    const { hud } = make(w);
    hud.open(w.run, a);
    hud.open(w.run, b);
    w.showing(2)!.then(undefined); // closed by its holder
    const count = w.shown.length;
    hud.redraw(w.run);
    assert.deepEqual(
      w.shown.slice(count).map((one) => one.serial),
      [1],
    );
    hud.redraw(w.run, { reopen: true });
    assert.deepEqual(
      w.shown.slice(count + 1).map((one) => one.serial),
      [1, 2],
    );
    assert.equal(hud.isOpen(b), true);
  });

  test('Give up asks them to give up, whatever was pressed, where the game does not answer', () => {
    const w = world();
    const a = w.join(1);
    const { hud } = make(w);
    hud.open(w.run, a);
    w.showing(1)!.then({ pressed: 'give up' });
    assert.deepEqual(w.gaveUp, ['Person 1']);
    assert.equal(hud.isOpen(a), true, 'drawn again after');
  });

  test("the game's own answers, with who pressed", () => {
    const w = world();
    const a = w.join(1);
    const pressed: [string, Press, number][] = [];
    const { hud } = make(w, {
      answer: (_run, holder, press, who) => void pressed.push([holder.name, press, who.serial]),
    });
    hud.open(w.run, a);
    w.showing(1)!.then({ pressed: 'build' });
    assert.deepEqual(pressed, [['Person 1', 'build', 1]]);
    assert.deepEqual(w.gaveUp, []);
  });

  test('closed as they leave, and let go: never drawn nor answered for one who has left', () => {
    const w = world();
    const a = w.join(1);
    const b = w.join(2);
    const { hud, drawn } = make(w);
    hud.open(w.run, a);
    hud.open(w.run, b);
    const theirs = w.showing(1)!;
    w.g.leave(w.run, a, 'gave up');
    assert.equal(theirs.taken, true);
    assert.equal(hud.isOpen(a), false);
    const before = drawn();
    w.advance(2);
    assert.equal(drawn(), before + 2, 'only the one still on it');
    theirs.then({ pressed: 'give up' });
    assert.deepEqual(w.gaveUp, []);
  });

  test('closed by the game itself (as it sends them home), then again by leaving: once', () => {
    const w = world();
    const a = w.join(1);
    const { hud } = make(w);
    hud.open(w.run, a);
    hud.close(a);
    assert.equal(w.showing(1)!.taken, true);
    w.g.leave(w.run, a, 'gave up');
    assert.equal(w.shown.length, 1);
  });

  test('the run ending: not drawn while it ends unless `whileEnding`, and all closed at its end', () => {
    const w = world();
    const a = w.join(1);
    const { hud, drawn } = make(w);
    hud.open(w.run, a);
    w.run.ending = true;
    w.advance(1);
    assert.equal(drawn(), 1, 'its end begun: drawn no more');
    assert.equal(hud.isOpen(a), false);

    const w2 = world();
    const b = w2.join(2);
    const kept = make(w2, { whileEnding: true });
    kept.hud.open(w2.run, b);
    w2.run.ending = true;
    w2.advance(2);
    assert.equal(kept.drawn(), 3, 'drawn on until they are sent home');
    w2.g.end(w2.run, 'dawn');
    assert.equal(w2.showing(2)!.taken, true);
    assert.equal(kept.hud.isOpen(b), false);
    w2.advance(2);
    assert.equal(kept.drawn(), 3);
  });

  test('one not in the world has none', () => {
    const w = world();
    const ghost: GameHolder = { serial: 99, name: 'Nobody', owner: 'x' };
    w.run.holders.push(ghost);
    const { hud, drawn } = make(w);
    hud.open(w.run, ghost);
    assert.equal(drawn(), 0);
    assert.equal(hud.isOpen(ghost), false);
  });
});

describe('the reckoning, shown at home', () => {
  test('the moment after; drawn again with what they carry when something new was handed over', () => {
    const w = world();
    w.join(1);
    showResult(w.g, 1, () => w.sheet('reckoning'), true);
    assert.equal(w.shown.length, 0, 'not yet: they are on their way home');
    w.advance(0);
    assert.deepEqual(
      w.shown.map((one) => one.label),
      ['reckoning'],
    );
    assert.deepEqual(w.redrawn, [1]);
    // Its button closes it.
    w.shown[0]!.then({ pressed: 'give up' });
    assert.equal(w.shown.length, 1);
    showResult(w.g, 1, () => w.sheet('again'));
    w.advance(0);
    assert.deepEqual(w.redrawn, [1]);
    showResult(w.g, 42, () => w.sheet('nobody'));
    w.advance(0);
    assert.equal(w.shown.length, 2);
  });
});
