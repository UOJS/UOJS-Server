import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { SIGN, buildMultiFiles } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52;
const DAY = 24 * 3600 * 1000;

/** An Age of Shadows town with a public house at 40, 40 of the landlord's. */
async function town(era: 'aos' | 'ej' = 'aos') {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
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
  const landlord = s.person(1, 'Landlord', 40, 46);
  const deed = being(landlord).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(landlord, s.world.items.get(deed.serial)!);
  s.pick(landlord, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  // Placed from a deed in this era it is still the landlord's; made public, as a shop must be.
  const kept = s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
    string,
    unknown
  >;
  s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
  s.world.relocate(landlord, { x: 40, y: 40, z: 0 });
  const vendors = (): Creature[] =>
    s.scripts.engine.creatures().filter((one) => one.kind === 'playervendor');
  const service = () =>
    s.world.services.get('player-vendors') as unknown as {
      menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
      list(): { id: number; held?: number }[];
      inventoriesIn(house: number): number;
      rentedIn(house: number): boolean;
    };
  /** As if so many milliseconds had passed, with the minute's sweep. */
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
  return { s, settle, press, type, hand, being, landlord, house, vendors, service, later };
}

describe('vendor rentals, commission vendors and vendor inventories', () => {
  test("a rental contract is placed, priced and offered; accepted, it is the renter's vendor; at its end its goods wait for the renter at the sign", async () => {
    const { s, press, type, hand, being, landlord, house, vendors, service, later } = await town();
    const renter = s.person(2, 'Renter', 41, 41);
    being(renter).bankBox.add(GOLD, 5000);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    s.scripts.use(landlord, contract);
    assert.equal(
      s.clilocs(landlord).at(-1),
      1062337,
      'Target the exact location you wish to rent out.',
    );
    s.pick(landlord, { x: 41, y: 40 });
    assert.deepEqual(contract.place, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
    assert.equal(s.scripts.thing(contract).fixed, true);
    // Its price, and that the landlord would renew it.
    s.scripts.use(landlord, contract);
    press(landlord, 1); // Price Per Rental
    assert.equal(s.clilocs(landlord).at(-1), 1062365);
    type(landlord, '1000');
    press(landlord, 3); // Landlord: renew
    assert.equal(s.scripts.thing(contract).data['landlordRenew'], true);
    // Offered and accepted.
    s.scripts.use(landlord, contract);
    press(landlord, 5); // Offer Contract To Someone
    s.pick(landlord, renter);
    assert.equal(s.clilocs(renter).at(-1), 1062373, '~1_NAME~ is offering you a vendor rental.');
    press(renter, 2); // I accept!
    assert.equal(being(renter).bankBox.gold, 4000);
    assert.equal(being(landlord).bankBox.gold, 1000);
    assert.equal(s.clilocs(renter).at(-1), 1062377);
    assert.equal(s.world.items.get(contract.serial), undefined, 'the contract became the vendor');
    const vendor = vendors()[0]!;
    assert.deepEqual([vendor.x, vendor.y], [41, 40]);
    assert.equal(service().rentedIn(house.serial), true);
    // Its menus: the renter's Contract Options; the landlord's Terminate and Contract Options, not the vendor's own.
    assert.deepEqual(
      service()
        .menu(being(renter), vendor)
        .map((one) => one.cliloc),
      [6209],
    );
    assert.deepEqual(
      service()
        .menu(being(landlord), vendor)
        .map((one) => one.cliloc),
      [6218, 6209],
    );
    // The renter, not the house owner, runs it.
    const dagger = s.give(renter, DAGGER);
    hand(renter, dagger, s.world.mobiles.get(vendor.serial)!);
    assert.equal(s.clilocs(renter).at(-1), 1043303);
    type(renter, '200');
    const refused = s.give(landlord, DAGGER);
    hand(landlord, refused, s.world.mobiles.get(vendor.serial)!);
    assert.equal(s.clilocs(landlord).at(-1), 503209, 'I can only take item from the shop owner.');

    // A week on, the renter never said they would renew: the vendor leaves, its goods kept for the renter.
    later(7 * DAY + 1000);
    assert.equal(vendors().length, 0, 'the vendor has gone');
    assert.equal(service().inventoriesIn(house.serial), 1);
    // Reclaimed from the house sign, within five paces.
    const sign = s.scripts.engine.fittingsOf(house.serial).find((one) => one.graphic === SIGN)!;
    const entry = service().thingMenu(being(renter), sign);
    assert.deepEqual(
      entry.map((one) => one.cliloc),
      [6213],
      'Reclaim Vendor Inventory',
    );
    s.world.relocate(renter, { x: 42, y: 43, z: 0 });
    entry[0]!.run();
    press(renter, 1);
    assert.ok(
      s.world.items.isWithin(
        s.world.items.get(dagger.serial)!,
        s.world.items.equippedOn(renter.serial, 21)!,
      ),
      'the dagger is back in their pack',
    );
    assert.equal(
      s.clilocs(renter).at(-1),
      1062438,
      'The shop is now empty of inventory and funds, so it has been deleted.',
    );
    assert.equal(service().inventoriesIn(house.serial), 0);
  });

  test("a rental both would renew is renewed from the vendor's gold; the landlord may buy the renter out", async () => {
    const { s, press, type, being, landlord, house, vendors, service, later } = await town();
    const renter = s.person(2, 'Renter', 41, 41);
    being(renter).bankBox.add(GOLD, 5000);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    s.scripts.use(landlord, contract);
    s.pick(landlord, { x: 41, y: 40 });
    s.scripts.use(landlord, contract);
    press(landlord, 3); // the landlord would renew
    s.scripts.use(landlord, contract);
    press(landlord, 5); // Offer Contract To Someone
    s.pick(landlord, renter);
    press(renter, 2); // I accept!
    const vendor = vendors()[0]!;
    // The renter would renew too, and hands it the gold for it.
    service().menu(being(renter), vendor)[0]!.run();
    press(renter, 4); // Renter: YES
    const gold = s.give(renter, GOLD, 2000);
    assert.equal(lift(s.world, renter, gold.serial, gold.amount), undefined);
    drop(s.world, renter, gold.serial, 0, 0, 0, vendor.serial);
    later(7 * DAY + 1000);
    assert.equal(vendors().length, 1, 'renewed');
    assert.equal(
      service().list()[0]?.held,
      3 + 2000 - 1500 - 60,
      'the renewal (1500) and a day of wages taken from what it holds',
    );
    // Terminated: the landlord offers a hundred back, the renter agrees, and the vendor leaves.
    being(landlord).bankBox.add(GOLD, 500);
    service()
      .menu(being(landlord), vendor)
      .find((one) => one.cliloc === 6218)!
      .run();
    type(landlord, '100');
    press(renter, 1); // Agree, and dismiss vendor
    assert.equal(vendors().length, 0);
    assert.equal(
      s.clilocs(renter).at(-1),
      1071990,
      "Remember to claim your vendor's belongings from the house sign!",
    );
    assert.equal(service().rentedIn(house.serial), false);
  });

  test("a house's vendors are told apart: its owner's own, and those rented; the rent of one whose house is gone is left where it stood", async () => {
    const { s, press, being, landlord, house, vendors, later } = await town();
    const service = () =>
      s.world.services.get('player-vendors') as unknown as {
        menu(viewer: Being, target: Being): { cliloc: number; run: () => void }[];
        vendorsIn(house: number, which?: 'personal' | 'rented'): Being[];
        list(): { id: number; held?: number }[];
      };
    const renter = s.person(2, 'Renter', 41, 41);
    being(renter).bankBox.add(GOLD, 5000);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    s.scripts.use(landlord, contract);
    s.pick(landlord, { x: 41, y: 40 });
    s.scripts.use(landlord, contract);
    press(landlord, 3); // the landlord would renew
    s.scripts.use(landlord, contract);
    press(landlord, 5); // Offer Contract To Someone
    s.pick(landlord, renter);
    press(renter, 2); // I accept!
    const vendor = vendors()[0]!;
    assert.deepEqual(
      [
        service().vendorsIn(house.serial).length,
        service().vendorsIn(house.serial, 'rented').length,
        service().vendorsIn(house.serial, 'personal').length,
        service().vendorsIn(house.serial + 1).length,
      ],
      [1, 1, 0, 0],
    );
    // Renewed once, so that there is rent the landlord has not collected.
    service().menu(being(renter), vendor)[0]!.run();
    press(renter, 4); // Renter: YES
    const gold = s.give(renter, GOLD, 2000);
    assert.equal(lift(s.world, renter, gold.serial, gold.amount), undefined);
    drop(s.world, renter, gold.serial, 0, 0, 0, vendor.serial);
    later(7 * DAY + 1000);
    const held = service().list()[0]?.held ?? 0;
    const at = { x: vendor.x, y: vendor.y };
    // The house gone, the vendor leaves: what it held and the rent lie in a pack where it stood.
    (s.world.houses as unknown as Map<number, unknown>).delete(house.serial);
    later(1000);
    assert.equal(vendors().length, 0);
    const left = [...s.world.items.all()].find(
      (item) => item.place.kind === 'world' && item.place.x === at.x && item.place.y === at.y,
    );
    assert.ok(left, 'a pack where it stood');
    const coins = [...s.world.items.childrenOf(left.serial)]
      .filter((item) => item.itemId === GOLD)
      .reduce((sum, item) => sum + item.amount, 0);
    assert.equal(coins, held + 1500, 'what it held, and the renewal the landlord never collected');
  });

  test("a rented vendor its renter dismisses leaves the rent the landlord has not collected in the house's moving crate", async () => {
    const { s, press, being, landlord, house, vendors, service, later } = await town();
    const renter = s.person(2, 'Renter', 41, 41);
    being(renter).bankBox.add(GOLD, 5000);
    const contract = s.world.items.get(being(landlord).give('vendor rental contract')!.serial)!;
    s.scripts.use(landlord, contract);
    s.pick(landlord, { x: 41, y: 40 });
    s.scripts.use(landlord, contract);
    press(landlord, 3); // the landlord would renew
    s.scripts.use(landlord, contract);
    press(landlord, 5); // Offer Contract To Someone
    s.pick(landlord, renter);
    press(renter, 2); // I accept!
    const vendor = vendors()[0]!;
    service().menu(being(renter), vendor)[0]!.run();
    press(renter, 4); // Renter: YES
    const gold = s.give(renter, GOLD, 2000);
    assert.equal(lift(s.world, renter, gold.serial, gold.amount), undefined);
    drop(s.world, renter, gold.serial, 0, 0, 0, vendor.serial);
    // Renewed: the renewal's 1,500 is the landlord's to collect from the vendor.
    later(7 * DAY + 1000);
    assert.equal(vendors().length, 1, 'renewed');
    s.say(renter, 'vendor dismiss');
    assert.equal(vendors().length, 0, 'dismissed');
    const crateSerial = (
      s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as { crate?: number }
    ).crate;
    assert.ok(crateSerial !== undefined, 'the house has a moving crate');
    const within = (serial: number): number =>
      s.world.items
        .childrenOf(serial)
        .reduce((sum, one) => sum + (one.itemId === GOLD ? one.amount : 0) + within(one.serial), 0);
    assert.equal(within(crateSerial), 1500, 'the rent is in it');
  });

  test('a commission vendor draws no wages and keeps 5.25% of a sale; an unpaid vendor of the house owner leaves its goods in the moving crate', async () => {
    // The commission contract is Endless Journey's (Publish 106).
    const { s, press, type, hand, being, landlord, house, vendors, service, later } =
      await town('ej');
    s.scripts.use(
      landlord,
      s.world.items.get(being(landlord).give('commission contract of employment')!.serial)!,
    );
    const vendor = vendors()[0]!;
    // And a vendor paid wages, before anyone has wandered.
    s.world.relocate(landlord, { x: 39, y: 39, z: 0 });
    s.scripts.use(
      landlord,
      s.world.items.get(being(landlord).give('contract of employment')!.serial)!,
    );
    const paid = vendors().find((one) => one.serial !== vendor.serial)!;
    const goods = s.give(landlord, DAGGER);
    hand(landlord, goods, s.world.mobiles.get(paid.serial)!);
    type(landlord, '10');
    const dagger = s.give(landlord, DAGGER);
    hand(landlord, dagger, s.world.mobiles.get(vendor.serial)!);
    type(landlord, '1000');
    const customer = s.person(3, 'Customer', 41, 41);
    being(customer).bankBox.add(GOLD, 2000);
    const real = Date.now;
    Date.now = () => real() + 61_000;
    try {
      s.say(customer, 'vendor buy');
      s.pick(customer, dagger);
      press(customer, 1);
    } finally {
      Date.now = real;
    }
    assert.equal(service().list()[0]?.held, 3 + 1000 - 52, 'the cut kept');
    later(DAY + 1000);
    assert.equal(
      vendors().some((one) => one.serial === vendor.serial),
      true,
      'no wages, so it stays',
    );
    // The other vendor, of the house's owner, could not be paid: its goods go into the crate.
    assert.equal(
      vendors().some((one) => one.serial === paid.serial),
      false,
      'it could not be paid',
    );
    const crateSerial = (
      s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as { crate?: number }
    ).crate;
    assert.ok(crateSerial !== undefined, 'the house has a moving crate');
    assert.ok(
      s.world.items.isWithin(s.world.items.get(goods.serial)!, s.world.items.get(crateSerial)!),
      'its goods are in it',
    );
    assert.equal(service().inventoriesIn(house.serial), 0);
  });
});
