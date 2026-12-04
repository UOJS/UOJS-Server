import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { levels, type LevelsSpec } from '../scripts/game/games/_levels.ts';
import type { Pick, PickOffer, Picks } from '../scripts/game/games/_picks.ts';

type Run = GameRun<GameHolder>;

/** Britannian Survivors' curve: the experience each level takes. */
const experienceFor = (level: number): number => {
  if (level < 20) return 5 + (level - 1) * 10;
  if (level < 40) return 195 + (level - 20) * 13;
  return 455 + (level - 40) * 16;
};

/** A game with one run of two, as levels see it. */
function world() {
  const engine = {
    now: () => 0,
    attempt: <T>(_label: string, call: () => T) => call(),
  } as unknown as Engine;
  const emitted: [string, unknown][] = [];
  const shard = {
    emit: (type: string, payload: unknown) => void emitted.push([type, payload]),
  } as unknown as Shard;
  const tools = { engine, shard } as unknown as SystemTools;
  const parts: GamePart<Run>[] = [];
  const holders: GameHolder[] = [
    { serial: 1, name: 'Ann', owner: 'a' },
    { serial: 2, name: 'Bob', owner: 'b' },
  ];
  const run: Run = {
    id: 1,
    field: { number: 2 },
    instance: {} as Run['instance'],
    holders,
    began: 0,
    ending: false,
  };
  const runs = new Map([[1, run]]);
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    holderOf: (serial: number) => {
      const holder = run.holders.find((h) => h.serial === serial && !h.left);
      return holder && runs.has(1) ? { run, holder } : undefined;
    },
  } as unknown as Game<Run, GameHolder, string>;
  const leave = (holder: GameHolder): void => {
    holder.left = 'gave up';
    for (const part of parts) part.left?.(run, holder);
  };
  const end = (): void => {
    run.ending = true;
    for (const part of parts) part.ended?.(run);
    runs.delete(1);
  };
  return { g, run, holders, parts, emitted, leave, end };
}

/** Survivors' way: told as each rises (a sound), then each offered by the game's own window. */
function survivors(w: ReturnType<typeof world>, more: Partial<LevelsSpec<Run, GameHolder>> = {}) {
  const log: string[] = [];
  const l = levels(w.g, {
    curve: experienceFor,
    rose: (_run, h, n) => void log.push(`rose ${h.name} ${n}`),
    offer: (_run, h) => void log.push(`offer ${h.name}`),
    ...more,
  });
  return { l, log };
}

describe('levels', () => {
  test("the party's: gathered to the curve, the rest carried on, many at once", () => {
    const w = world();
    const { l, log } = survivors(w);
    assert.equal(l.level(w.run), 1);
    assert.equal(l.need(w.run), 5);
    assert.equal(l.gain(w.run, 4), 0);
    assert.deepEqual(log, []);
    assert.equal(l.gain(w.run, 1), 1);
    assert.equal(l.level(w.run), 2);
    assert.equal(l.experience(w.run), 0);
    assert.equal(l.need(w.run), 15);
    // Everyone told first, then everyone offered.
    assert.deepEqual(log, ['rose Ann 1', 'rose Bob 1', 'offer Ann', 'offer Bob']);
    log.length = 0;
    // 15 + 25 + 35 = 75 to rise three, 6 over.
    assert.equal(l.gain(w.run, 81), 3);
    assert.equal(l.level(w.run), 5);
    assert.equal(l.experience(w.run), 6);
    assert.deepEqual(log, ['rose Ann 3', 'rose Bob 3', 'offer Ann', 'offer Bob']);
    assert.equal(l.pending(w.run, w.holders[0]!), 4);
    // Either holder's level is the party's.
    assert.equal(l.level(w.run, w.holders[1]), 5);
  });

  test('the curve past its bends, as the game has it', () => {
    const w = world();
    const { l } = survivors(w);
    let sum = 0;
    for (let level = 1; level < 45; level++) sum += experienceFor(level);
    assert.equal(l.gain(w.run, sum + 3), 44);
    assert.equal(l.level(w.run), 45);
    assert.equal(l.experience(w.run), 3);
    assert.equal(l.need(w.run), 455 + 5 * 16);
  });

  test('levels given outright, the experience kept; nothing for none', () => {
    const w = world();
    const { l, log } = survivors(w);
    l.gain(w.run, 3);
    l.give(w.run, 2);
    assert.equal(l.level(w.run), 3);
    assert.equal(l.experience(w.run), 3);
    assert.deepEqual(log, ['rose Ann 2', 'rose Bob 2', 'offer Ann', 'offer Bob']);
    log.length = 0;
    l.give(w.run, 0);
    assert.deepEqual(log, []);
  });

  test('waiting levels: counted, taken one by one, let go as one leaves', () => {
    const w = world();
    const { l } = survivors(w);
    const [ann, bob] = w.holders as [GameHolder, GameHolder];
    l.give(w.run, 2);
    assert.equal(l.pending(w.run, ann), 2);
    assert.equal(l.take(w.run, ann), true);
    assert.equal(l.take(w.run, ann), true);
    assert.equal(l.take(w.run, ann), false);
    assert.equal(l.pending(w.run, ann), 0);
    assert.equal(l.pending(w.run, bob), 2);
    w.leave(bob);
    assert.equal(l.pending(w.run, bob), 0);
    // One gone does not rise with the party.
    l.give(w.run, 1);
    assert.equal(l.pending(w.run, bob), 0);
    assert.equal(l.pending(w.run, ann), 1);
  });

  test('those who rise: as the game says', () => {
    const w = world();
    const { l, log } = survivors(w, { who: (run) => run.holders.slice(1) });
    l.give(w.run, 1);
    assert.deepEqual(log, ['rose Bob 1', 'offer Bob']);
  });

  test("the library's picks: one offer a level, the level taken as it is settled", () => {
    const w = world();
    const offers: { holder: GameHolder; offer: PickOffer<Run, GameHolder, Pick> }[] = [];
    const fake: Picks<Run, GameHolder> = {
      offer: (_run, holder, offer) => void offers.push({ holder, offer: offer as never }),
      choosing: () => [],
      waiting: () => 0,
      clear: () => undefined,
    };
    const chosen: string[] = [];
    const l = levels(w.g, {
      curve: () => 10,
      picks: {
        picks: fake,
        choices: (_run, h) => [{ key: `gift-${h.name}`, name: 'A gift' }],
        then: (run, h, choice, how) =>
          void chosen.push(`${h.name} ${choice?.key} ${how} ${l.pending(run, h)}`),
        title: 'Choose a gift',
        words: 'The party has risen a level.',
      },
    });
    l.gain(w.run, 25);
    assert.equal(offers.length, 4, 'two levels for each of two');
    assert.deepEqual(
      offers.map((o) => o.holder.name),
      ['Ann', 'Ann', 'Bob', 'Bob'],
    );
    const first = offers[0]!.offer;
    assert.equal(first.title, 'Choose a gift');
    assert.equal(first.words, 'The party has risen a level.');
    const choices = (first.choices as (r: Run, h: GameHolder) => readonly Pick[])(
      w.run,
      w.holders[0]!,
    );
    assert.equal(choices[0]!.key, 'gift-Ann');
    first.then(choices[0], 'chosen');
    offers[2]!.offer.then(undefined, 'none');
    assert.deepEqual(chosen, ['Ann gift-Ann chosen 1', 'Bob undefined none 1']);
  });

  test('each their own: one rises alone', () => {
    const w = world();
    const [ann, bob] = w.holders as [GameHolder, GameHolder];
    const { l, log } = survivors(w, { per: 'holder', start: 0, curve: () => 10 });
    assert.equal(l.level(w.run, ann), 0);
    assert.equal(l.gain(w.run, 25, ann), 2);
    assert.equal(l.level(w.run, ann), 2);
    assert.equal(l.experience(w.run, ann), 5);
    assert.equal(l.level(w.run, bob), 0);
    assert.deepEqual(log, ['rose Ann 2', 'offer Ann']);
    assert.equal(l.pending(w.run, bob), 0);
    // Without a holder, no one's own rises.
    log.length = 0;
    l.give(w.run, 1);
    assert.deepEqual(log, []);
  });

  test('an event as levels are risen, if the game names one', () => {
    const w = world();
    const { l } = survivors(w, { event: { name: 'level-up', summary: 'Risen.' } });
    l.gain(w.run, 20);
    assert.deepEqual(w.emitted, [['level-up', { field: 2, level: 3, levels: 2 }]]);
    assert.deepEqual(l.events, { 'level-up': 'Risen.' });
    const each = world();
    const mine = levels(each.g, {
      per: 'holder',
      curve: () => 1,
      event: { name: 'level-up', summary: 's' },
    });
    mine.gain(each.run, 1, each.holders[1]);
    assert.deepEqual(each.emitted, [
      ['level-up', { field: 2, serial: 2, name: 'Bob', level: 2, levels: 1 }],
    ]);
    assert.deepEqual(survivors(world()).l.events, {});
  });

  test('staff give levels: the words, the action; none for one on no run', () => {
    const w = world();
    const { l, log } = survivors(w, {
      staff: { action: { label: 'Give levels', summary: 'Gives levels.' } },
    });
    assert.equal(l.staffGive(2, 2), 'The party on field 2 rises 2 levels, to level 3.');
    assert.deepEqual(log, ['rose Ann 2', 'rose Bob 2', 'offer Ann', 'offer Bob']);
    assert.equal(l.staffGive(1, 1.7), 'The party on field 2 rises 1 level, to level 4.');
    assert.deepEqual(l.staffGive(9, 1), { error: 'There is no run they are on.', status: 404 });
    assert.deepEqual(l.staffGive(1, 0), {
      error: 'Say how many levels: one or more.',
      status: 400,
    });
    const action = l.action!;
    assert.equal(action.person, true);
    assert.equal(action.access, 'gm');
    assert.deepEqual(action.params, {
      levels: { label: 'Levels', type: 'number', min: 1, max: 50 },
    });
    assert.match(String(action.run({ serial: 1, levels: 1 })), /to level 5/);
    assert.deepEqual(action.run({ serial: 9, levels: 1 }), {
      error: 'There is no run they are on.',
      status: 404,
    });

    const own = world();
    const o = levels(own.g, {
      per: 'holder',
      curve: () => 5,
      staff: { none: 'Not in a run.', said: (_r, h, n, level) => `${h!.name} +${n} = ${level}` },
    });
    assert.equal(o.staffGive(1, 3), 'Ann +3 = 4');
    assert.deepEqual(o.staffGive(5, 3), { error: 'Not in a run.', status: 404 });
    assert.equal(o.action, undefined);
  });

  test('on the panel: a line and its numbers; let go as the run ends', () => {
    const w = world();
    const { l } = survivors(w);
    const part = w.parts[0]!;
    assert.equal(part.name, 'levels');
    l.gain(w.run, 7);
    assert.equal(part.line!(w.run), 'level 2');
    assert.deepEqual(part.view!(w.run), { level: 2, experience: 2, need: 15, waiting: 2 });
    w.end();
    assert.equal(l.level(w.run), 1, 'begun again if asked of after the end');

    const each = world();
    const e = levels(each.g, { per: 'holder', curve: () => 1 });
    e.gain(each.run, 2, each.holders[0]);
    const mine = each.parts[0]!;
    assert.equal(mine.line!(each.run), 'Ann level 3, Bob level 1');
    assert.deepEqual(mine.view!(each.run), {
      holders: [
        { serial: 1, name: 'Ann', level: 3, experience: 0, need: 1, waiting: 2 },
        { serial: 2, name: 'Bob', level: 1, experience: 0, need: 1, waiting: 0 },
      ],
    });

    const quiet = world();
    levels(quiet.g, { curve: () => 1, part: false });
    assert.equal(quiet.parts[0]!.view, undefined);
    assert.equal(typeof quiet.parts[0]!.ended, 'function');
  });

  test('a curve of nothing still takes one a level', () => {
    const w = world();
    const l = levels(w.g, { curve: () => 0 });
    assert.equal(l.gain(w.run, 3), 3);
    assert.equal(l.level(w.run), 4);
  });
});
