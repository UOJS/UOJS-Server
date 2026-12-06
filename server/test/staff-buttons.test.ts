import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { PanelRequests } from '../src/admin/panel-requests.ts';
import { messageWords } from '../src/admin/staff-buttons.ts';
import { clilocMessage } from '../src/network/outgoing/items.ts';
import { systemMessage } from '../src/network/outgoing/world.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * Staff's own buttons: a "[" command run from the panel as the staff member's character, with
 * what the game told them back and an entry in the audit log; the game's rank check kept; the
 * commands one may use, by rank; and each account's buttons kept apart.
 */

function setUp() {
  const s = scene();
  const gm = s.person(1, 'Gamemaster', 10, 10);
  gm.accessLevel = 1;
  const ctx = {
    world: s.world,
    scripts: s.scripts,
    npcs: s.npcs,
    combat: s.combat,
    houses: { houseAt: () => undefined },
    config: {},
    log: { info: () => undefined, warn: () => undefined, error: () => undefined },
    accounts: { all: () => [], get: () => undefined },
    // The game master is in the game; the admin is not.
    sessions: new Map([['gmacc', { mobile: gm, account: { username: 'GmAcc' } }]]),
    roles: testRoles({ GmAcc: 'gm', BossAcc: 'admin' }, (permission) =>
      s.scripts.permissionTier(permission),
    ),
  };
  const api = buildApi({
    ctx: ctx as never,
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
  const audit: { action: string; detail: unknown; outcome: string; admin: string }[] = [];
  const panel = new PanelRequests(ctx as never, api, {
    record: (entry: (typeof audit)[number]) => audit.push(entry),
  } as never);
  const ask = async (
    actor: string,
    path: string,
    body?: Record<string, unknown>,
    key?: { protected: boolean },
  ) => {
    const answer = await panel.run({
      actor,
      ...(key ? { key } : {}),
      address: '127.0.0.1',
      method: body ? 'POST' : 'GET',
      path,
      query: new URLSearchParams(),
      ...(body ? { body } : {}),
    });
    return answer as { status: number; json: Record<string, unknown> };
  };
  return { s, gm, ask, audit };
}

describe('a command run from the panel', () => {
  test('runs as your character, answers with what the game said, and is audited', async () => {
    const { ask, audit } = setUp();
    const ran = await ask('GmAcc', '/api/staff/command', { text: 'help' });
    assert.equal(ran.status, 200);
    assert.equal(ran.json['command'], '[help');
    const replies = ran.json['replies'] as string[];
    assert.ok(replies.includes('[help - lists the commands you can use'), replies.join(' | '));
    assert.ok(replies.some((line) => line.startsWith('[where')));
    assert.deepEqual(
      audit.map((entry) => [entry.admin, entry.action, entry.detail]),
      [['GmAcc', 'staff/command', { text: '[help', character: 1 }]],
    );
  });

  test("the game's rank check stands: an admin's command is not a game master's", async () => {
    const { ask, s } = setUp();
    const ran = await ask('GmAcc', '/api/staff/command', { text: '[shutdown' });
    assert.equal(ran.status, 200);
    assert.deepEqual(ran.json['replies'], ['Unknown command "shutdown". Try [help.']);
    assert.ok(!s.events.some((e) => e.type === 'server.stopping'));
  });

  test('409 when no character of the account is in the game, and nothing to a key', async () => {
    const { ask } = setUp();
    assert.equal((await ask('BossAcc', '/api/staff/command', { text: 'help' })).status, 409);
    assert.equal((await ask('GmAcc', '/api/staff/command', { text: '' })).status, 400);
    // An API key is no one in the game: there is nothing at that address for it.
    const byKey = await ask(
      'key:tools',
      '/api/staff/command',
      { text: 'help' },
      { protected: true },
    );
    assert.equal(byKey.status, 404);
  });

  test('the words of system messages, plain and by number', () => {
    assert.equal(
      messageWords(systemMessage('Hello there.'), () => undefined),
      'Hello there.',
    );
    assert.equal(
      messageWords(clilocMessage(500000, 0x3b2, 0xffffffff, 'a\tb'), (id) =>
        id === 500000 ? 'First ~1_ONE~ then ~2_TWO~.' : undefined,
      ),
      'First a then b.',
    );
    assert.equal(
      messageWords(clilocMessage(501), () => undefined),
      '#501',
    );
  });
});

describe('the commands one may use', () => {
  test('by rank: an admin sees what a game master does not', async () => {
    const { ask } = setUp();
    const names = async (actor: string) =>
      (
        (await ask(actor, '/api/commands')).json['commands'] as { name: string; level: string }[]
      ).map((one) => one.name);
    const gm = await names('GmAcc');
    const admin = await names('BossAcc');
    for (const name of ['help', 'where', 'stamp', 'capture']) assert.ok(gm.includes(name), name);
    assert.ok(!gm.includes('shutdown'));
    assert.ok(admin.includes('shutdown'));
    const shutdown = (
      (await ask('BossAcc', '/api/commands')).json['commands'] as {
        name: string;
        level: string;
        usage: string;
      }[]
    ).find((one) => one.name === 'shutdown')!;
    assert.equal(shutdown.level, 'admin');
  });
});

describe('your own buttons', () => {
  test('kept by account, checked, each account its own', async () => {
    const { ask } = setUp();
    assert.deepEqual((await ask('GmAcc', '/api/staff/prefs')).json, { buttons: [] });
    const buttons = [
      { label: 'Where', kind: 'command', text: '[where' },
      { label: 'Britain', kind: 'place', place: { map: 0, x: 1434, y: 1699, z: 2 } },
      { label: 'Save', kind: 'action', path: '/api/save', body: {}, confirm: true },
    ];
    const saved = await ask('GmAcc', '/api/staff/prefs', { buttons, placesMoved: true });
    assert.equal(saved.status, 200);
    const mine = (await ask('gmacc', '/api/staff/prefs')).json;
    assert.deepEqual(mine['buttons'], [
      { label: 'Where', kind: 'command', text: 'where' },
      buttons[1],
      buttons[2],
    ]);
    assert.equal(mine['placesMoved'], true);
    assert.deepEqual((await ask('BossAcc', '/api/staff/prefs')).json, { buttons: [] });
    const bad = await ask('GmAcc', '/api/staff/prefs', {
      buttons: [{ label: 'Odd', kind: 'action', path: 'http://elsewhere' }],
    });
    assert.equal(bad.status, 422);
    // What was kept stays as it was.
    assert.equal(((await ask('GmAcc', '/api/staff/prefs')).json['buttons'] as unknown[]).length, 3);
  });
});
