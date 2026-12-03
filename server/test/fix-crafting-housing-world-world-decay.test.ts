import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { trackGroundTime } from '../src/world/decay.ts';
import { MultiData } from '../src/world/multis.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

const DAGGER = 0x0f52,
  CHEST = 0x0e43;

/** A shard with houses and the ground's clock, a house placed at 40,44, its owner inside it. */
async function shard(era: EraKey) {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  trackGroundTime(s.world, s.loop);
  await s.scripts.load(null);
  s.world.traits = ((traits) => (graphic: number) =>
    graphic === CHEST ? { layer: 0, container: true, stackable: false } : traits(graphic))(
    s.world.traits.bind(s.world),
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const placer = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(placer.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  assert.ok([...s.world.houses.values()][0], 'the house stands');
  s.world.relocate(owner, { x: 40, y: 40, z: 0 });
  /** Something new on the floor at x,40. */
  const onFloor = (graphic: number, x: number) => {
    const made = s.world.items.create(graphic, { kind: 'world', map: 0, x, y: 40, z: 0 });
    return made;
  };
  const lockDown = (thing: { serial: number }) => {
    s.scripts.heard(owner, 'I wish to lock this down');
    s.pick(owner, s.world.items.get(thing.serial)!);
    assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
  };
  /** Past the hour on the ground, and the decay system's next look. */
  const anHourOn = () => {
    for (let i = 0; i < 62; i++) s.clock.advance(60_000);
  };
  const exists = (thing: { serial: number }) => s.world.items.get(thing.serial) !== undefined;
  return { s, owner, onFloor, lockDown, anHourOn, exists };
}

for (const era of ['t2a', 'aos'] as const) {
  describe(`decay in a house (${era})`, () => {
    test('what lies loose on a house floor decays; what is locked down, secure, or in a locked-down container stays', async () => {
      const { s, owner, onFloor, lockDown, anHourOn, exists } = await shard(era);
      const loose = onFloor(DAGGER, 41);
      const kept = onFloor(DAGGER, 42);
      lockDown(kept);
      const chest = onFloor(CHEST, 39);
      lockDown(chest);
      const inside = s.world.items.create(DAGGER, {
        kind: 'container',
        parent: chest.serial,
        x: 50,
        y: 50,
      });
      const secured = onFloor(CHEST, 38);
      s.scripts.heard(owner, 'I wish to secure this');
      s.pick(owner, s.world.items.get(secured.serial)!);
      assert.equal(
        s.scripts.thing(s.world.items.get(secured.serial)!).data['secure'] !== undefined,
        true,
        'secure',
      );

      anHourOn();
      assert.equal(exists(loose), false, 'loose on the floor: gone');
      assert.equal(exists(kept), true, 'locked down: kept');
      assert.equal(exists(chest), true, 'a locked-down chest: kept');
      assert.equal(exists(inside), true, 'and what is in it');
      assert.equal(exists(secured), true, 'secure: kept');
    });

    test('a thing marked locked down but not fixed in place is still kept, inside the house only', async () => {
      const { s, onFloor, lockDown, anHourOn, exists } = await shard(era);
      const kept = onFloor(DAGGER, 41);
      lockDown(kept);
      // Its fixing lost (as an older save might have it): the house's mark alone keeps it.
      s.scripts.thing(s.world.items.get(kept.serial)!).setFixed(false);
      s.world.items.move(s.world.items.get(kept.serial)!, {
        kind: 'world',
        map: 0,
        x: 41,
        y: 40,
        z: 0,
      });
      // The same mark outside any house keeps nothing.
      const outside = s.world.items.create(DAGGER, { kind: 'world', map: 0, x: 80, y: 80, z: 0 });
      s.scripts.thing(outside).set('lockedDown', 1);
      anHourOn();
      assert.equal(exists(kept), true, 'kept in the house');
      assert.equal(exists(outside), false, 'gone outside');
    });
  });
}
