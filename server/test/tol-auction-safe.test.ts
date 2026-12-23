import assert from 'node:assert/strict';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { REWARDS } from '../scripts/game/features/veteran-rewards/index.ts';
import { AccountStore, type AccountRecord } from '../src/accounts/account-store.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';
import { TIME_LEFT, recordWindows } from './support/window-goldens.ts';

// Its windows count an auction's time down by the wall clock.
recordWindows('tol-auction-safe', { settle: TIME_LEFT });

/**
 * Time of Legends' wall safe (Publish 90) and auction safe (Publish 91), in a
 * stone-and-plaster house centred at 40, 40 and owned by Pat (inside are
 * 39..41 by 39..41, its north wall at 38, its west at 38, its door at 40,
 * 42), with every character on an account of its own.
 */

const DAY = 24 * 60 * 60 * 1000;

interface Gold {
  balance(who: Being): number;
  deposit(who: Being, amount: number, why: string): boolean;
  secure(who: Being): number;
  setSecure(who: Being, amount: number): void;
}
interface Auction {
  item?: number;
  description: string;
  startBid: number;
  buyout: number;
  minutes: number;
  seller?: number;
  startedAt?: number;
  endsAt?: number;
  highest?: { serial: number; most: number };
  current: number;
  winner?: { serial: number; price: number; change: number; until: number };
}
interface Safes {
  auctionOf(safe: Thing): Auction;
  placeBid(safe: Thing, by: Being, bid: number): boolean;
  buyNow(safe: Thing, by: Being): boolean;
  endNow(safe: Thing): boolean;
}

/** Runs with the clock of the real world at a moment of the test's. */
async function at<T>(ms: number, run: () => T | Promise<T>): Promise<T> {
  const real = Date.now;
  Date.now = () => ms;
  try {
    return await run();
  } finally {
    Date.now = real;
  }
}

async function town(era: 'tol' | 'ej' = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra(era, { by: 'a test', backup: null });
  const store = new AccountStore([], () => undefined);
  const accountOf = new Map<number, string>();
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accountOf: (serial) => accountOf.get(serial),
      accountGold: (name) => {
        const account = store.get(name);
        return account ? (account.gold ?? 0) : undefined;
      },
      setAccountGold: (name, gold) => {
        const account = store.get(name);
        return account !== undefined && store.setGold(account, gold);
      },
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const person = async (serial: number, name: string, x: number, y: number): Promise<Mobile> => {
    const m = s.person(serial, name, x, y);
    await store.createAccount(name.toLowerCase(), 'secret');
    store.get(name.toLowerCase())!.characters[0] = serial;
    accountOf.set(serial, name.toLowerCase());
    return m;
  };
  const account = (m: Mobile | number): AccountRecord =>
    store.get(accountOf.get(typeof m === 'number' ? m : m.serial)!)!;
  const pat = await person(1, 'Pat', 40, 46);
  const deed = s.scripts.being(pat).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(pat, s.world.items.get(deed.serial)!);
  s.pick(pat, { x: 40, y: 44 });
  const house = [...s.world.houses.values()][0]!;
  assert.ok(house, 'the house stands');
  const floor = (x: number, y: number): number =>
    s.scripts.engine.standableZ({ map: 0, x, y }) ?? 0;
  s.world.relocate(pat, { x: 40, y: 40, z: floor(40, 40) });
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (item: ItemRecord): Thing => s.scripts.thing(item);
  const gold = (): Gold => s.world.services.get('account-gold') as unknown as Gold;
  const safes = (): Safes => s.world.services.get('auction-safe') as unknown as Safes;
  /** Presses a button of the last window of a kind someone has open, with what is typed in its boxes. */
  const press = (m: Mobile, kind: number, button: number, text: Record<number, string> = {}) => {
    const found = [...m.gumps.entries()].filter(([, open]) => open.typeId === 0x5000 + kind).at(-1);
    assert.ok(found, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, found[0], found[1].typeId, {
      button,
      switches: [],
      text: new Map(Object.entries(text).map(([k, v]) => [Number(k), v])),
    });
  };
  const type = (m: Mobile, text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, true, text);
  };
  const kinds = (kind: string): ItemRecord[] =>
    [...s.world.items.all()].filter((item) => item.data?.kind === kind);
  const inPack = (m: Mobile, item: ItemRecord): boolean =>
    s.world.items.isWithin(item, s.world.items.equippedOn(m.serial, 21)!);
  const setHouse = (change: Record<string, unknown>): void => {
    const key = `house:${house.serial}`;
    const kept = s.world.scriptData.get('houses')?.get(key) as Record<string, unknown>;
    s.world.setScriptData('houses', key, { ...kept, ...change });
  };
  return {
    s,
    store,
    pat,
    house,
    person,
    account,
    floor,
    being,
    thing,
    gold,
    safes,
    press,
    type,
    kinds,
    inPack,
    setHouse,
  };
}

const WALL_SAFE = 0x7a03;
const SAFE_DEPOSIT = 1,
  SAFE_WITHDRAW = 2;

describe('the wall safe', () => {
  async function hung() {
    const t = await town();
    const { s, pat, being, kinds } = t;
    // Tinkers make the deed from twenty ingots.
    const deed = being(pat).give('wall safe deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 40, y: 39 });
    const [safe] = kinds('wall safe');
    assert.ok(safe, 'it hangs');
    return { ...t, safe };
  }

  test("hung on a wall of its owner's house, facing away from it", async () => {
    const { s, safe, pat, being } = await hung();
    assert.deepEqual([safe.itemId, safe.fixed], [0x8b8f, true], 'on the north wall');
    // Away from any wall it will not hang.
    const deed = being(pat).give('wall safe deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 40, y: 40 });
    assert.equal(s.clilocs(pat).at(-1), 500268, 'This object needs to be mounted on something.');
  });

  test('answers from three tiles away, and from no further', async () => {
    const { s, safe, pat, floor, thing } = await hung();
    // On open ground, with no wall between: the safe answers that they are not in its house.
    thing(safe).place({ map: 0, x: 60, y: 60, z: floor(60, 60) });
    const answers = (y: number): boolean => {
      s.world.relocate(pat, { x: 60, y, z: floor(60, y) });
      const before = s.clilocs(pat).length;
      s.scripts.use(pat, safe);
      return s.clilocs(pat).slice(before).includes(1061637);
    };
    assert.deepEqual([answers(63), answers(64)], [true, false]);
  });

  test('gold goes in and out only through the secure account, up to a hundred million, with its history', async () => {
    const { s, safe, pat, being, gold, press, type, thing } = await hung();
    gold().setSecure(being(pat), 60_000);
    s.scripts.use(pat, safe);
    press(pat, WALL_SAFE, SAFE_DEPOSIT);
    type(pat, '70000');
    assert.ok(s.clilocs(pat).includes(1155867), 'not more than the secure account holds');
    press(pat, WALL_SAFE, SAFE_DEPOSIT);
    type(pat, '50000');
    assert.equal(thing(safe).data['held'], 50_000);
    assert.equal(gold().secure(being(pat)), 10_000);
    press(pat, WALL_SAFE, SAFE_WITHDRAW);
    type(pat, '20000');
    assert.deepEqual([thing(safe).data['held'], gold().secure(being(pat))], [30_000, 30_000]);
    assert.deepEqual(thing(safe).data['history'], ['Pat +50,000', 'Pat -20,000']);
    // The safe is full at a hundred million: only what it has room for goes in.
    thing(safe).set('held', 99_990_000);
    press(pat, WALL_SAFE, SAFE_DEPOSIT);
    type(pat, '30000');
    assert.deepEqual([thing(safe).data['held'], gold().secure(being(pat))], [100_000_000, 20_000]);
  });

  test('those the house does not let in are refused, until its owner sets it for anyone', async () => {
    const { s, safe, person, pat, floor, setHouse } = await hung();
    // A public house, so that a stranger may stand in it.
    setHouse({ public: true });
    const kim = await person(2, 'Kim', 40, 41);
    s.world.relocate(kim, { x: 40, y: 41, z: floor(40, 41) });
    s.scripts.use(kim, safe);
    assert.equal(s.clilocs(kim).at(-1), 1061637, 'You are not allowed to access this.');
    const menu = s.world.services.get('account-gold') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const entry = menu.thingMenu(s.scripts.being(pat), s.scripts.thing(safe))[0]!;
    assert.equal(entry.cliloc, 6203);
    entry.run();
    const [serial, open] = [...pat.gumps.entries()].at(-1)!;
    // Owner Only, Co-Owners, Friends, Guild Members, Anyone.
    answerGump(pat, serial, open.typeId, { button: 5, switches: [], text: new Map() });
    s.scripts.use(kim, safe);
    assert.ok([...kim.gumps.values()].some((one) => one.typeId === 0x5000 + WALL_SAFE));
  });

  test('chopped with gold in it, it will not be; empty, its deed goes back; the house falling gives its gold to whoever hung it', async () => {
    const { s, safe, pat, thing, account } = await hung();
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
      houseFalling(house: number): void;
    };
    thing(safe).set('held', 1000);
    addons.chop(s.scripts.being(pat), thing(safe));
    assert.equal(s.clilocs(pat).at(-1), 1155841);
    addons.houseFalling([...s.world.houses.values()][0]!.serial);
    assert.equal(account(pat).gold, 1000, "to the placer's account");
  });

  test('the gold of a safe whose placer has no account to take it is left where it hung, as bank checks', async () => {
    const { s, safe, thing, kinds } = await hung();
    const gold = s.world.services.get('account-gold') as unknown as {
      falling(pieces: readonly Thing[], by: number): void;
    };
    thing(safe).set('held', 2_500_000);
    // Nobody's serial: no account stands behind it.
    gold.falling([thing(safe)], 0x7ffffff0);
    const checks = kinds('bank check');
    assert.deepEqual(
      checks.map((one) => thing(one).data['worth']).sort(),
      [1_000_000, 1_000_000, 500_000].sort(),
    );
    const spot = (one: ItemRecord): string =>
      one.place.kind === 'world' ? `${one.place.x},${one.place.y}` : one.place.kind;
    assert.ok(checks.every((one) => spot(one) === spot(safe)));
    assert.equal(thing(safe).data['held'], 0);
  });

  test('[clear leaves a house as it is: the safe on its wall stays, what lies outside goes', async () => {
    const { s, safe, pat } = await hung();
    pat.accessLevel = 1;
    const rock = s.world.items.create(0x1363, { kind: 'world', map: 0, x: 40, y: 52, z: 0 });
    const before = s.told(pat).length;
    assert.equal(s.scripts.command(pat, '[clear 15'), true);
    assert.ok(s.world.items.get(safe.serial), 'the safe hangs yet');
    assert.equal(s.world.items.get(rock.serial), undefined, 'the rock outside is gone');
    assert.ok([...s.world.houses.values()].length === 1);
    assert.match(
      s.told(pat).slice(before).at(-1) ?? '',
      /^Left \d+ of a house or a player's as they were/,
    );
  });

  test('chopped empty, its deed goes back', async () => {
    const { s, safe, pat, thing, kinds, inPack } = await hung();
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    addons.chop(s.scripts.being(pat), thing(safe));
    assert.equal(s.world.items.get(safe.serial), undefined);
    assert.ok(kinds('wall safe deed').some((deed) => inPack(pat, deed)));
  });

  test('tinkers make its deed from twenty iron ingots, from Time of Legends, and not before', async () => {
    const real = loadContent(join(import.meta.dirname, '..', 'content'), createLogger('silent'));
    const recipe = real.crafts['Tinkering']!.recipes.find((one) => one.label === 'wall safe deed');
    assert.ok(recipe);
    assert.deepEqual(
      [recipe.since, recipe.needs.map((need) => [need.label, need.amount])],
      ['tol', [['iron ingot', 20]]],
    );
    const { s } = await town();
    s.world.content = { ...s.world.content, crafts: real.crafts };
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly { label: string }[];
    };
    assert.ok(crafting.recipes('Tinkering').some((one) => one.label === 'wall safe deed'));
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.ok(!crafting.recipes('Tinkering').some((one) => one.label === 'wall safe deed'));
  });
});

/** The auction safe's windows. */
const OWNER = 0x7aa0,
  BID = 0x7aa1;
const O = { item: 3, describe: 4, hour: 5, startBid: 9, buyout: 10, begin: 11 };
const B = { bid: 3, buy: 4 };

describe('the auction safe', () => {
  async function auctionHouse(era: 'tol' | 'ej' = 'tol') {
    const t = await town(era);
    const { s, pat, being, kinds, setHouse } = t;
    // A private house will not have it.
    const deed = being(pat).give('auction safe deed', 1)!;
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    assert.equal(
      s.clilocs(pat).at(-1),
      1156437,
      'Auction Safes can only be placed in public type houses.',
    );
    setHouse({ public: true });
    s.scripts.use(pat, s.world.items.get(deed.serial)!);
    s.pick(pat, { x: 39, y: 39 });
    const [safe] = kinds('auction safe');
    assert.ok(safe, 'placed');
    return { ...t, safe };
  }

  /** Pat puts a pair of boots up: starting at 1,000, for an hour, with a Buy Now price if one is said. */
  async function started(buyout?: number, era: 'tol' | 'ej' = 'tol') {
    const t = await auctionHouse(era);
    const { s, pat, safe, press } = t;
    const boots = s.give(pat, 0x170b);
    s.scripts.use(pat, safe);
    press(pat, OWNER, O.item);
    s.pick(pat, boots);
    assert.equal(boots.place.kind, 'world', 'on show on the safe');
    assert.equal(boots.fixed, true);
    press(pat, OWNER, O.describe, { 1: 'Fine <b>boots</b>' });
    press(pat, OWNER, O.hour);
    press(pat, OWNER, O.begin);
    assert.ok(s.clilocs(pat).includes(1156434), 'You must set a starting bid.');
    press(pat, OWNER, O.startBid, { 3: '1000' });
    if (buyout) press(pat, OWNER, O.buyout, { 5: String(buyout) });
    press(pat, OWNER, O.begin);
    const auction = t.safes().auctionOf(t.thing(safe));
    assert.deepEqual(
      [auction.description, auction.minutes, auction.startBid, auction.current, auction.item],
      ['Fine bboots/b', 60, 1000, 1000, boots.serial],
    );
    assert.ok(auction.startedAt !== undefined);
    const bob = await t.person(2, 'Bob', 39, 41);
    const cat = await t.person(3, 'Cat', 41, 41);
    for (const m of [bob, cat]) s.world.relocate(m, { x: m.x, y: m.y, z: t.floor(m.x, m.y) });
    t.gold().deposit(t.being(bob), 10_000, 'test');
    t.gold().deposit(t.being(cat), 10_000, 'test');
    return { ...t, boots, bob, cat };
  }

  test('bids are the most each will pay, held from the account; the beaten bid is given back and its bidder told', async () => {
    const { s, safe, bob, cat, press, account, safes, thing, kinds, inPack } = await started();
    s.scripts.use(bob, safe);
    press(bob, BID, B.bid, { 2: '2000' });
    let auction = safes().auctionOf(thing(safe));
    assert.deepEqual([auction.current, auction.highest], [1000, { serial: 2, most: 2000 }]);
    assert.equal(account(bob).gold, 8000, 'his most is held');
    assert.ok(
      kinds('auction map').some((map) => inPack(bob, map)),
      'a map to the safe',
    );
    // Cat's 1,500 does not beat Bob's most: nothing is taken.
    assert.equal(safes().placeBid(thing(safe), s.scripts.being(cat), 1500), false);
    assert.equal(s.clilocs(cat).at(-1), 1156445, 'You have been out bid.');
    assert.equal(account(cat).gold, 10_000);
    // But it raises the current bid to itself, which Bob's most still beats.
    assert.equal(safes().auctionOf(thing(safe)).current, 1500);
    // Cat's 5,000 does: Bob's 2,000 comes back, and the current bid is his most and one.
    assert.equal(safes().placeBid(thing(safe), s.scripts.being(cat), 5000), true);
    auction = safes().auctionOf(thing(safe));
    assert.deepEqual([auction.current, auction.highest], [2001, { serial: 3, most: 5000 }]);
    assert.deepEqual([account(bob).gold, account(cat).gold], [10_000, 5000]);
    const mail = s.world.scriptData.get('new-magincia')?.get('messages:2') as { body: number }[];
    assert.equal(mail?.at(-1)?.body, 1156427, 'Bob is told by mail he has been out bid');
    // Cat raises her own most.
    assert.equal(safes().placeBid(thing(safe), s.scripts.being(cat), 6000), true);
    assert.deepEqual(
      [safes().auctionOf(thing(safe)).highest, account(cat).gold],
      [{ serial: 3, most: 6000 }, 4000],
    );
  });

  test('ended, the seller is paid the price at once; the winner claims the item within three days, and has their change back', async () => {
    const { s, safe, pat, bob, cat, boots, account, safes, thing, inPack } = await started();
    safes().placeBid(thing(safe), s.scripts.being(bob), 2000);
    safes().placeBid(thing(safe), s.scripts.being(cat), 5000);
    const end = safes().auctionOf(thing(safe)).endsAt!;
    await at(end + 1000, () => s.clock.advance(61_000));
    const auction = safes().auctionOf(thing(safe));
    assert.deepEqual(auction.winner?.serial, 3);
    assert.equal(account(pat).gold, 2001, 'the seller paid the price, not her most');
    // Bob cannot claim it; Cat can.
    await at(end + 2000, () => s.scripts.use(bob, safe));
    assert.equal(boots.place.kind, 'world');
    await at(end + 2000, () => s.scripts.use(cat, safe));
    assert.ok(inPack(cat, boots), 'claimed');
    assert.ok(!boots.fixed, 'no longer fixed');
    assert.equal(account(cat).gold, 5000 + 2999, 'her change back');
    assert.equal(
      safes().auctionOf(thing(safe)).item,
      undefined,
      'the safe free for another auction',
    );
  });

  test('a win not claimed in three days reverts to the seller, on show; the change goes back still', async () => {
    const { s, safe, cat, boots, account, safes, thing } = await started();
    safes().placeBid(thing(safe), s.scripts.being(cat), 3000);
    const end = safes().auctionOf(thing(safe)).endsAt!;
    await at(end + 1, () => s.clock.advance(61_000));
    await at(end + 3 * DAY + 1, () => s.clock.advance(61_000));
    const auction = safes().auctionOf(thing(safe));
    assert.deepEqual(
      [auction.winner, auction.item, boots.place.kind],
      [undefined, boots.serial, 'world'],
    );
    assert.equal(account(cat).gold, 7000 + 2000);
  });

  test('Buy Now ends it at the price, the item to the buyer at once, the seller paid all but five in the hundred, the winning bid given back', async () => {
    const { s, safe, pat, bob, cat, boots, press, account, safes, thing, inPack } =
      await started(8000);
    safes().placeBid(thing(safe), s.scripts.being(bob), 3000);
    s.scripts.use(cat, safe);
    press(cat, BID, B.buy);
    assert.ok(inPack(cat, boots));
    assert.deepEqual(
      [account(pat).gold, account(bob).gold, account(cat).gold],
      [7600, 10_000, 2000],
    );
  });

  test('with no bids it may be stopped, its item back to the pack; it will not be chopped while an item is on show', async () => {
    const { s, safe, pat, boots, press, safes, thing, inPack } = await started();
    const addons = s.world.services.get('addons') as unknown as {
      chop(by: Being, piece: Thing): boolean;
    };
    addons.chop(s.scripts.being(pat), thing(safe));
    assert.equal(s.clilocs(pat).at(-1), 1156452);
    s.scripts.use(pat, safe);
    press(pat, OWNER, O.begin); // Stop Auction stands where Start Auction did.
    assert.ok(inPack(pat, boots));
    assert.equal(safes().auctionOf(thing(safe)).startedAt, undefined);
  });

  test("the house coming down gives the winning bid back, and the item to the seller's bank box", async () => {
    const { s, safe, pat, cat, boots, account, safes, thing } = await started();
    safes().placeBid(thing(safe), s.scripts.being(cat), 4000);
    const addons = s.world.services.get('addons') as unknown as {
      houseFalling(house: number): void;
    };
    addons.houseFalling([...s.world.houses.values()][0]!.serial);
    assert.equal(account(cat).gold, 10_000);
    assert.ok(s.world.items.isWithin(boots, s.world.items.equippedOn(pat.serial, 0x1d)!));
  });

  test('the map takes a bidder to the house for 1,000 gold, and back for nothing', async () => {
    const { s, safe, house, bob, account, safes, thing, kinds, inPack } = await started();
    safes().placeBid(thing(safe), s.scripts.being(bob), 2000);
    s.world.relocate(bob, { x: 10, y: 10, z: 0 });
    const map = kinds('auction map').find((one) => inPack(bob, one))!;
    const menu = s.world.services.get('auction-safe') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const entries = menu.thingMenu(s.scripts.being(bob), thing(map));
    assert.deepEqual(
      entries.map((one) => one.cliloc),
      [3006150, 1154558],
    );
    entries[1]!.run();
    const [serial, open] = [...bob.gumps.entries()].at(-1)!;
    answerGump(bob, serial, open.typeId, { button: 2, switches: [], text: new Map() });
    assert.equal(account(bob).gold, 8000 - 1000);
    assert.ok(Math.abs(bob.x - house.x) <= 4 && Math.abs(bob.y - house.y) <= 4, 'below its sign');
    const back = menu.thingMenu(s.scripts.being(bob), thing(map));
    assert.equal(back[1]!.cliloc, 1154636, 'Return to Previous Location');
    back[1]!.run();
    assert.deepEqual([bob.x, bob.y, account(bob).gold], [10, 10, 7000]);
  });

  test('staff end a running auction through the API, and the safes are listed with their auctions', async () => {
    const t = await started();
    const { s, safe, cat, account, pat, safes, thing } = t;
    safes().placeBid(thing(safe), s.scripts.being(cat), 4000);
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        accounts: t.store,
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const act = async (body: object): Promise<string> => {
      try {
        return String(await api.actions['/api/world/auction-safes']!.run(body as never, 'boss'));
      } catch (error) {
        return `${(error as { status?: number }).status}`;
      }
    };
    assert.equal(await act({ end: 999_999 }), '404');
    assert.equal(await act({ end: safe.serial }), 'The auction has ended.');
    assert.equal(
      account(pat).gold,
      1000,
      'the seller paid the starting bid, the only bid being one',
    );
    assert.equal(await act({ end: safe.serial }), '409', 'none running now');
    const status = (
      s.world.services.get('auction-safe') as unknown as {
        status(): { safes: { serial: number; auction: { winner?: { serial: number } } }[] };
      }
    ).status();
    assert.deepEqual(
      status.safes.map((one) => [one.serial, one.auction.winner?.serial]),
      [[safe.serial, 3]],
    );
  });

  test("Information and History, from the bidding window: the rules in the client's words, and the latest thirteen bids, each bidder known by a letter", async () => {
    // A moment of the test's, so that the bids' times are the same on every run.
    const START = Date.UTC(2026, 10, 20, 12, 0);
    const t = await at(START, () => started());
    const { s, safe, bob, cat, press, gold, being, safes, thing } = t;
    gold().deposit(being(bob), 100_000, 'test');
    gold().deposit(being(cat), 100_000, 'test');
    for (let i = 0; i < 14; i++)
      await at(START + (i + 1) * 60_000, () =>
        assert.ok(
          safes().placeBid(thing(safe), being(i % 2 === 0 ? bob : cat), 2000 + i * 1000),
          `bid ${i + 1}`,
        ),
      );
    await at(START + 20 * 60_000, () => {
      s.scripts.use(bob, safe);
      press(bob, BID, 1); // Information
      assert.ok([...bob.gumps.values()].some((one) => one.typeId === 0x5000 + 0x7aa2));
      press(bob, BID, 2); // History
      assert.ok([...bob.gumps.values()].some((one) => one.typeId === 0x5000 + 0x7aa3));
    });
  });

  test('its owner or a co-owner sets who may bid: anyone at first, then only those the level lets in', async () => {
    const { s, safe, pat, bob, thing } = await started();
    const menu = s.world.services.get('auction-safe') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    assert.deepEqual(menu.thingMenu(s.scripts.being(bob), thing(safe)), [], 'not for a bidder');
    const choose = (button: number): void => {
      const entry = menu.thingMenu(s.scripts.being(pat), thing(safe))[0]!;
      assert.equal(entry.cliloc, 6203, 'Set Access');
      entry.run();
      const [serial, open] = [...pat.gumps.entries()].at(-1)!;
      answerGump(pat, serial, open.typeId, { button, switches: [], text: new Map() });
    };
    // Owner Only, Co-Owners, Friends, Anyone: Pat is of no guild.
    choose(4);
    assert.equal(s.clilocs(pat).at(-1), 1061281, 'Access level unchanged.');
    choose(1);
    assert.equal(s.clilocs(pat).at(-1), 1061280, 'New access level set.');
    s.scripts.use(bob, safe);
    assert.equal(s.clilocs(bob).at(-1), 1156447, 'This auction is private.');
  });

  test("Guild Members is offered only to the house's owner, ranked above ronin in a guild, as the game has it", async () => {
    const { s, safe, pat, bob, thing, house } = await started();
    const menu = s.world.services.get('auction-safe') as unknown as {
      thingMenu(viewer: Being, thing: Thing): { cliloc: number; run(): void }[];
    };
    const guilds = s.world.services.get('guilds') as unknown as {
      rankOf?(serial: number): number | undefined;
    };
    const kept = guilds.rankOf;
    const ranks = new Map<number, number>();
    guilds.rankOf = (serial) => ranks.get(serial);
    try {
      /** The Set Access window someone is shown: whether it offers Guild Members, and how tall it is. */
      const shown = (m: Mobile): { guild: boolean; height: number } => {
        const entry = menu.thingMenu(s.scripts.being(m), thing(safe))[0]!;
        assert.equal(entry.cliloc, 6203, 'Set Access');
        const before = s.packets(m, 0xb0).length;
        entry.run();
        const packet = s.packets(m, 0xb0).slice(before).at(-1)!;
        const layout = packet.subarray(21, 21 + packet.readUInt16BE(19)).toString('latin1');
        const back = /\{ resizepic 0 0 \d+ (\d+) (\d+) \}/.exec(layout);
        return { guild: layout.includes('1063455'), height: Number(back?.[2]) };
      };
      assert.deepEqual(shown(pat), { guild: false, height: 160 }, 'of no guild');
      ranks.set(pat.serial, 0);
      assert.deepEqual(shown(pat), { guild: false, height: 160 }, 'a ronin');
      ranks.set(pat.serial, 1);
      assert.deepEqual(shown(pat), { guild: true, height: 180 }, 'a member: twenty taller');
      // A co-owner of rank is not the owner.
      const key = `house:${house.serial}`;
      const data = s.world.scriptData.get('houses')?.get(key) as { coOwners: number[] };
      s.world.setScriptData('houses', key, { ...data, coOwners: [bob.serial] });
      ranks.set(bob.serial, 4);
      assert.deepEqual(shown(bob), { guild: false, height: 160 }, 'a co-owner');
    } finally {
      guilds.rankOf = kept;
    }
  });

  test("it is a first year veteran's reward from Time of Legends, given as three deeds", () => {
    const reward = REWARDS.find((one) => one.what === 'auction safe deed');
    assert.deepEqual(
      [reward?.year, reward?.category, reward?.cliloc, reward?.since, reward?.count],
      [1, 'addons', 1156371, 'tol', 3],
    );
  });

  test('from Endless Journey a newly set up auction is found by the vendor search, at its Buy Now price, while it runs', async () => {
    type Search = {
      search(criteria: { auction?: boolean; minPrice?: number; maxPrice?: number }): {
        vendor: { serial: number };
        item: { serial: number };
        price: number;
        auction: boolean;
      }[];
    };
    const { s, safe, boots, bob, safes, thing, being } = await started(5000, 'ej');
    const search = (): Search => s.world.services.get('vendor-search') as unknown as Search;
    const found = search().search({ auction: true });
    assert.equal(found.length, 1);
    assert.deepEqual(
      [found[0]!.vendor.serial, found[0]!.item.serial, found[0]!.price, found[0]!.auction],
      [safe.serial, boots.serial, 5000, true],
    );
    assert.equal(search().search({ auction: true, maxPrice: 4000 }).length, 0, 'by its price');
    assert.equal(search().search({ minPrice: 1 }).length, 0, 'not among the vendors');
    const extended = safes() as unknown as Safes & {
      onAuction(safe: Thing, thing: Thing): boolean;
    };
    assert.equal(extended.onAuction(thing(safe), thing(boots)), true);
    // Bought, it is no longer up.
    assert.equal(safes().buyNow(thing(safe), being(bob)), true);
    assert.equal(search().search({ auction: true }).length, 0);
  });

  test('before Endless Journey an auction is not searched', async () => {
    const { s } = await started(5000);
    const search = s.world.services.get('vendor-search') as unknown as {
      search(criteria: { auction?: boolean }): unknown[];
    };
    assert.deepEqual(search.search({ auction: true }), []);
  });
});
