import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { restingZ } from '../src/world/movement.ts';
import { SkillLock, checkSkill } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  TACTICS = 27,
  ANATOMY = 1;

async function game() {
  const s = scene();
  await s.scripts.load(null);
  const packOf = (who: Mobile): ItemRecord => s.world.items.equippedOn(who.serial, 21)!;
  const boxOf = (who: Mobile): ItemRecord | undefined =>
    s.world.items.childrenOf(who.serial).find((item) => item.trade !== undefined);
  return { s, packOf, boxOf };
}

describe('skill gain', () => {
  test('nothing is learnt from what is no challenge, nor from what is too hard to try', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 50 });
    for (let i = 0; i < 50; i++) {
      assert.equal(checkSkill(s.world, p, TACTICS, 1), true);
      assert.equal(checkSkill(s.world, p, TACTICS, 1.5), true);
      assert.equal(checkSkill(s.world, p, TACTICS, -0.1), false);
    }
    assert.equal(p.skills[TACTICS], 500);
    // A beginner's certain gain is for something that could go either way.
    const novice = s.person(2, 'N', 31, 30);
    checkSkill(s.world, novice, TACTICS, 1);
    assert.equal(novice.skills[TACTICS], 0);
    checkSkill(s.world, novice, TACTICS, 0);
    assert.ok(novice.skills[TACTICS]! > 0, 'from nothing, the first tries teach');
  });

  test('a beginner gains one to four tenths; past 10.0 a tenth', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30);
    const seen = new Set<number>();
    for (let i = 0; i < 60; i++) {
      p.skills[TACTICS] = 50;
      checkSkill(s.world, p, TACTICS, 0.5);
      seen.add(p.skills[TACTICS]! - 50);
    }
    assert.deepEqual([...seen].sort(), [1, 2, 3, 4]);
    p.skills[TACTICS] = 101;
    withLuck(0, () => checkSkill(s.world, p, TACTICS, 0.5));
    assert.equal(p.skills[TACTICS], 102);
  });

  test('a gain is less likely the nearer all the skills together are to their cap', async () => {
    const { s } = await game();
    // Fifty in one skill and nothing else: ((6500/7000 + 0.5) / 2 + 0.25) / 2 on a success at even odds.
    const fresh = s.person(1, 'Fresh', 30, 30, { [TACTICS]: 50 });
    withLuck(0.45, () => checkSkill(s.world, fresh, TACTICS, 0.5));
    assert.equal(fresh.skills[TACTICS], 501);
    // The same skill with 690 points in all: ((100/7000 + 0.5) / 2 + 0.25) / 2, a little over a quarter.
    const old = s.person(2, 'Old', 31, 30, {
      [TACTICS]: 50,
      2: 100,
      3: 100,
      4: 100,
      5: 100,
      6: 100,
      7: 100,
      8: 40,
    });
    withLuck(0.3, () => checkSkill(s.world, old, TACTICS, 0.5));
    assert.equal(old.skills[TACTICS], 500);
    withLuck(0.2, () => checkSkill(s.world, old, TACTICS, 0.5));
    assert.equal(old.skills[TACTICS], 501);
  });

  test('at the cap on them all, a skill set to fall pays for the gain, and only for a gain', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30, {
      [TACTICS]: 50,
      [ANATOMY]: 50,
      2: 100,
      3: 100,
      4: 100,
      5: 100,
      6: 100,
      7: 100,
    });
    // Nothing set to fall: no room, no gain.
    withLuck(0, () => checkSkill(s.world, p, TACTICS, 0.5));
    assert.equal(p.skills[TACTICS], 500);
    p.skillLocks[ANATOMY] = SkillLock.down;
    // A try that teaches nothing costs nothing.
    withLuck(0.99, () => checkSkill(s.world, p, TACTICS, 0.5));
    assert.deepEqual([p.skills[TACTICS], p.skills[ANATOMY]], [500, 500]);
    withLuck(0, () => checkSkill(s.world, p, TACTICS, 0.5));
    assert.deepEqual([p.skills[TACTICS], p.skills[ANATOMY]], [501, 499]);
  });
});

describe('lifting and dropping', () => {
  test('the rest of a pile taken in part is all the pile was', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30);
    const pile = s.give(p, GOLD, 10);
    s.world.items.setData(pile, { kind: 'lucky coin', name: 'lucky coins', props: { luck: 3 } });
    assert.equal(lift(s.world, p, pile.serial, 4), undefined);
    const rest = s.world.items
      .childrenOf(s.world.items.equippedOn(p.serial, 21)!.serial)
      .find((item) => item.itemId === GOLD && item !== pile);
    assert.ok(rest);
    assert.deepEqual([pile.amount, rest.amount], [4, 6]);
    assert.deepEqual(rest.data, { kind: 'lucky coin', name: 'lucky coins', props: { luck: 3 } });
    assert.notEqual(rest.data?.props, pile.data?.props, 'its own copy');
  });

  test('two piles that look alike but are of different kinds, or differently named, stay two', async () => {
    const { s, packOf } = await game();
    const p = s.person(1, 'P', 30, 30);
    const lesser = s.give(p, GOLD, 5);
    const greater = s.give(p, GOLD, 5);
    s.world.items.setData(lesser, { kind: 'lesser coin' });
    s.world.items.setData(greater, { kind: 'greater coin' });
    lift(s.world, p, lesser.serial, 5);
    drop(s.world, p, lesser.serial, 0, 0, 0, greater.serial);
    assert.deepEqual([lesser.amount, greater.amount], [5, 5]);
    assert.equal(lesser.place.kind === 'container' && lesser.place.parent, packOf(p).serial);
    assert.equal(s.world.items.get(lesser.serial), lesser, 'it lies beside the other');
    // Of one kind they are one pile.
    s.world.items.setData(lesser, { kind: 'greater coin' });
    lift(s.world, p, lesser.serial, 5);
    drop(s.world, p, lesser.serial, 0, 0, 0, greater.serial);
    assert.equal(greater.amount, 10);
    assert.equal(s.world.items.get(lesser.serial), undefined);
  });

  test("a secure trade's box is not lifted, and what may not be traded does not go into it", async () => {
    const { s, packOf, boxOf } = await game();
    const alys = s.person(1, 'Alys', 30, 30);
    const benet = s.person(2, 'Benet', 31, 30);
    const dagger = s.give(alys, DAGGER);
    const heirloom = s.give(alys, GOLD, 3);
    s.world.items.setData(heirloom, { kind: 'heirloom' });
    const rules = s.world.forbidden;
    s.world.forbidden = (what, by, about) =>
      what === 'trade' && (about as { item: ItemRecord }).item.data?.kind === 'heirloom'
        ? 'That is not to be traded.'
        : rules?.(what, by, about);
    lift(s.world, alys, dagger.serial, 1);
    drop(s.world, alys, dagger.serial, 0, 0, 0, benet.serial);
    const box = boxOf(alys);
    assert.ok(box, 'a trade is open');
    assert.notEqual(lift(s.world, alys, box.serial, 1), undefined, 'the box stays');
    assert.equal(alys.holding, undefined);
    // Dragged into her own box, as the client does with all but the first thing.
    lift(s.world, alys, heirloom.serial, 3);
    drop(s.world, alys, heirloom.serial, 30, 30, 0, box.serial);
    assert.equal(heirloom.place.kind === 'container' && heirloom.place.parent, packOf(alys).serial);
    assert.equal(s.told(alys).at(-1), 'That is not to be traded.');
    // Nor onto a pile already in it.
    const coins = s.give(alys, GOLD, 2);
    lift(s.world, alys, coins.serial, 2);
    drop(s.world, alys, coins.serial, 30, 30, 0, box.serial);
    assert.equal(coins.place.kind === 'container' && coins.place.parent, box.serial);
    s.world.items.setData(heirloom, {});
    s.world.forbidden = (what, by, about) =>
      what === 'trade' ? 'Nothing more is to be traded.' : rules?.(what, by, about);
    lift(s.world, alys, heirloom.serial, 3);
    drop(s.world, alys, heirloom.serial, 0, 0, 0, coins.serial);
    assert.deepEqual([coins.amount, heirloom.amount], [2, 3]);
    // A pile joined in the box takes both ticks away.
    s.world.forbidden = rules;
    s.world.trades.accept(benet, boxOf(benet)!.serial, true);
    lift(s.world, alys, heirloom.serial, 3);
    drop(s.world, alys, heirloom.serial, 0, 0, 0, coins.serial);
    assert.equal(coins.amount, 5);
    s.world.trades.accept(alys, box.serial, true);
    assert.ok(boxOf(alys), 'Benet must tick again');
  });

  test('what was taken off and could not be put down is worn again, and its kind is told so', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30);
    const dagger = s.world.items.create(DAGGER, { kind: 'equipped', parent: p.serial, layer: 1 });
    const told: string[] = [];
    s.world.itemEquipped = (_who, item) => void told.push(`on ${item.serial}`);
    s.world.itemUnequipped = (_who, item) => void told.push(`off ${item.serial}`);
    lift(s.world, p, dagger.serial, 1);
    // Too far to put down: back in hand.
    drop(s.world, p, dagger.serial, 60, 60, 0, 0xffffffff);
    assert.equal(dagger.place.kind, 'equipped');
    assert.deepEqual(told, [`off ${dagger.serial}`, `on ${dagger.serial}`]);
  });

  test('what was held and is gone is neither dropped nor put back', async () => {
    const { s } = await game();
    const p = s.person(1, 'P', 30, 30);
    const dagger = s.give(p, DAGGER);
    lift(s.world, p, dagger.serial, 1);
    s.world.items.delete(dagger);
    drop(s.world, p, dagger.serial, 30, 31, 0, 0xffffffff);
    assert.equal(p.holding, undefined);
    assert.equal(s.world.items.at(0, 30, 31).length, 0);
  });
});

describe('where a thing put down comes to rest', () => {
  const terrain = testTerrain();
  test('on the ground, on a step within reach, and nowhere on water', () => {
    assert.equal(restingZ(terrain, 10, 10, 17), 0, 'open ground');
    assert.equal(restingZ(terrain, 20, 10, 17), undefined, 'water');
    assert.equal(restingZ(terrain, 10, 12, 17), 2, 'the top of the stair step');
    assert.equal(restingZ(terrain, 10, 12, 1), 0, 'the ground under a step out of reach');
    assert.equal(restingZ(terrain, -1, 10, 17), undefined, 'off the map');
  });
});
