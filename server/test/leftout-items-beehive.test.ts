import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

/** The Clean Up Britannia beehive (High Seas): locked down in a house its bees fly about it; released, they are gone. */

const BEES = 2331;

test('a beehive locked down has its bees, released has none, and they last a restart', async () => {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const owner = s.person(1, 'Owner', 40, 46);
  const placer = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(placer.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  s.world.relocate(owner, { x: 40, y: 40, z: 0 });

  const hive = s.scripts.being(owner).give('beehive', 1)!;
  assert.ok(hive.place({ map: 0, x: 41, y: 40, z: 0 }));
  const beesOf = (world: typeof s.world) => {
    const serial = hive.data['bees'];
    const bees = typeof serial === 'number' ? world.items.get(serial) : undefined;
    return bees && bees.itemId === BEES ? bees : undefined;
  };
  assert.equal(beesOf(s.world), undefined, 'no bees about a hive merely set down');

  s.scripts.heard(owner, 'I wish to lock this down');
  s.pick(owner, s.world.items.get(hive.serial)!);
  assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
  const bees = beesOf(s.world);
  assert.ok(bees, 'the bees about it');
  assert.equal(bees.fixed, true, 'not to be picked up');
  assert.deepEqual(
    bees.place.kind === 'world' ? [bees.place.x, bees.place.y] : undefined,
    [41, 40],
    "at the hive's spot",
  );

  const next = s.restart();
  assert.equal(next.world.items.get(bees.serial)?.itemId, BEES, 'the bees kept over a restart');

  s.scripts.heard(owner, 'I wish to release this');
  s.pick(owner, s.world.items.get(hive.serial)!);
  assert.equal(s.world.items.get(bees.serial), undefined, 'released, the bees are gone');
  assert.equal(hive.data['bees'], undefined);
});
