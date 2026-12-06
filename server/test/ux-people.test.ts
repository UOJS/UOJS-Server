import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { buildApi } from '../src/admin/admin-api.ts';
import { pickPrompt } from '../src/admin/staff-channel.ts';
import { startTestServer, type TestServer } from './support/client.ts';

/**
 * The staff panel's people pages, as the UX audit of 2026-12-06 left them: the Accounts list
 * searched and paged on the server, an account opened by its whole name, comments removed by their
 * time, stats and fame set only where typed, the in-game click saying what it is for, and the
 * panel's own helpers for these (one per moderation step, the forms, the address, the way back).
 */

describe('the Accounts list on the server', () => {
  let ts: TestServer;
  let api: ReturnType<typeof buildApi>;
  const list = (query: Record<string, string> = {}) =>
    api.reads['/api/accounts']!('boss', new URLSearchParams(query)) as never;
  const run = async (path: string, body: Record<string, unknown>) =>
    await api.actions[path]!.run(body, 'boss');

  before(async () => {
    ts = await startTestServer();
    api = buildApi({
      ctx: ts.server.ctx,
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
    for (const name of ['bob', 'bobby', 'carla', 'dora', 'eve'])
      await run('/api/accounts/create', { account: name, password: 'secret' });
    const { accounts } = ts.server.ctx;
    // Logins write this down; the test has none, so it is set as a login would leave it.
    accounts.get('carla')!.loginAddresses = ['203.0.113.40'];
    await run('/api/accounts/ban', { account: 'eve', banned: true });
    ts.server.ctx.roles.set('dora', 'gm');
  });
  after(() => ts.stop());

  test('without a limit it is the whole list, as callers had it', () => {
    const all = list() as { username: string }[];
    assert.ok(Array.isArray(all));
    for (const name of ['bob', 'bobby', 'carla', 'dora', 'eve'])
      assert.ok(
        all.some((a) => a.username === name),
        name,
      );
  });

  test('a search finds by name or by an address logged in from; an account by its whole name only', () => {
    const names = (query: Record<string, string>) =>
      (list(query) as { username: string }[]).map((a) => a.username).sort();
    assert.deepEqual(names({ q: 'BOB' }), ['bob', 'bobby']);
    assert.deepEqual(names({ account: 'BOB' }), ['bob'], '"bob" is not "bobby"');
    assert.deepEqual(names({ q: '203.0.113' }), ['carla']);
    assert.deepEqual(names({ q: 'nobody-at-all' }), []);
  });

  test('a page: its accounts, the total, and how many of the search are in each filter', () => {
    const page = list({ q: 'b', limit: '1', offset: '1' }) as {
      total: number;
      offset: number;
      limit: number;
      counts: Record<string, number>;
      accountsInAll: number;
      accounts: { username: string }[];
    };
    assert.equal(page.total, 2);
    assert.equal(page.offset, 1);
    assert.equal(page.limit, 1);
    assert.equal(page.accounts.length, 1);
    assert.equal(page.counts['all'], 2);
    assert.ok(page.accountsInAll >= 5);
    const banned = list({ filter: 'banned', limit: '50' }) as {
      accounts: { username: string }[];
      counts: Record<string, number>;
    };
    assert.deepEqual(
      banned.accounts.map((a) => a.username),
      ['eve'],
    );
    const staff = list({ filter: 'staff', limit: '50' }) as { accounts: { username: string }[] };
    assert.ok(staff.accounts.some((a) => a.username === 'dora'));
    assert.ok(!staff.accounts.some((a) => a.username === 'carla'));
    // The login service's admins, whom the shard keeps no role for, are staff when the panel says so.
    const also = list({ filter: 'staff', alsoStaff: 'Carla', limit: '50' }) as {
      accounts: { username: string }[];
    };
    assert.ok(also.accounts.some((a) => a.username === 'carla'));
    assert.throws(() => list({ filter: 'nonsense' }), /filter/);
    assert.throws(() => list({ limit: '0' }), /limit/);
  });

  test('a comment is removed by its time, not a number that may have moved', async () => {
    const { accounts } = ts.server.ctx;
    await accounts.update(accounts.get('bob')!, {
      comments: [
        { by: 'a', text: 'first', time: '2026-12-01T00:00:00.000Z' },
        { by: 'b', text: 'second', time: '2026-12-02T00:00:00.000Z' },
      ],
    });
    // Someone else removes the first meanwhile; the second is still found by its time.
    await run('/api/accounts/comment', { account: 'bob', index: 0, text: '' });
    await run('/api/accounts/comment', {
      account: 'bob',
      at: '2026-12-02T00:00:00.000Z',
      text: '',
    });
    assert.equal(accounts.get('bob')!.comments, undefined, 'none left');
    await assert.rejects(
      run('/api/accounts/comment', { account: 'bob', at: '2026-12-02T00:00:00.000Z', text: '' }),
      /no longer there/,
    );
  });
});

describe('what the game says as staff are asked to click', () => {
  test('the action asked for, on one line, or the staff tool', () => {
    assert.equal(pickPrompt('Click the person to jail.'), 'Click the person to jail.');
    assert.equal(pickPrompt('  Click\nthe   thing. '), 'Click the thing.');
    assert.equal(pickPrompt('x'.repeat(300)).length, 120);
    assert.equal(pickPrompt(undefined), 'Pick something for the staff tool.');
    assert.equal(pickPrompt(42), 'Pick something for the staff tool.');
  });
});

describe('the panel', () => {
  const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
  function openPanel() {
    const element = (): Record<string, unknown> =>
      new Proxy(
        {
          value: '',
          dataset: {},
          style: {},
          classList: { add() {}, remove() {}, toggle() {} },
        } as Record<string, unknown>,
        {
          get: (target, key) =>
            key in target
              ? target[key as string]
              : typeof key === 'string'
                ? () => element()
                : undefined,
        },
      );
    const context = createContext({
      Element: class {},
      ResizeObserver: class {
        observe() {}
      },
      URLSearchParams,
      window: element(),
      document: {
        addEventListener() {},
        createElement: element,
        createTextNode: element,
        body: element(),
        querySelector: () => null,
        querySelectorAll: () => [],
        getElementById: element,
        documentElement: { dataset: {} },
      },
      localStorage: { getItem: () => null, setItem() {} },
      matchMedia: () => element(),
      clearInterval,
      setInterval: () => 0,
      setTimeout: () => 0,
      clearTimeout: () => undefined,
      location: { hash: '', pathname: '/', search: '' },
    });
    const run = (code: string) => runInContext(code, context);
    run(source.slice(0, source.lastIndexOf('start();')));
    run(`
      var calls = [];
      var answers = [];
      act = async (path, body, confirm) => (calls.push([path, body, confirm?.title ?? null]), { ok: true });
      ask = async () => answers.shift() ?? null;
      notice = () => {};
    `);
    return run;
  }
  const calls = (run: (code: string) => unknown) =>
    JSON.parse(run('JSON.stringify(calls)') as string) as [string, unknown, string | null][];

  test('each moderation step is one helper: a reason asked where the server keeps one', async () => {
    const run = openPanel();
    run(`var who = { serial: 7, name: 'Grim' }`);
    run(`answers.push({ reason: ' Spam. ' }, { reason: '' }, { reason: 'Rude.' })`);
    await run('moderate.squelch(who)');
    await run('moderate.freeze(who)');
    await run('moderate.disconnect(who)');
    await run('moderate.squelch(who, false)');
    await run('moderate.pardon(who)');
    assert.deepEqual(calls(run), [
      ['/api/characters/squelch', { serial: 7, squelched: true, reason: 'Spam.' }, null],
      ['/api/characters/freeze', { serial: 7, frozen: true }, null],
      ['/api/players/kick', { serial: 7, reason: 'Rude.' }, null],
      ['/api/characters/squelch', { serial: 7, squelched: false }, null],
      ['/api/characters/pardon', { serial: 7 }, 'Pardon Grim?'],
    ]);
  });

  test('a form sends only the figures typed in it, never one that moved on meanwhile', async () => {
    const run = openPanel();
    run(`
      var field = (value) => ({ value, dataset: {}, addEventListener() {} });
      var form = { inputs: { fame: field(''), karma: field('') } };
      showCurrent(form, { fame: 100, karma: 200 });
    `);
    assert.equal(run('form.inputs.karma.value'), 200);
    // Fame is typed; karma moves on in the game before Set is pressed.
    run(`form.inputs.fame.value = '5000'; form.inputs.fame.dataset.typed = '1'`);
    run('showCurrent(form, { fame: 100, karma: 900 })');
    assert.equal(run('form.inputs.fame.value'), '5000', 'what was typed is kept');
    assert.equal(run('form.inputs.karma.value'), 900, 'the rest follows the server');
    await run(`sendChanged(form, '/api/characters/standing', 7)`);
    assert.deepEqual(calls(run), [['/api/characters/standing', { serial: 7, fame: 5000 }, null]]);
    // Nothing typed: nothing sent.
    await run(`sendChanged(form, '/api/characters/standing', 7)`);
    assert.equal(calls(run).length, 1);
  });

  test("an era's controls: shown from their era on, and all while the era is not known", () => {
    const run = openPanel();
    assert.equal(run(`eraFrom('hs')`), true, 'not known yet');
    run(`state.status = { era: { key: 'lbr' } }`);
    assert.equal(run(`eraFrom('aos')`), false);
    assert.equal(run(`eraFrom('td')`), true);
    run(`state.status = { era: { key: 'hs' } }`);
    assert.equal(run(`eraFrom('hs')`), true);
    assert.equal(run(`eraFrom('tol')`), false);
  });

  test("the character page goes back to a page the role has: a game master's is not Accounts", () => {
    const run = openPanel();
    run(`state.areas = ['players', 'characters', 'world']; state.service = null`);
    run(`state.cameFrom = 'accounts'`);
    assert.equal(run('backPage()'), 'players');
    run(`state.cameFrom = 'spawners'`);
    assert.equal(run('backPage()'), 'spawners', 'Spawners is a page to go back to');
    run(`state.areas = null; state.cameFrom = 'accounts'`);
    assert.equal(run('backPage()'), 'accounts');
  });

  test("the Accounts search and the Help pages' choice are kept in the address", () => {
    const run = openPanel();
    run(`
      state.section = 'accounts';
      state.accountSearch = 'bob';
      state.accountExact = true;
      state.accountFilter = 'banned';
      state.accountOffset = 50;
    `);
    assert.equal(run('addressQuery().toString()'), 'account=bob&filter=banned&from=50');
    run(`takeAddress({ name: 'accounts', query: new URLSearchParams('q=Mire&filter=online') })`);
    assert.equal(run('state.accountSearch'), 'mire');
    assert.equal(run('state.accountExact'), false);
    assert.equal(run('state.accountFilter'), 'online');
    assert.equal(run('state.accountOffset'), 0);

    run(`takeAddress({
      name: 'helpPages',
      helpTab: 'history',
      query: new URLSearchParams('page=12&player=kim&outcome=answered&from=50&kind=nonsense'),
    })`);
    assert.equal(run('helpPage.tab'), 'history');
    assert.equal(run('helpPage.selected'), 12);
    assert.equal(run('helpPage.searched.player'), 'kim');
    assert.equal(run('helpPage.searched.outcome'), 'answered');
    assert.equal(run('helpPage.searched.kind'), '', 'a kind there is not is left out');
    assert.equal(run('helpPage.offset'), 50);
    run(`state.section = 'helpPages'`);
    assert.equal(run('addressQuery().toString()'), 'page=12&player=kim&outcome=answered&from=50');
  });

  test("what the panel offers follows the access level's permissions: none said is every one", () => {
    const run = openPanel();
    run(`state.permissions = null; state.areas = null; state.service = null`);
    assert.equal(run(`can('power:era.change')`), true);
    assert.equal(run(`offered('levels')`), true);
    run(`state.permissions = ['read:players', 'action:help/close']; state.areas = ['players']`);
    assert.equal(run(`can('power:era.change')`), false);
    assert.equal(run(`canAct('help', { name: 'close' })`), true);
    assert.equal(run(`canAct('help', { name: 'reopen' })`), false);
    assert.equal(run(`offered('levels')`), false, 'the levels are read with the accounts');
    assert.equal(run(`offered('windows')`), false, "the windows need the client's art");
    // The level chosen on the Access levels page is kept in the address.
    run(`takeAddress({ name: 'levels', query: new URLSearchParams('level=seer') })`);
    assert.equal(run('levelsPage.chosen'), 'seer');
    run(`state.section = 'levels'`);
    assert.equal(run('addressQuery().toString()'), 'level=seer');
    // The levels an account may give: Player, then those it may give.
    assert.deepEqual(
      JSON.parse(
        run(`JSON.stringify(levelChoices({ levels: [
          { key: 'player', name: 'Player', rank: 0, mayGive: true },
          { key: 'gm', name: 'Game master', rank: 1, mayGive: true },
          { key: 'admin', name: 'Admin', rank: 2, mayGive: false },
        ] }).map((one) => one.key))`) as string,
      ),
      ['', 'gm'],
    );
  });

  test('opening an account from elsewhere asks for it by its whole name', () => {
    const run = openPanel();
    run(`state.areas = null; go = async () => undefined`);
    run(`openAccount('Bob', 7)`);
    assert.equal(run('state.accountSearch'), 'bob');
    assert.equal(run('state.accountExact'), true);
  });

  test('what is read only now and then is kept, and read again when asked anew', async () => {
    const run = openPanel();
    run(`var reads = 0; var read = async () => ++reads;`);
    assert.equal(await run(`readSlowly('x', 30, false, read)`), 1);
    assert.equal(await run(`readSlowly('x', 30, false, read)`), 1, 'kept');
    assert.equal(await run(`readSlowly('x', 30, true, read)`), 2, 'fresh');
    assert.equal(await run(`readSlowly('y', 30, false, read)`), 3, 'another is its own');
  });
});
