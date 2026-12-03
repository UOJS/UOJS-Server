import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { KrampusEncounter } from '../scripts/game/features/krampus/index.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** Krampus leaves after his idle hours even while no player is near to make him think. */

const DAY = 86_400_000;
const KINDS = new Set(['krampus', 'krampusminion', 'frostdrake', 'snowelemental', 'iceelemental']);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

test('Krampus left alone goes after two idle hours, and trade orders are given again', async () => {
  const s = scene();
  const map = s.world.map(0);
  map.width = 6144;
  map.height = 4096;
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra('ej', { by: 'a test', backup: null });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial: number) => `account${serial}`,
      accountCreated: () => Date.now() - 400 * DAY,
    },
  });
  await s.scripts.load(null);
  s.scripts.setSetting('system:krampus-encounter', 'running', 'on');
  s.clock.advance(1100);
  const ke = s.world.services.get('krampus-encounter') as unknown as KrampusEncounter;
  const krampus = withLuck(0.5, () => ke.summon({ map: 0, x: 1000, y: 1000, z: 0 }))!;
  assert.ok(krampus);
  assert.ok(ke.halted(), 'orders halted while he stands');
  const ways = (krampus as Creature).data['krampusWays'] as { lastActive: number };
  // Nobody comes near, so he never thinks; the encounter's own clock sends him away.
  ways.lastActive = s.scripts.engine.now() - 2 * 3600 - 1;
  s.clock.advance(6_000);
  assert.equal(s.world.mobiles.get(krampus.serial), undefined, 'gone');
  assert.equal(ke.status().krampus, null);
  assert.equal(ke.halted(), undefined, 'orders are given again');
  // Not before his idle hours.
  const second = withLuck(0.5, () => ke.summon({ map: 0, x: 1000, y: 1000, z: 0 }))!;
  s.clock.advance(6_000);
  assert.ok(s.world.mobiles.get(second.serial), 'a fresh Krampus stays');
});
