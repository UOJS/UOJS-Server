import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { ClientMetrics, useClientMetrics } from '../src/world/client-metrics.ts';
import type { WindowAnswer } from '../src/scripting/index.ts';
import {
  checkPreview,
  previewSets,
  themes,
  window,
  text,
  button,
} from '../scripts/game/_ui/index.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import {
  RARITY,
  draw,
  picks,
  type Pick,
  type PickAnswer,
  type Picked,
  type PicksView,
} from '../scripts/game/games/_picks.ts';
import { testMetrics } from './support/test-metrics.ts';

/**
 * The games library's picks (scripts/game/games/_picks.ts): choices drawn by rarity, none twice;
 * an offer shown, chosen, or the first taken as time runs out; one at a time per person, the rest
 * waiting their turn; the field held while anyone chooses; and offers let go as someone leaves or
 * the run ends. With a made-up game: a clock, people who are shown windows, and runs.
 */

let was: ClientMetrics;
before(() => void (was = useClientMetrics(testMetrics())));
after(() => void useClientMetrics(was));

type Holder = GameHolder;
type Run = GameRun<Holder>;

interface Shown {
  kind: number | undefined;
  answer: (pressed: number | undefined) => void;
  open: boolean;
}

function world() {
  let now = 0;
  let timers: { at: number; run: () => void; off: boolean }[] = [];
  const shown = new Map<number, Shown[]>();
  const beings = new Set<number>();
  const parts: GamePart<Run, Holder>[] = [];
  const runs = new Map<number, Run>();
  const engine = {
    now: () => now,
    attempt: <T>(_where: string, call: () => T): T => call(),
    later: (seconds: number, run: () => void) =>
      void timers.push({ at: now + seconds, run, off: false }),
  };
  const being = (serial: number) =>
    beings.has(serial)
      ? {
          serial,
          gone: false,
          engine,
          showThen(
            canvas: { kind?: number },
            then: (answer: WindowAnswer | undefined) => void,
          ): () => void {
            const one: Shown = {
              kind: canvas.kind,
              open: true,
              answer: (pressed) => {
                if (!one.open) return;
                one.open = false;
                then(
                  pressed === undefined
                    ? undefined
                    : { button: `\u0001${pressed}`, text: {}, checked: [] },
                );
              },
            };
            shown.set(serial, [...(shown.get(serial) ?? []), one]);
            // Taken away: told as a close.
            return () => one.answer(undefined);
          },
        }
      : undefined;
  const g = {
    spec: { system: 'test' },
    tools: {
      engine,
      shard: { being },
      after(seconds: number, run: () => void) {
        const timer = { at: now + seconds, run, off: false };
        timers.push(timer);
        return () => void (timer.off = true);
      },
      every() {},
    },
    runs,
    part: (part: GamePart<Run, Holder>) => void parts.push(part),
    end(run: Run) {
      run.ending = true;
      runs.delete(run.id);
      for (const part of parts) part.ended?.(run);
    },
  } as unknown as Game<Run, Holder>;
  const pass = (seconds: number): void => {
    now += seconds;
    const due = timers.filter((t) => t.at <= now && !t.off);
    timers = timers.filter((t) => !due.includes(t));
    for (const t of due) t.run();
  };
  const run = (...serials: number[]): Run => {
    const made = {
      id: runs.size + 1,
      field: { number: 1 },
      instance: {},
      holders: serials.map((serial) => ({ serial, name: `P${serial}`, owner: `a${serial}` })),
      began: 0,
      ending: false,
    } as unknown as Run;
    for (const serial of serials) beings.add(serial);
    runs.set(made.id, made);
    return made;
  };
  const leave = (run: Run, holder: Holder): void => {
    holder.left = 'gave up';
    for (const part of parts) part.left?.(run, holder);
  };
  const open = (serial: number): Shown | undefined =>
    shown
      .get(serial)
      ?.filter((one) => one.open)
      .at(-1);
  return { g, parts, pass, run, leave, open, shown, beings };
}

const POOL: readonly Pick[] = [
  { key: 'a', name: 'A' },
  { key: 'b', name: 'B' },
  { key: 'c', name: 'C', rarity: 'rare' },
  { key: 'd', name: 'D', unlock: 'd-open' },
  { key: 'e', name: 'E', rarity: 'legendary' },
];

describe('drawing choices', () => {
  test('none twice; fewer where the pool has fewer; the locked and the excepted never drawn', () => {
    for (let i = 0; i < 50; i++) {
      const got = draw(POOL, 3, { unlocked: [] }).map((c) => c.key);
      assert.equal(new Set(got).size, 3);
      assert.ok(!got.includes('d'), 'D is locked');
    }
    assert.deepEqual(
      draw(POOL, 9, { unlocked: [] })
        .map((c) => c.key)
        .sort(),
      ['a', 'b', 'c', 'e'],
    );
    // Nothing said of what is unlocked: everything is.
    assert.equal(draw(POOL, 9).length, 5);
    assert.deepEqual(
      draw(POOL, 9, { unlocked: new Set(['d-open']), except: ['a', 'e'] })
        .map((c) => c.key)
        .sort(),
      ['b', 'c', 'd'],
    );
    assert.deepEqual(
      draw(POOL, 9, { unlocked: (unlock) => unlock === 'd-open' })
        .map((c) => c.key)
        .sort(),
      ['a', 'b', 'c', 'd', 'e'],
    );
    assert.deepEqual(draw(POOL, 0), []);
    assert.deepEqual(draw([], 3), []);
  });

  test('by rarity: a common one far more often than a legendary one; a weight of 0 never', () => {
    const counts = new Map<string, number>();
    for (let i = 0; i < 4000; i++) {
      const [one] = draw(POOL, 1);
      counts.set(one!.key, (counts.get(one!.key) ?? 0) + 1);
    }
    const a = counts.get('a') ?? 0;
    const e = counts.get('e') ?? 0;
    assert.ok(a > e * 20, `common ${a}, legendary ${e}`);
    assert.ok(RARITY.common.weight > RARITY.uncommon.weight);
    assert.ok(RARITY.rare.weight > RARITY.legendary.weight);
    const weighted = draw(POOL, 9, { weight: (c) => (c.key === 'b' ? 0 : 1) }).map((c) => c.key);
    assert.ok(!weighted.includes('b'));
  });

  test('the same weights: every choice as likely to be drawn', () => {
    const even = POOL.slice(0, 2).concat({ key: 'f', name: 'F' }, { key: 'g', name: 'G' });
    const counts = new Map<string, number>();
    for (let i = 0; i < 8000; i++)
      for (const one of draw(even, 2)) counts.set(one.key, (counts.get(one.key) ?? 0) + 1);
    for (const [key, n] of counts) assert.ok(Math.abs(n - 4000) < 400, `${key}: ${n}`);
  });

  test('the dice may be the game’s own', () => {
    const rolls = [0, 0.99];
    assert.deepEqual(
      draw(POOL.slice(0, 2), 2, { random: () => rolls.shift()! }).map((c) => c.key),
      ['a', 'b'],
    );
  });
});

describe('offering choices', () => {
  const three = POOL.slice(0, 3);

  test('shown, chosen, handed back; the field held meanwhile; the panel told who is choosing', () => {
    const w = world();
    const pausing: boolean[] = [];
    const shownTo: number[] = [];
    const p = picks(w.g, {
      seconds: 30,
      pausing: (_run, choosing) => void pausing.push(choosing),
      shown: (_run, holder) => void shownTo.push(holder.serial),
    });
    const run = w.run(1, 2);
    const got: [string | undefined, Picked][] = [];
    p.offer(run, run.holders[0]!, {
      choices: three,
      then: (c, how) => void got.push([c?.key, how]),
    });
    assert.ok(w.open(1), 'the window is up');
    assert.equal(w.open(1)!.kind, 0x7ed0);
    assert.deepEqual(pausing, [true]);
    assert.deepEqual(shownTo, [1]);
    assert.deepEqual(
      p.choosing(run).map((h) => h.serial),
      [1],
    );
    assert.equal(w.parts[0]!.line!(run), '1 choosing');
    assert.deepEqual(w.parts[0]!.view!(run), { choosing: ['P1'], waiting: 0 });
    w.open(1)!.answer(1);
    assert.deepEqual(got, [['b', 'chosen']]);
    assert.deepEqual(pausing, [true, false]);
    assert.equal(w.parts[0]!.line!(run), null);
    assert.equal(p.waiting(run, run.holders[0]!), 0);
    // The time it had is called off: nothing more comes of it.
    w.pass(60);
    assert.equal(got.length, 1);
  });

  test('time up: the first is taken, and the window taken away; closed, the same', () => {
    const w = world();
    const p = picks(w.g, { seconds: () => 20 });
    const run = w.run(1);
    const got: [string | undefined, Picked][] = [];
    const then = (c: Pick | undefined, how: Picked) => void got.push([c?.key, how]);
    p.offer(run, run.holders[0]!, { choices: three, then });
    w.pass(19);
    assert.equal(got.length, 0);
    w.pass(1);
    assert.deepEqual(got, [['a', 'lapsed']]);
    assert.equal(w.open(1), undefined);
    p.offer(run, run.holders[0]!, { choices: three, then });
    w.open(1)!.answer(undefined);
    assert.deepEqual(got[1], ['a', 'lapsed']);
  });

  test('one at a time: the next waits its turn, its choices drawn as it is shown', () => {
    const w = world();
    const p = picks(w.g, { seconds: 30 });
    const run = w.run(1);
    const holder = run.holders[0]!;
    const got: string[] = [];
    let drawnAt = -1;
    let n = 0;
    p.offer(run, holder, { choices: three, then: (c) => void got.push(c!.key) });
    p.offer(run, holder, {
      choices: () => {
        drawnAt = n;
        return POOL.slice(3);
      },
      then: (c) => void got.push(c!.key),
      title: 'Another',
    });
    assert.equal(p.waiting(run, holder), 2);
    assert.equal(drawnAt, -1, 'not drawn while it waits');
    n = 1;
    w.open(1)!.answer(2);
    assert.equal(drawnAt, 1);
    assert.equal(p.waiting(run, holder), 1);
    w.open(1)!.answer(0);
    assert.deepEqual(got, ['c', 'd']);
    assert.equal(p.waiting(run, holder), 0);
  });

  test('an offer made from what is handed back is shown next', () => {
    const w = world();
    const p = picks(w.g, { seconds: 30 });
    const run = w.run(1);
    const holder = run.holders[0]!;
    const got: string[] = [];
    let more = 2;
    const offer = (): void =>
      p.offer(run, holder, {
        choices: three,
        then: (c) => {
          got.push(c!.key);
          if (--more > 0) offer();
        },
      });
    offer();
    w.open(1)!.answer(1);
    w.open(1)!.answer(2);
    assert.deepEqual(got, ['b', 'c']);
    assert.equal(w.open(1), undefined);
  });

  test('one who cannot be shown it has the first; nothing to choose from is said so', () => {
    const w = world();
    const p = picks(w.g, { seconds: 30 });
    const run = w.run(1);
    w.beings.delete(1);
    const got: [string | undefined, Picked][] = [];
    const then = (c: Pick | undefined, how: Picked) => void got.push([c?.key, how]);
    p.offer(run, run.holders[0]!, { choices: three, then });
    p.offer(run, run.holders[0]!, { choices: [], then });
    assert.deepEqual(got, [
      ['a', 'unseen'],
      [undefined, 'none'],
    ]);
    assert.deepEqual(p.choosing(run), []);
  });

  test('leaving, or the run ending, lets their offers go: nothing handed back', () => {
    const w = world();
    const pausing: boolean[] = [];
    const p = picks(w.g, { seconds: 30, pausing: (_r, c) => void pausing.push(c) });
    const run = w.run(1, 2);
    const got: string[] = [];
    const then = (c: Pick | undefined) => void got.push(c!.key);
    p.offer(run, run.holders[0]!, { choices: three, then });
    p.offer(run, run.holders[0]!, { choices: three, then });
    p.offer(run, run.holders[1]!, { choices: three, then });
    w.leave(run, run.holders[0]!);
    assert.equal(w.open(1), undefined, 'their window taken away');
    assert.equal(p.waiting(run, run.holders[0]!), 0);
    assert.deepEqual(pausing, [true], 'the other still chooses');
    w.g.end(run, 'ended');
    assert.equal(w.open(2), undefined);
    assert.deepEqual(pausing, [true, false]);
    w.pass(60);
    assert.deepEqual(got, []);
    // An offer to one gone is not made.
    p.offer(run, run.holders[1]!, { choices: three, then });
    assert.equal(w.open(2), undefined);
  });

  test("a game's own window, for the part or for one offer", () => {
    const w = world();
    const titles: string[] = [];
    const own = (title: string) => (view: { title: string; choices: readonly Pick[] }) => {
      titles.push(`${title}: ${view.title}, ${view.choices.length}`);
      return window<{ choose: number }>(
        { width: 200, kind: 0x10 },
        text(view.title),
        view.choices.map((_c, i) => button({ choose: i }, { label: 'Take' })),
      );
    };
    const p = picks(w.g, { seconds: 30, title: 'Pick', window: own('part') });
    const run = w.run(1);
    const got: string[] = [];
    p.offer(run, run.holders[0]!, { choices: three, then: (c) => void got.push(c!.key) });
    assert.equal(w.open(1)!.kind, 0x10);
    w.open(1)!.answer(2);
    p.offer(run, run.holders[0]!, {
      choices: three,
      title: 'An arcana',
      window: own('offer'),
      then: (c) => void got.push(c!.key),
    });
    w.open(1)!.answer(1);
    assert.deepEqual(titles, ['part: Pick, 3', 'offer: An arcana, 3']);
    assert.deepEqual(got, ['c', 'b']);
  });
});

describe('drawing again, banishing and passing over', () => {
  const three = POOL.slice(0, 3);
  /** A game's own window whose buttons are numbered: Take for each, Draw again, Pass, then Banish for each. */
  const numbered = (views: PicksView[]) => (view: PicksView) => {
    views.push(view);
    return window<PickAnswer>(
      { width: 300, kind: 0x20 },
      text(view.title),
      view.choices.map((_c, i) => button<PickAnswer>({ choose: i }, { label: 'Take' })),
      button<PickAnswer>('reroll', { label: 'Again' }),
      button<PickAnswer>('skip', { label: 'Pass' }),
      view.choices.map((_c, i) => button<PickAnswer>({ banish: i }, { label: 'Banish' })),
    );
  };
  /** The game's count of something, and what was done in order. */
  const uses = (n: number, said: string[], name: string) => ({
    left: () => n,
    spend: () => {
      n--;
      said.push(`${name} spent`);
    },
  });

  test('drawn again in place, the count spent and shown; none left and nothing happens', () => {
    const w = world();
    const views: PicksView[] = [];
    const said: string[] = [];
    const p = picks(w.g, { seconds: 30, window: numbered(views) });
    const run = w.run(1);
    const got: [string | undefined, Picked][] = [];
    const draws: string[][] = [];
    const again = [POOL.slice(3, 5), POOL.slice(0, 2)];
    p.offer(run, run.holders[0]!, {
      choices: three,
      reroll: {
        ...uses(1, said, 'reroll'),
        draw: (shown) => {
          draws.push(shown.map((c) => c.key));
          said.push('drawn');
          return again.shift()!;
        },
      },
      then: (c, how) => void got.push([c?.key, how]),
    });
    assert.equal(views[0]!.rerolls, 1);
    assert.equal(views[0]!.banishes, undefined, 'no banishing on this offer');
    assert.equal(views[0]!.skips, undefined);
    const first = w.open(1)!;
    first.answer(3); // Again
    assert.deepEqual(said, ['reroll spent', 'drawn']);
    assert.deepEqual(draws, [['a', 'b', 'c']]);
    assert.deepEqual(
      views[1]!.choices.map((c) => c.key),
      ['d', 'e'],
    );
    assert.equal(views[1]!.rerolls, 0);
    assert.equal(views[1]!.seconds, 30, 'the time to choose said as it was');
    assert.notEqual(w.open(1), first, 'drawn again');
    assert.equal(w.open(1)!.kind, 0x20, 'of the same kind: in place of the one before');
    assert.deepEqual(p.choosing(run).length, 1);
    // None left: shown again as it was, nothing spent or drawn.
    w.open(1)!.answer(2); // Again
    assert.deepEqual(said, ['reroll spent', 'drawn']);
    assert.deepEqual(
      views[2]!.choices.map((c) => c.key),
      ['d', 'e'],
    );
    assert.equal(got.length, 0);
    w.open(1)!.answer(1);
    assert.deepEqual(got, [['e', 'chosen']]);
    assert.equal(w.open(1), undefined);
  });

  test('time runs from when it was first shown, however often drawn again; the first of those shown then taken', () => {
    const w = world();
    const p = picks(w.g, { seconds: 20, window: numbered([]) });
    const run = w.run(1);
    const got: [string | undefined, Picked][] = [];
    p.offer(run, run.holders[0]!, {
      choices: three,
      reroll: { left: () => 5, spend: () => undefined, draw: () => POOL.slice(3) },
      then: (c, how) => void got.push([c?.key, how]),
    });
    w.pass(15);
    w.open(1)!.answer(3);
    w.pass(4);
    assert.equal(got.length, 0);
    w.pass(1);
    assert.deepEqual(got, [['d', 'lapsed']]);
    assert.equal(w.open(1), undefined, 'taken away');
    // Closed by them after drawing again: the same.
    p.offer(run, run.holders[0]!, {
      choices: three,
      reroll: { left: () => 5, spend: () => undefined, draw: () => POOL.slice(3) },
      then: (c, how) => void got.push([c?.key, how]),
    });
    w.open(1)!.answer(3);
    w.open(1)!.answer(undefined);
    assert.deepEqual(got[1], ['d', 'lapsed']);
  });

  test('banished: only those the game allows, the count spent, the game told with the rest, another in its place', () => {
    const w = world();
    const views: PicksView[] = [];
    const said: string[] = [];
    const p = picks(w.g, { seconds: 30, window: numbered(views) });
    const run = w.run(1);
    const got: [string | undefined, Picked][] = [];
    p.offer(run, run.holders[0]!, {
      choices: three,
      banish: {
        ...uses(1, said, 'banish'),
        may: (c) => c.key !== 'c',
        banish: (one, rest) => {
          said.push(`${one.name} banished; ${rest.map((c) => c.key).join(',')} left`);
          return [...rest, POOL[4]!];
        },
      },
      then: (c, how) => void got.push([c?.key, how]),
    });
    assert.equal(views[0]!.banishes, 1);
    assert.deepEqual(views[0]!.banishable, [true, true, false]);
    // C may not be: nothing happens.
    w.open(1)!.answer(7); // Banish C
    assert.deepEqual(said, []);
    assert.equal(views.length, 2, 'shown again as it was');
    w.open(1)!.answer(5); // Banish A
    assert.deepEqual(said, ['banish spent', 'A banished; b,c left']);
    const now = views.at(-1)!;
    assert.deepEqual(
      now.choices.map((c) => c.key),
      ['b', 'c', 'e'],
    );
    assert.equal(now.banishes, 0);
    // None left: nothing happens.
    w.open(1)!.answer(5);
    assert.equal(said.length, 2);
    w.open(1)!.answer(2);
    assert.deepEqual(got, [['e', 'chosen']]);
  });

  test('nothing left after a banish or a draw: settled with nothing', () => {
    const w = world();
    const p = picks(w.g, { seconds: 30, window: numbered([]) });
    const run = w.run(1);
    const got: [string | undefined, Picked][] = [];
    const then = (c: Pick | undefined, how: Picked) => void got.push([c?.key, how]);
    p.offer(run, run.holders[0]!, {
      choices: POOL.slice(0, 1),
      banish: { left: () => 1, spend: () => undefined, banish: () => [] },
      then,
    });
    w.open(1)!.answer(3); // Banish A
    p.offer(run, run.holders[0]!, {
      choices: three,
      reroll: { left: () => 1, spend: () => undefined, draw: () => [] },
      then,
    });
    w.open(1)!.answer(3);
    assert.deepEqual(got, [
      [undefined, 'none'],
      [undefined, 'none'],
    ]);
    assert.equal(w.open(1), undefined);
    assert.deepEqual(p.choosing(run), []);
  });

  test('passed over: the count spent, the reward, then handed back as skipped and the next shown', () => {
    const w = world();
    const views: PicksView[] = [];
    const said: string[] = [];
    const p = picks(w.g, { seconds: 30, window: numbered(views) });
    const run = w.run(1);
    const holder = run.holders[0]!;
    const skip = { ...uses(1, said, 'skip'), passed: () => void said.push('ten shards') };
    const offer = () =>
      p.offer(run, holder, {
        choices: three,
        skip,
        then: (c, how) => void said.push(`then ${c?.key} ${how}`),
      });
    offer();
    offer();
    assert.equal(views[0]!.skips, 1);
    w.open(1)!.answer(4); // Pass
    assert.deepEqual(said, ['skip spent', 'ten shards', 'then undefined skipped']);
    assert.equal(views.length, 2, 'the next offer shown');
    assert.equal(views[1]!.skips, 0);
    // None left: nothing happens.
    w.open(1)!.answer(4);
    assert.equal(said.length, 3);
    assert.equal(views.length, 3);
    w.open(1)!.answer(0);
    assert.deepEqual(said.at(-1), 'then a chosen');
    // A press for what the offer does not allow: nothing happens.
    p.offer(run, holder, { choices: three, then: (c) => void said.push(`then ${c?.key}`) });
    w.open(1)!.answer(3); // Again
    w.open(1)!.answer(4); // Pass
    w.open(1)!.answer(5); // Banish
    assert.equal(views.length, 7);
    w.open(1)!.answer(1);
    assert.equal(said.at(-1), 'then b');
  });

  test('leaving after drawing again: the window up taken away, nothing handed back', () => {
    const w = world();
    const p = picks(w.g, { seconds: 30, window: numbered([]) });
    const run = w.run(1);
    const got: string[] = [];
    p.offer(run, run.holders[0]!, {
      choices: three,
      reroll: { left: () => 3, spend: () => undefined, draw: () => POOL.slice(2) },
      then: (c) => void got.push(c?.key ?? 'none'),
    });
    w.open(1)!.answer(3);
    w.open(1)!.answer(3);
    w.leave(run, run.holders[0]!);
    assert.equal(w.open(1), undefined);
    w.pass(60);
    assert.deepEqual(got, []);
  });

  test("the library's window: Banish under those that may be, Draw again and Pass beneath", () => {
    const w = world();
    const p = picks(w.g, { seconds: 30 });
    const run = w.run(1);
    const said: string[] = [];
    let skips = 1;
    const offer = (banishes: number) =>
      p.offer(run, run.holders[0]!, {
        choices: three,
        reroll: { left: () => 1, spend: () => undefined, draw: () => POOL.slice(2, 5) },
        banish: {
          left: () => banishes,
          spend: () => void banishes--,
          may: (c) => c.key !== 'b',
          banish: (one, rest) => {
            said.push(`banish ${one.key}`);
            return rest;
          },
        },
        skip: { left: () => skips, spend: () => void skips-- },
        then: (c, how) => void said.push(`${c?.key} ${how}`),
      });
    // Its buttons in order: Take A, Banish A, Take B, Take C, Banish C, Draw again, Pass.
    offer(1);
    w.open(1)!.answer(4);
    assert.deepEqual(said, ['banish c']);
    // No banishes left: Take A, Take B, Draw again, Pass.
    w.open(1)!.answer(3);
    assert.deepEqual(said, ['banish c', 'undefined skipped']);
    // None of anything left: only Take for each.
    skips = 0;
    p.offer(run, run.holders[0]!, {
      choices: three,
      skip: { left: () => 0, spend: () => undefined },
      then: (c, how) => void said.push(`${c?.key} ${how}`),
    });
    w.open(1)!.answer(2);
    assert.equal(said.at(-1), 'c chosen');
  });
});

describe('the window of choices', () => {
  test('its previews are laid out without a fault, in every theme', () => {
    const set = previewSets().find((one) => one.window === 'games choice');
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
