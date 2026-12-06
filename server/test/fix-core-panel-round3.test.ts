import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { describe, test } from 'node:test';
import { EVENT_TYPES } from '../src/events.ts';
import type { EraKey } from '../src/world/eras.ts';
import { containerGump } from '../src/world/item-traits.ts';
import DISSECTION from '../scripts/game/creatures/monsters/slimes-and-worms/plague-beast-dissection.ts';
import REVENANTS from '../scripts/game/features/treasures-of-khaldun/revenants.ts';
import { scene, type Scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

const CLIENT = 'D:/Games/Electronic Arts/Ultima Online Classic';

describe("the plague beast lord's innards", () => {
  test('open in the window of its opened belly, which the client has, big enough for what lies in it', async () => {
    assert.equal(containerGump(0x261b), 0x2a63);
    if (!existsSync(CLIENT)) return;
    const { ClientArt } = await import('../src/world/client-art.ts');
    const window = new ClientArt(CLIENT).gump(0x2a63);
    assert.ok(window, 'the client has the window');
    // The innards lie from 90 to 375 across and 75 to 230 down.
    assert.ok(window.width >= 400 && window.height >= 300);
  });
});

describe('the admin API, third pass', () => {
  const setUp = async (era: EraKey, kinds: Parameters<Scene['scripts']['builtin']>[0][] = []) => {
    const s = scene();
    s.world.setEra(era, { by: 'a test', backup: null });
    for (const kind of kinds) s.scripts.builtin(kind);
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: (serial: number) => `account${serial}`,
        accountCreated: () => Date.now(),
      },
    } as never);
    await s.scripts.load(null);
    const { buildApi } = await import('../src/admin/admin-api.ts');
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        config: { uoDataDir: null, eraDataDirs: undefined },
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
      (await api.reads[path]!('boss' as never, new URLSearchParams(query))) as Record<
        string,
        unknown
      >;
    const act = async (path: string, body: object) => {
      const answer = (await api.actions[path]!.run(body as never, 'boss')) as
        string | { message: string; data: Record<string, unknown> };
      return typeof answer === 'string' ? answer : answer.message;
    };
    return { s, read, act };
  };

  test("a character's New Magincia messages are shown, and staff may delete one", async () => {
    const { s, read, act } = await setUp('hs');
    const pat = s.person(0x120, 'Pat', 30, 30);
    s.world.remove(pat);
    const lottery = s.world.services.get('new-magincia') as unknown as {
      message(
        serial: number,
        one: { title?: number | string; body: number | string; args?: string },
      ): void;
    };
    lottery.message(pat.serial, { title: 'Your stall', body: 'The rent is due.' });
    lottery.message(pat.serial, { body: 1150494, args: 'C-1\t2' });
    const shown = (await read('/api/character', { serial: String(pat.serial) }))[
      'maginciaMessages'
    ] as {
      id: number;
      title: unknown;
      body: unknown;
      args: string[];
      text: { title: unknown; body: unknown };
      expires: string;
    }[];
    assert.equal(shown.length, 2);
    const words = shown.find((one) => one.body === 'The rent is due.')!;
    assert.deepEqual(words.text, { title: 'Your stall', body: 'The rent is due.' });
    const cliloc = shown.find((one) => one.body === 1150494)!;
    assert.equal(cliloc.title, null);
    assert.deepEqual(cliloc.args, ['C-1', '2']);
    // No client folder: the client's words are not known, and say so.
    assert.equal(cliloc.text.body, null);
    assert.ok(Date.parse(cliloc.expires) > Date.now());

    assert.match(
      await act('/api/characters/magincia-message', { serial: pat.serial, id: words.id }),
      /Deleted Pat's New Magincia message/,
    );
    const left = (await read('/api/character', { serial: String(pat.serial) }))[
      'maginciaMessages'
    ] as { id: number }[];
    assert.deepEqual(
      left.map((one) => one.id),
      [cliloc.id],
    );
    await assert.rejects(
      act('/api/characters/magincia-message', { serial: pat.serial, id: words.id }),
      /has no New Magincia message/,
    );
  });

  test('before High Seas there are no New Magincia messages to show or delete', async () => {
    const { s, read, act } = await setUp('ml');
    const pat = s.person(0x121, 'Pat', 30, 30);
    if (s.world.services.get('new-magincia')) {
      // The script runs in every era but keeps nothing before High Seas: nothing to delete.
      const shown = (await read('/api/character', { serial: String(pat.serial) }))[
        'maginciaMessages'
      ];
      assert.deepEqual(shown, []);
      await assert.rejects(
        act('/api/characters/magincia-message', { serial: pat.serial, id: 1 }),
        /no New Magincia/,
      );
    } else {
      assert.equal(
        (await read('/api/character', { serial: String(pat.serial) }))['maginciaMessages'],
        null,
      );
      await assert.rejects(
        act('/api/characters/magincia-message', { serial: pat.serial, id: 1 }),
        /No script/,
      );
    }
  });

  test('the dissection read and events and the khaldun revenants event are catalogued', async () => {
    const { read } = await setUp('lbr', [...DISSECTION, REVENANTS]);
    const events = (await read('/api/events/recent'))['types'] as Record<string, string>;
    for (const type of [
      'plague-beast-dissection.opened',
      'plague-beast-dissection.core-taken',
      'plague-beast-dissection.dissolved',
      'khaldun-revenants.raised',
    ])
      assert.ok(events[type], `${type} is listed`);
    assert.ok(EVENT_TYPES['khaldun-revenants.raised']);
    const systems = (await read('/api/scripts/apis'))['systems'] as {
      system: string;
      reads: { name: string }[];
    }[];
    const dissection = systems.find((one) => one.system === 'plague-beast-dissection');
    assert.deepEqual(
      dissection?.reads.map((one) => one.name),
      ['dissections'],
    );
  });

  test("the panel shows a thief's victims and a character's New Magincia messages", () => {
    const app = readFileSync(new URL('../web/app.js', import.meta.url), 'utf8');
    assert.match(app, /c\.permaFlaggedBy\?\.length > 0/);
    assert.match(app, /c\.maginciaMessages/);
    assert.match(app, /'\/api\/characters\/magincia-message'/);
  });
});
