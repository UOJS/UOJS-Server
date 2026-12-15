import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

/**
 * The panel's Scripts, Spawners and Designs pages after the 6 December UX audit: reloading the
 * scripts (or switching one) says how many game runs it interrupts and asks first; respawning or
 * turning off a spawner with something out asks first; undoing another's stamp asks first; and the
 * Scripts page's views and the Spawners page's filter are kept in the address.
 */

const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

function openPanel() {
  const element = () => ({
    addEventListener() {},
    focus() {},
    getContext() {},
    value: '',
  });
  const location = { hash: '', pathname: '/', search: '' };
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
    location,
    URLSearchParams,
  });
  const run = (code: string) => runInContext(code, context);
  run(source.slice(0, source.lastIndexOf('start();')));
  run(`
    var sentCalls = [];
    var questionsAsked = [];
    var replyGiven = {};
    var runningGames = [];
    notice = () => {};
    showSignIn = () => {};
    ask = async (question) => { questionsAsked.push(question); return replyGiven; };
    act = async (path, body, confirm) => {
      if (confirm && !(await ask(confirm))) return false;
      sentCalls.push([path, body]);
      return { ok: true };
    };
    sections.games.fetch = async () => ({ games: runningGames });
  `);
  return { run, location };
}

const json = (run: (code: string) => unknown, code: string) =>
  JSON.parse(run(`JSON.stringify(${code})`) as string);

describe('reading the scripts again', () => {
  test('it says how many game runs it interrupts, in which games, and does nothing unless confirmed', async () => {
    const { run } = openPanel();
    run(`runningGames = [
      { system: 'gem-rush', game: { title: 'Gem Rush', runs: [{ field: 1 }, { field: 2 }] } },
      { system: 'survivors', game: { title: 'Britannian Survivors', runs: [{ field: 1 }] } },
      { system: 'siege', game: { title: 'Siege of the Keep', runs: [] } },
    ]`);
    run('replyGiven = null');
    await run(
      `withScriptsReread('/api/scripts/reload', {}, { title: 'Reload the scripts?', text: 'Read again.', ok: 'Reload scripts', saying: '' })`,
    );
    const question = json(run, 'questionsAsked[0]');
    assert.match(
      question.text,
      /3 game runs are under way \(Gem Rush: 2, Britannian Survivors: 1\)/,
    );
    assert.match(question.text, /interrupted/);
    assert.equal(question.danger, true);
    assert.equal(run('sentCalls.length'), 0, 'cancelled: nothing sent');

    run('replyGiven = {}');
    await run(
      `withScriptsReread('/api/scripts/switch', { ref: 'x', on: false }, { title: 't', text: 'x', ok: 'Switch off', saying: '' })`,
    );
    assert.deepEqual(json(run, 'sentCalls'), [['/api/scripts/switch', { ref: 'x', on: false }]]);
  });

  test('with no run under way it says so; when the games cannot be read it says any will be interrupted', () => {
    const { run } = openPanel();
    assert.match(run('runsInterruptedWords([])') as string, /No game run is under way/);
    assert.match(run('runsInterruptedWords(null)') as string, /could not be read/);
    assert.match(
      run(`runsInterruptedWords([{ title: 'Gem Rush', runs: 1 }])`) as string,
      /^1 game run is under way \(Gem Rush: 1\)\. It will be interrupted/,
    );
  });
});

describe('a spawner with something out', () => {
  test('respawning asks first, saying how many go; an empty one is respawned at once', async () => {
    const { run } = openPanel();
    await run(
      `respawnSpawner({ id: 7, count: 5, status: { alive: 3 }, spec: { name: 'Graveyard' } })`,
    );
    assert.match(json(run, 'questionsAsked[0]').text, /^3 creatures alive will go/);
    assert.equal(json(run, 'questionsAsked[0]').title, 'Respawn Graveyard?');
    await run(`respawnSpawner({ id: 8, count: 5, status: { alive: 0 } })`);
    assert.equal(run('questionsAsked.length'), 1);
    assert.deepEqual(json(run, 'sentCalls.map((one) => one[0])'), [
      '/api/spawners/respawn',
      '/api/spawners/respawn',
    ]);
  });

  test('turning one off keeps its spec and asks first; turning it on does not ask', async () => {
    const { run } = openPanel();
    await run(`toggleSpawner({ id: 7, status: { alive: 2 }, spec: { name: 'A', tags: ['x'] } })`);
    assert.equal(run('questionsAsked.length'), 1);
    assert.deepEqual(json(run, 'sentCalls[0]'), [
      '/api/spawners/update',
      { id: 7, spec: { name: 'A', tags: ['x'], off: true } },
    ]);
    await run(`toggleSpawner({ id: 7, status: { alive: 0 }, spec: { name: 'A', off: true } })`);
    assert.equal(run('questionsAsked.length'), 1);
    assert.deepEqual(json(run, 'sentCalls[1]'), [
      '/api/spawners/update',
      { id: 7, spec: { name: 'A' } },
    ]);
  });
});

describe('the address', () => {
  test('the Spawners page keeps its filter after "?", and takes it back from there', () => {
    const { run, location } = openPanel();
    run(`state.section = 'spawners'; spawnersPage.tab = 'list';
      Object.assign(spawnersPage.filter, { tag: 'britain', state: 'off', text: 'orc' })`);
    const address = run('addressOf()') as string;
    assert.equal(address, '/spawners?tag=britain&state=off&text=orc');
    run(`Object.assign(spawnersPage.filter, { tag: '', state: '', text: '' })`);
    location.pathname = '/spawners';
    location.search = '?tag=britain&state=nonsense&where=elsewhere';
    assert.equal(run('takeAddress(readAddress())'), true);
    assert.deepEqual(json(run, 'spawnersPage.filter'), {
      where: 'all',
      source: '',
      tag: 'britain',
      state: '',
      kind: '',
      text: '',
    });
  });

  test("the Scripts page's Data and Made on the panel views, and the Windows page's views, have addresses", () => {
    const { run, location } = openPanel();
    run(`state.section = 'content'; state.contentView = 'data'; state.contentTab = 'weapons'`);
    assert.equal(run('addressOf()'), '/scripts/data/weapons');
    run(`state.contentView = 'made'; made.kind = 'encounter'`);
    assert.equal(run('addressOf()'), '/scripts/made/encounter');
    run(`state.section = 'windows'; win.view = 'effects'`);
    assert.equal(run('addressOf()'), '/windows/effects');

    location.pathname = '/scripts/data/armour';
    location.search = '';
    run('takeAddress(readAddress())');
    assert.equal(
      run('state.contentView + "|" + state.contentTab + "|" + state.scriptAddress'),
      'data|armour|null',
    );
    location.pathname = '/scripts/systems/britannian-survivors';
    run('takeAddress(readAddress())');
    assert.equal(
      run('state.contentView + "|" + state.scriptAddress'),
      'scripts|systems/britannian-survivors',
    );
    location.pathname = '/windows/hues';
    run('takeAddress(readAddress())');
    assert.equal(run('win.view'), 'hues');
  });
});
