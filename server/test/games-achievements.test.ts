import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import '../src/scripting/own-packages.ts';
import type { Being, Engine, NameParts, SystemTools } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Currencies } from '../scripts/game/currencies/_api.ts';
import type { Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import {
  achievements,
  goalMet,
  type AchievementsSpec,
} from '../scripts/game/games/_achievements.ts';
import { progression } from '../scripts/game/games/_progression.ts';
import { scene } from './support/scene.ts';

/**
 * Achievements (games/_achievements.ts): a record kept across runs, read over its zero; the
 * goals met from it as a set of the shard's unlocks; and titles earned from it, worn after the
 * name. A small fake game stands on a scene whose `currencies` system runs (or is switched off).
 */

type Run = GameRun<GameHolder>;

interface Rec {
  runs: number;
  kills: number;
  best: number;
  dawns: Record<string, number>;
}
const ZERO: Rec = { runs: 0, kills: 0, best: 0, dawns: {} };

function world() {
  const s = scene();
  const accounts = new Map<number, string>([
    [1, 'anna'],
    [2, 'anna'],
  ]);
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => accounts.get(serial),
      accounts: (name) => [...accounts].filter(([, a]) => a === name).map(([serial]) => serial),
      accountNames: () => [...new Set(accounts.values())],
    },
  });
  const real = s.scripts.engine;
  const mode = { on: true };
  const api = () => real.service<Currencies>('currencies')!;
  const engine = new Proxy(real, {
    get(target, key) {
      if (key === 'service')
        return (name: string) =>
          name !== 'currencies' ? target.service(name) : mode.on ? api() : undefined;
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as Engine;
  const emitted: { type: string; data: Record<string, unknown> }[] = [];
  const shard = {
    emit: (type: string, data: Record<string, unknown>) => void emitted.push({ type, data }),
    nameOf: () => undefined,
  };
  const namers: ((who: Being, viewer: Being | undefined) => NameParts | void)[] = [];
  const store = new Map<string, Record<string, unknown>>();
  const key = (owner: string) => `account:${owner.toLowerCase()}`;
  const tools = {
    engine,
    shard,
    nameAs: (one: (typeof namers)[number]) => void namers.push(one),
  } as unknown as SystemTools;
  const parts: GamePart<Run, GameHolder>[] = [];
  const g = {
    spec: { system: 'test game' },
    tools,
    part: (part: GamePart<Run, GameHolder>) => void parts.push(part),
    parts: () => parts,
    ownerOf: (who: Being) => who.account ?? `character ${who.serial}`,
    ownerOfSerial: (serial: number) => accounts.get(serial) ?? `character ${serial}`,
    kept: (owner: string) => store.get(key(owner)) ?? {},
    keep: (owner: string, some: Record<string, unknown>) =>
      void store.set(key(owner), { ...(store.get(key(owner)) ?? {}), ...some }),
    owners: () => [...store.keys()].map((k) => k.slice('account:'.length)),
    ownerOfHolder: (holder: { account?: string; serial?: number }) =>
      holder.account ?? (holder.serial !== undefined ? `character ${holder.serial}` : undefined),
    whoOf: (owner: string) =>
      /^character \d+$/.test(owner) ? Number(owner.slice('character '.length)) : owner,
  } as unknown as Game<Run, GameHolder, string>;
  const person = (serial: number, name: string): Being =>
    s.scripts.being(s.person(serial, name, 30 + serial, 30) as Mobile);
  const record = (owner: string) => store.get(key(owner)) ?? {};
  /** How someone is named after, by the hooks registered. */
  const after = (who: Being): string | undefined =>
    namers.map((one) => one(who, undefined)).find((parts) => parts && parts.after)?.after;
  return { s, g, api, mode, emitted, record, person, namers, after, parts };
}

const GOALS: AchievementsSpec<Rec>['goals'] = [
  {
    key: 'slayer',
    name: 'Slayer',
    needs: 'Slay ten, over every run.',
    price: 50,
    progress: (r) => [Math.min(r.kills, 10), 10],
  },
  {
    key: 'veteran',
    name: 'Veteran',
    needs: 'Run three times.',
    progress: (r) => [Math.min(r.runs, 3), 3],
  },
  {
    key: 'dawn',
    name: 'Dawn',
    needs: 'See dawn on the moor.',
    price: 200,
    progress: (r) => [(r.dawns['moor'] ?? 0) > 0 ? 1 : 0, 1],
  },
];

describe('achievements', () => {
  test('the record is read over its zero, its maps copied; update keeps it and gives before and after', () => {
    const w = world();
    const a = achievements(w.g, { zero: ZERO, maps: ['dawns'] });
    // A record alone says nothing of the game in the game read; goals are counted there.
    assert.equal(w.parts.find((one) => one.name === 'achievements')!.about!(), null);
    const w2 = world();
    achievements(w2.g, {
      zero: ZERO,
      goals: [{ key: 'one', name: 'One', needs: 'One run.', progress: () => [0, 1] }],
    });
    assert.deepEqual(w2.parts.find((one) => one.name === 'achievements')!.about!(), {
      goals: 1,
      titles: 0,
    });
    const fresh = a.recordOf('anna');
    assert.deepEqual(fresh, ZERO);
    fresh.dawns['moor'] = 1;
    assert.deepEqual(ZERO.dawns, {}, 'the zero is never shared');
    assert.deepEqual(a.recordOf(undefined), ZERO);
    // A record kept before a counter was added reads it as nothing.
    w.g.keep('anna', { record: { runs: 2, dawns: { moor: 1 } } });
    const read = a.recordOf('anna');
    assert.deepEqual(read, { runs: 2, kills: 0, best: 0, dawns: { moor: 1 } });
    read.dawns['moor'] = 9;
    assert.deepEqual(
      (w.record('anna')['record'] as Rec).dawns,
      { moor: 1 },
      'a map read is a copy',
    );
    const { before, after } = a.update('anna', (r) => {
      r.runs++;
      r.kills += 12;
      r.dawns['fen'] = 1;
    });
    assert.deepEqual(before, { runs: 2, kills: 0, best: 0, dawns: { moor: 1 } });
    assert.deepEqual(after, { runs: 3, kills: 12, best: 0, dawns: { moor: 1, fen: 1 } });
    assert.deepEqual(w.record('anna')['record'], after, 'kept');
    (after.dawns as Record<string, number>)['x'] = 1;
    assert.equal(a.recordOf('anna').dawns['x'], undefined, 'what is handed back is a copy');
    // Kept under the game's own field, if said.
    const other = achievements(w.g, { zero: ZERO, maps: ['dawns'], field: 'deeds' });
    other.update('anna', (r) => (r.best = 5));
    assert.equal((w.record('anna')['deeds'] as Rec).best, 5);
  });

  test('goals newly met, progress rows, and the set: earned, bought, given, all open', () => {
    const w = world();
    const all = { open: false };
    progression(w.g, { currency: { name: 'test gems', title: 'Test Gems', field: 'gems' } });
    const a = achievements(w.g, {
      zero: ZERO,
      maps: ['dawns'],
      goals: GOALS,
      set: {
        name: 'test feats',
        title: 'Test Feats',
        currency: 'test gems',
        allOpen: () => all.open,
        needs: (goal) => `${goal.needs} Opens a door.`,
      },
    });
    const ann = w.person(1, 'Ann');
    const { before, after } = a.update('anna', (r) => {
      r.kills = 10;
      r.runs = 1;
    });
    assert.deepEqual(
      a.met(before, after).map((goal) => goal.key),
      ['slayer'],
    );
    assert.deepEqual(a.met(after, after), [], 'met before is not newly met');
    assert.deepEqual(
      a.progress('anna').map((row) => [row.key, row.done, row.of, row.open, row.price]),
      [
        ['slayer', 10, 10, true, 50],
        ['veteran', 1, 3, false, undefined],
        ['dawn', 0, 1, false, 200],
      ],
    );
    // The shard's unlocks see them, as the panel does.
    assert.deepEqual(w.api().openOf('test feats', ann), ['slayer']);
    assert.equal(
      w
        .api()
        .standing('test feats', ann)
        .find((one) => one.key === 'slayer')!.needs,
      'Slay ten, over every run. Opens a door.',
    );
    // Bought outright with the game's currency.
    assert.equal(a.buy(ann, 'slayer'), 'Slayer is open to you already.');
    assert.equal(a.buy(ann, 'veteran'), 'Veteran must be earned: run three times.');
    assert.equal(a.buy(ann, 'dawn'), 'Dawn costs 200 test gems; you have 0.');
    w.g.keep('anna', { gems: 250 });
    assert.equal(a.buy(ann, 'dawn'), undefined);
    assert.equal(w.record('anna')['gems'], 50);
    assert.deepEqual(w.record('anna')['bought'], ['dawn'], 'kept in the record');
    assert.deepEqual(w.emitted.at(-1), {
      type: 'unlock-bought',
      data: { serial: ann.serial, name: 'Ann', unlock: 'dawn', cost: 200 },
    });
    assert.equal(a.open('anna', 'dawn'), true);
    // One bought is never said to be newly met.
    const later = a.update('anna', (r) => (r.dawns['moor'] = 1));
    assert.deepEqual(
      a.met(later.before, later.after).map((goal) => goal.key),
      ['dawn'],
    );
    assert.deepEqual(a.met(later.before, later.after, 'anna'), []);
    // Given by staff, all of them.
    assert.equal(a.grantAll('anna', 'Boss'), undefined);
    assert.deepEqual(a.bought('anna').sort(), ['dawn', 'slayer', 'veteran']);
    assert.equal(a.open('anna', 'veteran'), true);
    // All open, for one with nothing.
    const cid = w.person(3, 'Cid');
    const cidOwner = w.g.ownerOf(cid);
    assert.equal(a.open(cidOwner, 'veteran'), false);
    all.open = true;
    assert.equal(a.open(cidOwner, 'veteran'), true);
    // With the currencies switched off: read from the record alone, and nothing bought.
    w.mode.on = false;
    assert.equal(a.open(cidOwner, 'veteran'), true);
    all.open = false;
    assert.equal(a.open(cidOwner, 'veteran'), false);
    assert.equal(a.open('anna', 'veteran'), true, 'given, in the record');
    assert.equal(a.open('anna', 'slayer'), true);
    assert.equal(a.buy(cid, 'dawn'), "The shard's currencies are not running.");
    assert.equal(a.grantAll(cidOwner, 'Boss'), "The shard's currencies are not running.");
    assert.deepEqual(Object.keys(a.events), ['unlock-bought']);
  });

  test("a set kept in the game's older shape, with its own event and words", () => {
    const w = world();
    progression(w.g, { currency: { name: 'test shards', title: 'Test Shards', field: 'shards' } });
    const said: unknown[] = [];
    const a = achievements(w.g, {
      zero: ZERO,
      maps: ['dawns'],
      goals: GOALS,
      set: {
        name: 'test old feats',
        title: 'Old Feats',
        currency: 'test shards',
        store: {
          read: (owner) => (w.record(owner)['old'] as string[] | undefined) ?? undefined,
          write: (owner, keys) => w.g.keep(owner, { old: keys }),
        },
      },
      said: {
        bought: (who, key, cost) => said.push({ serial: who.serial, achievement: key, cost }),
      },
      words: {
        open: (name) => `${name} is unlocked already.`,
        short: (name, cost, have) => `${name} costs ${cost} soul shards; you have ${have}.`,
      },
    });
    const ann = w.person(1, 'Ann');
    assert.equal(a.buy(ann, 'slayer'), 'Slayer costs 50 soul shards; you have 0.');
    w.g.keep('anna', { shards: 60 });
    assert.equal(a.buy(ann, 'slayer'), undefined);
    assert.equal(a.buy(ann, 'slayer'), 'Slayer is unlocked already.');
    assert.deepEqual(w.record('anna'), { shards: 10, old: ['slayer'] });
    assert.deepEqual(said, [{ serial: ann.serial, achievement: 'slayer', cost: 50 }]);
    assert.equal(w.emitted.length, 0);
    assert.deepEqual(a.events, {});
  });

  test('titles: earned from the record and the game, worn on the account, shown after the name only when shown', () => {
    const w = world();
    const shown = { on: true };
    const champions = new Set<string>();
    const a = achievements(w.g, {
      zero: ZERO,
      maps: ['dawns'],
      titles: {
        all: [
          { key: 'slayer', title: 'the Slayer', needs: 'Slay ten.', earned: (r) => r.kills >= 10 },
          {
            key: 'dawnbringer',
            title: 'the Dawnbringer',
            needs: 'See dawn.',
            earned: (r) => Object.keys(r.dawns).length > 0,
          },
        ],
        more: (owner) =>
          champions.has(owner) ? [{ key: 'champion', title: 'Champion, Spring' }] : [],
        shown: () => shown.on,
      },
    });
    const ann = w.person(1, 'Ann');
    const ben = w.person(2, 'Ben');
    assert.deepEqual(
      a.titlesOf('anna').map((t) => [t.key, t.earned]),
      [
        ['slayer', false],
        ['dawnbringer', false],
      ],
    );
    assert.equal(a.wear(ann, 'slayer'), 'You have not earned that title.');
    const { before, after } = a.update('anna', (r) => (r.kills = 12));
    assert.deepEqual(
      a.newTitles(before, after).map((t) => t.key),
      ['slayer'],
    );
    assert.deepEqual(a.newTitles(after, after), []);
    champions.add('anna');
    assert.deepEqual(
      a.titlesOf('anna').map((t) => [t.key, t.title, t.needs, t.earned]),
      [
        ['champion', 'Champion, Spring', '', true],
        ['slayer', 'the Slayer', 'Slay ten.', true],
        ['dawnbringer', 'the Dawnbringer', 'See dawn.', false],
      ],
      "the game's own first",
    );
    assert.equal(a.wear(ann, 'slayer'), undefined);
    assert.equal(w.record('anna')['title'], 'slayer', "kept on the account's record");
    assert.equal(a.titleOf(ann), 'the Slayer');
    assert.equal(a.titleOf(ben), 'the Slayer', 'the same account, the same title');
    assert.equal(w.after(ann), 'the Slayer');
    shown.on = false;
    assert.equal(w.after(ann), undefined, 'not shown while the setting says not');
    assert.equal(a.titleOf(ann), 'the Slayer');
    shown.on = true;
    assert.equal(a.wear(ann, 'champion'), undefined);
    assert.equal(w.after(ann), 'Champion, Spring');
    // No longer earned: no longer worn.
    champions.delete('anna');
    assert.equal(a.titleOf(ann), undefined);
    assert.equal(w.after(ann), undefined);
    assert.equal(a.wear(ann, null), undefined);
    assert.equal(w.record('anna')['title'], null);
    assert.equal(a.wornKey(ann), undefined);
  });

  test('a title worn kept on the character, as the game would have it', () => {
    const w = world();
    const a = achievements(w.g, {
      zero: ZERO,
      maps: ['dawns'],
      titles: {
        all: [
          { key: 'slayer', title: 'the Slayer', needs: 'Slay ten.', earned: (r) => r.kills >= 10 },
          { key: 'runner', title: 'the Runner', needs: 'Run once.', earned: (r) => r.runs >= 1 },
        ],
        shown: () => true,
        worn: {
          read: (who) => {
            const key = who.saved['testTitle'];
            return typeof key === 'string' ? key : undefined;
          },
          write: (who, key) => who.save('testTitle', key ?? undefined),
        },
      },
    });
    const ann = w.person(1, 'Ann');
    const ben = w.person(2, 'Ben');
    a.update('anna', (r) => {
      r.kills = 10;
      r.runs = 1;
    });
    assert.equal(a.wear(ann, 'slayer'), undefined);
    assert.equal(a.wear(ben, 'runner'), undefined);
    assert.equal(ann.saved['testTitle'], 'slayer');
    assert.equal(a.titleOf(ann), 'the Slayer');
    assert.equal(a.titleOf(ben), 'the Runner', "each character's own");
    assert.equal(w.after(ben), 'the Runner');
    assert.equal(w.record('anna')['title'], undefined, 'nothing on the account');
    assert.equal(a.wear(ann, ''), undefined);
    assert.equal(ann.saved['testTitle'], undefined);
    assert.equal(w.after(ann), undefined);
  });

  test('no titles: no name hook', () => {
    const w = world();
    achievements(w.g, { zero: ZERO });
    assert.equal(w.namers.length, 0);
  });
});

describe('goalMet', () => {
  test('a record meets a goal once as far along as it must go', () => {
    const slayer = GOALS[0]!;
    assert.equal(goalMet({ ...ZERO, kills: 9 }, slayer), false);
    assert.equal(goalMet({ ...ZERO, kills: 10 }, slayer), true);
    assert.equal(goalMet({ ...ZERO, kills: 40 }, slayer), true);
    // Anything with a progress will do: a reward's goal, say.
    assert.equal(goalMet(ZERO, { progress: () => [0, 0] as const }), true);
    assert.equal(goalMet({ ...ZERO, dawns: { moor: 1 } }, GOALS[2]!), true);
  });
});
