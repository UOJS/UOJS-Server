import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Engine, Shard, SystemTools } from '../src/scripting/index.ts';
import type { Game, GamePart, GameHolder, GameRun } from '../scripts/game/games/_api.ts';
import { purse, type PurseSpec } from '../scripts/game/games/_purse.ts';

type Run = GameRun<GameHolder> & { startGold: number };

/** A game with one run of two, as the purse sees it: its parts, its runs and the shard's events. */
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
    field: { number: 3 },
    instance: {} as Run['instance'],
    holders,
    began: 0,
    ending: false,
    startGold: 150,
  };
  const runs = new Map([[1, run]]);
  const g = {
    spec: { system: 'test' },
    tools,
    runs,
    part: (part: GamePart<Run>) => void parts.push(part),
    present: (r: Run) => r.holders.filter((h) => !h.left),
    holderOf: (serial: number) => {
      for (const r of runs.values()) {
        const holder = r.holders.find((h) => h.serial === serial && !h.left);
        if (holder) return { run: r, holder };
      }
      return undefined;
    },
  } as unknown as Game<Run, GameHolder, string>;
  const end = (): void => {
    run.ending = true;
    for (const part of parts) part.ended?.(run);
    runs.delete(1);
  };
  return { g, run, holders, parts, emitted, end };
}

/** Siege's purse: the party's gold. */
const siege = (changed: [number, number][] = []): PurseSpec<Run, GameHolder> => ({
  key: 'gold',
  start: (run) => run.startGold,
  changed: (_run, _holder, now, by) => void changed.push([now, by]),
  staff: {
    none: 'There is no siege they are in.',
    event: { name: 'gold-set', summary: "Staff set a siege's purse (`field`, `gold`)." },
    action: {
      label: "Set the party's gold",
      summary: 'Sets the purse of the siege someone clicked in the game is in.',
    },
  },
});

describe('purse', () => {
  test("the party's: begun as the game says, spent, refused in its words, added to", () => {
    const w = world();
    const changed: [number, number][] = [];
    const p = purse(w.g, siege(changed));
    assert.equal(p.of(w.run), 150);
    assert.equal(p.can(w.run, 150), true);
    assert.equal(p.can(w.run, 151), false);
    assert.equal(p.spend(w.run, 60), undefined);
    assert.equal(p.of(w.run), 90);
    assert.equal(p.spend(w.run, 100), 'That costs 100 gold: the party has 90.');
    assert.equal(p.of(w.run), 90, 'nothing taken when refused');
    assert.equal(p.add(w.run, 40), 130); // a bounty
    assert.equal(p.add(w.run, 0), 130); // nothing: not told
    assert.equal(p.add(w.run, 45, { quiet: true }), 175); // a refund the game shows itself
    assert.deepEqual(changed, [
      [90, -60],
      [130, 40],
    ]);
    // Either holder's is the party's.
    assert.equal(p.of(w.run, w.holders[1]), 175);
  });

  test('set outright never goes below nothing', () => {
    const w = world();
    const p = purse(w.g, { key: 'gold' });
    assert.equal(p.of(w.run), 0);
    assert.equal(p.set(w.run, -5), 0);
    assert.equal(p.set(w.run, 12), 12);
  });

  test('staff set it: rounded, the event, the words; none for one on no run', () => {
    const w = world();
    const changed: [number, number][] = [];
    const p = purse(w.g, siege(changed));
    assert.equal(p.staffSet(2, 999.6), "The party's purse on field 3 is 1000 gold.");
    assert.equal(p.of(w.run), 1000);
    assert.deepEqual(changed, [[1000, 850]], 'shown again before the event');
    assert.deepEqual(w.emitted, [['gold-set', { field: 3, gold: 1000 }]]);
    assert.equal(p.staffSet(1, -40), "The party's purse on field 3 is 0 gold.");
    assert.deepEqual(p.staffSet(9, 10), { error: 'There is no siege they are in.', status: 404 });
    assert.deepEqual(p.staffSet(1, NaN), { error: 'Say how much gold.', status: 400 });
    assert.deepEqual(p.events, { 'gold-set': "Staff set a siege's purse (`field`, `gold`)." });
  });

  test("the staff action, as the panel's In game page offers it", () => {
    const w = world();
    const p = purse(w.g, siege());
    const action = p.action!;
    assert.equal(action.label, "Set the party's gold");
    assert.equal(action.person, true);
    assert.equal(action.access, 'admin');
    assert.deepEqual(action.params, {
      gold: { label: 'Gold', type: 'number', min: 0, max: 1_000_000 },
    });
    assert.match(String(action.run({ serial: 1, gold: 500 })), /500 gold/);
    assert.deepEqual(action.run({ serial: 7, gold: 5 }), {
      error: 'There is no siege they are in.',
      status: 404,
    });
    assert.equal(purse(world().g, { key: 'gold' }).action, undefined);
    assert.deepEqual(purse(world().g, { key: 'gold' }).events, {});
  });

  test('its own words: what it is called, who pays, why not, what staff are told', () => {
    const w = world();
    const p = purse(w.g, {
      key: 'coins',
      name: 'crowns',
      payer: 'the keep holds',
      staff: { none: 'No.', said: (run, _h, n) => `Field ${run.field.number}: ${n}.` },
    });
    assert.equal(p.spend(w.run, 3), 'That costs 3 crowns: the keep holds 0.');
    assert.equal(p.words(1250), '1,250 crowns');
    assert.equal(p.staffSet(1, 7), 'Field 3: 7.');
    assert.deepEqual(w.emitted, [], 'no event unless the spec names one');
    const q = purse(world().g, { key: 'gold', short: (cost, has) => `${cost}/${has}` });
    assert.equal(q.spend(w.run, 3), '3/0');
  });

  test('one for each: their own, a bounty to each, staff set one’s own', () => {
    const w = world();
    const [ann, bob] = w.holders as [GameHolder, GameHolder];
    const changed: string[] = [];
    const p = purse(w.g, {
      key: 'gold',
      per: 'holder',
      start: (_run, holder) => (holder!.serial === 1 ? 10 : 20),
      changed: (_run, holder, now) => void changed.push(`${holder!.name} ${now}`),
      staff: { none: 'No.', event: { name: 'gold-set', summary: 's' } },
    });
    assert.equal(p.of(w.run, ann), 10);
    assert.equal(p.of(w.run, bob), 20);
    assert.equal(p.of(w.run), 30, 'all of them together');
    assert.equal(p.spend(w.run, 15, { holder: ann }), 'That costs 15 gold: you have 10.');
    assert.equal(p.spend(w.run, 15, { holder: bob }), undefined);
    assert.equal(p.spend(w.run, 1), 'That costs 1 gold: you have 0.', 'whose, to spend');
    assert.equal(p.can(w.run, 1), false);
    assert.equal(p.add(w.run, 4, { holder: ann }), 14);
    assert.equal(p.add(w.run, 1), 14 + 1 + 5 + 1, 'to each on the run');
    assert.deepEqual(changed, ['Bob 5', 'Ann 14', 'Ann 15', 'Bob 6']);
    assert.equal(p.staffSet(2, 50), "Bob's purse on field 3 is 50 gold.");
    assert.equal(p.of(w.run, ann), 15);
    assert.deepEqual(w.emitted, [['gold-set', { field: 3, serial: 2, name: 'Bob', gold: 50 }]]);
  });

  test('on the panel: a line and its numbers; let go as the run ends', () => {
    const w = world();
    const p = purse(w.g, siege());
    const part = w.parts[0]!;
    assert.equal(part.name, 'gold');
    p.add(w.run, 1100);
    assert.equal(part.line!(w.run), '1,250 gold');
    assert.deepEqual(part.view!(w.run), { gold: 1250 });
    w.end();
    // A purse asked of again after the end begins from the start.
    assert.equal(p.of(w.run), 150);

    const each = world();
    purse(each.g, { key: 'gold', per: 'holder', start: () => 5 });
    const mine = each.parts[0]!;
    assert.equal(mine.line!(each.run), 'Ann 5 gold, Bob 5 gold');
    assert.deepEqual(mine.view!(each.run), {
      holders: [
        { serial: 1, name: 'Ann', gold: 5 },
        { serial: 2, name: 'Bob', gold: 5 },
      ],
    });
    each.holders[0]!.left = 'gave up';
    each.holders[1]!.left = 'gave up';
    assert.equal(mine.line!(each.run), null);

    // Not shown: the part only lets go.
    const quiet = world();
    purse(quiet.g, { key: 'gold', part: false });
    assert.equal(quiet.parts[0]!.line, undefined);
    assert.equal(quiet.parts[0]!.view, undefined);
    assert.equal(typeof quiet.parts[0]!.ended, 'function');
  });
});
