import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * The admin panel (and so the staff tool, which shows it) after the 3 December audit's first pass: the Effects page
 * renames through the definitions' save, so a name another effect has is refused; the character page shows a release
 * from jail owed; and the world page says what the first pass added to the reads it already shows (a bulk order's
 * share, why a ship sinks, Britain Commons, the tent and Kotl City kept away by staff, the Sea Market's crates, a
 * guild member's fealty).
 */

const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

/** The panel's script, read as the page reads it but not started, with `act` and `api` recording what is asked. */
function openPanel() {
  const element = () => ({
    addEventListener() {},
    focus() {},
    getContext() {},
    value: '',
  });
  const context = createContext({
    Element: class {},
    ResizeObserver: class {
      observe() {}
    },
    window: element(),
    document: {
      ...element(),
      querySelectorAll: () => [],
      getElementById: element,
      documentElement: { dataset: {} },
    },
    localStorage: { getItem: () => null, setItem() {} },
    matchMedia: () => element(),
    clearInterval,
    // The panel's once-a-second countdown tick: not wanted while the tests run.
    setInterval: () => 0,
    location: { hash: '', pathname: '/', search: '' },
  });
  const run = (code: string) => runInContext(code, context);
  run(source.slice(0, source.lastIndexOf('start();')));
  run(`
    var calls = [];
    var notices = [];
    notice = (text, bad) => notices.push([text, bad === true]);
    drawEffectsAll = () => {};
    act = async (path, body) => {
      calls.push([path, body]);
      return { ok: true, message: 'Saved.', name: body.name, new: false };
    };
    api = async (path) => {
      calls.push([path]);
      return { effects: [], made: [] };
    };
  `);
  return run;
}

describe('the Effects page saves through the definitions', () => {
  test('a rename says the name it had, and nothing is deleted after', async () => {
    const run = openPanel();
    run(`fx.draft = {
      name: 'blue glow', description: '', group: '', editing: 'green glow',
      numbers: '{}', definition: '{"pattern":{"disc":1},"look":{"graphic":14089}}',
    }`);
    assert.equal(await run('saveEffectDraft()'), true);
    const calls = JSON.parse(run('JSON.stringify(calls)')) as [string, Record<string, unknown>?][];
    assert.equal(calls[0]![0], '/api/definitions/save');
    assert.equal(calls[0]![1]!['kind'], 'effect');
    assert.equal(calls[0]![1]!['renamedFrom'], 'green glow');
    assert.ok(
      !calls.some(([path]) => path.endsWith('/delete')),
      'the old name goes in the save itself',
    );
    assert.equal(run("fx.mode + '|' + fx.effect"), 'browse|blue glow');
    assert.match(run('notices.at(-1)[0]') as string, /play it with \[fx blue glow\./);
  });

  test('a new one says no former name; JSON that is not JSON is said and nothing sent', async () => {
    const run = openPanel();
    run(
      `fx.draft = { name: 'red glow', description: '', group: '', numbers: '{}', definition: '{"pattern":1}' }`,
    );
    await run('saveEffectDraft()');
    assert.equal(run("'renamedFrom' in calls[0][1]"), false);
    run(
      `calls.length = 0; fx.draft = { name: 'x', description: '', group: '', numbers: '{', definition: '{}' }`,
    );
    assert.equal(await run('saveEffectDraft()'), false);
    assert.equal(run('calls.length'), 0);
    assert.match(run('notices.at(-1)[0]') as string, /^Not JSON/);
  });

  test('through the API it uses: a rename onto another effect is refused, a rename onto a free name moves it', async () => {
    const s = scene();
    const api = buildApi({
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
      (await api.actions[path]!.run(body as never, 'boss')) as { message: string };
    const made = async () =>
      (
        (await api.reads['/api/effects']!('boss' as never, new URLSearchParams())) as {
          made: { name: string }[];
        }
      ).made
        .map((one) => one.name)
        .sort();
    const effect = (name: string, graphic: number, renamedFrom?: string) => ({
      kind: 'effect',
      name,
      definition: { pattern: { words: 'HI', atOnce: true }, looks: [{ graphic }] },
      ...(renamedFrom ? { renamedFrom } : {}),
    });
    await act('/api/definitions/save', effect('green glow', 14089));
    await act('/api/definitions/save', effect('red glow', 14000));
    await assert.rejects(act('/api/definitions/save', effect('red glow', 14089, 'green glow')), {
      status: 422,
      message: /already an effect called red glow/,
    });
    assert.deepEqual(await made(), ['green glow', 'red glow'], 'neither is lost');
    await act('/api/definitions/save', effect('blue glow', 14089, 'green glow'));
    assert.deepEqual(await made(), ['blue glow', 'red glow']);
  });
});

describe('what the character and world pages now say', () => {
  const run = openPanel();
  test('a release owed', () => {
    const said = run(
      `releaseOwedWords({ by: 'Boss', since: '2026-12-03T10:00:00.000Z' })`,
    ) as string;
    assert.match(said, /^Released from jail by Boss on .+ while out of the game: let out/);
  });
  test("a bulk order's points: an owed reward with nothing banked, and the share it would bank", () => {
    assert.equal(
      run(`bulkOrderTradeWords('Smithing', { owed: 400, share: 80 })`),
      'Smithing 0.00 banked, 400 owed (80.00 if banked)',
    );
    assert.equal(run(`bulkOrderTradeWords('Smithing', { banked: 2.5 })`), 'Smithing 2.50 banked');
  });
  test('why a ship sinks', () => {
    const at = '2026-12-03T10:00:00.000Z';
    assert.match(
      run(`shipSinkingWords({ sinksAt: '${at}', sinking: 'taken' })`) as string,
      /, its captain taken by a bounty hunter$/,
    );
    assert.match(
      run(`shipSinkingWords({ sinksAt: '${at}', sinking: null })`) as string,
      /^sinks at [^,]+$/,
    );
  });
  test("the Sea Market's crates: one banked is kept", () => {
    const said = run(`seaMarketWords({
      placed: 9, people: [], dockLimit: true, docked: [{ ship: 1, since: '' }],
      crates: [{ owner: 'Pat', items: 3, expires: null }, { owner: 'Lee', items: 1, expires: '2026-12-03T10:00:00.000Z' }],
    })`) as string;
    assert.match(said, /Pat's, 3 items, put away \(kept\)/);
    assert.match(said, /Lee's, 1 item, left out until /);
    assert.match(said, /1 ship moored\.$/);
  });
  test("a guild member's fealty, where it is to another than the guildmaster", () => {
    run(`var guild = { leader: { serial: 1, name: 'Lord' }, members: [
      { serial: 1, name: 'Lord', votesFor: 1 }, { serial: 2, name: 'Ann', votesFor: 1 },
      { serial: 3, name: 'Bo', votesFor: 2 }, { serial: 4, name: 'Cy', votesFor: null } ] }`);
    assert.deepEqual(
      run(`JSON.stringify(guild.members.map((m) => fealtyWords(guild, m)))`),
      JSON.stringify(['', '', ', loyal to Ann', '']),
    );
  });
  test('the world page says what staff took away stays away', () => {
    assert.match(source, /bc\.removed \? 'taken away by staff/);
    assert.match(source, /as\.removed \? 'taken away by staff/);
    assert.match(source, /k\.removed \? 'Taken away by staff/);
  });
});
