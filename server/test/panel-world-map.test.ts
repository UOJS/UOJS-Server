import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

/**
 * The World page, its map and Properties after the 6 December UX audit: a tool's button is busy
 * while it runs and is not sent twice; serials are typed as Properties shows them (0x…); a player
 * clicked on the map is brought only within a minute, and a player who is not staff only after a
 * confirmation; a boss fight's Reset and Take away name who is in the fight; Properties keeps its
 * serial in the address, and the browser's Back steps back through the objects followed.
 */

const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');

/** The panel's script, read as the page reads it but not started, with `act`, `ask` and `api` recording what is asked. */
function openPanel() {
  const element = () => ({
    addEventListener() {},
    focus() {},
    getContext() {},
    setAttribute() {},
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
    URLSearchParams,
    setTimeout: () => 0,
    clearTimeout() {},
    location: { hash: '', pathname: '/', search: '' },
    history: { state: null, replaceState() {}, pushState() {}, back() {} },
  });
  const run = (code: string) => runInContext(code, context);
  run(source.slice(0, source.lastIndexOf('start();')));
  run(`
    var calls = [];
    var questions = [];
    var notices = [];
    notice = (text, bad) => notices.push([text, bad === true]);
    refresh = async () => {};
    drawPickStrip = () => {};
    ask = async (question) => { questions.push(question); return true; };
    api = async (path, body) => { calls.push([path, body]); return { message: 'Done.' }; };
  `);
  return run;
}

/** A stand-in for a button: what whileBusy reads and sets on it. */
const fakeButton = `({
  attributes: {}, disabled: false, textContent: 'Go',
  getAttribute(name) { return this.attributes[name] ?? null; },
  setAttribute(name, value) { this.attributes[name] = value; },
  removeAttribute(name) { delete this.attributes[name]; },
})`;

describe('a busy control is not run twice', () => {
  test('a second press while the first runs does nothing, and the label comes back', async () => {
    const run = openPanel();
    run(`
      var control = ${fakeButton};
      var runs = 0;
      var finish;
      var first = whileBusy(control, () => { runs++; return new Promise((done) => (finish = done)); }, 'Raising…');
    `);
    assert.equal(run('control.textContent'), 'Raising…');
    assert.equal(run('control.disabled'), true);
    assert.equal(run("control.getAttribute('aria-busy')"), 'true');
    assert.equal(await run('whileBusy(control, () => { runs++; })'), undefined);
    assert.equal(run('runs'), 1);
    await run("finish('done'); first");
    assert.equal(run('control.textContent'), 'Go');
    assert.equal(run('control.disabled'), false);
    assert.equal(run("control.getAttribute('aria-busy')"), null);
    assert.equal(await run('whileBusy(control, () => ++runs)'), 2);
  });

  test('the busy label follows what a raise-or-take-away form was chosen to do', () => {
    const run = openPanel();
    assert.equal(run("TOOL_DOING['raise']"), 'Raising…');
    assert.equal(run("TOOL_DOING['remove']"), 'Taking away…');
    assert.equal(run("TOOL_DOING['place']"), 'Placing…');
  });
});

describe('serials are typed as Properties shows them', () => {
  test('hex with 0x and plain numbers are read; anything else is not a serial', () => {
    const run = openPanel();
    assert.equal(run("typedSerial(' 0x4A2F ')"), 0x4a2f);
    assert.equal(run("typedSerial('6699')"), 6699);
    assert.ok(Number.isNaN(run("typedSerial('0xzz')")));
    assert.ok(new RegExp(`^${run('SERIAL_PATTERN')}$`).test('0x1a2B'));
    assert.ok(!new RegExp(`^${run('SERIAL_PATTERN')}$`).test('12ab'));
  });

  test("a script's serial parameter is a serial field, and one left empty is not sent", () => {
    const run = openPanel();
    assert.equal(
      run("JSON.stringify(scriptField({ name: 'who', label: 'Who', type: 'serial' }))"),
      JSON.stringify({ name: 'who', label: 'Who', optional: false, serial: true }),
    );
    const params =
      "[{ name: 'who', type: 'serial', optional: true }, { name: 'n', type: 'number' }]";
    assert.equal(run(`JSON.stringify(scriptValues(${params}, { who: 0, n: '3' }))`), '{"n":3}');
    assert.equal(
      run(`JSON.stringify(scriptValues(${params}, { who: 0x10, n: '3' }))`),
      '{"who":16,"n":3}',
    );
  });
});

describe('bringing a player clicked on the map', () => {
  test('a player is offered for a minute, then forgotten', () => {
    const run = openPanel();
    run(`choosePlayer({ serial: 5, name: 'Pat', staff: false })`);
    assert.equal(run('chosenNow()?.name'), 'Pat');
    run('mapLive.chosen.at -= CHOSEN_FOR_MS + 1');
    assert.equal(run('chosenNow()'), null);
  });

  test('a player who is not staff is moved only after a confirmation naming them, then forgotten', async () => {
    const run = openPanel();
    run(`state.status = { maps: [{ id: 0, name: 'Felucca' }] }; state.mapId = 0;`);
    run(`choosePlayer({ serial: 5, name: 'Pat', staff: false })`);
    await run('bringTo(mapLive.chosen, 100, 200)');
    assert.equal(run('questions.length'), 1);
    assert.match(run('questions[0].title') as string, /^Move Pat to 100, 200 on Felucca\?$/);
    assert.equal(run('calls.at(-1)[0]'), '/api/characters/move');
    assert.equal(run('mapLive.chosen'), null);
  });

  test('staff are moved without asking', async () => {
    const run = openPanel();
    run(`choosePlayer({ serial: 6, name: 'Gm', staff: true })`);
    await run('bringTo(mapLive.chosen, 1, 2)');
    assert.equal(run('questions.length'), 0);
    assert.equal(run('calls.at(-1)[0]'), '/api/characters/move');
  });
});

describe("a boss fight's confirmations", () => {
  test('name who is in the fight', () => {
    const run = openPanel();
    assert.equal(run('fightersWords({ credit: [] })'), 'Nobody has harmed it yet.');
    assert.equal(
      run("fightersWords({ credit: [{ name: 'Pat' }, { name: 'Lee' }] })"),
      '2 in the fight: Pat, Lee.',
    );
  });
});

describe("Properties' serial in the address", () => {
  test('the address carries the serial, and Back through it steps back through the objects followed', () => {
    const run = openPanel();
    run(`state.section = 'props'; propsPage.serial = 0x10; propsPage.back = [];`);
    assert.equal(run('addressOf()'), '/properties/0x10');
    // Forward to another, as a click on a link would.
    run('propsFromAddress(0x20)');
    assert.equal(run('propsPage.serial'), 0x20);
    assert.equal(run('propsPage.back[0].serial'), 0x10);
    // The browser's Back: the one before, and Back has nothing left before it.
    run('propsFromAddress(0x10)');
    assert.equal(run('propsPage.serial'), 0x10);
    assert.equal(run('propsPage.back.length'), 0);
  });

  test('an address of the page with a serial is read', () => {
    const run = openPanel();
    run(`location.pathname = '/properties/0x4a2f'`);
    assert.equal(run('readAddress().serial'), 0x4a2f);
  });
});
