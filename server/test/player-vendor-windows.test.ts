import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { SIGN, buildMultiFiles } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

/**
 * Every window of the player vendors (economy/player-vendors.ts), each
 * shown and each of its buttons answered, held to its golden: the buy
 * confirmation, the owner's window before and from Age of Shadows (and a
 * commission vendor's), the customisation window, the barkeeper's menus and
 * titles, the rental contract and its offer, the rented vendor's Contract
 * Options for renter and landlord, the refund offer, and Reclaim Vendor
 * Inventory.
 */

recordWindows('player-vendor-windows');

const GOLD = 0x0eed,
  DAGGER = 0x0f52;
const DAY = 24 * 3600 * 1000;

// The vendors' names and looks are rolled: one roll for every test, so the windows are the same each run.
let realRandom: () => number;
beforeEach(() => {
  realRandom = Math.random;
  Math.random = () => 0.5;
});
afterEach(() => {
  Math.random = realRandom;
});

async function town(era?: 'aos' | 'ej') {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  /** Presses a button of the window someone has open last, by the client's number for it. */
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  const type = (who: Mobile, text?: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, text !== undefined, text ?? '');
  };
  const hand = (from: Mobile, thing: ItemRecord, to: Mobile): void => {
    assert.equal(lift(s.world, from, thing.serial, thing.amount), undefined);
    drop(s.world, from, thing.serial, 0, 0, 0, to.serial);
  };
  const being = (who: Mobile): Being => s.scripts.being(who);
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
    string,
    unknown
  >;
  s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
  s.world.relocate(owner, { x: 40, y: 40, z: 0 });
  const vendors = (): Creature[] =>
    s.scripts.engine
      .creatures()
      .filter((one) => one.kind === 'playervendor' || one.kind === 'playerbarkeeper');
  const service = () =>
    s.world.services.get('player-vendors') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
    };
  const later = (ms: number): void => {
    const real = Date.now;
    const then = real() + ms;
    Date.now = () => then;
    try {
      s.clock.advance(61_000);
    } finally {
      Date.now = real;
    }
  };
  /** Places a contract where the owner stands: the vendor (or barkeeper) it makes. */
  const employ = (contract: string): Creature => {
    const before = new Set(vendors().map((one) => one.serial));
    s.scripts.use(owner, s.world.items.get(being(owner).give(contract)!.serial)!);
    const made = vendors().find((one) => !before.has(one.serial));
    assert.ok(made, `a ${contract} placed`);
    return made;
  };
  return { s, press, type, hand, being, owner, house, vendors, service, later, employ };
}

describe("a player vendor's windows", () => {
  test('before Age of Shadows: bought or not; the owner window, and customising the vendor', async () => {
    const { s, press, type, hand, owner, employ } = await town();
    const vendor = employ('contract of employment');
    const vendorMobile = s.world.mobiles.get(vendor.serial)!;
    const dagger = s.give(owner, DAGGER);
    hand(owner, dagger, vendorMobile);
    type(owner, '500 a fine blade');
    const plain = s.give(owner, DAGGER);
    hand(owner, plain, vendorMobile);
    type(owner, '20');
    const customer = s.person(2, 'Customer', 41, 40);
    s.give(customer, GOLD, 1000);
    const real = Date.now;
    const then = real() + 61_000;
    Date.now = () => then;
    try {
      s.say(customer, 'vendor buy');
      s.pick(customer, plain);
      press(customer, 0); // CANCEL
      assert.equal(s.clilocs(customer).at(-1), 503207, 'Cancelled purchase.');
      s.say(customer, 'vendor buy');
      s.pick(customer, dagger);
      press(customer, 1); // OKAY
      assert.equal(s.clilocs(customer).at(-1), 503201, 'You take the item.');
    } finally {
      Date.now = real;
    }
    // The owner's window: see goods, customize, cancel.
    s.scripts.usedBeing(owner, vendorMobile);
    press(owner, 1);
    assert.equal(s.clilocs(owner).at(-1), 1010642, 'Take a look at your goods.');
    s.scripts.usedBeing(owner, vendorMobile);
    press(owner, 2); // Customize
    press(owner, 0x100); // the first hair
    press(owner, 1); // Female
    press(owner, 0); // CLOSE
    s.scripts.usedBeing(owner, vendorMobile);
    press(owner, 0); // CANCEL
  });

  test("from Age of Shadows: the owner's window, renaming the shop", async () => {
    const { s, press, type, owner, employ } = await town('aos');
    const vendor = employ('contract of employment');
    s.scripts.usedBeing(owner, s.world.mobiles.get(vendor.serial)!);
    press(owner, 3); // Rename Shop
    assert.equal(s.clilocs(owner).at(-1), 1062433);
    type(owner, 'Fine Blades');
    press(owner, 0); // CANCEL
  });

  test("a commission vendor's owner window", async () => {
    const { s, press, owner, employ } = await town('ej');
    const vendor = employ('commission contract of employment');
    s.scripts.usedBeing(owner, s.world.mobiles.get(vendor.serial)!);
    press(owner, 0); // CANCEL
  });
});

describe("a player barkeeper's windows", () => {
  test('its messages, its tip, its title, and dismissing it', async () => {
    const { press, type, being, owner, vendors, service, employ } = await town();
    const keeper = employ('barkeep contract');
    const manage = (): void => service().menu(being(owner), keeper)[0]!.run();
    manage();
    press(owner, 2); // the first rumour
    type(owner, 'The orcs are coming!');
    type(owner, 'orcs');
    manage();
    press(owner, 4); // the tip message
    type(owner, 'The mayor is a fraud.');
    manage();
    press(owner, 6); // Title
    press(owner, 2); // Alchemist
    assert.match(keeper.name, / the alchemist$/);
    manage();
    press(owner, 6); // Title
    press(owner, 1); // Back
    press(owner, 1); // Dismiss your barkeep: Yes, on its page
    assert.equal(vendors().length, 0);
  });
});

describe("a vendor rental's windows", () => {
  test('the contract, its offer, Contract Options, the refund offer, and reclaiming what was left', async () => {
    const { s, press, type, being, owner, house, vendors, service, later } = await town('aos');
    const landlord = owner;
    const renter = s.person(2, 'Renter', 41, 41);
    being(renter).bankBox.add(GOLD, 5000);
    being(landlord).bankBox.add(GOLD, 500);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    // Carried, its options: its length, price and renewal.
    s.scripts.use(landlord, contract);
    s.pick(landlord, { x: 41, y: 40 });
    s.scripts.use(landlord, contract);
    press(landlord, 0x11); // Contract Length: 2 Weeks, on its page
    press(landlord, 1); // Price Per Rental
    type(landlord, '1000');
    press(landlord, 3); // Landlord: renew
    // Offered, declined, offered again and accepted.
    press(landlord, 5);
    s.pick(landlord, renter);
    press(renter, 0); // No thanks, I decline.
    assert.equal(s.clilocs(renter).at(-1), 1062375);
    s.scripts.use(landlord, contract);
    press(landlord, 5);
    s.pick(landlord, renter);
    press(renter, 2); // I accept!
    const vendor = vendors()[0]!;
    // The renter's Contract Options, then the landlord's.
    service().menu(being(renter), vendor)[0]!.run();
    press(renter, 4); // Renter: YES
    service()
      .menu(being(landlord), vendor)
      .find((one) => one.cliloc === 6209)!
      .run();
    press(landlord, 3); // Landlord: NO
    press(landlord, 6); // Renewal Price
    type(landlord, '2000');
    // Terminate: the renter keeps the vendor, then agrees.
    const terminate = (): void =>
      service()
        .menu(being(landlord), vendor)
        .find((one) => one.cliloc === 6218)!
        .run();
    terminate();
    type(landlord, '100');
    press(renter, 0); // No, I want to keep my vendor
    assert.equal(s.clilocs(landlord).at(-1), 1062513);
    terminate();
    type(landlord, '100');
    press(renter, 1); // Agree, and dismiss vendor
    assert.equal(vendors().length, 0);
    // What it held waits at the house sign.
    later(DAY);
    const sign = s.scripts.engine.fittingsOf(house.serial).find((one) => one.graphic === SIGN)!;
    s.world.relocate(renter, { x: 42, y: 43, z: 0 });
    service().thingMenu(being(renter), sign)[0]!.run();
    press(renter, 1);
    assert.equal(s.clilocs(renter).at(-1), 1062438);
  });
});
