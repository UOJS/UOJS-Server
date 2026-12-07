import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { carriedWeight, maxWeight, pileWeight, unitWeight } from '../src/world/weight.ts';
import { scene } from './support/scene.ts';

/**
 * What things weigh where the game says otherwise than the client's tiledata
 * (game/items/item-weights.ts): reagents, ingots, arrows and the rest of what
 * piles up at a tenth of a stone, in every era; empty bottles and granite by
 * their era; and the kinds described by hand that share those looks.
 */

const [BLACK_PEARL, INGOT, INGOT_TURNED, ARROW, BOLT, BANDAGE, CLOTH, DIAMOND] = [
  0x0f7a, 0x1bf2, 0x1bef, 0x0f3f, 0x1bfb, 0x0e21, 0x1766, 0x0f26,
];
const [EMPTY_BOTTLE, GRANITE, BOLA_BALL, SILVER, BACKPACK] = [
  0x0f0e, 0x1779, 0x0e73, 0x0ef0, 0x0e75,
];

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pile = (graphic: number, amount: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x: 10, y: 10, z: 0 }, amount);
  return { s, pile, weighs: (item: ItemRecord) => pileWeight(s.world, item) };
}

describe('what piles weigh', () => {
  for (const era of ['lbr', 'aos', 'ej'] as const) {
    test(`reagents, ingots, arrows, bolts, bandages, cloth and gems at a tenth of a stone (${era})`, async () => {
      const { s, pile, weighs } = await world(era);
      for (const graphic of [
        BLACK_PEARL,
        INGOT,
        INGOT_TURNED,
        ARROW,
        BOLT,
        BANDAGE,
        CLOTH,
        DIAMOND,
      ]) {
        assert.equal(unitWeight(s.world, graphic), 0.1, `0x${graphic.toString(16)}`);
        assert.equal(weighs(pile(graphic, 100)), 10, `a hundred of 0x${graphic.toString(16)}`);
        // One alone, or a few, is rounded up to a stone.
        assert.equal(weighs(pile(graphic, 1)), 1);
        assert.equal(weighs(pile(graphic, 15)), 2);
      }
      assert.equal(weighs(pile(BOLA_BALL, 2)), 8);
      assert.equal(weighs(pile(SILVER, 50)), 1);
    });
  }

  test('an empty bottle is a tenth of a stone until High Seas, and a stone from it', async () => {
    const sa = await world('sa');
    assert.equal(sa.weighs(sa.pile(EMPTY_BOTTLE, 50)), 5);
    const hs = await world('hs');
    assert.equal(hs.weighs(hs.pile(EMPTY_BOTTLE, 50)), 50);
  });

  test("granite is ten stones a block until Mondain's Legacy, and one from it", async () => {
    const se = await world('se');
    assert.equal(se.weighs(se.pile(GRANITE, 1)), 10);
    const ml = await world('ml');
    assert.equal(ml.weighs(ml.pile(GRANITE, 1)), 1);
  });

  test('what has a weight of its own keeps it, and the kinds sharing a look say theirs', async () => {
    const { s, pile, weighs } = await world('ej');
    const pearls = pile(BLACK_PEARL, 10);
    s.scripts.thing(pearls).set('weight', 2);
    assert.equal(weighs(pearls), 20);
    const owner = s.person(1, 'Weigher', 30, 30);
    const being = s.scripts.being(owner);
    const made = (name: string): ItemRecord => {
      const thing = being.give(name);
      assert.ok(thing, name);
      return s.world.items.get(thing.serial)!;
    };
    // A jar of honey is a stone; savage kin paint, of the same look, two.
    assert.equal(unitWeight(s.world, 0x09ec), 1);
    assert.equal(weighs(made('savage kin paint')), 2);
    // A sack of sugar is a stone; a sack of flour, of the same look, what the client has it at (five).
    assert.equal(weighs(made('sack of sugar')), 1);
    assert.equal(s.world.graphicWeight?.(0x1039), undefined);
  });

  test('orange petals are a tenth of a stone before High Seas and a stone from it', async () => {
    for (const [era, stones] of [
      ['sa', 0.1],
      ['hs', 1],
    ] as const) {
      const { s } = await world(era);
      const being = s.scripts.being(s.person(1, 'Picker', 30, 30));
      const petals = being.give('orange petals', 10);
      assert.ok(petals);
      assert.equal(s.world.items.get(petals.serial)!.data?.props?.['weight'], stones, era);
    }
  });
});

test("a mage's reagents and an archer's arrows leave a new character well under their limit (lbr)", async () => {
  const { s, pile } = await world('lbr');
  const mage = s.person(1, 'Mage', 30, 30);
  const pack =
    s.world.items
      .childrenOf(mage.serial)
      .find((item) => item.place.kind === 'equipped' && item.place.layer === 21) ??
    s.world.items.create(BACKPACK, { kind: 'equipped', parent: mage.serial, layer: 21 });
  const into = (item: ItemRecord) =>
    s.world.items.move(item, { kind: 'container', parent: pack.serial, x: 40, y: 40 });
  // The starting kit of the report: eight reagents of thirty each, two hundred arrows.
  for (const reagent of [0x0f7a, 0x0f7b, 0x0f84, 0x0f85, 0x0f86, 0x0f88, 0x0f8c, 0x0f8d])
    into(pile(reagent, 30));
  into(pile(ARROW, 200));
  const carried = carriedWeight(s.world, mage);
  assert.ok(carried < maxWeight({ str: 60 }, 'lbr'), `${carried} stones`);
});
