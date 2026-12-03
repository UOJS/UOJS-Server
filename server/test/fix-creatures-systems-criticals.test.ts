import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Creature, type Spot } from '../src/scripting/index.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * The two criticals of the 3 December audit's creature report: hit points forced back into the
 * kind's range at every load, and a pet made again (got off, claimed, uncooped) rolling new
 * resistances and coming back with full stamina and mana.
 */

interface Pets {
  adopt(pet: Creature, master: Being): void;
  stable(creature: Creature, rider: Being): number;
  unstable(id: number, at: Spot): Creature | undefined;
  board(pet: Creature, master: { readonly serial: number }): number;
  claim(id: number, at: Spot): Creature | undefined;
  coop(pet: Creature, master: Being): number;
  uncoop(id: number, at: Spot): Creature | undefined;
}
const pets = (s: Scene): Pets => s.world.services.get('pets') as unknown as Pets;

const HOUND = creature('test hound', {
  name: 'a hound',
  bodies: [225],
  hits: [100, 100],
  damage: [1, 1],
  dex: 80,
  int: 60,
  resists: {
    physical: [10, 90],
    fire: [10, 90],
    cold: [10, 90],
    poison: [10, 90],
    energy: [10, 90],
  },
});

async function ready(era: 'lbr' | 'aos' = 'aos'): Promise<Scene> {
  const s = scene();
  s.scripts.builtin(HOUND);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}
const make = (s: Scene, x = 31): Creature => {
  const made = s.scripts.engine.makeCreature('testhound', { map: 0, x, y: 30, z: 0 }, 0);
  assert.ok(made);
  return made;
};

describe('hit points are not forced back into the kind range on a load', () => {
  test('a paragon, a tamed pet halved, and one trained above the range keep theirs over a reload and a restart', async () => {
    let s = await ready();
    const master = s.scripts.being(s.person(1, 'Tamer', 30, 30));
    const paragon = make(s, 31);
    paragon.data['paragon'] = true;
    paragon.setHitsMax(500);
    const halved = make(s, 32);
    pets(s).adopt(halved, master);
    halved.setHitsMax(50);
    const trained = make(s, 33);
    pets(s).adopt(trained, master);
    trained.setHitsMax(180);
    // A wild one, raised by some script of its own (a Despise army's).
    const wild = make(s, 34);
    wild.setHitsMax(150);
    const serials = [paragon.serial, halved.serial, trained.serial, wild.serial];
    await s.scripts.load(null);
    const hits = (sc: Scene): number[] =>
      serials.map(
        (serial) => sc.scripts.engine.creatures().find((c) => c.serial === serial)!.hitsMax,
      );
    assert.deepEqual(hits(s), [500, 50, 180, 150]);
    s = s.restart();
    await s.scripts.load(null);
    assert.deepEqual(hits(s), [500, 50, 180, 150]);
  });

  test('a real change of the setting still moves the wild creatures made by the other one, and only them', async () => {
    const s = await ready('lbr');
    const master = s.scripts.being(s.person(1, 'Tamer', 30, 30));
    const wild = make(s, 31);
    // Before Age of Shadows a 100-hit kind is made with five thirds of it.
    assert.equal(wild.hitsMax, 166);
    const pet = make(s, 32);
    pets(s).adopt(pet, master);
    const paragon = make(s, 33);
    paragon.data['paragon'] = true;
    paragon.setHitsMax(830);
    s.scripts.setSetting('system:creatures', 'preAosHitPoints', false);
    assert.equal(wild.hitsMax, 100);
    assert.equal(pet.hitsMax, 166);
    assert.equal(paragon.hitsMax, 830);
    // A reload after the change moves nothing further.
    await s.scripts.load(null);
    assert.equal(s.scripts.engine.creatures().find((c) => c.serial === wild.serial)!.hitsMax, 100);
  });
});

describe('a pet made again is the same creature', () => {
  for (const way of ['ride', 'stable', 'coop'] as const)
    test(`by ${way}: its resistances, stamina and mana are as they were`, async () => {
      const s = await ready();
      const master = s.scripts.being(s.person(1, 'Tamer', 30, 30));
      const pet = make(s);
      pets(s).adopt(pet, master);
      const resists = { ...pet.resists };
      pet.setStam(7);
      pet.setMana(3);
      const at = { map: 0, x: 31, y: 31, z: 0 };
      let again: Creature | undefined;
      let current = pet;
      // Over and over: no roll ever comes into it.
      for (let round = 0; round < 5; round++) {
        if (way === 'ride') again = pets(s).unstable(pets(s).stable(current, master), at);
        else if (way === 'stable') again = pets(s).claim(pets(s).board(current, master), at);
        else again = pets(s).uncoop(pets(s).coop(current, master), at);
        assert.ok(again);
        assert.deepEqual({ ...again.resists }, resists);
        assert.equal(again.stam, 7);
        assert.equal(again.mana, 3);
        current = again;
      }
      // And over a restart.
      const after = s.restart();
      await after.scripts.load(null);
      const back = after.scripts.engine.creatures().find((c) => c.serial === current.serial)!;
      assert.deepEqual({ ...back.resists }, resists);
    });

  test('what a spell lays on its resistances for a while is not taken into its own', async () => {
    const s = await ready();
    const master = s.scripts.being(s.person(1, 'Tamer', 30, 30));
    const pet = make(s);
    pets(s).adopt(pet, master);
    const own = { ...pet.resists };
    pet.setResistMod('protection', { physical: 20 });
    const again = pets(s).unstable(pets(s).stable(pet, master), { map: 0, x: 31, y: 31, z: 0 });
    assert.ok(again);
    assert.equal(again.resists.physical, own.physical);
  });
});
