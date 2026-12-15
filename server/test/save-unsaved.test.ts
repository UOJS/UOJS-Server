import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createContext, runInContext } from 'node:vm';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * Something in the world that cannot be saved for what it is: the rest is saved, it is tried again
 * at every save, said once in the log and as a `server.unsaved` event, and listed in the status the
 * panel, the staff tool and the API read, until it is saved.
 */

type Unsaved = { what: string; message: string; since: string }[];

describe('what could not be saved', () => {
  test('is told once, listed in the status, and leaves the list once saved', async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-unsaved-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    try {
      const { world } = server.ctx;
      const status = async (): Promise<Unsaved> => {
        const reads = (
          server as unknown as {
            actions: { reads: Record<string, (by: never, q: URLSearchParams) => unknown> };
          }
        ).actions.reads;
        const read = (await reads['/api/status']!('boss' as never, new URLSearchParams())) as {
          save: { unsaved: Unsaved };
        };
        return read.save.unsaved;
      };
      const told = () => world.events.since(0).filter((event) => event.type === 'server.unsaved');

      const coin = world.items.create(0x0eed, { kind: 'world', map: 0, x: 10, y: 10, z: 0 });
      // Half a coin: not a whole number, which the table will not take.
      world.items.setAmount(coin, 12.5);
      await server.ctx.save();
      await server.ctx.save();
      assert.equal(told().length, 1, 'told once, though tried at every save');
      assert.deepEqual(told()[0]?.data['what'], `item ${coin.serial}`);
      const listed = await status();
      assert.deepEqual(
        listed.map((one) => one.what),
        [`item ${coin.serial}`],
      );
      assert.match(listed[0]!.message, /./);

      world.items.setAmount(coin, 12);
      await server.ctx.save();
      assert.deepEqual(await status(), []);
    } finally {
      await server.stop();
      await rm(uoDataDir, { recursive: true, force: true });
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('the panel warns of it on every page of the shard', () => {
    const source = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
    const elements = new Map<string, Record<string, unknown>>();
    const element = (id = ''): Record<string, unknown> => {
      const known = elements.get(id);
      if (known) return known;
      const made: Record<string, unknown> = {
        addEventListener() {},
        focus() {},
        getContext() {},
        classList: { toggle() {}, add() {}, remove() {} },
        value: '',
        hidden: true,
        textContent: '',
      };
      if (id) elements.set(id, made);
      return made;
    };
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
    const draw = (unsaved: Unsaved) =>
      run(
        `state.status = ${JSON.stringify({
          serverName: 'Britannia',
          players: 0,
          uptimeSeconds: 60,
          pendingRestart: 0,
          restoreAtStart: null,
          save: { lastMs: 1, worstMs: 1, rows: 1, unsaved },
        })}; state.section = 'players'; drawChrome();`,
      );
    const note = element('unsaved-note');

    draw([]);
    assert.equal(note['hidden'], true);
    const one = { message: 'no', since: '2026-12-04T20:00:00.000Z' };
    draw([{ what: 'item 1073741900', ...one }]);
    assert.equal(note['hidden'], false);
    assert.match(
      String(note['textContent']),
      /^One thing in the world could not be saved: item 1073741900\. /,
    );
    draw(['a', 'b', 'c', 'd', 'e'].map((what) => ({ what, ...one })));
    assert.match(
      String(note['textContent']),
      /^5 things in the world could not be saved: a, b, c and 2 more\. /,
    );
  });
});
