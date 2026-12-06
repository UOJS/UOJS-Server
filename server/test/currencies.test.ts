import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { testRoles } from './support/roles.ts';
// Scripts kept outside the server find its packages, as the server lets them as it starts.
import '../src/scripting/own-packages.ts';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { checkPreview, confirmSheet, previewSets } from '../scripts/game/_ui/index.ts';
import {
  declareCurrency,
  declareShop,
  declareUnlocks,
  type Change,
  type Currencies,
  type Purchases,
} from '../scripts/game/currencies/_api.ts';
import { buyQuestion } from '../scripts/game/currencies/_shop.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * Currencies (kept by account or character, capped and in steps, spent all
 * or nothing, with their history), unlocks (earned once what they require is
 * open, bought, given and taken back, and what has opened since last asked),
 * and shops (wares of every kind, ranks dearer each time and given back, a
 * window to buy from), as the `currencies` system keeps them; its panel and
 * API; and the example that uses all three, the Pit.
 */

/** A scene whose characters 1 and 2 share the account "anna"; anyone else has none. */
function setUp() {
  const s = scene();
  marks.clear();
  const accounts = new Map<number, string>([
    [1, 'anna'],
    [2, 'anna'],
  ]);
  attachAccounts(s, accounts);
  declareCurrency({ name: 'test tokens', scope: 'account-else-character', most: 100, history: 3 });
  declareCurrency({ name: 'test marks', scope: 'character', step: 0.01 });
  declareCurrency({ name: 'test crowns', scope: 'account' });
  const api = () => s.world.services.get('currencies') as unknown as Currencies;
  const being = (m: Mobile): Being => s.scripts.being(m);
  return { s, api, being, accounts };
}

function attachAccounts(s: Scene, accounts: Map<number, string>): void {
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
}

/** The honours the tests share: earned by marks, one after another, one bought, one only given. */
const declareHonours = () =>
  declareUnlocks({
    name: 'test honours',
    scope: 'character',
    entries: [
      {
        key: 'first',
        name: 'First',
        earned: (who) => (who.being ? (marks.get(who.serial!) ?? 0) >= 1 : false),
      },
      {
        key: 'second',
        name: 'Second',
        requires: ['first'],
        earned: (who) => (marks.get(who.serial!) ?? 0) >= 5,
        progress: (who) => [Math.min(5, marks.get(who.serial!) ?? 0), 5],
      },
      {
        key: 'third',
        name: 'Third',
        requires: ['second'],
        price: { currency: 'test tokens', amount: 20 },
      },
      { key: 'given', name: 'Given' },
    ],
  });
/** What earns the honours, by serial: the tests set it. */
const marks = new Map<number, number>();

describe('currencies', () => {
  test("kept by account, shared by its characters; by the character's own where it has none", () => {
    const { s, api, being } = setUp();
    const a = s.person(1, 'Ann', 30, 30);
    const b = s.person(2, 'Ben', 31, 30);
    const c = s.person(3, 'Cid', 32, 30);
    api().add('test tokens', being(a), 30, 'a win');
    assert.equal(api().balance('test tokens', being(b)), 30, 'the same account');
    assert.equal(api().balance('test tokens', 'anna'), 30, 'by the account');
    assert.equal(api().balance('test tokens', a.serial), 30, 'by a serial');
    api().add('test tokens', being(c), 10, 'a win');
    assert.equal(api().balance('test tokens', being(c)), 10);
    assert.equal(api().balance('test tokens', being(a)), 30);
    // Kept by the character alone: Ann's are not Ben's.
    api().add('test marks', being(a), 2, 'marked');
    assert.equal(api().balance('test marks', being(b)), 0);
    // An account's alone: none for one with no account.
    const none = api().add('test crowns', being(c), 1, 'given');
    assert.match((none as { error: string }).error, /Cid has no account/);
    const byAccount = api().add('test marks', 'anna', 1, 'given');
    assert.match((byAccount as { error: string }).error, /each character/);
    // The event says whose.
    const changed = s.events.filter((e) => e.type === 'currency.changed');
    assert.deepEqual(changed[0]!.data, {
      currency: 'test tokens',
      owner: 'anna',
      account: 'anna',
      was: 0,
      now: 30,
      change: 30,
      why: 'a win',
    });
    assert.equal(changed[1]!.data['serial'], c.serial);
    assert.equal(changed[1]!.data['owner'], 'Cid');
    // Who has most, the most first.
    assert.deepEqual(
      api()
        .holders('test tokens')
        .map((one) => [one.name, one.value]),
      [
        ['anna', 30],
        ['Cid', 10],
      ],
    );
  });

  test('capped and in steps; spent all or nothing; set within bounds; its last changes kept', () => {
    const { s, api, being } = setUp();
    const a = s.person(1, 'Ann', 30, 30);
    const added = api().add('test tokens', being(a), 250, 'a jackpot') as Change;
    assert.deepEqual([added.was, added.now, added.change], [0, 100, 100], 'no more than its most');
    assert.match(api().spend('test tokens', being(a), 150, 'too dear')!, /only 100 test tokens/);
    assert.equal(api().balance('test tokens', being(a)), 100, 'nothing taken');
    assert.equal(api().spend('test tokens', being(a), 40, 'a sword'), undefined);
    assert.equal(api().balance('test tokens', being(a)), 60);
    assert.match((api().set('test tokens', being(a), -1, 'x') as { error: string }).error, /less/);
    assert.match((api().set('test tokens', being(a), 101, 'x') as { error: string }).error, /more/);
    api().set('test tokens', being(a), 5, 'put right', 'Boss');
    // Taken below nothing, it stops at nothing.
    assert.equal((api().add('test tokens', being(a), -50, 'fined') as Change).now, 0);
    // Three kept, the latest last.
    assert.deepEqual(
      api()
        .history('test tokens', being(a))
        .map((one) => [one.why, one.now, one.by ?? null]),
      [
        ['a sword', 60, null],
        ['put right', 5, 'Boss'],
        ['fined', 0, null],
      ],
    );
    // Hundredths: kept to them, however the sum falls.
    api().add('test marks', being(a), 0.1, 'x');
    api().add('test marks', being(a), 0.2, 'x');
    assert.equal(api().balance('test marks', being(a)), 0.3);
    api().add('test marks', being(a), 1.004, 'x');
    assert.equal(api().balance('test marks', being(a)), 1.3);
  });

  test('kept over a restart, and for one who is away', () => {
    const { s, api, being } = setUp();
    const c = s.person(3, 'Cid', 32, 30);
    api().add('test marks', being(c), 4.5, 'kept');
    api().add('test tokens', 'anna', 12, 'kept');
    const r = s.restart();
    const again = r.world.services.get('currencies') as unknown as Currencies;
    // Away: asked by serial, and changed so.
    assert.equal(again.balance('test marks', c.serial), 4.5);
    again.add('test marks', c.serial, 1, 'while away');
    const back = r.enter(c.serial);
    assert.equal(again.balance('test marks', r.scripts.being(back)), 5.5);
    assert.equal(again.balance('test tokens', 'anna'), 12);
    assert.equal(again.history('test marks', c.serial).length, 2);
  });
});

describe('unlocks', () => {
  test('earned once what they require is open, said once; bought; given and taken back; what is new since last asked', () => {
    const { s, api, being } = setUp();
    declareHonours();
    const c = s.person(3, 'Cid', 32, 30);
    marks.set(c.serial, 0);
    const standing = () =>
      Object.fromEntries(
        api()
          .standing('test honours', being(c))
          .map((one) => [one.key, one]),
      );
    // Asked as a mode begins: the first time, nothing is new, and what is open is where they begin.
    assert.deepEqual(api().newlyOpen('test honours', being(c)), []);
    assert.deepEqual(api().openOf('test honours', being(c)), []);
    assert.equal(standing()['second']!.ready, false);
    assert.deepEqual(standing()['second']!.progress, [0, 5]);
    assert.match(api().buy('test honours', 'third', being(c))!, /Third needs Second first/);
    // Five marks: both earned at once, said once each however often asked.
    marks.set(c.serial, 5);
    assert.deepEqual(api().openOf('test honours', being(c)), ['first', 'second']);
    api().openOf('test honours', being(c));
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'unlock.opened')
        .map((e) => [e.data['key'], e.data['how'], e.data['serial']]),
      [
        ['first', 'earned', c.serial],
        ['second', 'earned', c.serial],
      ],
    );
    assert.deepEqual(
      api()
        .newlyOpen('test honours', being(c))
        .map((one) => one.key),
      ['first', 'second'],
    );
    assert.deepEqual(api().newlyOpen('test honours', being(c)), []);
    // Bought, once they can afford it.
    api().add('test tokens', being(c), 10, 'x');
    assert.match(api().buy('test honours', 'third', being(c))!, /only 10/);
    api().add('test tokens', being(c), 15, 'x');
    assert.equal(api().buy('test honours', 'third', being(c)), undefined);
    assert.equal(api().balance('test tokens', being(c)), 5);
    assert.equal(standing()['third']!.how, 'granted');
    assert.match(api().buy('test honours', 'third', being(c))!, /already/);
    assert.match(api().buy('test honours', 'given', being(c))!, /cannot be bought/);
    // Given by staff, and taken back; what is earned cannot be.
    assert.equal(api().grant('test honours', 'given', c.serial, 'Boss'), undefined);
    assert.equal(api().isOpen('test honours', 'given', being(c)), true);
    assert.match(api().grant('test honours', 'given', c.serial, 'Boss')!, /given already/);
    assert.equal(api().revoke('test honours', 'given', c.serial, 'Boss'), undefined);
    assert.equal(api().isOpen('test honours', 'given', being(c)), false);
    assert.match(api().revoke('test honours', 'first', c.serial, 'Boss')!, /never given/);
    assert.deepEqual(
      api()
        .newlyOpen('test honours', being(c))
        .map((one) => one.key),
      ['third'],
    );
    const said = s.events.filter((e) => e.type.startsWith('unlock.')).slice(2);
    assert.deepEqual(
      said.map((e) => [e.type, e.data['key'], e.data['how'] ?? null, e.data['by'] ?? null]),
      [
        ['unlock.opened', 'third', 'bought', null],
        ['unlock.opened', 'given', 'granted', 'Boss'],
        ['unlock.revoked', 'given', null, 'Boss'],
      ],
    );
    // No longer earned (the marks gone), what required it closes too.
    marks.set(c.serial, 0);
    assert.deepEqual(api().openOf('test honours', being(c)), ['third']);
  });

  test('all open where the set says so; one that requires itself round about is not open by it', () => {
    const { s, api, being } = setUp();
    const c = s.person(3, 'Cid', 32, 30);
    let all = false;
    declareUnlocks({
      name: 'test loop',
      scope: 'account-else-character',
      allOpen: () => all,
      entries: [
        { key: 'a', name: 'A', requires: ['b'], earned: () => true },
        { key: 'b', name: 'B', requires: ['a'], earned: () => true },
      ],
    });
    assert.deepEqual(api().openOf('test loop', being(c)), []);
    all = true;
    assert.deepEqual(
      api()
        .standing('test loop', being(c))
        .map((one) => one.how),
      ['all', 'all'],
    );
  });
});

describe('shops', () => {
  const setUpShop = () => {
    const got = setUp();
    declareHonours();
    declareShop({
      name: 'test shop',
      title: 'The Test Shop',
      currency: 'test tokens',
      confirm: 50,
      refunds: true,
      wares: [
        {
          key: 'bandages',
          name: 'Ten bandages',
          group: 'Supplies',
          price: 5,
          gives: { item: 'bandage', amount: 10 },
        },
        {
          key: 'cloak',
          name: 'A cloak',
          group: 'Supplies',
          price: 60,
          once: true,
          gives: { item: 0x1515, hue: 0x0485, name: 'a test cloak' },
        },
        {
          key: 'purse',
          name: 'A purse',
          group: 'Upgrades',
          price: 10,
          gives: { rank: { most: 2 } },
        },
        {
          key: 'given',
          name: 'Given',
          group: 'Honours',
          price: 15,
          requires: ['test honours:first'],
          gives: { unlock: ['test honours', 'given'] },
        },
        { key: 'fails', name: 'A wish', price: 1, gives: { run: () => 'Not today.' } },
        {
          key: 'nightly',
          name: 'A night ware',
          price: 1,
          when: () => 'Only at night.',
          gives: { run: () => undefined },
        },
      ],
    });
    return got;
  };

  test('wares of every kind bought: an item, ranks dearer each time, an unlock, the script’s own; given back', () => {
    const { s, api, being } = setUpShop();
    const c = s.person(3, 'Cid', 32, 30);
    marks.set(c.serial, 0);
    api().add('test tokens', being(c), 100, 'x');
    const state = () =>
      Object.fromEntries(
        api()
          .wares('test shop', being(c))
          .map((one) => [one.key, one]),
      );
    assert.equal(state()['bandages']!.state, 'buy');
    assert.equal(state()['given']!.state, 'locked');
    assert.equal(state()['given']!.reason, 'Needs First.');
    assert.equal(state()['nightly']!.reason, 'Only at night.');
    // An item, into the pack.
    const bandage = s.scripts.engine.named('bandage')!.graphic;
    assert.equal(api().buyWare('test shop', 'bandages', being(c)), undefined);
    const pack = being(c).pack!;
    assert.equal(
      pack
        .contents()
        .filter((one) => one.graphic === bandage)
        .reduce((sum, one) => sum + one.amount, 0),
      10,
    );
    assert.equal(api().balance('test tokens', being(c)), 95);
    // A rank, dearer each time, to its most.
    assert.equal(state()['purse']!.cost, 10);
    api().buyWare('test shop', 'purse', being(c));
    assert.equal(state()['purse']!.cost, 20);
    api().buyWare('test shop', 'purse', being(c));
    assert.equal(api().rank('test shop', 'purse', being(c)), 2);
    assert.equal(state()['purse']!.state, 'most');
    assert.match(api().buyWare('test shop', 'purse', being(c))!, /highest rank/);
    assert.equal(api().balance('test tokens', being(c)), 65);
    // Once: owned.
    assert.equal(api().buyWare('test shop', 'cloak', being(c)), undefined);
    const cloak = pack.contents().find((one) => one.graphic === 0x1515)!;
    assert.deepEqual([cloak.name, cloak.hue], ['a test cloak', 0x0485]);
    assert.match(api().buyWare('test shop', 'cloak', being(c))!, /already/);
    // The script's own, refused: paid back, and the history says so.
    api().add('test tokens', being(c), 50, 'x');
    assert.equal(api().buyWare('test shop', 'fails', being(c)), 'Not today.');
    assert.equal(api().balance('test tokens', being(c)), 55);
    assert.match(api().history('test tokens', being(c)).at(-1)!.why, /^returned: /);
    // An unlock, once what it requires is open.
    marks.set(c.serial, 1);
    assert.equal(api().buyWare('test shop', 'given', being(c)), undefined);
    assert.equal(api().isOpen('test honours', 'given', being(c)), true);
    assert.equal(state()['given']!.state, 'owned');
    // Its ranks given back: what they cost, the ranks gone.
    assert.match(
      (api().refund('test shop', 'bandages', being(c)) as { error: string }).error,
      /rank/,
    );
    assert.equal(api().refund('test shop', 'purse', being(c), 'Boss'), 30);
    assert.equal(api().rank('test shop', 'purse', being(c)), 0);
    assert.equal(api().balance('test tokens', being(c)), 70);
    const bought = s.events.filter((e) => e.type === 'shop.bought');
    assert.deepEqual(
      bought.map((e) => [e.data['ware'], e.data['cost'], e.data['rank'] ?? null]),
      [
        ['bandages', 5, null],
        ['purse', 10, 1],
        ['purse', 20, 2],
        ['cloak', 60, null],
        ['given', 15, null],
      ],
    );
    const refunded = s.events.find((e) => e.type === 'shop.refunded')!;
    assert.deepEqual(
      [refunded.data['wares'], refunded.data['amount'], refunded.data['by']],
      [['purse'], 30, 'Boss'],
    );
  });

  test('a pack too full: into the bank box, and said', () => {
    const { s, api, being } = setUpShop();
    const c = s.person(3, 'Cid', 32, 30);
    api().add('test tokens', being(c), 100, 'x');
    being(c).pack!.setHolds(0);
    assert.equal(api().buyWare('test shop', 'bandages', being(c)), undefined);
    assert.ok(
      being(c)
        .bankBox.contents()
        .some((one) => one.kind === 'bandage'),
    );
    assert.ok(s.told(c).some((line) => /bank box/.test(line)));
  });

  test('its window: bought from, asked before what is dear, and kept near what it was opened from', () => {
    const { s, api, being } = setUpShop();
    const c = s.person(3, 'Cid', 32, 30);
    const keeper = s.person(4, 'Keeper', 33, 30);
    api().add('test tokens', being(c), 100, 'x');
    assert.equal(api().showShop('test shop', being(c), { near: being(keeper) }), undefined);
    const top = () => [...c.gumps.entries()].at(-1)!;
    // Its buttons: the four groups' tabs (Supplies, Upgrades, Honours, and Wares for those of none), then each
    // ware of the group open that may be bought (Supplies: the bandages, the cloak).
    const [serial, open] = top();
    s.answer(c, serial, open.typeId, 5);
    assert.equal(api().balance('test tokens', being(c)), 95);
    assert.ok(s.told(c).some((line) => line === 'You buy Ten bandages for 5 test tokens.'));
    // The cloak, at 60, is asked about first; yes buys it, and the shop is shown again.
    const [again, shown] = top();
    s.answer(c, again, shown.typeId, 6);
    const [asked, question] = top();
    const yes =
      [
        ...confirmSheet(
          buyQuestion({ name: 'A cloak', graphic: 0x1515, hue: 0x0485 }, '60 test tokens'),
        )
          .buttonValues()
          .values(),
      ].indexOf(true) + 1;
    s.answer(c, asked, question.typeId, yes);
    assert.equal(api().balance('test tokens', being(c)), 35);
    assert.ok(c.gumps.size > 0, 'the shop again');
    // Walked away from its keeper: nothing is sold.
    s.world.relocate(c, { map: 0, x: 60, y: 60, z: 0 });
    const [far, farOpen] = top();
    s.answer(c, far, farOpen.typeId, 5);
    assert.equal(api().balance('test tokens', being(c)), 35);
    assert.ok(s.told(c).some((line) => /too far away/.test(line)));
  });

  test('its previews lay out with nothing the client would draw wrongly', () => {
    setUp();
    const set = previewSets().find((one) => one.window === 'shop')!;
    assert.ok(set, 'the shop has previews');
    for (const one of set.previews) {
      const checked = checkPreview('shop', one.name);
      assert.equal(
        checked.errors,
        0,
        `${one.name}: ${checked.findings.map((f) => f.message).join(' | ')}`,
      );
    }
  });
});

describe('staff: in the game, on the panel and in the API', () => {
  test('[currency adds, sets and grants to whoever is clicked, and opens a shop to try', () => {
    const { s, api, being } = setUp();
    declareHonours();
    const gm = s.person(5, 'Gm', 40, 40);
    gm.accessLevel = 2;
    const c = s.person(3, 'Cid', 41, 40);
    s.scripts.command(gm, '[currency add test tokens 7 a gift');
    s.pick(gm, c);
    assert.equal(api().balance('test tokens', being(c)), 7);
    assert.equal(api().history('test tokens', being(c))[0]!.by, 'Gm');
    assert.equal(api().history('test tokens', being(c))[0]!.why, 'a gift');
    s.scripts.command(gm, '[currency set test marks 2.5');
    s.pick(gm, c);
    assert.equal(api().balance('test marks', being(c)), 2.5);
    s.scripts.command(gm, '[currency grant test honours given');
    s.pick(gm, c);
    assert.equal(api().isOpen('test honours', 'given', being(c)), true);
    s.scripts.command(gm, '[currency balance');
    s.pick(gm, c);
    assert.ok(s.told(gm).some((line) => line.startsWith('test marks: 2.5 (Cid)')));
    s.scripts.command(gm, '[currency nothing');
    assert.ok(s.told(gm).some((line) => /Say list, balance/.test(line)));
  });

  test('listed with who holds most; a character’s balances, unlocks and ranks; changed, checked', async () => {
    const { s, api, being } = setUp();
    declareHonours();
    declareShop({
      name: 'api shop',
      title: 'The API Shop',
      currency: 'test tokens',
      refunds: true,
      wares: [{ key: 'purse', name: 'A purse', price: 4, gives: { rank: { most: 3 } } }],
    });
    const panel = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
        roles: testRoles({}, undefined, 'admin'),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const read = async (path: string, query: Record<string, string> = {}) =>
      (await panel.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
        string,
        unknown
      >;
    const act = async (path: string, body: object) =>
      (await panel.actions[path]!.run(body as never, 'boss')) as string;
    const a = s.person(1, 'Ann', 30, 30);
    const c = s.person(3, 'Cid', 32, 30);
    await act('/api/currencies/add', { currency: 'test tokens', serial: c.serial, amount: 40 });
    await act('/api/currencies/set', {
      currency: 'test tokens',
      account: 'anna',
      value: 60,
      why: 'a prize',
    });
    assert.equal(api().balance('test tokens', being(a)), 60);
    assert.equal(api().history('test tokens', 'anna')[0]!.by, 'boss');
    // Checked: numbers, within the most, in steps, a character there is.
    await assert.rejects(
      act('/api/currencies/add', { currency: 'test tokens', serial: c.serial, amount: 'lots' }),
      { status: 400 },
    );
    await assert.rejects(
      act('/api/currencies/add', { currency: 'test tokens', serial: c.serial, amount: 70 }),
      { status: 400 },
    );
    await assert.rejects(
      act('/api/currencies/set', { currency: 'test tokens', serial: c.serial, value: 1.5 }),
      { status: 400 },
    );
    await assert.rejects(
      act('/api/currencies/set', { currency: 'nothing', serial: c.serial, value: 1 }),
      { status: 404 },
    );
    await assert.rejects(
      act('/api/currencies/set', { currency: 'test tokens', serial: 0x7777, value: 1 }),
      { status: 404 },
    );
    await assert.rejects(
      act('/api/currencies/add', { currency: 'test crowns', serial: c.serial, amount: 1 }),
      { status: 404 },
    );
    const listed = (await read('/api/currencies')) as {
      available: boolean;
      currencies: { name: string; holders: number; total: number; top: { name: string }[] }[];
      unlocks: { name: string; entries: { key: string }[] }[];
      shops: { name: string; wares: { key: string; gives: string; most: number | null }[] }[];
    };
    const tokens = listed.currencies.find((one) => one.name === 'test tokens')!;
    assert.deepEqual(
      [tokens.holders, tokens.total, tokens.top.map((one) => one.name)],
      [2, 100, ['anna', 'Cid']],
    );
    assert.deepEqual(
      listed.unlocks.find((one) => one.name === 'test honours')!.entries.map((one) => one.key),
      ['first', 'second', 'third', 'given'],
    );
    assert.deepEqual(listed.shops.find((one) => one.name === 'api shop')!.wares[0], {
      key: 'purse',
      name: 'A purse',
      group: 'Wares',
      price: 4,
      gives: 'rank',
      most: 3,
      once: false,
      requires: [],
      describe: null,
    });
    // Granted and taken back; a rank bought, and refunded.
    await act('/api/currencies/grant', { set: 'test honours', key: 'given', serial: c.serial });
    await assert.rejects(
      act('/api/currencies/grant', { set: 'test honours', key: 'given', serial: c.serial }),
      { status: 409 },
    );
    await assert.rejects(
      act('/api/currencies/grant', { set: 'test honours', key: 'nope', serial: c.serial }),
      { status: 404 },
    );
    api().buyWare('api shop', 'purse', being(c));
    const of = (await read('/api/currencies/of', { serial: String(c.serial) })) as {
      balances: { currency: string; value: number | null; whose?: string; error?: string }[];
      unlocks: { set: string; entries: { key: string; open: boolean; how: string | null }[] }[];
      ranks: { shop: string; ware: string; rank: number; most: number; file: string | null }[];
    };
    assert.deepEqual(
      of.balances
        .filter((one) => one.currency.startsWith('test'))
        .map((one) => [one.currency, one.value, one.whose ?? one.error]),
      [
        ['test tokens', 36, 'character'],
        ['test marks', 0, 'character'],
        ['test crowns', null, 'Cid has no account.'],
      ],
    );
    assert.deepEqual(
      of.unlocks
        .find((one) => one.set === 'test honours')!
        .entries.filter((one) => one.open)
        .map((one) => [one.key, one.how]),
      [['given', 'granted']],
    );
    assert.deepEqual(
      of.ranks.find((one) => one.shop === 'api shop'),
      {
        shop: 'api shop',
        shopTitle: 'The API Shop',
        ware: 'purse',
        name: 'A purse',
        rank: 1,
        spent: 4,
        most: 3,
        refunds: true,
        file: null,
      },
    );
    await act('/api/currencies/revoke', { set: 'test honours', key: 'given', serial: c.serial });
    await act('/api/currencies/refund', { shop: 'api shop', serial: c.serial });
    assert.equal(api().balance('test tokens', being(c)), 40);
    await assert.rejects(act('/api/currencies/refund', { shop: 'api shop', serial: c.serial }), {
      status: 409,
    });
    const history = (await read('/api/currencies/history', {
      currency: 'test tokens',
      serial: String(c.serial),
    })) as { changes: Change[] };
    assert.deepEqual(
      history.changes.map((one) => one.now),
      [40, 36, 40],
      'the last three kept: 40 added, 4 spent, 4 back',
    );
  });
});

describe('the example: the Pit', () => {
  test('a win in the pit pays tokens and opens an honour; the stone is the shop; a deeper purse pays more', async () => {
    const s = scene();
    await s.scripts.load(join(import.meta.dirname, '..', 'scripts', 'examples'));
    assert.deepEqual(
      s.scripts.errors.filter((e) => /pit|currenc/i.test(e.where)),
      [],
    );
    const api = () => s.world.services.get('currencies') as unknown as Currencies;
    const gm = s.person(1, 'Gm', 40, 40);
    gm.accessLevel = 2;
    s.scripts.command(gm, '[pit place');
    s.pick(gm, { x: 42, y: 40 });
    const stone = [...s.world.items.all()].find(
      (one) => one.place.kind === 'world' && one.itemId === 0x0ed4,
    );
    assert.ok(stone, 'the stone stands');
    const winner = s.person(2, 'Winner', 43, 41);
    const loser = s.person(3, 'Loser', 44, 41);
    const bout = () => {
      const back = s.world.mobiles.get(loser.serial)!;
      s.scripts.being(back).damage(back.hits + 50, s.scripts.being(winner));
      for (let i = 0; i < 4; i++) s.clock.advance(250);
      s.combat.resurrect(back);
      back.hits = back.hitsMax;
    };
    bout();
    const w = s.scripts.being(winner);
    assert.equal(api().balance('pit wins', w), 1);
    assert.equal(api().balance('pit tokens', w), 10);
    assert.ok(
      s.told(winner).some((line) => line === 'You have earned an honour of the pit: Blooded.'),
      s.told(winner).join(' | '),
    );
    // The stone: what they have won, and the quartermaster's window.
    const before = winner.gumps.size;
    s.scripts.use(winner, stone);
    assert.ok(winner.gumps.size > before, 'the shop is open');
    assert.ok(s.told(winner).some((line) => /won 1 bouts, and are Blooded/.test(line)));
    // A deeper purse: two tokens more a win.
    api().add('pit tokens', w, 100, 'a test');
    assert.equal(api().buyWare('pit quartermaster', 'purse', w), undefined);
    const had = api().balance('pit tokens', w);
    bout();
    assert.equal(api().balance('pit tokens', w), had + 12);
    // Named so once gilded.
    api().add('pit tokens', w, 300, 'a test');
    assert.equal(api().buyWare('pit quartermaster', 'gilded', w), undefined);
    assert.equal(s.scripts.engine.nameParts(w).above, '[Gilded]');
  });
});

describe('what a mode with saves of its own needs', () => {
  test('unlocks and purchases kept where the mode keeps them, read from there as they stood', () => {
    const { s, api, being } = setUp();
    const c = s.person(3, 'Cid', 32, 30);
    // The mode's own saves, as they were before: keys bought, and an upgrade's rank and what it cost.
    const keys = new Map<number, string[]>([[c.serial, ['old']]]);
    const bought = new Map<number, Purchases>([[c.serial, { purse: { count: 1, spent: 10 } }]]);
    declareUnlocks({
      name: 'own unlocks',
      scope: 'character',
      entries: [
        { key: 'old', name: 'Old' },
        { key: 'new', name: 'New' },
      ],
      store: {
        read: (holder) => keys.get(holder.serial!),
        write: (holder, now) => void keys.set(holder.serial!, now),
      },
    });
    declareShop({
      name: 'own shop',
      title: 'Its Own Shop',
      currency: 'test marks',
      refunds: true,
      wares: [{ key: 'purse', name: 'A purse', price: 10, gives: { rank: { most: 3 } } }],
      store: {
        read: (holder) => bought.get(holder.serial!),
        write: (holder, now) => void bought.set(holder.serial!, now),
      },
    });
    assert.deepEqual(api().openOf('own unlocks', being(c)), ['old']);
    assert.equal(api().grant('own unlocks', 'new', being(c), 'Boss'), undefined);
    assert.deepEqual(keys.get(c.serial), ['old', 'new']);
    api().revoke('own unlocks', 'old', being(c), 'Boss');
    assert.deepEqual(keys.get(c.serial), ['new']);
    assert.equal(api().rank('own shop', 'purse', being(c)), 1);
    assert.equal(api().spent('own shop', 'purse', being(c)), 10);
    api().add('test marks', being(c), 50, 'x');
    assert.equal(api().buyWare('own shop', 'purse', being(c)), undefined);
    assert.deepEqual(bought.get(c.serial), { purse: { count: 2, spent: 30 } });
    assert.equal(api().refund('own shop', undefined, being(c)), 30);
    assert.deepEqual(bought.get(c.serial), {});
  });

  test('a rank set, a ware given for nothing and an unlock granted as bought, for one away; spent readable', () => {
    const { s, api, being } = setUp();
    declareHonours();
    const heard: string[] = [];
    declareShop({
      name: 'away shop',
      title: 'The Away Shop',
      currency: 'test tokens',
      refunds: true,
      wares: [
        { key: 'purse', name: 'A purse', price: 10, gives: { rank: { most: 5 } } },
        { key: 'boots', name: 'Boots', price: 3, gives: { item: 0x170b } },
        { key: 'given', name: 'Given', price: 3, gives: { unlock: ['test honours', 'given'] } },
      ],
      onBought: (holder, ware, cost, how) =>
        void heard.push(
          `${holder.account ?? holder.serial} ${ware.key} ${cost} ${how.free} ${how.by ?? ''}`,
        ),
    });
    // The account "anna", nobody of it in the game.
    assert.equal(
      api().setRank('away shop', 'purse', 'anna', 3, { spent: 60, by: 'Boss' }),
      undefined,
    );
    assert.equal(api().rank('away shop', 'purse', 'anna'), 3);
    assert.equal(api().spent('away shop', 'purse', 'anna'), 60);
    assert.deepEqual(
      api()
        .wares('away shop', 'anna')
        .filter((one) => one.key === 'purse')
        .map((one) => [one.count, one.spent, one.cost]),
      [[3, 60, 40]],
    );
    // Lowered, what was paid for the ranks kept; raised, the ranks added cost nothing.
    api().setRank('away shop', 'purse', 'anna', 1);
    assert.equal(api().spent('away shop', 'purse', 'anna'), 10);
    api().setRank('away shop', 'purse', 'anna', 2);
    assert.equal(api().spent('away shop', 'purse', 'anna'), 10);
    assert.match(api().setRank('away shop', 'purse', 'anna', 6)!, /from none to 5/);
    const set = s.events
      .filter((e) => e.type === 'shop.set')
      .map((e) => [e.data['was'], e.data['count'], e.data['by'] ?? null]);
    assert.deepEqual(set, [
      [0, 3, 'Boss'],
      [3, 1, null],
      [1, 2, null],
    ]);
    // Given for nothing: a rank up one, nothing taken.
    assert.equal(
      api().buyWare('away shop', 'purse', 'anna', { free: true, by: 'Boss' }),
      undefined,
    );
    assert.equal(api().rank('away shop', 'purse', 'anna'), 3);
    assert.equal(api().balance('test tokens', 'anna'), 0);
    // A thing only to one in the game.
    assert.match(api().buyWare('away shop', 'boots', 'anna', { free: true })!, /in the game/);
    const ann = s.person(1, 'Ann', 30, 30);
    assert.equal(api().buyWare('away shop', 'boots', being(ann), { free: true }), undefined);
    assert.ok(
      being(ann)
        .pack!.contents()
        .some((one) => one.graphic === 0x170b),
    );
    assert.deepEqual(heard, ['anna purse 0 true Boss', 'anna boots 0 true ']);
    const free = s.events.filter((e) => e.type === 'shop.bought');
    assert.deepEqual(
      free.map((e) => [e.data['ware'], e.data['free'], e.data['by'] ?? null]),
      [
        ['purse', true, 'Boss'],
        ['boots', true, null],
      ],
    );
    // An unlock granted as bought: so said.
    const c = s.person(3, 'Cid', 32, 30);
    assert.equal(
      api().grant('test honours', 'given', c.serial, 'Boss', { how: 'bought' }),
      undefined,
    );
    const opened = s.events.filter((e) => e.type === 'unlock.opened').at(-1)!;
    assert.deepEqual(
      [opened.data['key'], opened.data['how'], opened.data['by']],
      ['given', 'bought', 'Boss'],
    );
  });

  test('refunding every rank names only those bought, and the mode hears of it', () => {
    const { s, api, being } = setUp();
    const heard: string[] = [];
    declareShop({
      name: 'two ranks',
      title: 'Two Ranks',
      currency: 'test tokens',
      refunds: true,
      wares: [
        { key: 'purse', name: 'A purse', price: 5, gives: { rank: { most: 3 } } },
        { key: 'pouch', name: 'A pouch', price: 5, gives: { rank: { most: 3 } } },
      ],
      onRefunded: (holder, wares, amount, by) =>
        void heard.push(`${holder.serial} ${wares.map((w) => w.key).join(',')} ${amount} ${by}`),
    });
    const c = s.person(3, 'Cid', 32, 30);
    api().add('test tokens', being(c), 50, 'x');
    api().buyWare('two ranks', 'purse', being(c));
    api().buyWare('two ranks', 'purse', being(c));
    assert.equal(api().refund('two ranks', undefined, being(c), 'Boss'), 15);
    const refunded = s.events.find((e) => e.type === 'shop.refunded')!;
    assert.deepEqual(refunded.data['wares'], ['purse']);
    assert.equal(api().history('test tokens', being(c)).at(-1)!.why, 'refund: Two Ranks, A purse');
    assert.deepEqual(heard, [`${c.serial} purse 15 Boss`]);
    assert.match(
      (api().refund('two ranks', undefined, being(c)) as { error: string }).error,
      /no rank/,
    );
  });

  test('the first look at a holder says nothing of what was open already; what opens after is said', () => {
    const { s, api, being } = setUp();
    declareHonours();
    const c = s.person(3, 'Cid', 32, 30);
    marks.set(c.serial, 5);
    assert.deepEqual(api().openOf('test honours', being(c)), ['first', 'second']);
    assert.deepEqual(api().newlyOpen('test honours', being(c)), []);
    assert.equal(s.events.filter((e) => e.type === 'unlock.opened').length, 0);
    // A purchase on a first look: the purchase is said, what was open before is not.
    const d = s.person(4, 'Dee', 33, 30);
    marks.set(d.serial, 5);
    api().add('test tokens', being(d), 20, 'x');
    assert.equal(api().buy('test honours', 'third', being(d)), undefined);
    assert.deepEqual(
      s.events.filter((e) => e.type === 'unlock.opened').map((e) => [e.data['key'], e.data['how']]),
      [['third', 'bought']],
    );
    assert.deepEqual(
      api()
        .newlyOpen('test honours', being(d))
        .map((one) => one.key),
      [],
    );
  });
});

describe('staff: a rank set, and a ware given, on the panel and in the API', () => {
  test('set and given for one away; checked', async () => {
    const { s, api } = setUp();
    declareShop({
      name: 'panel shop',
      title: 'The Panel Shop',
      currency: 'test tokens',
      refunds: true,
      wares: [
        { key: 'purse', name: 'A purse', price: 4, gives: { rank: { most: 3 } } },
        { key: 'boots', name: 'Boots', price: 4, gives: { item: 0x170b } },
      ],
    });
    const panel = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
        roles: testRoles({}, undefined, 'admin'),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (path: string, body: object) =>
      (await panel.actions[path]!.run(body as never, 'boss')) as string;
    await act('/api/currencies/rank', {
      shop: 'panel shop',
      ware: 'purse',
      account: 'anna',
      rank: 2,
      spent: 12,
    });
    assert.equal(api().rank('panel shop', 'purse', 'anna'), 2);
    assert.equal(api().spent('panel shop', 'purse', 'anna'), 12);
    await assert.rejects(
      act('/api/currencies/rank', { shop: 'panel shop', ware: 'purse', account: 'anna', rank: 9 }),
      { status: 400 },
    );
    await assert.rejects(
      act('/api/currencies/rank', { shop: 'panel shop', ware: 'nope', account: 'anna', rank: 1 }),
      { status: 404 },
    );
    await act('/api/currencies/give', { shop: 'panel shop', ware: 'purse', account: 'anna' });
    assert.equal(api().rank('panel shop', 'purse', 'anna'), 3);
    assert.equal(api().balance('test tokens', 'anna'), 0);
    await assert.rejects(
      act('/api/currencies/give', { shop: 'panel shop', ware: 'purse', account: 'anna' }),
      { status: 409 },
    );
    await assert.rejects(
      act('/api/currencies/give', { shop: 'panel shop', ware: 'boots', account: 'anna' }),
      { status: 409 },
    );
    const bought = s.events.filter((e) => e.type === 'shop.bought').at(-1)!;
    assert.deepEqual([bought.data['free'], bought.data['by']], [true, 'boss']);
    await act('/api/currencies/refund', { shop: 'panel shop', account: 'anna' });
    assert.equal(api().balance('test tokens', 'anna'), 12);
  });
});

describe('declarations across readings of the scripts', () => {
  const DIR_READY = mkdtemp(join(tmpdir(), 'uojs-currencies-'));
  after(async () => rm(await DIR_READY, { recursive: true, force: true }));

  test("declared at a file's top or in a system's start, each server reads and writes its own", async () => {
    const DIR = await DIR_READY;
    // A mode whose currency, unlocks and shop keep their data in its system's store, reached through a
    // variable of the file set as the system starts: at the file's top...
    const mode = (name: string, where: 'top' | 'start') =>
      [
        "import { system } from '@uojs/server/scripting';",
        "import { declareCurrency, declareShop, declareUnlocks } from '@uojs/server/currencies';",
        'let kept;',
        'function declareAll() {',
        `  declareCurrency({ name: '${name} coins', scope: 'character', store: {`,
        "    read: (h) => kept?.get('c' + h.serial),",
        "    write: (h, v) => kept?.set('c' + h.serial, v) } });",
        `  declareUnlocks({ name: '${name} set', scope: 'character', entries: [{ key: 'a', name: 'A' }], store: {`,
        "    read: (h) => kept?.get('u' + h.serial),",
        "    write: (h, v) => kept?.set('u' + h.serial, v) } });",
        `  declareShop({ name: '${name} shop', title: 'Shop', currency: '${name} coins',`,
        "    wares: [{ key: 'r', name: 'R', price: 1, gives: { rank: { most: 9 } } }], store: {",
        "    read: (h) => kept?.get('p' + h.serial),",
        "    write: (h, v) => kept?.set('p' + h.serial, v) } });",
        '}',
        where === 'top' ? 'declareAll();' : '',
        `export default system('${name}', ({ store }) => { kept = store;${where === 'start' ? ' declareAll();' : ''} });`,
        '',
      ].join('\n');
    await writeFile(join(DIR, 'topmode.ts'), mode('topmode', 'top'));
    await writeFile(join(DIR, 'startmode.ts'), mode('startmode', 'start'));
    const use = (s: Scene, serial: number, coins: number) => {
      const api = s.world.services.get('currencies') as unknown as Currencies;
      for (const name of ['topmode', 'startmode']) {
        api.add(`${name} coins`, serial, coins, 'x');
        api.grant(`${name} set`, 'a', serial, 'Boss');
        api.buyWare(`${name} shop`, 'r', serial);
      }
      return api;
    };
    const kept = (s: Scene, system: string, key: string) =>
      s.world.scriptData.get(system)?.get(key);
    // One server reads the scripts twice...
    const a = scene();
    await a.scripts.load(DIR);
    assert.deepEqual(a.scripts.errors, []);
    a.person(3, 'Cid', 30, 30);
    use(a, 3, 2);
    await a.scripts.load(DIR);
    assert.deepEqual(a.scripts.errors, []);
    const again = use(a, 3, 2);
    for (const name of ['topmode', 'startmode']) {
      // Two coins, less one for the first rank; two more, less two for the second.
      assert.equal(again.balance(`${name} coins`, 3), 1, name);
      assert.equal(kept(a, name, 'c3'), 1);
      assert.equal(again.rank(`${name} shop`, 'r', 3), 2);
    }
    // ...and another, reading them once (the files already read, as the first read them), keeps its own.
    const b = scene();
    await b.scripts.load(DIR);
    assert.deepEqual(b.scripts.errors, []);
    b.person(3, 'Cid', 30, 30);
    const other = use(b, 3, 5);
    for (const name of ['topmode', 'startmode']) {
      assert.equal(other.balance(`${name} coins`, 3), 4, `${name}: its own server's`);
      assert.equal(kept(b, name, 'c3'), 4);
      assert.deepEqual(kept(b, name, 'u3'), ['a']);
      assert.equal(other.rank(`${name} shop`, 'r', 3), 1);
      assert.equal(kept(a, name, 'c3'), 1, "the first server's untouched");
    }
  });
});
