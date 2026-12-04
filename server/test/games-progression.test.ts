import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import '../src/scripting/own-packages.ts';
import type { Being, Engine, SystemTools, Thing } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Currencies, Purchases } from '../scripts/game/currencies/_api.ts';
import type { BringBack, Game, GameHolder, GamePart, GameRun } from '../scripts/game/games/_api.ts';
import { progression, whoSaid, type ProgressionSpec } from '../scripts/game/games/_progression.ts';
import { scene } from './support/scene.ts';

/**
 * Progression (games/_progression.ts): a game's currency, its gate's shop and a set of unlocks,
 * kept in the game's own records on the shard's currencies. A small fake game stands on a scene
 * whose `currencies` system runs (it may be switched off, or made to answer an error), its record
 * kept as Britannian Survivors and Siege of the Keep keep theirs.
 */

type Run = GameRun<GameHolder>;

/** A scene whose characters 1 and 2 share the account "anna", and a fake game on it. */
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
  /** How the shard's currencies stand: running, switched off, or answering every change with an error. */
  const mode = { currencies: 'on' as 'on' | 'off' | 'error' };
  const api = () => real.service<Currencies>('currencies')!;
  const failing = (): Currencies =>
    new Proxy(api(), {
      get(target, key) {
        if (key === 'add' || key === 'set') return () => ({ error: 'Not now.' });
        const value = Reflect.get(target, key);
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
  const engine = new Proxy(real, {
    get(target, key) {
      if (key === 'service')
        return (name: string) =>
          name !== 'currencies'
            ? target.service(name)
            : mode.currencies === 'off'
              ? undefined
              : mode.currencies === 'error'
                ? failing()
                : api();
      const value = Reflect.get(target, key);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as Engine;
  const emitted: { type: string; data: Record<string, unknown> }[] = [];
  const names = new Map<number, string>();
  const shard = {
    emit: (type: string, data: Record<string, unknown>) => void emitted.push({ type, data }),
    nameOf: (serial: number) => names.get(serial),
  };
  // Kept as Survivors keeps it: under a lowercased account key.
  const store = new Map<string, Record<string, unknown>>();
  const key = (owner: string) => `account:${owner.toLowerCase()}`;
  let serials = 0x4000_1000;
  const madeFor: { serial: number; kind: string; written: Record<string, unknown> }[] = [];
  const broughtBack: BringBack[] = [];
  const tools = { engine, shard, nameAs: () => undefined } as unknown as SystemTools;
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
    make: (_who: Being, kind: string, written: Record<string, unknown> = {}) => {
      const one = { serial: ++serials, kind, written };
      madeFor.push(one);
      return one as unknown as Thing;
    },
    bringBack: (_by: Being, what: BringBack) => {
      broughtBack.push(what);
      return `Your ${what.name} is back in your pack.`;
    },
  } as unknown as Game<Run, GameHolder, string>;
  const person = (serial: number, name: string): Being => {
    names.set(serial, name);
    return s.scripts.being(s.person(serial, name, 30 + serial, 30) as Mobile);
  };
  const record = (owner: string) => store.get(key(owner)) ?? {};
  return { s, g, api, mode, emitted, store, record, person, madeFor, broughtBack, parts };
}

/** A game's gate in the library's own shape: an upgrade on the linear cost, a ware, a reward, a set of unlocks. */
const ownShape = (
  w: ReturnType<typeof world>,
  more: Partial<ProgressionSpec> = {},
  met: { banner: boolean } = { banner: false },
): ProgressionSpec => ({
  currency: { name: 'test points', title: 'Test Points' },
  shop: {
    name: 'test gate',
    title: 'The Test Gate',
    refunds: true,
    upgrades: [
      { key: 'vigour', name: 'Vigour', about: 'More hits.', price: 100, most: 3 },
      { key: 'haste', name: 'Haste', about: 'Quicker.', price: 50, most: 2 },
    ],
    wares: [{ key: 'cloak', name: 'A Cloak', price: 30, kind: 'test cloak' }],
    rewards: [
      {
        key: 'banner',
        name: 'The Banner',
        needs: 'Win once.',
        met: () => met.banner,
        kind: 'test banner',
        feat: 'Won once',
      },
    ],
  },
  unlocks: {
    name: 'test doors',
    title: 'Test Doors',
    entries: [
      { key: 'iron', name: 'Iron Door', price: { currency: 'test points', amount: 40 } },
      { key: 'gold', name: 'Gold Door', needs: 'Win twice.' },
      {
        key: 'earned',
        name: 'Earned Door',
        needs: 'Have won.',
        earned: (holder) => w.record(holder.account ?? '')['won'] === true,
        progress: (holder) => [w.record(holder.account ?? '')['won'] === true ? 1 : 0, 1],
      },
    ],
  },
  ...more,
});

describe('progression', () => {
  test('balance, add and set: through the currencies with history, else straight to the record', () => {
    const w = world();
    const p = progression(w.g, ownShape(w));
    // Named for the panel's Games page in the game read: its currency, shop and unlocks.
    const about = w.parts.find((one) => one.name === 'progression')!.about!();
    assert.equal((about as { currency: { name: string } }).currency.name, p.names.currency);
    assert.equal(w.parts.find((one) => one.name === 'progression')!.line, undefined);
    assert.equal(p.balance('anna'), 0);
    assert.equal(p.add('anna', 120, 'a run'), 120);
    assert.equal(w.record('anna')['points'], 120, 'kept in the record under its field');
    assert.deepEqual(
      w
        .api()
        .history('test points', 'anna')
        .map((c) => [c.change, c.why]),
      [[120, 'a run']],
      'the change kept by the currencies',
    );
    assert.equal(p.set('anna', 70, 'set by staff', 'staff'), 70);
    assert.equal(w.api().history('test points', 'anna').at(-1)!.by, 'staff');
    // Taken below nothing, it stops at nothing.
    assert.equal(p.add('anna', -500, 'a fine'), 0);
    // Switched off: straight to the record, never below nothing.
    w.mode.currencies = 'off';
    assert.equal(p.add('anna', 25, 'a run'), 25);
    assert.equal(p.add('anna', -40, 'a fine'), 0);
    assert.equal(p.set('anna', 9, 'staff'), 9);
    assert.equal(w.api().history('test points', 'anna').length, 3, 'nothing kept while off');
    // Answering an error: straight to the record too.
    w.mode.currencies = 'error';
    assert.equal(p.add('anna', 11, 'a run'), 20);
    assert.equal(p.set('anna', 5, 'staff'), 5);
    assert.equal(w.record('anna')['points'], 5);
    // Nothing added is nothing changed.
    w.mode.currencies = 'on';
    assert.equal(p.add('anna', 0, 'nothing'), 5);
    assert.equal(w.api().history('test points', 'anna').length, 3);
    // The currencies read it from the record too, and list who holds it.
    assert.equal(w.api().balance('test points', 'anna'), 5);
    assert.deepEqual(
      w
        .api()
        .holders('test points')
        .map((one) => [one.name, one.value]),
      [['anna', 5]],
    );
  });

  test('ranks on the linear cost: dearer each rank, spent kept, at the most, too few, refunded whole', () => {
    const w = world();
    const p = progression(w.g, ownShape(w));
    const ann = w.person(1, 'Ann');
    p.set('anna', 1000, 'given');
    assert.equal(p.cost('anna', 'vigour'), 100);
    assert.equal(p.buy(ann, 'vigour'), undefined);
    assert.equal(p.cost('anna', 'vigour'), 200, 'the price times the rank to come');
    assert.equal(p.buy(ann, 'vigour'), undefined);
    assert.equal(p.buy(ann, 'vigour'), undefined);
    assert.equal(p.balance('anna'), 400);
    assert.equal(p.rank('anna', 'vigour'), 3);
    assert.equal(p.cost('anna', 'vigour'), undefined, 'nothing at the most');
    assert.equal(p.buy(ann, 'vigour'), 'Vigour is as high as it goes.');
    assert.deepEqual(w.record('anna')['ranks'], { vigour: 3 });
    assert.deepEqual(w.record('anna')['spent'], { vigour: 600 }, 'spent kept');
    assert.equal(p.spent('anna'), 600);
    p.set('anna', 20, 'staff');
    assert.equal(p.buy(ann, 'haste'), 'Haste costs 50 test points; you have 20.');
    assert.equal(p.buy(ann, 'nothing'), 'There is no such thing.');
    // The library's event, for each rank.
    const bought = w.emitted.filter((e) => e.type === 'upgrade-bought');
    assert.deepEqual(bought.at(-1)!.data, {
      serial: ann.serial,
      name: 'Ann',
      upgrade: 'vigour',
      rank: 3,
      cost: 300,
    });
    // Given back whole: every rank gone, every point back, and said.
    assert.equal(p.refund(ann), 600);
    assert.equal(p.balance('anna'), 620);
    assert.deepEqual(p.ranks('anna'), {});
    assert.deepEqual(w.emitted.at(-1), {
      type: 'upgrades-refunded',
      data: { serial: ann.serial, name: 'Ann', amount: 600 },
    });
    assert.equal(p.refund(ann), 'They have no rank to give back.');
    // Staff by account: said with the account.
    p.buy(ann, 'haste');
    assert.equal(p.refund('anna', 'Boss'), 50);
    assert.deepEqual(w.emitted.at(-1)!.data, {
      serial: null,
      name: 'anna',
      account: 'anna',
      amount: 50,
      by: 'Boss',
    });
    // Off: nothing is bought.
    w.mode.currencies = 'off';
    assert.equal(p.buy(ann, 'haste'), "The shard's currencies are not running.");
    assert.equal(p.refund(ann), "The shard's currencies are not running.");
  });

  test("ranks of their own cost each, spent worked out, kept in an older shape (Siege's), with its own words and events", () => {
    const w = world();
    // Kept as Siege keeps it: renown, and only how many of each upgrade.
    const said: unknown[] = [];
    const p = progression(w.g, {
      currency: { name: 'test renown', title: 'Test Renown', field: 'renown' },
      shop: {
        name: 'test upgrades',
        title: 'Upgrades',
        upgrades: [
          { key: 'walls', name: 'Walls', about: 'Stronger.', price: 0, costs: [50, 120, 250] },
        ],
        spentKept: false,
        store: {
          read: (owner) => {
            const ups = (w.record(owner)['upgrades'] ?? {}) as Record<string, number>;
            const all: Purchases = {};
            for (const [key, count] of Object.entries(ups)) all[key] = { count, spent: 0 };
            return all;
          },
          write: (owner, purchases) => {
            const ups: Record<string, number> = {};
            for (const [key, one] of Object.entries(purchases))
              if (one.count > 0) ups[key] = one.count;
            w.g.keep(owner, { upgrades: ups });
          },
        },
      },
      said: {
        bought: (holder, ware) => {
          const owner = w.g.ownerOfHolder(holder)!;
          said.push({
            serial: holder.being?.serial ?? null,
            upgrade: ware.key,
            rank: p.rank(owner, ware.key),
            renown: p.balance(owner),
          });
        },
      },
      words: {
        most: (name) => `${name} is at its height.`,
        short: (_name, cost, have) => `That costs ${cost} renown: you have ${have}.`,
      },
    });
    const ann = w.person(1, 'Ann');
    p.add('anna', 100, 'a siege');
    assert.equal(p.cost('anna', 'walls'), 50);
    assert.equal(p.buy(ann, 'walls'), undefined);
    assert.equal(p.cost('anna', 'walls'), 120, 'the second rank its own cost');
    assert.equal(p.buy(ann, 'walls'), 'That costs 120 renown: you have 50.');
    p.add('anna', 400, 'a siege');
    assert.equal(p.buy(ann, 'walls'), undefined);
    assert.equal(p.buy(ann, 'walls'), undefined);
    assert.equal(p.buy(ann, 'walls'), 'Walls is at its height.');
    assert.equal(p.balance('anna'), 80);
    // The record holds exactly its old shape: counts only, nothing spent.
    assert.deepEqual(w.record('anna'), { renown: 80, upgrades: { walls: 3 } });
    // What was spent is worked out from each rank's cost.
    assert.equal(p.spent('anna'), 420);
    assert.equal(w.api().spent('test upgrades', 'walls', 'anna'), 420);
    // Its own event, never the library's.
    assert.deepEqual(said, [
      { serial: ann.serial, upgrade: 'walls', rank: 1, renown: 50 },
      { serial: ann.serial, upgrade: 'walls', rank: 2, renown: 330 },
      { serial: ann.serial, upgrade: 'walls', rank: 3, renown: 80 },
    ]);
    assert.equal(w.emitted.length, 0);
    assert.deepEqual(p.events, {}, 'no library events listed');
    // Nothing given back here.
    assert.match(String(p.refund(ann)), /gives nothing back/);
  });

  test('wares bought as often as one likes, made for them; one that cannot be given costs nothing', () => {
    const w = world();
    const p = progression(
      w.g,
      ownShape(w, {
        shop: {
          name: 'test gate',
          title: 'The Test Gate',
          wares: [
            { key: 'cloak', name: 'A Cloak', price: 30, kind: 'test cloak' },
            { key: 'dud', name: 'A Dud', price: 10, give: () => 'It will not come.' },
          ],
        },
      }),
    );
    const ann = w.person(1, 'Ann');
    p.add('anna', 100, 'given');
    assert.equal(p.buy(ann, 'cloak'), undefined);
    assert.equal(p.buy(ann, 'cloak'), undefined);
    assert.deepEqual(
      w.madeFor.map((one) => one.kind),
      ['test cloak', 'test cloak'],
    );
    assert.deepEqual(w.record('anna')['wares'], { cloak: { count: 2, spent: 60 } });
    assert.equal(p.balance('anna'), 40);
    assert.deepEqual(w.emitted.at(-1), {
      type: 'ware-bought',
      data: { serial: ann.serial, name: 'Ann', ware: 'cloak', cost: 30 },
    });
    assert.equal(p.buy(ann, 'dud'), 'It will not come.');
    assert.equal(p.balance('anna'), 40, 'paid back');
    assert.equal(p.buy(ann, 'cloak'), undefined);
    assert.equal(p.buy(ann, 'cloak'), 'A Cloak costs 30 test points; you have 10.');
    assert.deepEqual(
      p.rows('anna').wares.map((one) => [one.key, one.count]),
      [
        ['cloak', 3],
        ['dud', 0],
      ],
    );
  });

  test('rewards: taken for nothing once their goal is met, kept by serial, brought back after', () => {
    const w = world();
    const met = { banner: false };
    const p = progression(w.g, ownShape(w, {}, met));
    const ann = w.person(1, 'Ann');
    assert.equal(p.takeReward(ann, 'banner'), 'Not yet: win once.');
    assert.deepEqual(p.rows('anna').rewards[0], {
      key: 'banner',
      name: 'The Banner',
      needs: 'Win once.',
      met: false,
      taken: false,
    });
    met.banner = true;
    assert.equal(p.takeReward(ann, 'banner'), undefined);
    const made = w.madeFor.at(-1)!;
    assert.deepEqual([made.kind, made.written], ['test banner', { feat: 'Won once' }]);
    assert.deepEqual(w.record('anna')['taken'], { banner: made.serial }, 'kept by its serial');
    assert.deepEqual(p.taken('anna'), ['banner']);
    assert.equal(p.balance('anna'), 0, 'for nothing');
    assert.deepEqual(w.emitted.at(-1), {
      type: 'reward-taken',
      data: { serial: ann.serial, name: 'Ann', reward: 'banner' },
    });
    // Taken again: brought back, never a second one made by the shop.
    assert.equal(p.takeReward(ann, 'banner'), 'Your The Banner is back in your pack.');
    assert.equal(w.broughtBack[0]!.serial, made.serial);
    assert.equal(w.madeFor.length, 1);
    // Bought through `buy` too, as a reward.
    assert.equal(p.buy(ann, 'banner'), 'Your The Banner is back in your pack.');
    // Ranks given back leave rewards be.
    p.add('anna', 100, 'given');
    p.buy(ann, 'vigour');
    p.refund(ann);
    assert.deepEqual(p.taken('anna'), ['banner']);
    assert.deepEqual(w.record('anna')['taken'], { banner: made.serial });
  });

  test('the shape Survivors keeps: shards, upgrades and spent, taken as a list, wares; its own events and words', () => {
    const w = world();
    const UPS = ['greed', 'might'];
    const REWARDS = ['cloak'];
    const events: unknown[] = [];
    const p = progression(w.g, {
      currency: { name: 'test shards', title: 'Test Shards', field: 'shards' },
      shop: {
        name: 'test survivors gate',
        title: "The Survivors' Gate",
        refunds: true,
        upgrades: [
          { key: 'greed', name: 'Greed', about: 'More shards.', price: 100, most: 5 },
          { key: 'might', name: 'Might', about: 'Harder blows.', price: 80, most: 5 },
        ],
        wares: [
          {
            key: 'hat',
            name: 'A Hat',
            describe: 'For looks alone.',
            price: 20,
            give: () => undefined,
          },
        ],
        rewards: [
          {
            key: 'cloak',
            name: 'The Cloak',
            needs: 'Slay ten.',
            met: (owner) => ((w.record(owner)['kills'] as number) ?? 0) >= 10,
            give: () => undefined,
            again: () => 'Brought back by the game.',
          },
        ],
        store: {
          read: (owner) => {
            const kept = w.record(owner) as {
              upgrades?: Record<string, number>;
              spent?: Record<string, number>;
              taken?: string[];
              wares?: Purchases;
            };
            const all: Purchases = {};
            for (const key of UPS) {
              const count = kept.upgrades?.[key] ?? 0;
              const spent = kept.spent?.[key] ?? 0;
              if (count > 0 || spent > 0) all[key] = { count, spent };
            }
            for (const key of new Set(kept.taken ?? [])) all[key] = { count: 1, spent: 0 };
            for (const [key, one] of Object.entries(kept.wares ?? {})) all[key] = { ...one };
            return all;
          },
          write: (owner, bought) => {
            const upgrades: Record<string, number> = {};
            const spent: Record<string, number> = {};
            const wares: Purchases = {};
            for (const key of UPS) {
              const one = bought[key];
              if (one?.count) upgrades[key] = one.count;
              if (one?.spent) spent[key] = one.spent;
            }
            if (bought['hat']) wares['hat'] = { ...bought['hat'] };
            const taken = REWARDS.filter((key) => (bought[key]?.count ?? 0) > 0);
            w.g.keep(owner, { upgrades, spent, taken, wares });
          },
        },
      },
      said: {
        bought: (holder, ware, cost) => events.push(['bought', ware.key, cost, holder.being?.name]),
        refunded: (_holder, _wares, amount) => events.push(['refunded', amount]),
      },
      words: {
        notRunning: 'The gate cannot take soul shards now: the shard keeps no currencies.',
        short: (name, cost, have) => `${name} costs ${cost} soul shards; you have ${have}.`,
      },
    });
    const ann = w.person(1, 'Ann');
    p.add('anna', 500, 'a run');
    assert.equal(p.buy(ann, 'greed'), undefined);
    assert.equal(p.buy(ann, 'greed'), undefined);
    assert.equal(p.buy(ann, 'hat'), undefined);
    assert.equal(p.takeReward(ann, 'cloak'), 'Not yet: slay ten.');
    w.g.keep('anna', { kills: 12 });
    assert.equal(p.takeReward(ann, 'cloak'), undefined);
    assert.equal(p.takeReward(ann, 'cloak'), 'Brought back by the game.');
    assert.equal(p.balance('anna'), 180);
    p.add('anna', 60, 'a run');
    assert.equal(p.buy(ann, 'might'), undefined);
    assert.equal(p.buy(ann, 'might'), undefined);
    assert.deepEqual(w.record('anna'), {
      shards: 0,
      upgrades: { greed: 2, might: 2 },
      spent: { greed: 300, might: 240 },
      taken: ['cloak'],
      wares: { hat: { count: 1, spent: 20 } },
      kills: 12,
    });
    assert.equal(p.buy(ann, 'might'), 'Might costs 240 soul shards; you have 0.');
    assert.equal(p.refund(ann), 540);
    assert.deepEqual(w.record('anna')['upgrades'], {});
    assert.deepEqual(w.record('anna')['taken'], ['cloak'], 'rewards kept');
    assert.deepEqual(events, [
      ['bought', 'greed', 100, 'Ann'],
      ['bought', 'greed', 200, 'Ann'],
      ['bought', 'hat', 20, 'Ann'],
      ['bought', 'cloak', 0, 'Ann'],
      ['bought', 'might', 80, 'Ann'],
      ['bought', 'might', 160, 'Ann'],
      ['refunded', 540],
    ]);
    assert.equal(w.emitted.length, 0, 'none of the library events');
    w.mode.currencies = 'off';
    assert.equal(
      p.takeReward(ann, 'cloak'),
      'The gate cannot take soul shards now: the shard keeps no currencies.',
    );
  });

  test('unlocks: bought, earned, given by staff, all open; open read with the currencies off too', () => {
    const w = world();
    const all = { open: false };
    const p = progression(
      w.g,
      ownShape(w, {
        unlocks: {
          ...ownShape(w).unlocks!,
          allOpen: () => all.open,
        },
      }),
    );
    const ann = w.person(1, 'Ann');
    const cid = w.person(3, 'Cid');
    assert.deepEqual(p.openOf('anna'), []);
    assert.equal(p.cost('anna', 'iron'), 40);
    assert.equal(p.unlock(ann, 'iron'), 'Iron Door costs 40 test points; you have 0.');
    assert.equal(p.unlock(ann, 'gold'), 'Gold Door must be earned: win twice.');
    p.add('anna', 50, 'given');
    assert.equal(p.unlock(ann, 'iron'), undefined);
    assert.equal(p.balance('anna'), 10);
    assert.deepEqual(w.record('anna')['unlocked'], ['iron'], 'kept in the record');
    assert.equal(p.unlock(ann, 'iron'), 'Iron Door is open to you already.');
    assert.equal(p.cost('anna', 'iron'), undefined);
    assert.deepEqual(w.emitted.at(-1), {
      type: 'unlock-bought',
      data: { serial: ann.serial, name: 'Ann', unlock: 'iron', cost: 40 },
    });
    // Earned by what the account has done.
    w.g.keep('anna', { won: true });
    assert.deepEqual(p.openOf('anna'), ['iron', 'earned']);
    // Given by staff, on the panel.
    assert.equal(w.api().grant('test doors', 'gold', 'anna', 'Boss'), undefined);
    assert.deepEqual(w.record('anna')['unlocked'], ['iron', 'gold']);
    assert.deepEqual(
      p.rows('anna').unlocks.map((one) => [one.key, one.open, one.done, one.of, one.price]),
      [
        ['iron', true, 1, 1, 40],
        ['gold', true, 1, 1, undefined],
        ['earned', true, 1, 1, undefined],
      ],
    );
    // A character with no account: none of these.
    const cidOwner = w.g.ownerOf(cid);
    assert.deepEqual(p.openOf(cidOwner), []);
    // All open, by the setting.
    all.open = true;
    assert.deepEqual(p.openOf(cidOwner), ['iron', 'gold', 'earned']);
    assert.equal(p.unlock(cid, 'iron'), 'Iron Door is open to you already.');
    all.open = false;
    // The same with the currencies switched off, read from the record.
    w.mode.currencies = 'off';
    assert.deepEqual(p.openOf('anna'), ['iron', 'gold', 'earned']);
    assert.deepEqual(p.openOf(cidOwner), []);
    all.open = true;
    assert.deepEqual(p.openOf(cidOwner), ['iron', 'gold', 'earned']);
    all.open = false;
    p.add(cidOwner, 100, 'given');
    assert.equal(p.unlock(cid, 'iron'), "The shard's currencies are not running.");
  });

  test("an unlock's own event and words, as the game says them (Siege's defences)", () => {
    const w = world();
    const said: unknown[] = [];
    const p = progression(
      w.g,
      ownShape(w, {
        said: { unlocked: (who, key, cost) => said.push([who.name, key, cost]) },
        words: {
          open: (name) => `The ${name.toLowerCase()} is open to you already.`,
          short: (_name, cost, have) => `That costs ${cost} renown: you have ${have}.`,
        },
      }),
    );
    const ann = w.person(1, 'Ann');
    assert.equal(p.unlock(ann, 'iron'), 'That costs 40 renown: you have 0.');
    p.add('anna', 40, 'given');
    assert.equal(p.unlock(ann, 'iron'), undefined);
    assert.equal(p.unlock(ann, 'iron'), 'The iron door is open to you already.');
    assert.deepEqual(said, [['Ann', 'iron', 40]]);
    assert.equal(
      w.emitted.some((e) => e.type === 'unlock-bought'),
      false,
    );
    assert.equal(p.events['unlock-bought'], undefined);
  });

  test("the panel's purchases are the game's: staff's rank set and gift land in the record, and are said", () => {
    const w = world();
    const p = progression(w.g, ownShape(w));
    w.person(1, 'Ann');
    assert.equal(w.api().setRank('test gate', 'vigour', 'anna', 2, { by: 'Boss' }), undefined);
    assert.equal(p.rank('anna', 'vigour'), 2);
    assert.deepEqual(w.record('anna')['ranks'], { vigour: 2 });
    assert.equal(
      w.api().buyWare('test gate', 'haste', 'anna', { free: true, by: 'Boss' }),
      undefined,
    );
    assert.deepEqual(w.emitted.at(-1), {
      type: 'upgrade-bought',
      data: {
        serial: null,
        name: 'anna',
        account: 'anna',
        upgrade: 'haste',
        rank: 1,
        cost: 0,
        by: 'Boss',
      },
    });
  });

  test('rows, the events listed, and what the overview shows', () => {
    const w = world();
    const p = progression(w.g, ownShape(w));
    const ann = w.person(1, 'Ann');
    p.add('anna', 100, 'given');
    p.buy(ann, 'vigour');
    assert.deepEqual(p.rows('anna').upgrades, [
      { key: 'vigour', name: 'Vigour', about: 'More hits.', rank: 1, most: 3, cost: 200 },
      { key: 'haste', name: 'Haste', about: 'Quicker.', rank: 0, most: 2, cost: 50 },
    ]);
    assert.deepEqual(Object.keys(p.events).sort(), [
      'reward-reclaimed',
      'reward-taken',
      'unlock-bought',
      'upgrade-bought',
      'upgrades-refunded',
      'ware-bought',
    ]);
    assert.deepEqual(p.overview(), {
      currency: { name: 'test points', title: 'Test Points' },
      shop: 'test gate',
      unlocks: 'test doors',
    });
    assert.deepEqual(p.names, {
      currency: 'test points',
      shop: 'test gate',
      unlocks: 'test doors',
    });
    // The shard's shop sells them in the order given: upgrades, wares, rewards.
    assert.deepEqual(
      w
        .api()
        .wares('test gate', ann)
        .map((one) => [one.key, one.group, one.cost]),
      [
        ['vigour', 'Upgrades', 200],
        ['haste', 'Upgrades', 50],
        ['cloak', 'Wares', 30],
        ['banner', 'Rewards', 0],
      ],
    );
  });
});

describe('whoSaid', () => {
  test("who did something, as the events say: the character, a serial's name, the account alone, or someone", () => {
    const shard = { nameOf: (serial: number) => (serial === 7 ? 'Dupre' : undefined) };
    const ann = { serial: 3, name: 'Ann' } as unknown as Being;
    assert.deepEqual(whoSaid(shard, { being: ann, account: 'anna' }), { serial: 3, name: 'Ann' });
    assert.deepEqual(whoSaid(shard, { serial: 7 }), { serial: 7, name: 'Dupre' });
    // A serial with no name: the account's, and the account not given beside a serial.
    assert.deepEqual(whoSaid(shard, { serial: 8, account: 'bob' }), { serial: 8, name: 'bob' });
    assert.deepEqual(whoSaid(shard, { account: 'anna' }), {
      serial: null,
      name: 'anna',
      account: 'anna',
    });
    assert.deepEqual(whoSaid(shard, {}), { serial: null, name: 'someone' });
  });
});
