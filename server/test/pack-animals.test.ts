import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { scene, withLuck } from './support/scene.ts';

const BACKPACK_LAYER = 21,
  GOLD = 0x0eed,
  CORPSE = 0x2006;

async function packs(era: 'lbr' | 'aos' = 'lbr') {
  const s = scene();
  s.scripts.builtin(
    creature('test pack horse', {
      name: 'a pack horse',
      bodies: [291],
      hits: [70, 70],
      damage: [1, 2],
      wrestling: 30,
      taming: 11.1,
      packAnimal: true,
    }),
  );
  s.scripts.builtin(
    creature('horde minion familiar', {
      name: 'a horde minion',
      bodies: [776],
      hits: [70, 70],
      damage: [5, 10],
      wrestling: 70,
      packAnimal: true,
    }),
  );
  if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const master = s.person(1, 'Master', 30, 30);
  const horse = s.npcs.spawn('testpackhorse', { map: 0, x: 31, y: 30, z: 0 }, 0);
  assert.ok(horse);
  const pack = s.world.items.equippedOn(horse.serial, BACKPACK_LAYER) as ItemRecord;
  return { s, master, horse, pack };
}

describe('pack animals', () => {
  test('born with a strong pack; its master opens it and fills it, nobody else may reach into it', async () => {
    const { s, master, horse, pack } = await packs();
    assert.ok(pack);
    assert.equal(pack.data?.holds, 1600);
    // Not anyone's yet: double-clicking it does nothing of the kind.
    assert.equal(s.scripts.usedBeing(master, horse), false);
    s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
    assert.ok(s.scripts.usedBeing(master, horse));
    assert.ok(
      s.packets(master, 0x24).some((p) => p.readUInt32BE(1) === pack.serial),
      'the pack is opened to its master',
    );
    // Saved with the pet, though a creature's things are not.
    assert.notEqual(pack.transient, true);

    const gold = s.give(master, GOLD, 500);
    assert.equal(lift(s.world, master, gold.serial, 500), undefined);
    drop(s.world, master, gold.serial, 50, 50, 0, pack.serial);
    assert.deepEqual(
      [gold.place.kind, gold.place.kind === 'container' && gold.place.parent],
      ['container', pack.serial],
    );
    // A stranger can neither open it nor take from it.
    const stranger = s.person(2, 'Stranger', 32, 30);
    assert.equal(s.scripts.usedBeing(stranger, horse), false);
    assert.notEqual(lift(s.world, stranger, gold.serial, 500), undefined);
    // Nor its master from afar.
    s.world.relocate(master, { x: 36, y: 30, z: 0 });
    assert.notEqual(lift(s.world, master, gold.serial, 500), undefined);
    s.world.relocate(master, { x: 30, y: 30, z: 0 });
    assert.equal(lift(s.world, master, gold.serial, 500), undefined);
  });

  test('what it carried goes into its body: loose from Age of Shadows on, in a backpack of its own before', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, horse, pack } = await packs(era);
      const gold = s.world.items.create(
        GOLD,
        { kind: 'container', parent: pack.serial, x: 50, y: 50 },
        100,
      );
      withLuck(0.5, () => s.combat.kill(horse));
      const corpse = [...s.world.items.all()].find((item) => item.itemId === CORPSE);
      assert.ok(corpse);
      const holder = s.world.items.get(gold.place.kind === 'container' ? gold.place.parent : 0);
      if (era === 'aos') assert.equal(holder?.serial, corpse.serial);
      else
        assert.deepEqual(
          [holder?.itemId, holder?.place.kind === 'container' && holder.place.parent],
          [0x0e75, corpse.serial],
        );
    }
  });

  test('a beetle that is ridden keeps its pack, and has it again when its rider gets down', async () => {
    const { s, master } = await packs('aos');
    s.scripts.builtin(
      creature('test beetle', {
        name: 'a giant beetle',
        bodies: [0x317],
        hits: [300, 300],
        damage: [7, 20],
        wrestling: 70,
        taming: 29.1,
        ridable: true,
        packAnimal: true,
      }),
    );
    await s.scripts.load(null);
    const beetle = s.npcs.spawn('testbeetle', { map: 0, x: 31, y: 31, z: 0 }, 0);
    assert.ok(beetle);
    s.pets().adopt(s.scripts.being(beetle), s.scripts.being(master));
    const pack = s.world.items.equippedOn(beetle.serial, BACKPACK_LAYER);
    assert.ok(pack);
    const gold = s.world.items.create(
      GOLD,
      { kind: 'container', parent: pack.serial, x: 50, y: 50 },
      250,
    );
    // Double-clicked, it is ridden; its pack is in its menu.
    assert.ok(s.scripts.usedBeing(master, beetle));
    const mount = s.world.items.equippedOn(master.serial, 25);
    assert.ok(mount);
    assert.equal(pack.place.kind === 'container' && pack.place.parent, mount.serial);
    assert.ok(s.scripts.usedBeing(master, master));
    const back = [...s.world.mobiles.values()].find(
      (one) =>
        one.npc && s.world.items.equippedOn(one.serial, BACKPACK_LAYER)?.serial === pack.serial,
    );
    assert.ok(back, 'the same pack is on it again');
    assert.equal(s.world.items.get(gold.serial)?.amount, 250);
  });

  test('a horde minion gathers what lies about into its pack, three piles at a time', async () => {
    const { s, master } = await packs('aos');
    const minion = s.npcs.spawn('hordeminionfamiliar', { map: 0, x: 40, y: 40, z: 0 }, 0);
    assert.ok(minion);
    s.pets().adopt(s.scripts.being(minion), s.scripts.being(master));
    s.say(master, 'all stay');
    const piles = [0, 1, 2, 3].map((i) =>
      s.world.items.create(GOLD, { kind: 'world', map: 0, x: 41, y: 40 + (i % 2), z: 0 }, 10 + i),
    );
    s.clock.advance(11_000);
    const pack = s.world.items.equippedOn(minion.serial, BACKPACK_LAYER);
    assert.ok(pack);
    const gathered = piles.filter(
      (pile) => pile.place.kind === 'container' && s.world.items.isWithin(pile, pack),
    );
    assert.ok(gathered.length >= 3, `gathered ${gathered.length}`);
  });
});
