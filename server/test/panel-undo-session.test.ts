import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const panel = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

function openPanel() {
  const listeners = new Map<string, () => void>();
  const element = (id: string) => ({
    addEventListener(type: string, handler: () => void) {
      listeners.set(id + type, handler);
    },
    focus() {},
    getContext() {},
    value: 'second',
  });
  const storage = new Map<string, string>();
  const context = createContext({
    Element: class {},
    ResizeObserver: class {
      observe() {}
    },
    window: element('window'),
    document: {
      ...element('document'),
      querySelectorAll: () => [],
      getElementById: element,
      documentElement: { dataset: {} },
    },
    localStorage: {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
    },
    matchMedia: () => element('media'),
    clearInterval,
    // The panel's once-a-second countdown tick: not wanted while the tests run.
    setInterval: () => 0,
    location: { hash: '', pathname: '/', search: '' },
  });
  const run = (source: string) => runInContext(source, context);
  run(panel.slice(0, panel.lastIndexOf('start();')));
  run(`
    refresh = notice = () => {};
    addressRead = true;
    state.shard = 'first';
    deco.graphic = 1;
    game.keep = true;
    game.creature = 'rabbit';
    const calls = [];
    api = async (path, body) => {
      calls.push([state.shard, path, body]);
      if (path === '/api/session') return new Promise(() => {});
      return {serials: [11], id: 2};
    };
  `);
  return { run, switchShard: () => listeners.get('shard-switchchange')!() };
}

test('shard switch clears both undo controls and invalidates retained callbacks', async () => {
  const { run, switchShard } = openPanel();
  await run('placeAt({ x: 1, y: 2, map: 1 })');
  await run('spawnAt(1, 2, 0)');
  await run('deco.undo.run()');
  assert.equal(run('calls.at(-1)[1]'), '/api/items/delete');
  run('const saved = [deco.undo, game.undo]');
  switchShard();
  assert.equal(run('deco.undo === null && game.undo === null && deco.thing === 0'), true);
  await run('Promise.all(saved.map(undo => undo.run()))');
  assert.equal(run("calls.filter(c => c[0] === 'second' && c[1].endsWith('/delete')).length"), 0);
});

test('late creation replies from a previous login cannot restore undo', async () => {
  const { run } = openPanel();
  run(`
    const replies = [];
    api = path => path === '/api/setup' ? Promise.resolve({}) : new Promise(resolve => replies.push(resolve));
    const pending = Promise.all([placeAt({ x: 1, y: 2, map: 1 }), spawnAt(1, 2, 0)]);
  `);
  await run('showSignIn()');
  await run('replies.forEach(reply => reply({serials: [11], id: 2})); pending');
  assert.equal(run('deco.undo === null && game.undo === null && deco.thing === 0'), true);
});

test('a login change in another tab invalidates undo while password confirmation is open', async () => {
  const { run } = openPanel();
  await run('placeAt({ x: 1, y: 2, map: 1 })');
  run(`
    let confirm;
    ask = () => new Promise(resolve => { confirm = resolve; });
    let attempts = 0;
    api = async () => {
      attempts++;
      throw Object.assign(new Error('Password requested'), {needsPassword: true});
    };
    const deleting = deco.undo.run();
  `);
  await new Promise((resolve) => setImmediate(resolve));
  run("localStorage.setItem(LOGIN_CHANGE, 'another-session'); confirm({confirmPassword: 'test'})");
  assert.equal(await run('deleting'), false);
  assert.equal(run('attempts'), 1);
});
