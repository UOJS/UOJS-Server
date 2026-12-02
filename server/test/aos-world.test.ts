import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing } from '../src/scripting/index.ts';
import { scene, withLuck } from './support/scene.ts';

const DAGGER = 0x0f52;
const GARLIC = 0x0f84;
const ROBE = 0x1f03;

interface Corpses {
  selfLoot(owner: Being, corpse: Thing): boolean;
}

/** A world in an era, its scripts read, with a player holding a dagger and carrying garlic at a spot in their pack. */
async function world(era: 'lbr' | 'aos') {
  const s = scene();
  if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const p = s.person(1, 'P', 30, 30);
  const dagger = s.world.items.create(DAGGER, { kind: 'equipped', parent: p.serial, layer: 1 });
  const pack = s.world.items.equippedOn(p.serial, 21);
  assert.ok(pack);
  const garlic = s.world.items.create(
    GARLIC,
    { kind: 'container', parent: pack.serial, x: 77, y: 88 },
    5,
  );
  const corpses = s.world.services.get('corpses') as unknown as Corpses;
  return { s, p, dagger, garlic, corpses };
}

describe('the world by the rules of Age of Shadows', () => {
  test('a corpse keeps the pack as it lay, and its owner, alive and near, gets everything back with a double-click', async () => {
    const { s, p, dagger, garlic, corpses } = await world('aos');
    s.combat.kill(p);
    const corpse = s.world.items.at(0, 30, 30).find((item) => s.world.corpses.has(item.serial));
    assert.ok(corpse);
    assert.deepEqual(
      [
        garlic.place.kind === 'container' && garlic.place.x,
        garlic.place.kind === 'container' && garlic.place.y,
      ],
      [77, 88],
    );
    // Dead, they get nothing back: the corpse opens as any other does.
    assert.equal(corpses.selfLoot(s.scripts.being(p), s.scripts.thing(corpse)), false);
    s.combat.resurrect(p);
    const robe = s.world.items.equippedOn(p.serial, 22);
    assert.equal(robe?.itemId, ROBE);
    assert.equal(corpses.selfLoot(s.scripts.being(p), s.scripts.thing(corpse)), true);
    assert.deepEqual(dagger.place, { kind: 'equipped', parent: p.serial, layer: 1 });
    const pack = s.world.items.equippedOn(p.serial, 21);
    assert.deepEqual(garlic.place, { kind: 'container', parent: pack?.serial, x: 77, y: 88 });
    // Gathered whole: the corpse is bones, and the robe is in the pack.
    assert.equal(s.world.corpses.get(corpse.serial)?.bones, true);
    assert.equal(robe?.place.kind, 'container');
  });

  test("a dire wolf's hides are spined from Age of Shadows on, and plain before it", async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const s = scene();
      s.scripts.builtin(
        creature('dire wolf', {
          name: 'a dire wolf',
          bodies: [23],
          hits: [50, 50],
          damage: [1, 2],
          carves: { hides: 7 },
          hideKind: 'spined',
        }),
      );
      if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
      await s.scripts.load(null);
      const hunter = s.person(1, 'Hunter', 30, 30);
      const wolf = s.npcs.spawn('direwolf', { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(wolf);
      s.combat.kill(wolf, hunter);
      const body = s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
      assert.ok(body);
      s.scripts.use(hunter, s.give(hunter, DAGGER));
      s.pick(hunter, body);
      const hides = s.world.items.childrenOf(body.serial).find((item) => item.itemId === 0x1079);
      assert.deepEqual(
        [hides?.amount, hides?.data?.kind, hides?.hue],
        era === 'aos' ? [7, 'spined hides', 0x283] : [7, undefined, 0],
      );
    }
  });

  test('a paragon: born now and then on its map, golden, five times as hardy, hitting harder; its chest and an artifact for its killer', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test drake', {
        name: 'a drake',
        bodies: [60],
        hits: [100, 100],
        damage: [10, 12],
        wrestling: 80,
        fame: 5500,
        karma: -5500,
        treasureLevel: 2,
        carves: { meat: 1 },
      }),
    );
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    // Paragons are born on the main map here, for the test.
    s.scripts.setSetting('system:paragons', 'map', 0);
    const drake = withLuck(0, () => s.npcs.spawn('testdrake', { map: 0, x: 31, y: 30, z: 0 }, 0));
    assert.ok(drake);
    const being = s.scripts.being(drake);
    assert.deepEqual(
      [drake.hue, drake.hitsMax, being.weapon.damage, being.natural?.fame],
      [0x501, 500, [15, 17], Math.trunc(5500 * 1.4)],
    );
    const hunter = s.person(1, 'Hunter', 30, 30);
    withLuck(0, () => s.combat.kill(drake, hunter));
    const body = s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
    assert.ok(body);
    const chest = s.world.items
      .childrenOf(body.serial)
      .find((item) => [0x09ab, 0x0e40, 0x0e41, 0x0e7c].includes(item.itemId));
    assert.ok(chest, 'a chest');
    assert.equal(chest.data?.props?.['locked'], true);
    assert.equal(
      s.world.items.childrenOf(chest.serial).find((item) => item.itemId === 0x0eed)?.amount,
      400,
    );
    // And the hunter has an artifact, named by the client's own words for it, a moment after (once who earned it is known).
    withLuck(0, () => s.clock.advance(100));
    const pack = s.world.items.equippedOn(hunter.serial, 21);
    const artifact = s.world.items
      .childrenOf(pack?.serial ?? 0)
      .find((item) => item.data?.props?.['artifact'] === true);
    assert.ok(artifact);
    assert.equal(typeof s.scripts.thing(artifact).label, 'number');
    assert.ok(s.scripts.thing(artifact).label >= 1063000);
    // Before its map, or out of its era, none is born.
    const plain = withLuck(0, () => s.npcs.spawn('testdrake', { map: 1, x: 31, y: 30, z: 0 }, 0));
    assert.equal(plain?.hue ?? 0, 0);
  });

  test('before Age of Shadows the owner loots their corpse like anyone else', async () => {
    const { s, p, corpses } = await world('lbr');
    s.combat.kill(p);
    const corpse = s.world.items.at(0, 30, 30).find((item) => s.world.corpses.has(item.serial));
    assert.ok(corpse);
    s.combat.resurrect(p);
    assert.equal(corpses.selfLoot(s.scripts.being(p), s.scripts.thing(corpse)), false);
  });
});

describe('item insurance, from Age of Shadows on', () => {
  test('an insured thing costs 600 gold from the bank, stays with its owner when they die, and is spent unless renewed', async () => {
    const { s, p, dagger, garlic } = await world('aos');
    const being = s.scripts.being(p);
    const bank = s.scripts.thing(
      s.world.items.create(0x0e7c, { kind: 'equipped', parent: p.serial, layer: 0x1d }),
    );
    bank.add('gold', 1000);
    const insurance = s.world.services.get('insurance') as unknown as {
      selfMenu(who: Being): { cliloc: number; run: () => void }[];
    };
    const menu = insurance.selfMenu(being);
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [3006201, 3006200],
    );
    menu[0]?.run();
    s.pick(p, dagger);
    assert.equal(dagger.data?.props?.['insured'], true);
    assert.equal(bank.gold, 400);
    // Garlic piles up: it cannot be insured.
    s.pick(p, garlic);
    assert.equal(s.clilocs(p).at(-2), 1060869);
    s.combat.kill(p);
    const pack = s.world.items.equippedOn(p.serial, 21);
    assert.equal(dagger.place.kind === 'container' && dagger.place.parent, pack?.serial);
    assert.equal(dagger.data?.props?.['insured'], undefined, 'spent');
    assert.equal(
      garlic.place.kind === 'container' && garlic.place.parent === pack?.serial,
      false,
      'the rest is in the corpse',
    );
  });

  test('killed by a player, what is insured is bought again for half, and the killer is given the other half', async () => {
    const { s, p, dagger } = await world('aos');
    const being = s.scripts.being(p);
    const bank = s.scripts.thing(
      s.world.items.create(0x0e7c, { kind: 'equipped', parent: p.serial, layer: 0x1d }),
    );
    bank.add('gold', 2000);
    const insurance = s.world.services.get('insurance') as unknown as {
      selfMenu(who: Being): { cliloc: number; run: () => void }[];
    };
    insurance.selfMenu(being)[0]?.run();
    s.pick(p, dagger);
    insurance.selfMenu(being)[1]?.run(); // Auto Renew Inventory Insurance
    assert.equal(bank.gold, 1400);
    const killer = s.person(2, 'Killer', 31, 30);
    s.combat.kill(p, killer);
    assert.equal(dagger.data?.props?.['insured'], true, 'bought again');
    assert.equal(bank.gold, 1100, 'for half, the killer being a player');
    assert.equal(s.scripts.being(killer).bankBox.gold, 300, 'the other half is the killer’s');
    s.clock.advance(100);
    assert.ok(
      s.clilocs(killer).includes(1060397),
      '~1_AMOUNT~ gold has been deposited into your bank box.',
    );
  });
});
