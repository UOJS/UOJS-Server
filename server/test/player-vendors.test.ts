import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { answerPrompt } from '../src/world/interaction.ts';
import { drop, equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { MultiData } from '../src/world/multis.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  BAG = 0x0e76,
  CONTRACT = 0x14f0;

async function town(era?: 'aos' | 'ml' | 'hs' | 'tol', gold?: Map<string, number>) {
  const s = scene();
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  // Accounts with gold of their own on the shard, where the test keeps them (Time of Legends).
  if (gold)
    s.scripts.attach({
      server: {
        save: async () => undefined,
        saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
        cities: [],
        accountOf: (serial) => `account${serial}`,
        accountGold: (name) => gold.get(name) ?? 0,
        setAccountGold: (name, now) => (gold.set(name, now), true),
      },
    });
  await s.scripts.load(null);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD
      ? { layer: 0, container: false, stackable: true }
      : graphic === BAG
        ? { layer: 0, container: true, stackable: false }
        : traits(graphic);
  /** Presses a button of the window someone has open last, counting from 1. */
  const press = (who: Mobile, button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open, `${who.name} has no window open`);
    s.answer(who, serial, open.typeId, button);
  };
  /** Types a line into the speech bar someone has been asked to type into; nothing for Escape. */
  const type = (who: Mobile, text?: string): void => {
    const asked = who.promptRequest;
    assert.ok(asked, `${who.name} has not been asked to type anything`);
    answerPrompt(who, who.serial, asked.id, text !== undefined, text ?? '');
  };
  const heard = (mobile: Mobile): string[] =>
    s.packets(mobile, 0xae).map((p) =>
      Buffer.from(p.subarray(48, p.length - 2))
        .swap16()
        .toString('utf16le'),
    );
  /** Hands something to someone, as a client drags it onto them. */
  const hand = (from: Mobile, thing: ItemRecord, to: Mobile): void => {
    assert.equal(lift(s.world, from, thing.serial, thing.amount), undefined);
    drop(s.world, from, thing.serial, 0, 0, 0, to.serial);
  };
  /** A house at 40, 40 of someone's, made public: a shop must be. */
  const house = (owner: Mobile): number => {
    const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
    s.scripts.use(owner, s.world.items.get(deed.serial)!);
    s.pick(owner, { x: 40, y: 44 });
    const built = [...s.world.houses.values()][0];
    assert.ok(built, 'the house stands');
    return built.serial;
  };
  const makePublic = (serial: number): void => {
    const kept = s.world.scriptData.get('houses')?.get(`house:${serial}`) as Record<
      string,
      unknown
    >;
    s.world.setScriptData('houses', `house:${serial}`, { ...kept, public: true });
  };
  const vendors = (): Creature[] =>
    s.scripts.engine
      .creatures()
      .filter((one) => one.kind === 'playervendor' || one.kind === 'playerbarkeeper');
  const service = () =>
    s.world.services.get('player-vendors') as unknown as {
      list(): { id: number; kind: string; held?: number; account?: number; goods?: number }[];
    };
  /** Runs the clock as if so many milliseconds had passed, the wall clock with it. */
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
  return { s, press, type, heard, hand, house, makePublic, vendors, service, later };
}

describe('player vendors', () => {
  test('a contract is placed by a friend of a public house, and nowhere else; staff place one anywhere', async () => {
    const { s, house, makePublic, vendors } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    const serial = house(owner);
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    const stranger = s.person(2, 'Stranger', 41, 40);
    const outside = s.person(3, 'Outside', 60, 60);
    const contract = (who: Mobile): ItemRecord =>
      s.world.items.get(s.scripts.being(who).give('contract of employment')!.serial)!;
    s.scripts.use(outside, contract(outside));
    assert.equal(s.clilocs(outside).at(-1), 503240, 'Vendors can only be placed in houses.');
    s.scripts.use(stranger, contract(stranger));
    assert.equal(
      s.clilocs(stranger).at(-1),
      503242,
      'You must ask the owner of this building to name you a friend...',
    );
    const deed = contract(owner);
    assert.equal(deed.itemId, CONTRACT);
    s.scripts.use(owner, deed);
    assert.equal(s.clilocs(owner).at(-1), 503241, 'the house is not public');
    makePublic(serial);
    s.scripts.use(owner, deed);
    assert.equal(s.world.items.get(deed.serial), undefined, 'the contract is used up');
    const [vendor] = vendors();
    assert.ok(vendor);
    assert.deepEqual(
      [vendor.x, vendor.y, vendor.invulnerable, vendor.pack !== undefined],
      [40, 40, true, true],
    );
    // Not on top of another.
    s.scripts.use(owner, contract(owner));
    assert.equal(
      s.clilocs(owner).at(-1),
      1062677,
      'You cannot place a vendor or barkeep at this location.',
    );
    const staff = s.person(4, 'Staff', 70, 70);
    staff.accessLevel = 2;
    s.scripts.use(staff, contract(staff));
    assert.equal(
      s.clilocs(staff).at(-1),
      503248,
      'Your godly powers allow you to place this vendor whereever you wish.',
    );
    assert.equal(vendors().length, 2);
  });

  test('goods are priced in the speech bar, browsed and bought; the gold is held, collected into the bank; the vendor is paid its wages', async () => {
    const { s, press, type, heard, hand, house, makePublic, vendors, service, later } =
      await town();
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    const vendor = vendors()[0]!;
    const vendorMobile = s.world.mobiles.get(vendor.serial)!;

    // Handed a dagger, the vendor takes it into its pack, and its owner is asked its price.
    const dagger = s.give(owner, DAGGER);
    hand(owner, dagger, vendorMobile);
    assert.ok(
      s.world.items.isWithin(dagger, s.world.items.get(vendor.pack!.serial)!),
      'in its pack',
    );
    assert.equal(
      s.clilocs(owner).at(-1),
      1043303,
      'Type in a price and description for ~1_ITEM~ (ESC=not for sale)',
    );
    type(owner, '500 a fine blade');
    assert.deepEqual(s.scripts.labels(dagger), [
      { cliloc: 1043304, args: '500' },
      'Description: a fine blade',
    ]);
    // A dagger may not be made not for sale.
    const bag = s.give(owner, BAG);
    hand(owner, bag, vendorMobile);
    type(owner);
    assert.deepEqual(
      s.scripts.labels(bag),
      [{ cliloc: 1043307 }],
      'an empty bag may be not for sale',
    );

    // Someone else may not hand it anything, nor lift what it has.
    const customer = s.person(2, 'Customer', 41, 40);
    const gift = s.give(customer, DAGGER);
    hand(customer, gift, vendorMobile);
    assert.equal(s.clilocs(customer).at(-1), 503209, 'I can only take item from the shop owner.');
    assert.notEqual(lift(s.world, customer, dagger.serial, 1), undefined, 'not to be lifted');

    // Bought: not in the minute after it was priced; then from the pack's gold and the bank's.
    s.give(customer, GOLD, 200);
    s.scripts.being(customer).bankBox.add(GOLD, 400);
    s.say(customer, 'vendor buy');
    assert.equal(s.clilocs(customer).at(-1), 503213, 'Select the item you wish to buy.');
    s.pick(customer, dagger);
    assert.equal(s.clilocs(customer).at(-1), 1071949, 'You cannot buy this item right now.');
    const real = Date.now;
    const then = real() + 61_000;
    Date.now = () => then;
    try {
      s.say(customer, 'vendor buy');
      s.pick(customer, dagger);
      press(customer, 1); // OKAY
    } finally {
      Date.now = real;
    }
    assert.equal(s.clilocs(customer).at(-1), 503201, 'You take the item.');
    assert.ok(
      s.world.items.isWithin(dagger, s.world.items.equippedOn(customer.serial, 21)!),
      "in the customer's pack",
    );
    assert.equal(
      s.scripts.being(customer).gold + s.scripts.being(customer).bankBox.gold,
      100,
      'paid 500',
    );
    assert.equal(service().list()[0]?.held, 500);

    // Collected into the owner's bank, so much at a time.
    s.say(owner, 'vendor collect');
    assert.equal(
      s.clilocs(owner).at(-2),
      1079008,
      'How much of the ~1_gold~ gold that I am holding would you like?',
    );
    type(owner, '300');
    assert.equal(s.clilocs(owner).at(-1), 1042639, 'Your gold has been transferred.');
    assert.equal(s.scripts.being(owner).bankBox.gold, 300);
    assert.equal(service().list()[0]?.held, 200);

    // Its owner's window says what it charges.
    s.scripts.usedBeing(owner, vendorMobile);
    const window = s
      .packets(owner, 0xb0)
      .at(-1)!
      .toString('latin1')
      .replaceAll(String.fromCharCode(0), '');
    assert.match(window, /charge per day is/);

    // Wages: every game day, from its own account first (a thousand to start with).
    later(2 * 3600 * 1000 + 1000);
    assert.deepEqual([service().list()[0]?.account, service().list()[0]?.held], [980, 200]);

    // Its owner takes the bag back, and dismisses it: the gold it holds goes to the bank first.
    assert.equal(
      lift(s.world, owner, bag.serial, 1),
      undefined,
      'its owner may take back what it has',
    );
    drop(s.world, owner, bag.serial, 0, 0, 0, owner.serial);
    s.say(owner, 'vendor dismiss');
    assert.equal(
      s.clilocs(owner).at(-1),
      503234,
      'All the gold I have been carrying for you has been deposited into your bank account.',
    );
    assert.equal(s.scripts.being(owner).bankBox.gold, 500);
    assert.equal(vendors().length, 0);
    assert.ok(
      s.events.some((e) => e.type === 'player-vendor.left' && e.data['why'] === 'dismissed'),
    );
    void heard;
  });

  test('a thing priced again while a customer has its price before them is not sold at a price they never saw', async () => {
    const { s, press, type, hand, house, makePublic, vendors, service } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    const vendorMobile = s.world.mobiles.get(vendors()[0]!.serial)!;
    const dagger = s.give(owner, DAGGER);
    hand(owner, dagger, vendorMobile);
    type(owner, '5');
    const customer = s.person(2, 'Customer', 41, 40);
    s.give(customer, GOLD, 1000);
    const real = Date.now;
    let now = real() + 61_000;
    Date.now = () => now;
    try {
      s.say(customer, 'vendor buy');
      s.pick(customer, dagger);
      // Asked to agree to 5 gold: the owner takes the dagger back and hands it over again, at 900.
      hand(owner, dagger, vendorMobile);
      type(owner, '900');
      now += 61_000;
      press(customer, 1); // OKAY
    } finally {
      Date.now = real;
    }
    assert.equal(s.clilocs(customer).at(-1), 503216, "You can't buy that.");
    assert.equal(s.scripts.being(customer).gold, 1000, 'nothing paid');
    assert.equal(service().list()[0]?.held, 0);
    assert.ok(
      s.world.items.isWithin(dagger, s.world.items.get(vendors()[0]!.pack!.serial)!),
      'still the vendor’s',
    );
  });

  test('it cannot be dismissed while it holds goods; dismissed, its gold goes to the bank; unpaid, it leaves its goods where it stood', async () => {
    const { s, type, hand, house, makePublic, vendors, service, later } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    const vendor = vendors()[0]!;
    const dagger = s.give(owner, DAGGER);
    hand(owner, dagger, s.world.mobiles.get(vendor.serial)!);
    type(owner, '100');
    s.say(owner, 'vendor dismiss');
    assert.equal(
      s.clilocs(owner).at(-1),
      1038325,
      'You cannot dismiss me while I am holding your goods.',
    );

    // Reading the scripts again makes no second one: it is there, with its goods (it is saved with the world, as every
    // creature is: creatures-saved-pets-vendors.test.ts restarts one).
    await s.scripts.load(null);
    assert.equal(vendors().length, 1);
    const back = vendors()[0]!;
    assert.equal(back.serial, vendor.serial);
    assert.ok(
      s.world.items.isWithin(dagger, s.world.items.get(back.pack!.serial)!),
      'its goods with it',
    );

    // Not paid (its account emptied), it leaves: its goods in a pack where it stood.
    const id = service().list()[0]!.id;
    const kept = s.world.scriptData.get('player-vendors')?.get('vendors') as Record<
      string,
      Record<string, unknown>
    >;
    s.world.setScriptData('player-vendors', 'vendors', {
      ...kept,
      [id]: { ...kept[id], account: 0, held: 0 },
    });
    later(2 * 3600 * 1000 + 1000);
    assert.equal(vendors().length, 0, 'gone');
    const left = [...s.world.items.all()].find(
      (one) => one.itemId === 0x0e75 && one.place.kind === 'world',
    );
    assert.ok(left && s.world.items.isWithin(dagger, left), 'its goods left behind');
    assert.ok(s.events.some((e) => e.type === 'player-vendor.left' && e.data['why'] === 'unpaid'));
  });

  test("from Time of Legends a vendor that leaves unpaid gives the gold it held to its owner's account, and leaves no pack for nothing", async () => {
    const gold = new Map<string, number>();
    const { s, house, makePublic, vendors, service, later } = await town('tol', gold);
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    assert.equal(vendors().length, 1);
    const id = service().list()[0]!.id;
    const kept = s.world.scriptData.get('player-vendors')?.get('vendors') as Record<
      string,
      Record<string, unknown>
    >;
    s.world.setScriptData('player-vendors', 'vendors', {
      ...kept,
      [id]: { ...kept[id], account: 0, held: 3 },
    });
    // From Age of Shadows its wages are a real day's; from High Seas (Publish 80) they are taken
    // as time passes, so the 3 it held went on wages before it left, an hour after it ran out.
    later(25 * 3600 * 1000);
    assert.equal(vendors().length, 0, 'gone');
    assert.equal(gold.get('account1') ?? 0, 0, 'what it held went on its wages');
    assert.ok(s.events.some((e) => e.type === 'player-vendor.paid' && e.data['wages'] === 3));
    assert.ok(
      ![...s.world.items.all()].some((one) => one.itemId === 0x0e75 && one.place.kind === 'world'),
      'no pack left',
    );
  });

  test("from Age of Shadows on only the house owner places one, within the house's room, and runs it; its shop has a name", async () => {
    const { s, press, type, house, makePublic, vendors } = await town('aos');
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    const vendor = vendors()[0]!;
    s.scripts.usedBeing(owner, s.world.mobiles.get(vendor.serial)!);
    // See goods, Customize, Rename Shop...
    press(owner, 3);
    assert.equal(
      s.clilocs(owner).at(-1),
      1062433,
      'Enter a new name for your shop (20 chars max):',
    );
    type(owner, 'Fine Blades');
    const tooltips = s.world.services.get('tooltips') as unknown as {
      being(who: unknown): { cliloc: number; args?: string }[];
    };
    assert.ok(
      tooltips.being(vendor).some((line) => line.cliloc === 1062449 && line.args === 'Fine Blades'),
    );
  });
});

describe('player barkeepers', () => {
  test("a barkeep contract is the owner's to place; rumours are told to whoever says the keyword, and tips to whoever pays", async () => {
    const { s, press, type, heard, house, makePublic, vendors } = await town();
    const owner = s.person(1, 'Owner', 40, 46);
    makePublic(house(owner));
    s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('barkeep contract')!.serial)!,
    );
    const keeper = vendors().find((one) => one.kind === 'playerbarkeeper')!;
    assert.ok(keeper);
    assert.match(keeper.name, / the barkeeper$/);
    // Its owner manages it from its menu.
    const menu = (
      s.world.services.get('player-vendors') as unknown as {
        menu(viewer: unknown, target: unknown): { cliloc: number; run(): void }[];
      }
    ).menu(s.scripts.being(owner), keeper);
    assert.deepEqual(
      menu.map((entry) => entry.cliloc),
      [3006151],
    );
    menu[0]!.run();
    press(owner, 2); // the first rumour
    type(owner, 'The orcs are coming!');
    type(owner, 'orcs');
    assert.match(heard(owner).at(-1)!, /pass on the message/);
    s.scripts.usedBeing(owner, s.world.mobiles.get(keeper.serial)!);
    press(owner, 4); // the tip message
    type(owner, 'The mayor is a fraud.');

    const guest = s.person(2, 'Guest', 41, 40);
    s.say(guest, 'orcs');
    assert.equal(heard(guest).at(-1), 'The orcs are coming!');
    const coins = s.give(guest, 0x0eed, 10);
    assert.equal(s.world.mobileReceives?.(guest, s.world.mobiles.get(keeper.serial)!, coins), true);
    assert.equal(s.told(guest).at(-1), 'The mayor is a fraud.');
    const fortune = s.give(guest, 0x0eed, 100);
    assert.equal(
      s.world.mobileReceives?.(guest, s.world.mobiles.get(keeper.serial)!, fortune),
      false,
    );
    assert.equal(s.told(guest).at(-1), 'I cannot accept so large a tip!');

    // It sells under a title of the inn; under another it does not.
    const rules = s.scripts.engine.forbidden('buy', s.scripts.being(guest), keeper);
    assert.equal(rules, undefined);
    s.scripts.usedBeing(owner, s.world.mobiles.get(keeper.serial)!);
    press(owner, 6); // Title
    press(owner, 2); // Alchemist
    assert.match(keeper.name, / the alchemist$/);
    assert.equal(
      s.scripts.engine.forbidden('buy', s.scripts.being(guest), keeper),
      'I have nothing to sell thee.',
    );
    // A third barkeeper is too many for the house... a second is fine.
    s.world.relocate(owner, { x: 41, y: 41, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('barkeep contract')!.serial)!,
    );
    s.world.relocate(owner, { x: 39, y: 41, z: 0 });
    s.scripts.use(
      owner,
      s.world.items.get(s.scripts.being(owner).give('barkeep contract')!.serial)!,
    );
    assert.equal(
      s.clilocs(owner).at(-1),
      1062490,
      'That action would exceed the maximum number of barkeeps for this house.',
    );
  });
});

describe("the owner's window from Age of Shadows on", () => {
  const HAT = 0x1715;
  type Paperdoll = { of: number; mayLift: boolean };
  async function shop(era: 'aos' | 'ml' | 'hs' | 'tol', gold?: Map<string, number>) {
    const w = await town(era, gold);
    const traits = w.s.world.traits.bind(w.s.world);
    w.s.world.traits = (graphic: number) =>
      graphic === HAT ? { layer: 6, container: false, stackable: false } : traits(graphic);
    const owner = w.s.person(1, 'Owner', 40, 46);
    const house = w.house(owner);
    w.makePublic(house);
    w.s.world.relocate(owner, { x: 40, y: 40, z: 0 });
    w.s.scripts.use(
      owner,
      w.s.world.items.get(w.s.scripts.being(owner).give('contract of employment')!.serial)!,
    );
    const vendor = w.vendors()[0]!;
    const mobile = w.s.world.mobiles.get(vendor.serial)!;
    const status = (): void => {
      w.s.clock.advance(1000);
      w.s.scripts.usedBeing(owner, mobile);
    };
    const buttons = (): number[] => {
      const layout = w.s.packets(owner, 0xb0).at(-1)!.toString('latin1');
      return [...layout.matchAll(/\{ button \d+ \d+ \d+ \d+ 1 0 (\d+) \}/g)].map((m) =>
        Number(m[1]),
      );
    };
    const paperdolls = (who: Mobile): Paperdoll[] =>
      w.s.packets(who, 0x88).map((p) => ({ of: p.readUInt32BE(1), mayLift: (p[65]! & 2) !== 0 }));
    const dress = (who: Mobile, thing: number): boolean => {
      assert.equal(lift(w.s.world, who, thing, 1), undefined);
      equip(w.s.world, who, thing, 0, vendor.serial);
      const place = w.s.world.items.get(thing)!.place;
      return place.kind === 'equipped' && place.parent === vendor.serial;
    };
    return { ...w, owner, house, vendor, mobile, status, buttons, paperdolls, dress };
  }

  test('its paperdoll opens to be dressed by its owner alone, and what it was dressed in is given back when it leaves', async () => {
    const { s, press, owner, vendor, mobile, status, paperdolls, dress } = await shop('aos');
    status();
    press(owner, 5); // Open Paperdoll
    assert.deepEqual(paperdolls(owner).at(-1), { of: vendor.serial, mayLift: true });
    const hat = s.scripts.being(owner).give(HAT)!;
    assert.ok(dress(owner, hat.serial), 'the owner puts a hat on it');

    const guest = s.person(2, 'Guest', 41, 40);
    assert.notEqual(lift(s.world, guest, hat.serial, 1), undefined, 'not theirs to take');
    const other = s.scripts.being(guest).give(HAT)!;
    s.world.relocate(guest, { x: 41, y: 41, z: 0 });
    assert.ok(!dress(guest, other.serial), 'not theirs to dress');

    assert.equal(lift(s.world, owner, hat.serial, 1), undefined, 'the owner takes it off');
    equip(s.world, owner, hat.serial, 0, vendor.serial);
    assert.notEqual(
      lift(s.world, owner, s.world.items.equippedOn(mobile.serial, 21)!.serial, 1),
      undefined,
      'its pack stays on it',
    );
    status();
    press(owner, 6); // Collect Gold: all 3 of it
    answerPrompt(owner, owner.serial, owner.promptRequest!.id, true, '3');
    status();
    press(owner, 8); // Dismiss Vendor
    const left = s.world.items.get(hat.serial)!.place;
    assert.equal(left.kind, 'container', 'the hat is in the pack it left');
    const pack = s.world.items.get((left as { parent: number }).parent)!;
    assert.equal(pack.place.kind, 'world');
    assert.equal(
      [...s.world.items.all()].filter(
        (one) => one.place.kind === 'container' && one.place.parent === pack.serial,
      ).length,
      1,
      'and not the clothes it came in',
    );
  });

  test('one placed before owners could dress theirs keeps its own clothes, and gives back only what it is dressed in', async () => {
    const { s, press, type, owner, vendor, mobile, status, dress } = await shop('aos');
    const shirt = s.scripts.being(owner).give(0x1517)!;
    s.world.items.move(s.world.items.get(shirt.serial)!, {
      kind: 'equipped',
      parent: mobile.serial,
      layer: 5,
    });
    const kept = s.world.scriptData.get('player-vendors')!.get('vendors') as Record<
      string,
      { outfitted?: true }
    >;
    const older = structuredClone(kept);
    for (const one of Object.values(older)) delete one.outfitted;
    s.world.setScriptData('player-vendors', 'vendors', older);
    const hat = s.scripts.being(owner).give(HAT)!;
    // It came with another vendor: to this one it is what its owner put on it.
    hat.set('vendorOutfit', 99);
    assert.ok(dress(owner, hat.serial));
    status();
    press(owner, 6);
    type(owner, '3');
    status();
    press(owner, 8);
    assert.equal(s.world.mobiles.get(vendor.serial), undefined, 'it left');
    assert.equal(s.world.items.get(hat.serial)?.place.kind, 'container', 'the hat is given back');
    assert.equal(s.world.items.get(shirt.serial), undefined, 'its own shirt went with it');
  });

  test('Opt Out of Search from High Seas, Deposit Gold from Time of Legends', async () => {
    const old = await shop('aos');
    old.status();
    assert.deepEqual(
      old.buttons().sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5, 6, 8],
    );
    const hs = await shop('hs');
    hs.status();
    assert.deepEqual(
      hs.buttons().sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5, 6, 8, 9],
    );

    const gold = new Map([['account1', 5000]]);
    const { s, press, type, hand, owner, mobile, status, buttons, service } = await shop(
      'tol',
      gold,
    );
    status();
    assert.deepEqual(
      buttons().sort((a, b) => a - b),
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    );
    press(owner, 7);
    assert.equal(s.clilocs(owner).at(-1), 1156105, 'Enter the amount of gold you wish to deposit');
    type(owner, '6000');
    assert.equal(s.clilocs(owner).at(-1), 1155867, 'more than the bank has');
    status();
    press(owner, 7);
    type(owner, '2000');
    assert.equal(s.clilocs(owner).at(-1), 503210, "I'll take that to fund my services.");
    assert.equal(gold.get('account1'), 3000);
    assert.equal(service().list()[0]!.held, 2003);

    // Out of the search and back in it.
    hand(owner, s.give(owner, DAGGER), mobile);
    type(owner, '100');
    const goods = (): number =>
      (s.world.services.get('player-vendors') as unknown as { allGoods(): { goods: unknown[] }[] })
        .allGoods()
        .reduce((sum, one) => sum + one.goods.length, 0);
    assert.equal(goods(), 1);
    status();
    press(owner, 9);
    assert.equal(goods(), 0, 'opted out');
    press(owner, 9);
    assert.equal(goods(), 1, 'and back in');
  });

  test("nothing insured is put on a vendor from Mondain's Legacy (Publish 51); before it, it is", async () => {
    for (const era of ['aos', 'ml'] as const) {
      const { s, hand, owner, mobile } = await shop(era);
      const dagger = s.scripts.being(owner).give(DAGGER)!;
      dagger.set('insured', true);
      hand(owner, s.world.items.get(dagger.serial)!, mobile);
      const place = s.world.items.get(dagger.serial)!.place;
      const pack = s.world.items.equippedOn(mobile.serial, 21)!;
      const taken = place.kind === 'container' && place.parent === pack.serial;
      assert.equal(taken, era === 'aos', era);
      if (era === 'ml')
        assert.ok(s.clilocs(owner).includes(1080084), 'I cannot accept an insured item.');
    }
  });
});
