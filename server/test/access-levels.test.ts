import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { PanelRequests } from '../src/admin/panel-requests.ts';
import { POWER_OF_PATH } from '../src/accounts/access-levels.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * Access levels (accounts/access-levels.ts): a shard's ranks in order, Player to Owner, each with
 * what it may do; made and changed on the panel (admin/levels-api.ts), and heeded by the panel,
 * the API and the "[" commands in the game.
 */

async function setUp(grants: Record<string, string>) {
  const s = scene();
  await s.scripts.load(null);
  const roles = testRoles(grants, (permission) => s.scripts.permissionTier(permission));
  const accounts = Object.keys(grants).map((username) => ({ username, characters: [] }));
  const ctx = {
    world: s.world,
    scripts: s.scripts,
    npcs: s.npcs,
    combat: s.combat,
    houses: { houseAt: () => undefined },
    config: {},
    log: { info: () => undefined, warn: () => undefined, error: () => undefined },
    accounts: {
      all: () => accounts,
      get: (name: string) =>
        accounts.find((one) => one.username.toLowerCase() === name.toLowerCase()),
      authenticate: async () => ({ ok: true }),
    },
    sessions: new Map(),
    roles,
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
  const panel = new PanelRequests(ctx as never, api, { record: () => undefined } as never);
  const ask = async (
    actor: string,
    path: string,
    body?: Record<string, unknown>,
    serviceAdmin = false,
  ) =>
    (await panel.run({
      actor,
      ...(serviceAdmin ? { serviceAdmin: true } : {}),
      address: '127.0.0.1',
      method: body ? 'POST' : 'GET',
      path,
      query: new URLSearchParams(),
      ...(body ? { body: { confirmPassword: 'pw', ...body } } : {}),
    })) as { status: number; json: Record<string, unknown> };
  /** As an API key would ask: the top of the shard, with or without the "protected" scope. */
  const askAsKey = async (path: string, body: Record<string, unknown>, protectedScope: boolean) =>
    (await panel.run({
      actor: 'key:bot',
      key: { protected: protectedScope },
      address: '127.0.0.1',
      method: 'POST',
      path,
      query: {},
      body,
    } as never)) as { status: number; json: Record<string, unknown> };
  return { s, roles, ask, askAsKey };
}

describe('access levels', () => {
  test('a shard starts with Player, Counselor, Game master, Seer, Admin and Owner, in that order', async () => {
    const { roles } = await setUp({ Gm: 'gm', Boss: 'admin' });
    assert.deepEqual(
      roles.levels().map((one) => [one.key, one.rank]),
      [
        ['player', 0],
        ['counselor', 1],
        ['gm', 2],
        ['seer', 3],
        ['admin', 4],
        ['owner', 5],
      ],
    );
    // The roles there were before levels are Game master and Admin, by their keys.
    assert.equal(roles.levelHeld('Gm').name, 'Game master');
    assert.equal(roles.levelHeld('Boss').name, 'Admin');
    assert.equal(roles.levelHeld('nobody').name, 'Player');
  });

  test('what each may do: by what it follows, and what it turns on or off', async () => {
    const { roles } = await setUp({});
    // A game master: the game's areas and its commands, no powers, no accounts.
    assert.ok(roles.levelMay('gm', 'change:world'));
    assert.ok(roles.levelMay('gm', 'command:go'));
    assert.ok(!roles.levelMay('gm', 'command:shutdown'));
    assert.ok(!roles.levelMay('gm', 'read:accounts'));
    assert.ok(!roles.levelMay('gm', 'power:era.change'));
    // A counselor: players and pages, going to them; not the world.
    assert.ok(roles.levelMay('counselor', 'command:go'));
    assert.ok(roles.levelMay('counselor', 'read:players'));
    assert.ok(!roles.levelMay('counselor', 'change:world'));
    assert.ok(!roles.levelMay('counselor', 'command:add'));
    // A seer: a game master who builds houses too.
    assert.ok(roles.levelMay('seer', 'command:house'));
    assert.ok(!roles.levelMay('gm', 'command:house'));
    // Admin and Owner: everything; Player nothing.
    assert.ok(roles.levelMay('admin', 'power:era.change'));
    assert.ok(roles.levelMay('owner', 'power:levels.edit'));
    assert.ok(!roles.levelMay('player', 'read:players'));
  });

  test('the session says the level and what it may do; a missing power is said, a missing area hidden', async () => {
    const { ask } = await setUp({ Gm: 'gm', Couns: 'counselor' });
    const session = (await ask('Gm', '/api/session')).json;
    assert.equal(session['role'], 'gm');
    assert.deepEqual(session['level'], { key: 'gm', name: 'Game master', rank: 2 });
    assert.ok((session['permissions'] as string[]).includes('command:go'));
    assert.deepEqual(session['areas'], ['players', 'characters', 'world', 'items', 'content']);
    // A counselor reads players, not the world.
    assert.equal(
      (await ask('Couns', '/api/session')).json['areas']!.toString(),
      'players,characters',
    );
    // An area not reached is not there; a power short is said so.
    assert.equal((await ask('Gm', '/api/accounts')).status, 404);
    const era = await ask('Gm', '/api/definitions/save', { kind: 'effect', name: 'x' });
    assert.equal(era.status, 403);
    assert.match(String(era.json['error']), /Manage content and definitions/);
  });

  test('a level is made below your own, with no more than you may do', async () => {
    const { roles, ask } = await setUp({ Boss: 'admin', Gm: 'gm' });
    // A game master may not make levels at all.
    assert.equal(
      (await ask('Gm', '/api/levels/save', { name: 'Helper', follows: 'player' })).status,
      404,
    );
    const made = await ask('Boss', '/api/levels/save', {
      name: 'Event master',
      follows: 'gm',
      set: { 'command:house': true },
    });
    assert.equal(made.status, 200, String(made.json['error']));
    // Just below the Admin who made it.
    assert.deepEqual(
      roles.levels().map((one) => one.key),
      ['player', 'counselor', 'gm', 'seer', 'event-master', 'admin', 'owner'],
    );
    assert.ok(roles.levelMay('event-master', 'command:house'));
    // A name taken, or nothing like a name, is refused.
    assert.equal(
      (await ask('Boss', '/api/levels/save', { name: 'seer', follows: 'gm' })).status,
      409,
    );
    assert.equal(
      (await ask('Boss', '/api/levels/save', { name: '  ', follows: 'gm' })).status,
      400,
    );
  });

  test('nobody changes their own level or one above it, nor grants what they lack', async () => {
    const { roles, ask } = await setUp({ Boss: 'admin', Lead: 'seer', Owner: 'owner' });
    roles.saveLevels(
      roles.definitions().map((one) =>
        one.key === 'seer'
          ? {
              ...one,
              set: {
                ...one.set,
                'power:levels.edit': true,
                'read:accounts': true,
                'change:accounts': true,
              },
            }
          : one,
      ),
    );
    // The seer may change the game master's level, but not give it what a seer has not.
    const gm = { key: 'gm', name: 'Game master', follows: 'gm' };
    assert.equal((await ask('Lead', '/api/levels/save', gm)).status, 200);
    const beyond = await ask('Lead', '/api/levels/save', {
      ...gm,
      set: { 'power:era.change': true },
    });
    assert.equal(beyond.status, 403);
    assert.match(String(beyond.json['error']), /Move the world to another era/);
    // Nor their own level, nor one above.
    assert.equal(
      (await ask('Lead', '/api/levels/save', { key: 'seer', name: 'Seer', follows: 'gm' })).status,
      403,
    );
    assert.equal(
      (await ask('Boss', '/api/levels/save', { key: 'admin', name: 'Admin', follows: 'gm' }))
        .status,
      403,
    );
    // The Owner may change Admin; nobody changes Player or Owner.
    assert.equal(
      (await ask('Owner', '/api/levels/save', { key: 'admin', name: 'Admins', follows: 'admin' }))
        .status,
      200,
    );
    assert.equal(
      (await ask('Owner', '/api/levels/save', { key: 'owner', name: 'Boss', follows: 'admin' }))
        .status,
      400,
    );
  });

  test('a level held is not deleted; the order below your own is yours to change', async () => {
    const { roles, ask } = await setUp({ Boss: 'admin', Gm: 'gm' });
    const held = await ask('Boss', '/api/levels/delete', { key: 'gm' });
    assert.equal(held.status, 409);
    assert.match(String(held.json['error']), /Gm/);
    assert.equal((await ask('Boss', '/api/levels/delete', { key: 'counselor' })).status, 200);
    assert.deepEqual(
      roles.definitions().map((one) => one.key),
      ['gm', 'seer', 'admin'],
    );
    // Seer below Game master: fine. Admin moved: not for an Admin.
    assert.equal(
      (await ask('Boss', '/api/levels/order', { keys: ['seer', 'gm', 'admin'] })).status,
      200,
    );
    assert.equal(roles.levelOf('Gm'), 2);
    assert.equal(
      (await ask('Boss', '/api/levels/order', { keys: ['admin', 'seer', 'gm'] })).status,
      403,
    );
  });

  test('levels are given below your own, to those below you', async () => {
    const { roles, ask } = await setUp({
      Boss: 'admin',
      New: 'counselor',
      Peer: 'admin',
      Owner: 'owner',
    });
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'New', role: 'seer' })).status,
      200,
    );
    assert.equal(roles.roleOf('New'), 'seer');
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'New', role: 'admin' })).status,
      403,
    );
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'Peer', role: 'gm' })).status,
      403,
    );
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'New', role: 'king' })).status,
      400,
    );
    assert.equal(
      (await ask('Owner', '/api/accounts/role', { account: 'New', role: 'admin' })).status,
      200,
    );
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'Boss', role: 'gm' })).status,
      400,
    );
    assert.equal(
      (await ask('Owner', '/api/accounts/role', { account: 'New', role: '' })).status,
      200,
    );
    assert.equal(roles.roleOf('New'), '');
  });

  test("nobody raises their own level: Owner is not an Admin's to take", async () => {
    const { roles, ask } = await setUp({ Boss: 'admin', Owner: 'owner' });
    const owner = await ask('Boss', '/api/accounts/role', { account: 'Boss', role: 'owner' });
    assert.equal(owner.status, 403);
    assert.match(String(owner.json['error']), /Only those above Owner may give it/);
    assert.equal(
      (await ask('Boss', '/api/accounts/role', { account: 'boss', role: 'owner' })).status,
      403,
      'nor by writing their name otherwise',
    );
    assert.equal(roles.roleOf('Boss'), 'admin');
  });

  test('an account as high as yours is not yours to change: its password, its ban, its deletion', async () => {
    const { ask } = await setUp({ Boss: 'admin', Peer: 'admin', Owner: 'owner', Gm: 'gm' });
    for (const [path, body] of [
      ['/api/accounts/password', { password: 'taken-over-1' }],
      ['/api/accounts/ban', { reason: 'mine now' }],
      ['/api/accounts/restrict', { addresses: ['10.0.0.1'] }],
      ['/api/accounts/delete', {}],
      ['/api/accounts/comment', { text: 'hello' }],
    ] as const) {
      for (const account of ['Owner', 'Peer']) {
        const above = await ask('Boss', path, { account, ...body });
        assert.equal(above.status, 403, `${path} on ${account}`);
        assert.match(String(above.json['error']), new RegExp(`${account} is not below you`));
      }
    }
    // Below them, and their own, as before: the check is the rank, not the action.
    assert.notEqual(
      (await ask('Boss', '/api/accounts/comment', { account: 'Gm', text: 'hello' })).status,
      403,
    );
    assert.notEqual(
      (await ask('Boss', '/api/accounts/comment', { account: 'Boss', text: 'hello' })).status,
      403,
    );
  });

  test('levels are changed only with a password, or a key with "protected"', async () => {
    const { roles, askAsKey } = await setUp({ Gm: 'gm', Boss: 'admin' });
    const counselor = { key: 'counselor', name: 'Counselor', follows: 'admin' };
    const plain = await askAsKey('/api/levels/save', counselor, false);
    assert.equal(plain.status, 403);
    assert.match(String(plain.json['error']), /"protected" scope/);
    assert.equal((await askAsKey('/api/levels/delete', { key: 'counselor' }, false)).status, 403);
    assert.equal(
      (await askAsKey('/api/levels/order', { keys: ['gm', 'counselor', 'seer', 'admin'] }, false))
        .status,
      403,
    );
    assert.deepEqual(
      roles.definitions().map((one) => one.key),
      ['counselor', 'gm', 'seer', 'admin'],
      'nothing changed',
    );
    assert.equal((await askAsKey('/api/levels/save', counselor, true)).status, 200);
  });

  test('an admin of the login service gives themselves a level, Owner too, but never lowers it', async () => {
    const { roles, ask } = await setUp({ Chief: 'admin' });
    const levels = (await ask('Chief', '/api/levels', undefined, true)).json['levels'] as {
      key: string;
      mayGive: boolean;
    }[];
    assert.ok(levels.find((one) => one.key === 'owner')?.mayGive, 'Owner is theirs to give');
    assert.equal(
      (await ask('Chief', '/api/accounts/role', { account: 'Chief', role: 'owner' }, true)).status,
      200,
    );
    assert.equal(roles.roleOf('Chief'), 'owner');
    assert.equal(
      (await ask('Chief', '/api/accounts/role', { account: 'Chief', role: 'admin' }, true)).status,
      400,
    );
    assert.equal(roles.roleOf('Chief'), 'owner');
  });

  test('a shard from before levels: an admin claims Owner with the code from the log', async () => {
    const { roles, ask } = await setUp({ Boss: 'admin', Gm: 'gm' });
    assert.equal(roles.waitingForOwner, true);
    const code = roles.newCode()!;
    assert.ok(code);
    assert.equal((await ask('Boss', '/api/levels')).json['ownerClaim'], true);
    assert.equal((await ask('Gm', '/api/levels/claim-owner', { code })).status, 404);
    assert.equal((await ask('Boss', '/api/levels/claim-owner', { code: 'WRONG' })).status, 403);
    assert.equal((await ask('Boss', '/api/levels/claim-owner', { code })).status, 200);
    assert.equal(roles.roleOf('Boss'), 'owner');
    assert.equal(roles.waitingForOwner, false);
    assert.equal(roles.currentCode, undefined);
  });

  test('in the game, a command is used as the level says', async () => {
    const { s, roles } = await setUp({ Couns: 'counselor' });
    const mobile = s.person(1, 'Couns', 1000, 1000);
    mobile.accessLevel = roles.levelOf('Couns');
    s.world.staffMay = (_who, permission) => roles.may('Couns', permission);
    const say = (text: string) => s.scripts.command(mobile, text);
    // [where is a counselor's; [add is not, and to staff it is no command at all.
    assert.equal(say('[where'), true);
    const before = s.told(mobile).length;
    say('[add dagger');
    assert.match(s.told(mobile).slice(before).join(' '), /Unknown command "add"/);
    // Given the command, it is theirs at once.
    roles.saveLevels(
      roles
        .definitions()
        .map((one) =>
          one.key === 'counselor' ? { ...one, set: { ...one.set, 'command:add': true } } : one,
        ),
    );
    const lines = s.told(mobile).length;
    say('[help');
    assert.ok(
      s
        .told(mobile)
        .slice(lines)
        .some((line) => line.startsWith('[add')),
    );
  });

  test('every action kept from game masters needs a power, so a level can be given it', async () => {
    const s = scene();
    const api = buildApi({
      ctx: { world: s.world, scripts: s.scripts, roles: testRoles() } as never,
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
    const without = Object.entries(api.actions)
      .filter(([path, action]) => action.adminOnly && !POWER_OF_PATH[path])
      .map(([path]) => path);
    assert.deepEqual(without, []);
  });
});
