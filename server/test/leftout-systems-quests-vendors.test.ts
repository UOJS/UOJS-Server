import assert from 'node:assert/strict';
import { afterEach, describe, test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { MultiData } from '../src/world/multis.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

/**
 * Player vendors' fees by the publishes of the 4 December left-out audit:
 * Mondain's Legacy's Vending Penalty (Publish 56), and from High Seas
 * (Publish 80) fees taken as time passes, with an hour's grace, and no
 * penalty.
 */

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  BAG = 0x0e76;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const realNow = Date.now;
let offset = 0;
/** The wall clock, run on by the test. */
const runOn = (ms: number): void => {
  offset += ms;
  const base = realNow;
  Date.now = () => base() + offset;
};
afterEach(() => {
  Date.now = realNow;
  offset = 0;
});

async function town(era: EraKey) {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD
      ? { layer: 0, container: false, stackable: true }
      : graphic === BAG
        ? { layer: 0, container: true, stackable: false }
        : traits(graphic);
  const type = (who: Mobile, text: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, true, text);
  };
  const hand = (from: Mobile, thing: ItemRecord, to: Mobile): void => {
    assert.equal(lift(s.world, from, thing.serial, thing.amount), undefined);
    drop(s.world, from, thing.serial, 0, 0, 0, to.serial);
  };
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
    string,
    unknown
  >;
  s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
  s.world.relocate(owner, { x: 40, y: 40, z: 0 });
  s.scripts.use(
    owner,
    s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
  );
  const vendor = s.scripts.engine.creatures().find((one) => one.kind === 'playervendor');
  assert.ok(vendor, 'the vendor is placed');
  const service = () =>
    s.world.services.get('player-vendors') as unknown as {
      list(): { id: number; held?: number; unpaidSince?: number }[];
    };
  const id = service().list()[0]!.id;
  /** Sets the gold the vendor holds, as gold handed to it would. */
  const setHeld = (held: number): void => {
    const all = s.world.scriptData.get('player-vendors')?.get('vendors') as Record<
      string,
      Record<string, unknown>
    >;
    s.world.setScriptData('player-vendors', 'vendors', { ...all, [id]: { ...all[id], held } });
  };
  const held = (): number | undefined => service().list()[0]?.held;
  const here = (): boolean =>
    s.scripts.engine.creatures().some((one) => one.serial === vendor.serial);
  /** A wages round, a minute on. */
  const tick = (): void => s.clock.advance(61_000);
  return { s, owner, vendor, type, hand, service, setHeld, held, here, tick };
}

describe("High Seas' vendor fees, taken as time passes (Publish 80)", () => {
  test('an hour of wages comes due an hour at a time; out of gold, the vendor has an hour to be paid, and stays if it is', async () => {
    const { s, setHeld, held, here, tick, service } = await town('hs');
    setHeld(100);
    // Half an hour on: nothing yet.
    runOn(30 * MINUTE);
    tick();
    assert.equal(held(), 100);
    // Four hours on: an empty vendor's 60 a day, four hours' worth.
    runOn(210 * MINUTE);
    tick();
    assert.equal(held(), 90);
    assert.ok(s.events.some((e) => e.type === 'player-vendor.paid' && e.data['wages'] === 10));
    // Out of gold: still there 59 minutes after.
    setHeld(0);
    runOn(59 * MINUTE);
    tick();
    assert.ok(here(), 'its hour of grace');
    // Gold given in its hour: paid, and it stays.
    setHeld(10);
    runOn(2 * MINUTE);
    tick();
    assert.ok(here(), 'paid in time');
    assert.equal(held(), 10 - Math.floor((60 * 61) / (24 * 60)));
    assert.equal(service().list()[0]?.unpaidSince, undefined);
    // Out again, and an hour past: it packs up.
    setHeld(0);
    runOn(75 * MINUTE);
    tick();
    assert.equal(here(), false, 'gone unpaid');
    assert.ok(s.events.some((e) => e.type === 'player-vendor.left' && e.data['why'] === 'unpaid'));
  });

  test("before High Seas a day's wages are taken a day at a time", async () => {
    const { s, setHeld, held, tick } = await town('sa');
    setHeld(100);
    runOn(3 * HOUR);
    tick();
    assert.equal(held(), 100, 'nothing for three hours');
    runOn(22 * HOUR);
    tick();
    assert.equal(held(), 40, "a day's 60");
    assert.ok(s.events.some((e) => e.type === 'player-vendor.paid' && e.data['wages'] === 60));
  });
});

describe("Mondain's Legacy's Vending Penalty (Publish 56, until Publish 80)", () => {
  const takeBack = async (era: EraKey) => {
    const w = await town(era);
    const { s, owner, vendor, type, hand, setHeld } = w;
    setHeld(100);
    const dagger = s.give(owner, DAGGER);
    hand(owner, dagger, s.world.mobiles.get(vendor.serial)!);
    type(owner, '1000');
    // Lifted off the vendor by its owner after its first half hour.
    runOn(31 * MINUTE);
    assert.equal(lift(s.world, owner, dagger.serial, 1), undefined);
    // Told to the scripts with what it was taken from, as the client's lift is.
    const origin = owner.holding?.origin;
    s.world.itemHandled?.(
      owner,
      owner.holding!.item,
      'lift',
      origin?.kind === 'container' ? s.world.items.get(origin.parent) : undefined,
    );
    drop(
      s.world,
      owner,
      dagger.serial,
      0,
      0,
      0,
      s.world.items.equippedOn(owner.serial, 21)!.serial,
    );
    return { ...w, dagger };
  };

  test("a thing for sale taken back after half an hour carries a day's charge, paid from the vendor it is put on again", async () => {
    const { s, owner, vendor, hand, held, dagger } = await takeBack('ml');
    const mark = s.world.items.get(dagger.serial)?.data?.props?.['vendingPenalty'] as
      { gold: number } | undefined;
    assert.equal(mark?.gold, 6, '3 gold for every 500 of its price');
    runOn(5 * MINUTE);
    hand(owner, s.world.items.get(dagger.serial)!, s.world.mobiles.get(vendor.serial)!);
    assert.ok(s.clilocs(owner).includes(1080109), 'paid off from the vendor');
    assert.equal(held(), 94);
    assert.equal(s.world.items.get(dagger.serial)?.data?.props?.['vendingPenalty'], undefined);
  });

  test('a vendor that cannot pay it hands the thing back', async () => {
    const { s, owner, vendor, hand, setHeld, dagger } = await takeBack('sa');
    setHeld(2);
    runOn(5 * MINUTE);
    hand(owner, s.world.items.get(dagger.serial)!, s.world.mobiles.get(vendor.serial)!);
    assert.ok(s.clilocs(owner).includes(1080110), 'lacks sufficient funds');
    const pack = s.world.items.equippedOn(owner.serial, 21)!;
    assert.ok(s.world.items.isWithin(s.world.items.get(dagger.serial)!, pack), 'back in the pack');
  });

  test('from High Seas there is no penalty', async () => {
    const { s, owner, vendor, hand, held, dagger } = await takeBack('hs');
    assert.equal(s.world.items.get(dagger.serial)?.data?.props?.['vendingPenalty'], undefined);
    runOn(5 * MINUTE);
    const before = held();
    hand(owner, s.world.items.get(dagger.serial)!, s.world.mobiles.get(vendor.serial)!);
    assert.equal(s.clilocs(owner).includes(1080109), false);
    assert.equal(held(), before);
  });
});
