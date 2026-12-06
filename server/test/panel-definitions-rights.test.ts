import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { PanelRequests } from '../src/admin/panel-requests.ts';
import { scene } from './support/scene.ts';
import { testRoles } from './support/roles.ts';

/**
 * What is made on the panel (Scripts, Made on the panel) changes the game for everyone, so making,
 * changing and deleting it is an admin's: a game master looks at the Scripts page, as the docs say,
 * and the server refuses them (admin/support-api.ts).
 */

describe('definitions made on the panel are an admin’s to write', () => {
  test('a game master may read them but not save or delete one; an admin may', async () => {
    const s = scene();
    await s.scripts.load(null);
    const ctx = {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      houses: { houseAt: () => undefined },
      config: {},
      log: { info: () => undefined, warn: () => undefined, error: () => undefined },
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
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
    const panel = new PanelRequests(ctx as never, api, { record: () => undefined } as never);
    const ask = async (actor: string, path: string, body?: Record<string, unknown>) =>
      (await panel.run({
        actor,
        address: '127.0.0.1',
        method: body ? 'POST' : 'GET',
        path,
        query: new URLSearchParams(),
        ...(body ? { body } : {}),
      })) as { status: number; json: Record<string, unknown> };
    const glow = {
      kind: 'effect',
      name: 'green glow',
      definition: { pattern: { words: 'HI', atOnce: true }, looks: [{ graphic: 14089 }] },
    };
    const saved = async () =>
      ((await ask('gmacc', '/api/definitions')).json['saved'] as { name: string }[]).map(
        (one) => one.name,
      );

    assert.equal((await ask('gmacc', '/api/definitions')).status, 200, 'a game master looks');
    const refused = await ask('gmacc', '/api/definitions/save', glow);
    assert.equal(refused.status, 403);
    assert.match(String(refused.json['error']), /Manage content and definitions/);
    assert.deepEqual(await saved(), [], 'nothing was made');

    assert.equal((await ask('bossacc', '/api/definitions/save', glow)).status, 200);
    assert.deepEqual(await saved(), ['green glow']);

    const kept = await ask('gmacc', '/api/definitions/delete', {
      kind: 'effect',
      name: 'green glow',
    });
    assert.equal(kept.status, 403);
    assert.deepEqual(await saved(), ['green glow'], 'still there');
    assert.equal(
      (await ask('bossacc', '/api/definitions/delete', { kind: 'effect', name: 'green glow' }))
        .status,
      200,
    );
    assert.deepEqual(await saved(), []);
  });
});
