import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52;

async function market() {
  const s = scene();
  await s.scripts.load(null);
  const alys = s.person(1, 'Alys', 30, 30);
  const benet = s.person(2, 'Benet', 31, 30);
  const packOf = (who: Mobile): readonly ItemRecord[] =>
    s.world.items.childrenOf(s.world.items.equippedOn(who.serial, 21)?.serial ?? 0);
  const offer = (from: Mobile, to: Mobile, item: ItemRecord, amount = item.amount): void => {
    lift(s.world, from, item.serial, amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  const boxOf = (who: Mobile): ItemRecord | undefined =>
    s.world.items.childrenOf(who.serial).find((item) => item.trade !== undefined);
  const tick = (who: Mobile, on = true): void => s.world.trades.accept(who, boxOf(who)!.serial, on);
  return { s, alys, benet, packOf, offer, boxOf, tick };
}

describe('secure trading', () => {
  test('something dropped on another player opens a window between them; both tick and each gets what the other put in', async () => {
    const { s, alys, benet, packOf, offer, boxOf, tick } = await market();
    const dagger = s.give(alys, DAGGER);
    const gold = s.give(benet, GOLD, 100);
    offer(alys, benet, dagger);
    assert.equal(
      s.packets(alys, 0x6f).filter((p) => p[3] === 0).length,
      1,
      'the window is opened to Alys',
    );
    assert.equal(s.packets(benet, 0x6f).filter((p) => p[3] === 0).length, 1, 'and to Benet');
    const placed = s.world.items.get(dagger.serial)?.place;
    assert.equal(
      placed?.kind === 'container' ? placed.parent : undefined,
      boxOf(alys)?.serial,
      'the dagger is in her box',
    );
    assert.ok(
      s.packets(benet, 0x25).some((p) => p.readUInt32BE(1) === dagger.serial),
      'Benet sees the dagger in her box',
    );
    // Benet puts gold in his own box.
    lift(s.world, benet, gold.serial, 100);
    drop(s.world, benet, gold.serial, 50, 50, 0, boxOf(benet)!.serial);
    tick(alys);
    // A change takes both ticks away.
    const more = s.give(benet, GOLD, 5);
    lift(s.world, benet, more.serial, 5);
    drop(s.world, benet, more.serial, 60, 60, 0, boxOf(benet)!.serial);
    tick(benet);
    assert.ok(
      packOf(alys).every((i) => i.itemId !== GOLD),
      'not done: Alys lost her tick',
    );
    tick(alys);
    assert.ok(
      packOf(benet).some((i) => i.serial === dagger.serial),
      'Benet has the dagger',
    );
    assert.equal(
      packOf(alys)
        .filter((i) => i.itemId === GOLD)
        .reduce((sum, i) => sum + i.amount, 0),
      105,
      'Alys has the gold',
    );
    assert.equal(boxOf(alys), undefined, 'the boxes are gone');
    assert.ok(
      s.packets(alys, 0x6f).some((p) => p[3] === 1),
      'the window is closed',
    );
  });

  test("stepping apart cancels it, and each takes back their own; the other's box cannot be reached into", async () => {
    const { s, alys, benet, packOf, offer, boxOf } = await market();
    const dagger = s.give(alys, DAGGER);
    offer(alys, benet, dagger);
    assert.notEqual(
      lift(s.world, benet, dagger.serial, 1),
      undefined,
      "Benet cannot take from Alys's box",
    );
    s.world.relocate(benet, { x: 35, y: 30, z: 0 });
    s.clock.advance(100);
    assert.equal(boxOf(alys), undefined);
    assert.ok(
      packOf(alys).some((i) => i.serial === dagger.serial),
      'Alys has her dagger back',
    );
  });

  test('one trade at a time', async () => {
    const { s, alys, benet, offer } = await market();
    const cerys = s.person(3, 'Cerys', 30, 31);
    offer(alys, benet, s.give(alys, DAGGER));
    offer(cerys, benet, s.give(cerys, DAGGER));
    assert.equal(s.clilocs(cerys).at(-1), 1062779, 'That person is already involved in a trade');
  });
});
