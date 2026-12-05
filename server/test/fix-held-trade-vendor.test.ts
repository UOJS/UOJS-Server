import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { drop, equip, lift, putBack } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MAX_CONTAINER_ITEMS, contentsOf } from '../src/world/weight.ts';
import { scene } from './support/scene.ts';

/**
 * What is lifted stays in one place when a script moves it meanwhile; a death ends a secure trade
 * before the corpse is filled; a trade never leaves a pack over its limits; and a vendor's goods
 * are paid for only as far as they are had.
 */

const GOLD = 0x0eed;
const DAGGER = 0x0f52;
const BAG = 0x0e76;
const CAP = 0x1715;
const NAIL = 0x102e;
const PACK = 21;
const MOUNT = 25;

const packOf = (s: ReturnType<typeof scene>, who: Mobile): ItemRecord =>
  s.world.items.equippedOn(who.serial, PACK)!;
const inside = (item: ItemRecord, container: ItemRecord | undefined): boolean =>
  item.place.kind === 'container' && item.place.parent === container?.serial;

describe('a lifted thing a script has moved', () => {
  test('dropping it after leaves it where the script put it, and the cursor lets go', async () => {
    const s = scene();
    await s.scripts.load(null);
    const m = s.person(1, 'Holder', 30, 30);
    const bag = s.give(m, BAG);
    const dagger = s.give(m, DAGGER);
    assert.equal(lift(s.world, m, dagger.serial, 1), undefined);
    // A script puts it in the bag while it is on the cursor.
    s.world.items.move(dagger, { kind: 'container', parent: bag.serial, x: 50, y: 50 });
    const accepted = s.packets(m, 0x29).length;
    drop(s.world, m, dagger.serial, 31, 30, 0, 0xffffffff);
    assert.ok(inside(dagger, bag), 'still in the bag, not on the ground as well');
    assert.equal(m.holding, undefined, 'nothing is held');
    assert.equal(s.packets(m, 0x29).length, accepted + 1, 'the client is told to let go');
    assert.ok(
      s.packets(m, 0x25).some((p) => p.readUInt32BE(1) === dagger.serial),
      'and shown it in the bag',
    );
    // Free to lift again.
    assert.equal(lift(s.world, m, dagger.serial, 1), undefined);
  });

  test('putting it back, or wearing it, after it was moved moves nothing; one used up is gone from the client', async () => {
    const s = scene();
    await s.scripts.load(null);
    const m = s.person(1, 'Holder', 30, 30);
    const bag = s.give(m, BAG);
    const cap = s.give(m, CAP);
    lift(s.world, m, cap.serial, 1);
    s.world.items.move(cap, { kind: 'container', parent: bag.serial, x: 50, y: 50 });
    putBack(s.world, m);
    assert.ok(inside(cap, bag), 'put back: still in the bag');
    assert.equal(m.holding, undefined);

    lift(s.world, m, cap.serial, 1);
    s.world.items.move(cap, { kind: 'world', map: 0, x: 32, y: 30, z: 0 });
    equip(s.world, m, cap.serial, 6, m.serial);
    assert.equal(cap.place.kind, 'world', 'worn: still on the ground');
    assert.equal(s.world.items.equippedOn(m.serial, 6), undefined, 'and not on the head');

    const dagger = s.give(m, DAGGER);
    lift(s.world, m, dagger.serial, 1);
    s.world.items.delete(dagger);
    drop(s.world, m, dagger.serial, 0, 0, 0, packOf(s, m).serial);
    assert.equal(s.world.items.get(dagger.serial), undefined);
    assert.ok(
      s.packets(m, 0x1d).some((p) => p.readUInt32BE(1) === dagger.serial),
      'the client forgets it',
    );
    assert.equal(m.holding, undefined);
  });

  test('an ethereal statuette lifted while it is being summoned is not on the rider: no mount, and it is not in two places', async () => {
    const s = scene();
    await s.scripts.load(null);
    const m = s.person(1, 'Rider', 30, 30);
    const statuette = s.scripts.being(m).give('ethereal horse', 1);
    assert.ok(statuette);
    const item = s.world.items.get(statuette.serial)!;
    s.scripts.use(m, item);
    assert.equal(lift(s.world, m, item.serial, 1), undefined);
    s.clock.advance(2100);
    assert.equal(s.world.items.equippedOn(m.serial, MOUNT), undefined, 'not mounted');
    drop(s.world, m, item.serial, 31, 30, 0, 0xffffffff);
    assert.equal(item.place.kind, 'world', 'it lies where it was put down');
    assert.equal(s.world.items.equippedOn(m.serial, MOUNT), undefined, 'still not mounted');
    // Taken up and used from the pack, it summons as ever.
    lift(s.world, m, item.serial, 1);
    drop(s.world, m, item.serial, 0, 0, 0, m.serial);
    s.scripts.use(m, item);
    s.clock.advance(2100);
    const mount = s.world.items.equippedOn(m.serial, MOUNT);
    assert.ok(mount, 'mounted');
    assert.ok(inside(item, mount), 'the statuette is inside the mount');
  });
});

async function market() {
  const s = scene();
  await s.scripts.load(null);
  const alys = s.person(1, 'Alys', 30, 30);
  const benet = s.person(2, 'Benet', 31, 30);
  const offer = (from: Mobile, to: Mobile, item: ItemRecord): void => {
    lift(s.world, from, item.serial, item.amount);
    drop(s.world, from, item.serial, 0, 0, 0, to.serial);
  };
  const boxOf = (who: Mobile): ItemRecord | undefined =>
    s.world.items.childrenOf(who.serial).find((item) => item.trade !== undefined);
  const putIn = (who: Mobile, item: ItemRecord): void => {
    lift(s.world, who, item.serial, item.amount);
    drop(s.world, who, item.serial, 50, 50, 0, boxOf(who)!.serial);
  };
  const tick = (who: Mobile): void => s.world.trades.accept(who, boxOf(who)!.serial, true);
  /** Fills a pack to the most things it holds. */
  const fill = (who: Mobile): void => {
    const pack = packOf(s, who);
    while (contentsOf(s.world, pack).items < MAX_CONTAINER_ITEMS)
      s.world.items.create(NAIL, { kind: 'container', parent: pack.serial, x: 9, y: 9 });
  };
  return { s, alys, benet, offer, boxOf, putIn, tick, fill };
}

describe('a secure trade and death', () => {
  test('what the dying offered goes to their corpse; the other has theirs back; a tick after the death does not complete it', async () => {
    const { s, alys, benet, offer, boxOf, putIn, tick } = await market();
    const dagger = s.give(alys, DAGGER);
    const gold = s.give(benet, GOLD, 100);
    offer(alys, benet, dagger);
    putIn(benet, gold);
    tick(alys);
    s.combat.kill(alys);
    const corpse = [...s.world.corpses.values()].find((one) => one.owner === alys.serial);
    assert.ok(corpse, 'Alys has a corpse');
    assert.ok(inside(dagger, s.world.items.get(corpse.serial)), 'the dagger she offered is in it');
    // Benet ticks before the trade is looked at again: it is over, not done.
    tick(benet);
    assert.equal(boxOf(benet), undefined, 'the trade is closed');
    assert.ok(inside(gold, packOf(s, benet)), 'Benet has his gold back');
    assert.ok(inside(dagger, s.world.items.get(corpse.serial)), 'and the dagger is still hers');
  });
});

describe('a secure trade and full packs', () => {
  test('both tick while a pack could not hold what it would get: the trade fails and each has their own back', async () => {
    const { s, alys, benet, offer, boxOf, tick, fill } = await market();
    const dagger = s.give(alys, DAGGER);
    offer(alys, benet, dagger);
    assert.ok(boxOf(alys), 'offered while Benet had room');
    fill(benet);
    tick(alys);
    tick(benet);
    assert.equal(boxOf(alys), undefined, 'the trade has ended');
    assert.ok(inside(dagger, packOf(s, alys)), 'Alys has her dagger back');
    assert.equal(s.clilocs(alys).at(-1), 1004039, 'The recipient would not be able to carry this');
    assert.ok(contentsOf(s.world, packOf(s, benet)).items <= MAX_CONTAINER_ITEMS);
  });

  test('cancelled when the pack has filled meanwhile: what does not fit is at their feet', async () => {
    const { s, alys, benet, offer, boxOf, fill } = await market();
    const dagger = s.give(alys, DAGGER);
    offer(alys, benet, dagger);
    fill(alys);
    s.world.trades.cancelBy(alys, boxOf(alys)!.serial);
    assert.equal(boxOf(alys), undefined);
    assert.deepEqual(
      dagger.place,
      { kind: 'world', map: 0, x: alys.x, y: alys.y, z: alys.z },
      'at her feet',
    );
    assert.equal(contentsOf(s.world, packOf(s, alys)).items, MAX_CONTAINER_ITEMS);
    assert.equal(
      s.told(alys).at(-1),
      'Your backpack cannot hold it all. The rest is at your feet.',
    );
  });
});

interface Trade {
  heard(who: Being, text: string, keywords: readonly number[]): void;
  buy(who: Being, vendor: number, lines: readonly { serial: number; amount: number }[]): void;
}

async function vet(era?: 'tol') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const buyer = s.person(1, 'Buyer', 31, 30);
  const vendor = s.scripts.engine.makeCreature('veterinarian', { map: 0, x: 30, y: 30, z: 0 }, 0)!;
  assert.ok(vendor);
  const trade = s.world.services.get('trade') as unknown as Trade;
  const being = s.scripts.being(buyer);
  trade.heard(being, 'vendor buy', []);
  const shelf = s.world.items.childrenOf(
    s.world.items.equippedOn(vendor.serial, 0x1a)?.serial ?? 0,
  );
  const dogs = shelf.find((one) => one.itemId === 0x2588);
  assert.ok(dogs, 'the vet sells dogs');
  const purse = (): number => being.pack?.gold ?? 0;
  const buy = (amount: number): void =>
    trade.buy(being, vendor.serial, [{ serial: dogs.serial, amount }]);
  const pets = (): number => s.pets().petsOf(being).length;
  return { s, buyer, being, dogs, purse, buy, pets };
}

describe("an NPC vendor's goods", () => {
  test('a creature that cannot be made costs nothing; of two, only the one made is paid for', async () => {
    const { s, buyer, dogs, purse, buy, pets } = await vet();
    s.give(buyer, GOLD, 1000);
    const stock = dogs.amount;
    const engine = s.scripts.engine;
    const make = engine.makeCreature.bind(engine);
    engine.makeCreature = () => undefined;
    buy(1);
    assert.equal(purse(), 1000, 'no gold taken');
    assert.equal(dogs.amount, stock, 'none off the shelf');
    assert.equal(pets(), 0);
    // The second of two cannot be made.
    let made = 0;
    engine.makeCreature = (...args) => (made++ === 0 ? make(...args) : undefined);
    const before = purse();
    buy(2);
    assert.equal(pets(), 1, 'one dog');
    assert.equal(dogs.amount, stock - 1, 'one off the shelf');
    const price = before - purse();
    assert.ok(price > 0, 'one was paid for');
    // Two made: twice the one.
    engine.makeCreature = make;
    const again = purse();
    buy(2);
    assert.equal(again - purse(), 2 * price, 'two paid for when two are made');
  });

  test('from the bank only if the bank pays: a withdrawal refused gives back what the purse paid', async () => {
    const { s, buyer, dogs, purse, buy, pets } = await vet('tol');
    s.give(buyer, GOLD, 50);
    const accounts = s.world.services.get('account-gold') as unknown as {
      balance(who: Being): number;
      withdraw(who: Being, amount: number, why: string): boolean;
    };
    accounts.balance = () => 100_000;
    let asked = 0;
    accounts.withdraw = () => (asked++, false);
    const stock = dogs.amount;
    buy(1);
    assert.equal(asked, 1, 'the bank was asked for the rest');
    assert.equal(purse(), 50, 'the purse is as it was');
    assert.equal(pets(), 0, 'no dog');
    assert.equal(dogs.amount, stock);
  });
});
