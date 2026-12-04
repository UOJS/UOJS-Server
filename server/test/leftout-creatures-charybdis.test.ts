import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { TEST_HOUSE, buildMultiFiles } from './support/terrain.ts';

/**
 * The 4 December left-out audit: Charybdis's wave (High Seas, Publish 71) harms the ship it
 * strikes, 5 to 15, and carries it one step on the wave's way, stopping it.
 */

async function harbour(era: EraKey = 'hs') {
  const s = scene();
  const { index, data } = buildMultiFiles();
  const real = MultiData.parse(index, data);
  s.world.multis = {
    get: (id: number) => real.get(id <= 0x17 ? TEST_HOUSE : id),
  } as unknown as MultiData;
  for (const kind of await bestiary()) if (kind.key === 'charydbis') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const captain = s.person(1, 'Captain', 40, 50);
  const deed = s.scripts.being(captain).give('small ship deed', 1)!;
  s.scripts.use(captain, s.world.items.get(deed.serial)!);
  // From High Seas the deed asks which way it faces: north.
  const [serial, open] = [...captain.gumps.entries()].at(-1) ?? [];
  if (serial !== undefined && open) s.answer(captain, serial, open.typeId, 2);
  s.pick(captain, { x: 40, y: 40 });
  const ship = [...s.world.houses.values()][0]!;
  s.world.relocate(captain, { x: 40, y: 40, z: ship.z });
  const boats = s.world.services.get('boats') as unknown as {
    describe(ship: number): Record<string, unknown>;
  };
  const hits = (): number => Number(boats.describe(ship.serial)['hits']);
  return { s, captain, ship, hits };
}

/** Charybdis at a spot, fighting the captain, her tentacles and dive put off so that only her wave is due. */
function charybdis(
  s: Awaited<ReturnType<typeof harbour>>['s'],
  captain: Awaited<ReturnType<typeof harbour>>['captain'],
  x: number,
  y: number,
): Creature {
  const made = s.scripts.engine.makeCreature('charydbis', { map: 0, x, y, z: -5 }, 0);
  assert.ok(made, 'Charybdis');
  const later = s.scripts.engine.now() + 10_000;
  made.data['next tentacle'] = later;
  made.data['next dive'] = later;
  made.attack(s.scripts.being(captain));
  return made;
}

describe("Charybdis's wave", () => {
  test('struck from the south, the ship takes 5 to 15 and is carried a step north', async () => {
    const { s, captain, ship, hits } = await harbour();
    const before = hits();
    const boss = charybdis(s, captain, 40, 47);
    withLuck(0, () => s.scripts.engine.creatureThinks?.(boss));
    assert.equal(before - hits(), 5, 'the least of its harm');
    assert.deepEqual([ship.x, ship.y], [40, 39], 'one step north');
    assert.deepEqual([captain.x, captain.y], [40, 39], 'and the captain aboard with it');
    // Not again until its time comes round, 45 to 80 seconds on.
    withLuck(0, () => s.scripts.engine.creatureThinks?.(boss));
    assert.deepEqual([ship.x, ship.y], [40, 39]);
  });

  test('struck from the east, it is carried west; a sailing ship is stopped', async () => {
    const { s, captain, ship } = await harbour();
    s.scripts.heard(captain, 'forward');
    s.clock.advance(300);
    const sailedTo = ship.y;
    assert.ok(sailedTo < 40, 'sailing north');
    const boss = charybdis(s, captain, ship.x + 7, ship.y);
    withLuck(0.99, () => s.scripts.engine.creatureThinks?.(boss));
    assert.equal(ship.x, 39, 'a step west');
    s.clock.advance(3000);
    assert.equal(ship.y, sailedTo, 'and no further north: it was stopped');
  });

  test('a ship beyond ten tiles is not struck', async () => {
    const { s, captain, ship, hits } = await harbour();
    const before = hits();
    const boss = charybdis(s, captain, 40, 52);
    withLuck(0, () => s.scripts.engine.creatureThinks?.(boss));
    assert.equal(hits(), before);
    assert.deepEqual([ship.x, ship.y], [40, 40]);
  });

  test('none of it before High Seas: there is no Charybdis', async () => {
    const { s } = await harbour('sa');
    assert.equal(
      s.scripts.engine.makeCreature('charydbis', { map: 0, x: 40, y: 47, z: -5 }, 0),
      undefined,
    );
  });
});
