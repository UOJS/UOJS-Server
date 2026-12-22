import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';

/**
 * GET /api/world as the panel's World page and the API ask it: the systems'
 * reports gathered a few at a time with the game let go on between them, the
 * spawners left out when asked, and one gathering shared by callers at once.
 */

/** Keeps the thread busy for so long, as a slow report does. */
const busy = (ms: number): void => {
  const until = performance.now() + ms;
  while (performance.now() < until);
};

async function world(now?: () => number) {
  const s = scene();
  await s.scripts.load(null);
  const api = buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
      accounts: { all: () => [], get: () => undefined },
      sessions: new Map(),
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
  if (now) performance.now = now;
  const read = (query: Record<string, string> = {}) =>
    api.reads['/api/world']!('boss' as never, new URLSearchParams(query)) as Promise<
      Record<string, unknown>
    >;
  return { s, api, read };
}

describe('the world read', () => {
  test("slow systems' reports are gathered with the game let go on between them", async () => {
    const { s, read } = await world();
    let asked = 0;
    for (const name of ['khaldun', 'factions', 'doom'])
      s.world.services.set(name, {
        status: () => {
          asked++;
          busy(15);
          return { asked };
        },
      } as never);
    // What the game would do meanwhile: a timer due at once.
    let ranBetween = false;
    let sawAsked = -1;
    const look = (): void => {
      // On a busy computer it may come before the first is asked: it looks again.
      if (asked === 0) return void setTimeout(look, 0);
      ranBetween = true;
      sawAsked = asked;
    };
    setTimeout(look, 0);
    const answer = await read();
    assert.ok(ranBetween, 'the game went on while the reports were gathered');
    assert.ok(sawAsked > 0 && sawAsked < 3, `it went on between them, after ${sawAsked} of 3`);
    // Each asked once, in its turn.
    assert.deepEqual(
      ['khaldun', 'factions', 'doom'].map((key) => (answer[key] as { asked: number }).asked).sort(),
      [1, 2, 3],
    );
  });

  test('callers asking at once share one gathering, and spawners=0 leaves the spawners out', async () => {
    const { s, read } = await world();
    let asked = 0;
    s.world.services.set('khaldun', { status: () => ++asked } as never);
    const [first, second] = await Promise.all([read(), read({ spawners: '0' })]);
    assert.equal(asked, 1, 'asked once for both');
    assert.equal(first['khaldun'], 1);
    assert.equal(second['khaldun'], 1);
    assert.ok(Array.isArray(first['spawners']));
    assert.equal('spawners' in second, false, 'no spawners when left out');
    assert.equal('spawners' in (await read({ systems: '0', spawners: '0' })), false);
    // Asked again afterwards, the reports are gathered anew.
    await read();
    assert.equal(asked, 2);
  });

  test('a kept answer keeps its reports through a spawner placed, and carries the spawners as they are now', async () => {
    const { s, read } = await world();
    let asked = 0;
    s.world.services.set('khaldun', { status: () => ++asked } as never);
    const first = await read({ kept: '1' });
    const placed = s.world.addSpawner({
      kind: 'rat',
      count: 1,
      map: 0,
      x: 41,
      y: 41,
      z: 0,
      range: 2,
      respawnSeconds: 60,
    } as never);
    const reportsOnly = await read({ kept: '1', spawners: '0' });
    assert.equal(asked, 1, 'the reports were not gathered again');
    assert.equal('spawners' in reportsOnly, false);
    const again = await read({ kept: '1', spawnersSince: String(first['spawnersVersion']) });
    assert.equal(asked, 1);
    assert.notEqual(again['spawnersVersion'], first['spawnersVersion']);
    assert.ok((again['spawners'] as { id: number }[]).some((one) => one.id === placed.id));
  });

  test('the decoration is counted once a minute for a kept answer, anew for any other or once something is done', async () => {
    const real = performance.now;
    let at = 1_000_000;
    try {
      const { s, api, read } = await world(() => at);
      let counted = 0;
      const decoration = {
        status: () => ({ standing: ++counted }),
        remove: () => 0,
      };
      s.world.services.set('decoration', decoration as never);
      const standing = async (query: Record<string, string>): Promise<unknown> =>
        ((await read({ systems: '0', ...query }))['decoration'] as { standing: number }).standing;
      assert.equal(await standing({ kept: '1' }), 1);
      // The answer itself is made again after five seconds, and the one with the systems' reports is made apart; the count is not.
      at += 6_000;
      assert.equal(await standing({ kept: '1' }), 1);
      assert.deepEqual((await read({ kept: '1' }))['decoration'], { standing: 1 });
      // Asked for as it is now, it is counted, and that count is the one kept.
      assert.equal(await standing({}), 2);
      at += 6_000;
      assert.equal(await standing({ kept: '1' }), 2);
      at += 60_000;
      assert.equal(await standing({ kept: '1' }), 3);
      // Two asking at once for all of it share the reports, but not the count.
      const whole = await Promise.all([read({ kept: '1', map: '0' }), read({ map: '0' })]);
      assert.deepEqual(
        whole.map((one) => one['decoration']),
        [{ standing: 3 }, { standing: 4 }],
      );
      // Something done through the panel forgets it.
      await api.actions['/api/world/decoration']!.run({ remove: true }, 'boss');
      assert.equal(await standing({ kept: '1' }), 5);
      // So do the scripts read again: another decoration answers.
      at += 6_000;
      s.world.services.set('decoration', { status: () => ({ standing: 100 }) } as never);
      assert.equal(await standing({ kept: '1' }), 100);
    } finally {
      performance.now = real;
    }
  });

  test('the spawners are sent again only once they have changed since the caller had them', async () => {
    const { s, read } = await world();
    const first = await read({ systems: '0' });
    const version = first['spawnersVersion'];
    assert.equal(typeof version, 'string');
    assert.ok(Array.isArray(first['spawners']));
    // Unchanged: left out, with the same version.
    const again = await read({ systems: '0', spawnersSince: String(version) });
    assert.equal('spawners' in again, false);
    assert.equal(again['spawnersVersion'], version);
    // A version from another start, or none, is sent them.
    assert.ok(Array.isArray((await read({ systems: '0', spawnersSince: 'other.0' }))['spawners']));
    // Placed, changed, taken away: each sends them again, with a new version.
    const placed = s.world.addSpawner({
      kind: 'rat',
      count: 1,
      map: 0,
      x: 40,
      y: 40,
      z: 0,
      range: 2,
      respawnSeconds: 60,
    } as never);
    const afterPlaced = await read({ systems: '0', spawnersSince: String(version) });
    assert.ok(
      (afterPlaced['spawners'] as { id: number }[]).some((one) => one.id === placed.id),
      'the new spawner is sent',
    );
    assert.notEqual(afterPlaced['spawnersVersion'], version);
    let since = String(afterPlaced['spawnersVersion']);
    s.world.changeSpawner(placed.id, { count: 3 });
    const afterChanged = await read({ systems: '0', spawnersSince: since });
    assert.ok(Array.isArray(afterChanged['spawners']));
    since = String(afterChanged['spawnersVersion']);
    s.world.deleteSpawner(placed.id);
    const afterRemoved = await read({ systems: '0', spawnersSince: since });
    assert.ok(Array.isArray(afterRemoved['spawners']));
    assert.equal(
      (afterRemoved['spawners'] as { id: number }[]).some((one) => one.id === placed.id),
      false,
    );
  });
});
