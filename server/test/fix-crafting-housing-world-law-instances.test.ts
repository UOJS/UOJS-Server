import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { declareInstance, instancesOf, type Instance } from '../scripts/game/instances/_api.ts';
import { scene } from './support/scene.ts';

/**
 * An instance's pets are not stranded in its room: the pets that came in
 * with someone are sent back at once if they are put out while away, and as
 * the server starts if a restart ended their instance. Before Samurai Empire,
 * when a master's pets stay in the world while they are away.
 */

declareInstance({
  name: 'test pet cellar',
  rooms: { map: 0, origin: { x: 2, y: 2 }, size: { width: 14, height: 14 }, count: 1, gap: 4 },
  entry: { dx: 7, dy: 7 },
  away: 30,
});

const setUp = async () => {
  const s = scene();
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const tick = (seconds: number): void => {
    for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
  };
  const ann = s.person(1, 'Ann', 50, 50);
  const made = s.scripts.engine.makeCreature('horse', { map: 0, x: 51, y: 51, z: 0 }, 0);
  assert.ok(made);
  s.pets().adopt(made, s.scripts.being(ann));
  const api = instancesOf(s.scripts.being(ann).engine)!;
  const opened = api.open('test pet cellar', [s.scripts.being(ann)]) as Instance;
  assert.ok(!('error' in opened), JSON.stringify(opened));
  const pet = s.world.mobiles.get(made.serial)!;
  assert.ok(opened.contains(pet), 'the pet came in');
  return { s, tick, ann, pet, opened };
};

describe("an instance's pets", () => {
  test('put out while away, the owner is sent back as they return, and their pets at once', async () => {
    const { s, tick, ann, pet, opened } = await setUp();
    s.world.remove(ann);
    s.world.events.emit('player.leave', { serial: ann.serial, name: ann.name });
    tick(31);
    assert.equal(opened.has(ann.serial), false, 'put out for being away');
    assert.equal(opened.contains(pet), false, 'the pet is not left in the room');
    assert.deepEqual([pet.x, pet.y], [51, 50], 'beside where its owner goes back to');
    const back = s.enter(ann.serial);
    assert.deepEqual([back.x, back.y], [50, 50]);
  });

  test('after a restart ends it, the pets are sent back as the server starts', async () => {
    const { s, pet, ann } = await setUp();
    const again = s.restart();
    await again.scripts.load(null);
    const saved = again.world.mobiles.get(pet.serial);
    assert.ok(saved, 'the pet is saved');
    assert.deepEqual([saved.x, saved.y], [51, 50], 'out of the room before its owner returns');
    const back = again.enter(ann.serial);
    assert.deepEqual([back.x, back.y], [50, 50]);
    assert.equal(saved.npc?.master, ann.serial, 'still theirs');
  });

  test('one sent back in the game brings their pets, as before', async () => {
    const { s, pet, ann } = await setUp();
    instancesOf(s.scripts.being(ann).engine)!.leave(s.scripts.being(ann));
    assert.deepEqual([ann.x, ann.y], [50, 50]);
    assert.deepEqual([pet.x, pet.y], [51, 50]);
  });
});
