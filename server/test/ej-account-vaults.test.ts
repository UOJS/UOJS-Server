import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { buildApi } from '../src/admin/admin-api.ts';
import { AccountStore, type AccountRecord } from '../src/accounts/account-store.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { LOCATIONS } from '../scripts/game/features/account-vaults/index.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('ej-account-vaults');

/**
 * Endless Journey's account vaults (EJ part 4): laid out at the banks with
 * their managers and the auction gazebo's auction vaults; rented for gold
 * or a token, one an account at each location, shared by the account's
 * characters; opened from the manager with the bank box, a click moving
 * from the bank; the rent account in thousands, to its most; the rent
 * charged month by month, past due and then auctioned, with the winner's
 * prize, its storage and the commodities deeded; claiming; who may touch a
 * vault; and the API.
 *
 * On Trammel and Ter Mur maps of no tiles beside the test map, so every
 * floor is where the layout says.
 */

const DAY = 24 * 60 * 60 * 1000;
const HOUR = 60 * 60 * 1000;
const MAPS: readonly MapDefinition[] = [
  ...TEST_MAPS,
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
  { id: 5, name: 'TerMur', fileIndex: 5, width: 1280, height: 4096 },
];
const COMMONS = LOCATIONS.find((one) => one.key === 'britain-commons')!;
const DELUCIA = LOCATIONS.find((one) => one.key === 'delucia')!;

interface Vaults {
  vaultsOf(account: string): Thing[];
  rent(by: Being, location: string, options?: { free?: boolean }): number | undefined;
  deposit(by: Being, vault: Thing, amount: number): number | undefined;
  withdraw(by: Being, vault: Thing, amount: number): number | undefined;
  claim(by: Being, vault: Thing): number | undefined;
  open(by: Being, vault: Thing, manager?: Being): number | undefined;
  tick(): void;
  place(): number;
  unplace(): number;
  status(): {
    locations: { key: string; vaults: number; free: number; managers: number }[];
    vaults: { serial: number; account: string | null; balance: number; pastDue: number | null }[];
    auctionVaults: { serial: number; index: number; free: boolean }[];
    storage: { chest: number; winner: number; until: number }[];
    tokens: { account: string; tokens: number }[];
  };
  menu(
    viewer: Being,
    target: Being,
  ): { cliloc: number; range: number; enabled?: boolean; run: () => void }[];
  thingMenu(viewer: Being, thing: Thing): { cliloc: number; run: () => void }[];
  useVault(vault: Thing, by: Being): void;
  clicked(by: Being, serial: number): boolean;
}
interface Safes {
  auctionOf(safe: Thing): {
    item?: number;
    startedAt?: number;
    endsAt?: number;
    current: number;
    winner?: { serial: number };
  };
  placeBid(safe: Thing, by: Being, bid: number): boolean;
  endNow(safe: Thing): boolean;
  useSafe(safe: Thing, by: Being): void;
}

/**
 * The real world's clock, held to a day of the test's own: the rent's due
 * dates are shown in the vault's window, held to its golden, so they must not
 * move with the day the tests run on. Time still passes as it does.
 */
const realNow = Date.now;
const TODAY = Date.UTC(2026, 0, 15, 12);
before(() => {
  const began = realNow();
  Date.now = () => TODAY + (realNow() - began);
});
after(() => {
  Date.now = realNow;
});

/** Runs with the clock of the real world at a moment of the test's. */
function at<T>(ms: number, run: () => T): T {
  const real = Date.now;
  Date.now = () => ms;
  try {
    return run();
  } finally {
    Date.now = real;
  }
}

async function bank(era: 'ej' | 'tol' = 'ej') {
  const s = scene(MAPS);
  s.world.setEra(era, { by: 'a test', backup: null });
  const store = new AccountStore([], () => undefined);
  const accountOf = new Map<number, string>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accounts: (name) =>
        store
          .get(name)
          ?.characters.filter((one): one is number => typeof one === 'number' && one > 0) ?? [],
      accountOf: (serial) => accountOf.get(serial),
      accountCreated: (name) => (store.get(name) ? 1 : undefined),
      accountGold: (name) => {
        const account = store.get(name);
        return account ? (account.gold ?? 0) : undefined;
      },
      setAccountGold: (name, gold) => {
        const account = store.get(name);
        return account !== undefined && store.setGold(account, gold);
      },
      accountKind: (name) => {
        const account = store.get(name);
        return account ? (account.kind ?? 'full') : undefined;
      },
      setAccountKind: (name, kind) => {
        const account = store.get(name);
        return account !== undefined && store.setKind(account, kind);
      },
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  /** A character on an account (made if it is new), on Trammel, with gold in the account. */
  const person = async (
    serial: number,
    name: string,
    account: string,
    x: number,
    y: number,
    gold = 0,
  ): Promise<Mobile> => {
    const m = s.person(serial, name, x, y);
    if (!store.get(account)) await store.createAccount(account, 'secret');
    const record = store.get(account)!;
    const slot = record.characters.findIndex((one) => !one);
    record.characters[slot] = serial;
    accountOf.set(serial, account);
    s.world.relocate(m, { map: 1, x, y, z: 5 });
    if (gold > 0) store.setGold(record, (record.gold ?? 0) + gold);
    return m;
  };
  const account = (name: string): AccountRecord => store.get(name)!;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (item: ItemRecord | number): Thing =>
    s.scripts.thing(typeof item === 'number' ? s.world.items.get(item)! : item);
  const vaults = (): Vaults => s.world.services.get('account-vaults') as unknown as Vaults;
  const safes = (): Safes => s.world.services.get('auction-safe') as unknown as Safes;
  const kinds = (kind: string): ItemRecord[] =>
    [...s.world.items.all()].filter((item) => item.data?.kind === kind);
  const managers = (): Mobile[] =>
    [...s.world.mobiles.values()].filter(
      (m) => m.npc && s.scripts.being(m).kind === 'vaultmanager',
    );
  const managerOf = (location: (typeof LOCATIONS)[number]): Mobile =>
    managers().find(
      (m) => m.x === location.manager![0] && m.y === location.manager![1] && m.map === location.map,
    )!;
  /** Presses a button of the last window of a kind someone has open, with what is typed in its boxes. */
  const press = (
    m: Mobile,
    kind: number,
    button: number,
    options: { text?: Record<number, string>; switches?: number[] } = {},
  ) => {
    const found = [...m.gumps.entries()].filter(([, open]) => open.typeId === 0x5000 + kind).at(-1);
    assert.ok(found, `${m.name} has no window of kind ${kind.toString(16)} open`);
    answerGump(m, found[0], found[1].typeId, {
      button,
      switches: options.switches ?? [],
      text: new Map(Object.entries(options.text ?? {}).map(([k, v]) => [Number(k), v])),
    });
  };
  const hasWindow = (m: Mobile, kind: number): boolean =>
    [...m.gumps.values()].some((open) => open.typeId === 0x5000 + kind);
  const type = (m: Mobile, text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, true, text);
  };
  /** Chooses an entry of the manager's vault menu, by its words. */
  const choose = (m: Mobile, manager: Mobile, cliloc: number): void => {
    const entry = vaults()
      .menu(being(m), being(manager))
      .find((one) => one.cliloc === cliloc);
    assert.ok(entry, `no menu entry ${cliloc}`);
    assert.notEqual(entry.enabled, false, `menu entry ${cliloc} is greyed out`);
    entry.run();
  };
  /** Rents at a location's manager, agreeing to the rent. */
  const rentAt = (m: Mobile, location: (typeof LOCATIONS)[number]): void => {
    const manager = managerOf(location);
    s.world.relocate(m, {
      map: location.map,
      x: manager.x + 1,
      y: manager.y + 1,
      z: location.manager![2],
    });
    choose(m, manager, 1157733); // Rent Vault
    press(m, 0x7a33, 2, { switches: [1] }); // Yes, I want to do this; OK
  };
  const gold = (name: string): number => account(name).gold ?? 0;
  const tokenFor = (m: Mobile): Thing => being(m).give('vault token', 1)!;
  return {
    s,
    store,
    person,
    account,
    being,
    thing,
    vaults,
    safes,
    kinds,
    managers,
    managerOf,
    press,
    hasWindow,
    type,
    choose,
    rentAt,
    gold,
    tokenFor,
  };
}

describe("Endless Journey's account vaults", () => {
  test('laid out at the banks: stacks of four, numbered, the managers standing still, the gazebo', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const vaults = t.kinds('account vault');
    // Britain Commons' six stacks and the seven other banks' three, four high; Royal City's is for staff.
    assert.equal(vaults.length, 6 * 4 + 7 * 3 * 4);
    const commons = vaults.filter((one) => one.data?.props?.['location'] === 'britain-commons');
    assert.deepEqual(
      commons.map((one) => one.data?.props?.['index']).sort((a, b) => Number(a) - Number(b)),
      Array.from({ length: 24 }, (_, i) => i + 1),
    );
    const stack = commons.filter((one) => one.place.kind === 'world' && one.place.x === 1450);
    assert.deepEqual(
      stack.map((one) => (one.place.kind === 'world' ? one.place.z : -1)).sort((a, b) => a - b),
      [5, 9, 13, 17],
      'four high from the floor the layout says (5: on a map of no tiles, its height), each four above the last',
    );
    const delucia = vaults.filter((one) => one.data?.props?.['location'] === 'delucia');
    assert.ok(
      delucia.every((one) => one.itemId === 0x9fe8),
      "Delucia's face east",
    );
    assert.equal(t.managers().length, 8, 'a manager at each bank laid out');
    const manager = t.being(t.managerOf(COMMONS));
    assert.equal(manager.banker, true, 'a banker');
    assert.equal(manager.data['cantWalk'], true, 'who never takes a step');
    assert.match(manager.name, /the Vault Manager$/);
    const gazebo = t.kinds('auction safe');
    assert.equal(gazebo.length, 12);
    assert.ok(
      gazebo.every(
        (one) => one.itemId === 0x9c19 && one.data?.props?.['public'] === 'account-vaults',
      ),
    );
    assert.deepEqual(
      gazebo.map((one) => (one.data?.props?.['nameLine'] as { cliloc: number }).cliloc)[0],
      1158004,
    );
    assert.equal(t.vaults().place(), 0, 'nothing placed twice');
    const status = t.vaults().status();
    assert.equal(status.locations.find((one) => one.key === 'royal-city')?.vaults, 0);
    assert.equal(status.locations.find((one) => one.key === 'yew')?.free, 12);
  });

  test('not in a world before Endless Journey', async () => {
    const t = await bank('tol');
    t.s.clock.advance(2000);
    assert.equal(t.s.world.services.get('account-vaults'), undefined);
    assert.equal(t.kinds('account vault').length, 0);
  });

  test('rented for a month of gold, one at each location, shared by the account', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.rentAt(pat, COMMONS);
    assert.equal(t.gold('pat'), 4000, "a month's rent, from the bank");
    const [vault] = t.vaults().vaultsOf('pat');
    assert.ok(vault);
    assert.equal(vault.data['location'], 'britain-commons');
    assert.deepEqual(vault.data['nameLine'], {
      cliloc: 1157999,
      args: String(vault.data['index']),
    });
    assert.ok(Number(vault.data['rentDue']) - Number(vault.data['rentedAt']) === 30 * DAY);
    assert.ok(t.hasWindow(pat, 0x7a32), 'the receipt');
    assert.ok(t.hasWindow(pat, 0x7a30), 'and the Vault Actions');
    assert.ok(t.s.clilocs(pat).includes(1158065));
    assert.ok(t.s.events.some((e) => e.type === 'account-vaults.rented'));
    // Not twice at one location: the menu says so.
    const entries = t.vaults().menu(t.being(pat), t.being(t.managerOf(COMMONS)));
    assert.equal(entries.find((one) => one.cliloc === 1157733)?.enabled, false);
    assert.equal(t.vaults().rent(t.being(pat), 'britain-commons'), 1158080);
    // But at another.
    t.rentAt(pat, DELUCIA);
    assert.equal(t.vaults().vaultsOf('pat').length, 2);
    assert.equal(t.gold('pat'), 3000);
    // Another of Pat's account opens the same vault; someone of another does not.
    const alt = await t.person(2, 'Alt', 'pat', 1452, 1706);
    const sam = await t.person(3, 'Sam', 'sam', 1452, 1706, 500);
    assert.equal(t.vaults().open(t.being(alt), vault, t.being(t.managerOf(COMMONS))), undefined);
    assert.equal(t.vaults().open(t.being(sam), vault), 1061637);
    // Without the gold for it, Sam is refused.
    const manager = t.managerOf(COMMONS);
    t.s.world.relocate(sam, { map: 1, x: manager.x + 1, y: manager.y, z: 5 });
    t.choose(sam, manager, 1157733);
    assert.ok(t.s.clilocs(sam).includes(1019022), 'You do not have enough gold.');
    assert.equal(t.vaults().vaultsOf('sam').length, 0);
  });

  test('a stack laid on a floor misread (under the floor) is put right: the free ones taken away, a rented one moved into the stack with what is in it', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const [x, y, z] = COMMONS.vaults![0]!;
    const column = (): ItemRecord[] =>
      t.s.world.items.at(1, x, y).filter((item) => item.data?.kind === 'account vault');
    const height = (item: ItemRecord): number =>
      item.place.kind === 'world' && 'z' in item.place ? item.place.z : NaN;
    assert.deepEqual(
      column()
        .map(height)
        .sort((a, b) => a - b),
      [z, z + 4, z + 8, z + 12],
    );
    // A second stack under the floor, as a laying at start-up once made before the map was read.
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706);
    const strays = [0, 4, 8, 12].map((sz) => {
      const record = t.s.world.items.create(0x4142, { kind: 'world', map: 1, x, y, z: sz });
      t.s.world.items.setData(record, { ...record.data, kind: 'account vault' });
      const made = t.thing(record);
      made.set('location', 'britain-commons');
      made.set('floor', 0);
      return made;
    });
    strays[0]!.set('account', 'pat');
    const dagger = t.being(pat).give(0x0f52, 1)!;
    assert.ok(dagger.putIn(strays[0]!));
    // One of the stack, at its right height, with the misread floor saved on it.
    const kept = t.thing(column().find((item) => height(item) === z + 4)!);
    kept.set('floor', 0);
    t.vaults().place();
    assert.equal(kept.data['floor'], z, 'its floor put right where it stands');
    const left = column();
    assert.equal(left.length, 4, 'one stack again');
    assert.deepEqual(
      left.map(height).sort((a, b) => a - b),
      [z, z + 4, z + 8, z + 12],
    );
    const moved = t.s.world.items.get(strays[0]!.serial)!;
    assert.ok([z, z + 4, z + 8, z + 12].includes(height(moved)), 'the rented one in the stack');
    assert.equal(t.thing(moved).data['floor'], z);
    assert.equal(t.thing(dagger.serial).container?.serial, moved.serial, 'with the dagger in it');
    for (const stray of strays.slice(1))
      assert.equal(t.s.world.items.get(stray.serial), undefined, 'the free strays gone');
    // And it opens from its manager, its renter brought before it.
    assert.equal(
      t.vaults().open(t.being(pat), t.thing(moved), t.being(t.managerOf(COMMONS))),
      undefined,
    );
  });
  test('a criminal may not rent nor open', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.rentAt(pat, COMMONS);
    const [vault] = t.vaults().vaultsOf('pat');
    t.being(pat).setCriminal(true);
    assert.equal(t.vaults().open(t.being(pat), vault!, t.being(t.managerOf(COMMONS))), 1158195);
    assert.equal(t.vaults().rent(t.being(pat), 'delucia'), 1158195);
    const entries = t.vaults().menu(t.being(pat), t.being(t.managerOf(COMMONS)));
    assert.equal(entries.find((one) => one.cliloc === 1157734)?.enabled, false);
  });

  test("the receipt's chest brings its renter to the vault, but not out of a fight with another player", async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.rentAt(pat, COMMONS);
    assert.ok(t.hasWindow(pat, 0x7a32), 'the receipt');
    t.s.world.relocate(pat, { map: pat.map, x: pat.x + 30, y: pat.y, z: pat.z });
    const far = { x: pat.x, y: pat.y };
    t.being(pat).quarrels.aggressed.set(900, {
      at: t.s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'someone',
      player: true,
    });
    t.press(pat, 0x7a32, 1);
    assert.ok(t.s.clilocs(pat).includes(1005564), 'Wouldst thou flee during the heat of battle??');
    assert.deepEqual({ x: pat.x, y: pat.y }, far, 'and stays where they are');
    // A fight with a monster holds no one.
    const kim = await t.person(2, 'Kim', 'kim', 1452, 1706, 5000);
    t.rentAt(kim, COMMONS);
    const [vault] = t.vaults().vaultsOf('kim');
    assert.ok(vault?.spot);
    t.s.world.relocate(kim, { map: kim.map, x: kim.x + 30, y: kim.y, z: kim.z });
    t.being(kim).quarrels.aggressed.set(901, {
      at: t.s.scripts.engine.now(),
      criminal: false,
      canReport: false,
      name: 'an orc',
      player: false,
    });
    t.press(kim, 0x7a32, 1);
    assert.ok(
      Math.max(Math.abs(kim.x - vault.spot.x), Math.abs(kim.y - vault.spot.y)) <= 2,
      'brought beside the vault',
    );
  });

  test("opened from the manager: beside it, with the bank box, the count said; an Endless Journey account's click moves from the bank, a full account's does not", async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    // A full account's vault opens with the bank box, but its click moves nothing (1158007: only Endless Journey accounts').
    const kim = await t.person(2, 'Kim', 'kim', 1452, 1706, 5000);
    t.rentAt(kim, COMMONS);
    t.s.world.relocate(kim, { map: 1, x: 1460, y: 1708, z: 5 });
    t.choose(kim, t.managerOf(COMMONS), 1157734); // Open Vault
    assert.ok(kim.bankOpenAt, "a full account's bank box opens with its vault");
    assert.equal(t.hasWindow(kim, 0x7a35), false, 'no window of where a click moves to');
    const kept = t.being(kim).bankBox.add(0x108a)!;
    assert.equal(t.vaults().clicked(t.being(kim), kept.serial), false);
    assert.equal(kept.container?.serial, t.being(kim).bankBox.serial);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.store.setKind(t.account('pat'), 'endless');
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    t.s.world.relocate(pat, { map: 1, x: 1460, y: 1708, z: 5 });
    t.choose(pat, t.managerOf(COMMONS), 1157734); // Open Vault
    const spot = vault.spot!;
    assert.ok(
      Math.max(Math.abs(pat.x - spot.x), Math.abs(pat.y - spot.y)) <= 1,
      'brought beside the vault',
    );
    const opened = t.s.packets(pat, 0x24).map((p) => [p.readUInt32BE(1), p.readUInt16BE(5)]);
    assert.ok(
      opened.some(([serial, gump]) => serial === vault.serial && gump === 0x49),
      "the vault opens as a wooden chest's window",
    );
    assert.ok(pat.bankOpenAt, 'and the bank box with it');
    assert.ok(t.s.clilocs(pat).includes(1158644), 'Vault container has ~1_VAL~ items');
    assert.ok(t.hasWindow(pat, 0x7a35), 'the window that says where a click moves to');
    // A click on something in the bank box puts it in the vault.
    const box = t.being(pat).bankBox;
    const ring = box.add(0x108a)!;
    assert.equal(t.vaults().clicked(t.being(pat), ring.serial), true);
    assert.equal(ring.container?.serial, vault.serial);
    assert.ok(t.s.clilocs(pat).includes(1158471), 'An item has been placed in your vault.');
    // A pile asks how many.
    const pile = box.add(0x0f7a, 50, { apart: true })!;
    t.vaults().clicked(t.being(pat), pile.serial);
    t.type(pat, '20');
    const moved = vault.contents().find((one) => one.graphic === 0x0f7a);
    assert.equal(moved?.amount, 20);
    assert.equal(pile.amount, 30);
    // Toggled, a click goes to the backpack.
    t.press(pat, 0x7a35, 1);
    const pen = box.add(0x0fbf)!;
    t.vaults().clicked(t.being(pat), pen.serial);
    assert.equal(pen.container?.serial, t.being(pat).pack!.serial);
    // A step away ends it.
    t.s.world.relocate(pat, { map: 1, x: pat.x + 1, y: pat.y, z: pat.z });
    t.s.scripts.stepped(pat);
    const later = box.add(0x0fbf)!;
    assert.equal(t.vaults().clicked(t.being(pat), later.serial), false);
  });

  test('an amount answered after stepping away moves nothing; leaving the game ends the moving', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.store.setKind(t.account('pat'), 'endless');
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    t.choose(pat, t.managerOf(COMMONS), 1157734); // Open Vault
    const box = t.being(pat).bankBox;
    // Asked how many of a pile, they step away before answering: the pile stays in the bank.
    const pile = box.add(0x0f7a, 50, { apart: true })!;
    assert.equal(t.vaults().clicked(t.being(pat), pile.serial), true);
    t.s.world.relocate(pat, { map: 1, x: pat.x + 1, y: pat.y, z: pat.z });
    t.s.scripts.stepped(pat);
    t.type(pat, '20');
    assert.equal(pile.amount, 50);
    assert.equal(pile.container?.serial, box.serial);
    assert.equal(
      vault.contents().some((one) => one.graphic === 0x0f7a),
      false,
    );
    // Opened again, and they leave the game: back at the same spot, a click moves nothing.
    t.choose(pat, t.managerOf(COMMONS), 1157734);
    const ring = box.add(0x108a)!;
    t.s.world.events.emit('player.leave', { serial: pat.serial, name: pat.name });
    assert.equal(t.vaults().clicked(t.being(pat), ring.serial), false);
    assert.equal(ring.container?.serial, box.serial);
  });

  test('125 items, and nobody of another account takes or puts', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    const sam = await t.person(2, 'Sam', 'sam', 1452, 1706);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const spot = vault.spot!;
    for (let i = 0; i < 125; i++) vault.add(0x108a, 1, { apart: true });
    const one = t.being(pat).pack!.add(0x108a, 1, { apart: true })!;
    assert.equal(vault.canHold(one), false, 'full at 125');
    vault.contents()[0]!.remove();
    assert.equal(vault.canHold(one), true);
    // Sam, beside it, lifts nothing out and puts nothing in.
    t.s.world.relocate(sam, { map: 1, x: spot.x, y: spot.y + 1, z: 5 });
    const inside = vault.contents()[0]!;
    assert.notEqual(
      lift(t.s.world, sam, inside.serial, 1),
      undefined,
      "Sam cannot lift from Pat's vault",
    );
    const own = t.being(sam).pack!.add(0x108a, 1, { apart: true })!;
    assert.equal(lift(t.s.world, sam, own.serial, 1), undefined);
    drop(t.s.world, sam, own.serial, 0xffff, 0xffff, 0, vault.serial);
    assert.notEqual(own.container?.serial, vault.serial, 'nor put into it');
    // Pat, beside it, does both.
    t.s.world.relocate(pat, { map: 1, x: spot.x, y: spot.y + 1, z: 5 });
    assert.equal(lift(t.s.world, pat, inside.serial, 1), undefined);
    drop(t.s.world, pat, inside.serial, 0xffff, 0xffff, 0, t.being(pat).pack!.serial);
    assert.equal(inside.container?.serial, t.being(pat).pack!.serial);
  });

  test('the rent account: in thousands, to its most, out again', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 20000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    t.press(pat, 0x7a30, 1); // Deposit Gold into Vault Rent Account
    assert.ok(t.s.clilocs(pat).includes(1155865));
    t.type(pat, '1500');
    assert.ok(t.s.clilocs(pat).includes(1158009), 'a multiple of 1000 gold');
    t.press(pat, 0x7a30, 1);
    t.type(pat, '2,000');
    assert.equal(vault.data['balance'], 2000);
    assert.equal(t.gold('pat'), 20000 - 1000 - 2000);
    assert.equal(t.vaults().deposit(t.being(pat), vault, 5000), 1155867, 'no more than 6,000');
    assert.equal(t.vaults().deposit(t.being(pat), vault, 4000), undefined);
    t.press(pat, 0x7a30, 2); // Withdraw
    t.type(pat, '3000');
    assert.equal(vault.data['balance'], 3000);
    assert.equal(t.gold('pat'), 20000 - 1000 - 6000 + 3000);
    assert.equal(t.vaults().withdraw(t.being(pat), vault, 4000), 1155867, 'not more than it holds');
  });

  test('month by month, then past due, then paid again', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 20000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    t.vaults().deposit(t.being(pat), vault, 1000);
    const due = Number(vault.data['rentDue']);
    at(due + 1000, () => t.vaults().tick());
    assert.equal(vault.data['balance'], undefined, "a month's rent from the rent account");
    assert.equal(vault.data['rentDue'], due + 30 * DAY);
    assert.equal(vault.data['pastDue'], undefined);
    at(due + 30 * DAY + 1000, () => t.vaults().tick());
    assert.equal(
      vault.data['pastDue'],
      due + 30 * DAY + 1000 + 168 * HOUR,
      'past due for 168 hours',
    );
    const mail = t.s.world.scriptData.get('new-magincia')?.get(`messages:${pat.serial}`) as {
      title: number;
      body: number;
      args: string;
    }[];
    assert.equal(mail?.at(-1)?.body, 1158041);
    assert.equal(mail?.at(-1)?.title, 1158081);
    assert.equal(mail?.at(-1)?.args, '#1011028');
    assert.equal(
      t.s.world.scriptData.get('new-magincia')?.get(`messages:${pat.serial}`) !== undefined,
      true,
    );
    // Paid while past due: the rent is charged, a month from then.
    const now = due + 31 * DAY;
    at(now, () => t.vaults().deposit(t.being(pat), vault, 1000));
    assert.equal(vault.data['pastDue'], undefined);
    assert.equal(vault.data['rentDue'], now + 30 * DAY);
  });

  test('a token: redeemed to three, and spent before gold', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 0);
    for (let i = 0; i < 3; i++) t.s.scripts.use(pat, t.s.world.items.get(t.tokenFor(pat).serial)!);
    assert.ok(t.s.clilocs(pat).includes(1158193));
    const fourth = t.tokenFor(pat);
    t.s.scripts.use(pat, t.s.world.items.get(fourth.serial)!);
    assert.ok(t.s.clilocs(pat).includes(1158194), 'no more than three');
    assert.ok(fourth.exists);
    assert.deepEqual(t.vaults().status().tokens, [{ account: 'pat', tokens: 3 }]);
    // No gold, but a token: the rent is the token.
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    assert.ok(vault);
    assert.deepEqual(t.vaults().status().tokens, [{ account: 'pat', tokens: 2 }]);
    at(Number(vault.data['rentDue']) + 1, () => t.vaults().tick());
    assert.deepEqual(t.vaults().status().tokens, [{ account: 'pat', tokens: 1 }]);
    assert.equal(vault.data['pastDue'], undefined);
    // A token bound to another account is not Sam's to use.
    const sam = await t.person(2, 'Sam', 'sam', 1452, 1706);
    const bound = t.tokenFor(sam);
    bound.set('account', 'pat');
    t.s.scripts.use(sam, t.s.world.items.get(bound.serial)!);
    assert.ok(t.s.clilocs(sam).includes(1071296));
  });

  test('claimed: its contents in a chest in the pack, the rent account back, the vault free', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 10000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    t.vaults().deposit(t.being(pat), vault, 2000);
    const ring = vault.add(0x108a)!;
    t.choose(pat, t.managerOf(COMMONS), 1157735); // Claim Vault
    t.press(pat, 0x7a34, 2, { switches: [1] });
    const chest = ring.container!;
    assert.equal(chest.kind, 'vault chest');
    assert.equal(chest.container?.serial, t.being(pat).pack!.serial, 'in the backpack');
    assert.deepEqual(chest.data['nameLine'], {
      cliloc: 1157997,
      args: String(vault.data['index']),
    });
    assert.equal(t.gold('pat'), 10000 - 1000 - 2000 + 2000, 'the rent account back to the bank');
    assert.equal(vault.data['account'], undefined);
    assert.equal(vault.data['nameLine'], undefined);
    assert.equal(t.vaults().claim(t.being(pat), vault), 1158034, 'nothing left to claim');
    // A pack that cannot take it: the chest goes to the bank box instead.
    t.rentAt(pat, COMMONS);
    const again = t.vaults().vaultsOf('pat')[0]!;
    for (let i = 0; i < 5; i++) again.add(0x108a, 1, { apart: true });
    const pack = t.being(pat).pack!;
    while (pack.canHold(again.contents()[0]!)) pack.add(0x108a, 1, { apart: true });
    const piece = again.contents()[0]!;
    assert.equal(t.vaults().claim(t.being(pat), again), undefined);
    assert.equal(piece.container?.kind, 'vault chest');
    assert.equal(
      piece.container?.container?.serial,
      t.being(pat).bankBox.serial,
      'in the bank box',
    );
    assert.equal(again.data['account'], undefined);
  });

  test('a token redeemed, or given by staff, pays a past-due vault before it lapses', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 1000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const due = Number(vault.data['rentDue']);
    at(due + 1000, () => t.vaults().tick());
    const pastDue = Number(vault.data['pastDue']);
    assert.ok(pastDue > due, 'past due');
    // Redeemed in the grace period: the rent is the token, a month from then.
    const now = due + 2 * DAY;
    at(now, () => t.s.scripts.use(pat, t.s.world.items.get(t.tokenFor(pat).serial)!));
    assert.equal(vault.data['pastDue'], undefined, 'no longer past due');
    assert.equal(vault.data['rentDue'], now + 30 * DAY);
    assert.deepEqual(t.vaults().status().tokens, []);
    // Past due again; a token given some other way is used by the next tick, not left while it lapses.
    at(now + 30 * DAY + 1000, () => t.vaults().tick());
    assert.ok(vault.data['pastDue']);
    t.s.world.scriptData.get('account-vaults')!.set('tokens:pat', 1);
    at(now + 30 * DAY + 168 * HOUR + 5000, () => t.vaults().tick());
    assert.equal(vault.data['pastDue'], undefined);
    assert.equal(vault.data['awaiting'], undefined);
    assert.equal(vault.data['account'], 'pat', 'still rented');
    // With nothing to pay it, it lapses.
    const next = Number(vault.data['rentDue']);
    at(next + 1000, () => t.vaults().tick());
    assert.ok(vault.data['pastDue']);
    at(next + 168 * HOUR + 5000, () => t.vaults().tick());
    assert.notEqual(vault.data['account'], 'pat', 'lapsed');
  });

  test('a double-click opens a vault from three tiles, not four', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const spot = vault.spot!;
    t.s.world.relocate(pat, { map: vault.map!, x: spot.x + 3, y: spot.y, z: spot.z ?? 0 });
    assert.equal(t.vaults().open(t.being(pat), vault), undefined);
    t.s.world.relocate(pat, { map: vault.map!, x: spot.x + 4, y: spot.y, z: spot.z ?? 0 });
    assert.equal(t.vaults().open(t.being(pat), vault), 1158510);
  });

  test('unpaid: auctioned at the gazebo; won, the commodities deeded, claimed into the pack', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 10000);
    const sam = await t.person(2, 'Sam', 'sam', 1466, 1721, 100000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const ring = vault.add(0x108a)!;
    const ingots = vault.add(0x1bf2, 40)!;
    const due = Number(vault.data['rentDue']);
    at(due + 1, () => t.vaults().tick());
    at(due + 168 * HOUR + 2, () => t.vaults().tick());
    assert.equal(vault.data['account'], undefined, 'the vault is free');
    assert.equal(vault.contents().length, 0);
    const chest = ring.container!;
    assert.equal(chest.kind, 'vault chest');
    const safe = t.thing(
      t
        .vaults()
        .status()
        .auctionVaults.find((one) => !one.free)!.serial,
    );
    const auction = t.safes().auctionOf(safe);
    assert.equal(auction.item, chest.serial);
    assert.equal(auction.current, 1000, 'from 1,000');
    assert.equal(Number(auction.endsAt) - Number(auction.startedAt), 8 * HOUR, 'for eight hours');
    const mail = t.s.world.scriptData.get('new-magincia')?.get(`messages:${pat.serial}`) as {
      body: number;
    }[];
    assert.equal(mail.at(-1)?.body, 1158053);
    // Vault Contents, to look at only.
    const contents = t.vaults().thingMenu(t.being(sam), chest);
    assert.deepEqual(
      contents.map((one) => one.cliloc),
      [1158005],
    );
    contents[0]!.run();
    assert.ok(t.hasWindow(sam, 0x7a36));
    t.s.world.relocate(sam, { map: 1, x: safe.spot!.x, y: safe.spot!.y + 1, z: 0 });
    assert.notEqual(lift(t.s.world, sam, ring.serial, 1), undefined, 'nothing lifted from it');
    // Sam bids and wins.
    assert.equal(t.safes().placeBid(safe, t.being(sam), 2500), true);
    assert.equal(t.gold('sam'), 100000 - 2500);
    t.safes().endNow(safe);
    assert.equal(t.safes().auctionOf(safe).winner?.serial, sam.serial);
    const won = t.s.world.scriptData.get('new-magincia')?.get(`messages:${sam.serial}`) as {
      body: number;
    }[];
    assert.equal(won.at(-1)?.body, 1158078, '...or it will be lost');
    t.safes().useSafe(safe, t.being(sam));
    assert.equal(chest.container?.serial, t.being(sam).pack!.serial, 'into the pack');
    assert.equal(t.gold('sam'), 100000 - 1000, 'paid the price, its change given back');
    assert.equal(ingots.exists, false, 'the ingots are a commodity deed now');
    const deed = chest.contents().find((one) => one.kind === 'commodity deed');
    assert.equal((deed?.data['commodity'] as { amount: number }).amount, 40);
    assert.equal(t.safes().auctionOf(safe).item, undefined, 'the auction vault is free again');
  });

  test('a winner who cannot carry it: kept three hours, into the pack as room is made, else lost', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 10000);
    const sam = await t.person(2, 'Sam', 'sam', 1466, 1721, 100000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    for (let i = 0; i < 3; i++) vault.add(0x108a, 1, { apart: true });
    const due = Number(vault.data['rentDue']);
    at(due + 1, () => t.vaults().tick());
    at(due + 168 * HOUR + 2, () => t.vaults().tick());
    const safe = t.thing(
      t
        .vaults()
        .status()
        .auctionVaults.find((one) => !one.free)!.serial,
    );
    const chest = t.thing(Number(t.safes().auctionOf(safe).item));
    t.s.world.relocate(sam, { map: 1, x: safe.spot!.x, y: safe.spot!.y + 1, z: 0 });
    t.safes().placeBid(safe, t.being(sam), 1000);
    t.safes().endNow(safe);
    const pack = t.being(sam).pack!;
    const filler: Thing[] = [];
    while (pack.fits(0x108a, 1)) filler.push(pack.add(0x108a, 1, { apart: true })!);
    t.safes().useSafe(safe, t.being(sam));
    assert.ok(t.s.clilocs(sam).includes(1158079));
    assert.equal(chest.hidden, true, 'put by');
    assert.equal(t.vaults().status().storage.length, 1);
    // Room for one: one goes.
    filler.pop()!.remove();
    const now = Date.now();
    at(now + 60_000, () => t.vaults().tick());
    assert.equal(chest.contents().length, 2);
    // Three hours on, what is left is lost.
    at(now + 3 * HOUR + 1, () => t.vaults().tick());
    assert.equal(chest.exists, false);
    assert.equal(t.vaults().status().storage.length, 0);
    assert.ok(
      t.s.events.some((e) => e.type === 'account-vaults.lost' && e.data['why'] === 'storage'),
    );
  });

  test('nobody bids: lost; no auction vault free: it waits, and cannot be claimed', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 10000);
    t.rentAt(pat, COMMONS);
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const ring = vault.add(0x108a)!;
    const due = Number(vault.data['rentDue']);
    at(due + 1, () => t.vaults().tick());
    at(due + 168 * HOUR + 2, () => t.vaults().tick());
    const safe = t.thing(
      t
        .vaults()
        .status()
        .auctionVaults.find((one) => !one.free)!.serial,
    );
    t.safes().endNow(safe);
    assert.equal(ring.exists, false, 'nobody bid: it is lost');
    // Every auction vault busy: the next unpaid vault waits.
    for (const one of t.vaults().status().auctionVaults) {
      const s = t.thing(one.serial);
      const filler = t.s.scripts.thing(
        t.s.world.items.create(0x0e42, { kind: 'world', map: 1, x: 1, y: 1, z: 0 }),
      );
      (
        t.s.world.services.get('auction-safe') as unknown as {
          startPublic(safe: Thing, thing: Thing, o: object): boolean;
        }
      ).startPublic(s, filler, { startBid: 1, minutes: 1_000_000, description: '' });
    }
    t.rentAt(pat, COMMONS);
    const next = t.vaults().vaultsOf('pat')[0]!;
    next.add(0x108a);
    const due2 = Number(next.data['rentDue']);
    at(due2 + 1, () => t.vaults().tick());
    at(due2 + 168 * HOUR + 2, () => t.vaults().tick());
    assert.equal(next.data['awaiting'], true);
    assert.equal(next.data['account'], 'pat');
    assert.equal(t.vaults().claim(t.being(pat), next), 1158146);
  });

  test('a free vault double-clicked offers it; staff look in any', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.store.setKind(t.account('pat'), 'endless');
    const free = t
      .kinds('account vault')
      .find(
        (one) =>
          one.data?.props?.['location'] === 'britain-commons' && one.data?.props?.['index'] === 7,
      )!;
    t.vaults().useVault(t.thing(free), t.being(pat));
    t.press(pat, 0x7a33, 2, { switches: [1] });
    assert.equal(t.vaults().vaultsOf('pat')[0]?.serial, free.serial, 'the one double-clicked');
    // Opened again, the earlier window's going does not end the clicking.
    const vault = t.thing(free);
    t.vaults().open(t.being(pat), vault, t.being(t.managerOf(COMMONS)));
    t.vaults().open(t.being(pat), vault, t.being(t.managerOf(COMMONS)));
    const ring = t.being(pat).bankBox.add(0x108a)!;
    assert.equal(t.vaults().clicked(t.being(pat), ring.serial), true);
    // Staff look into a vault that is not theirs.
    const gm = await t.person(9, 'Gm', 'gm', vault.spot!.x, vault.spot!.y + 1);
    gm.accessLevel = 2;
    t.vaults().useVault(vault, t.being(gm));
    assert.ok(
      t.s.packets(gm, 0x24).some((p) => p.readUInt32BE(1) === vault.serial),
      'its window opens to staff',
    );
  });

  test('the API: the world read, a character read, and the staff actions', async () => {
    const t = await bank();
    t.s.clock.advance(2000);
    const pat = await t.person(1, 'Pat', 'pat', 1452, 1706, 5000);
    t.rentAt(pat, COMMONS);
    const api = buildApi({
      ctx: {
        world: t.s.world,
        scripts: t.s.scripts,
        npcs: t.s.npcs,
        combat: t.s.combat,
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
    const world = (await api.reads['/api/world']!('boss', new URLSearchParams())) as {
      accountVaults: { vaults: unknown[]; locations: unknown[] };
    };
    assert.equal(world.accountVaults.vaults.length, 6 * 4 + 7 * 3 * 4);
    assert.equal(world.accountVaults.locations.length, 9);
    const read = api.reads['/api/character']!('boss', new URLSearchParams({ serial: '1' })) as {
      accountVaults: { vaults: { location: string }[]; tokens: number };
    };
    assert.equal(read.accountVaults.vaults[0]?.location, 'britain-commons');
    const vault = t.vaults().vaultsOf('pat')[0]!;
    const post = async (body: Record<string, unknown>): Promise<unknown> =>
      api.actions['/api/world/account-vaults']!.run(body as never, 'boss');
    assert.match(
      String(await post({ action: 'balance', vault: vault.serial, balance: 3000 })),
      /3,000/,
    );
    assert.equal(vault.data['balance'], 3000);
    await post({ action: 'due', vault: vault.serial, days: 2 });
    assert.ok(Math.abs(Number(vault.data['rentDue']) - (Date.now() + 2 * DAY)) < 5000);
    await post({ action: 'past-due', vault: vault.serial });
    assert.ok(vault.data['pastDue']);
    // Tokens given to an account with a past-due vault: one pays the rent.
    assert.match(String(await post({ action: 'tokens', account: 'pat', tokens: 2 })), /1 paid/);
    assert.deepEqual(t.vaults().status().tokens, [{ account: 'pat', tokens: 1 }]);
    assert.equal(vault.data['pastDue'], undefined);
    vault.add(0x108a);
    await post({ action: 'release', vault: vault.serial });
    assert.equal(vault.data['account'], undefined);
    const box = t.being(pat).bankBox;
    assert.ok(
      box.contents().some((one) => one.kind === 'vault chest'),
      "in the first character's bank",
    );
    const other = t.kinds('account vault').find((one) => !one.data?.props?.['account'])!;
    await post({ action: 'assign', vault: other.serial, account: 'pat', days: 5 });
    assert.equal(t.thing(other).data['account'], 'pat');
    await assert.rejects(
      post({ action: 'assign', vault: other.serial, account: 'pat' }),
      /rented already/,
    );
    await assert.rejects(
      post({ action: 'balance', vault: 123456789, balance: 1 }),
      /no account vault/,
    );
    await assert.rejects(post({ action: 'nonsense' }), /Say the action/);
    const taken = String(await post({ action: 'remove' }));
    assert.match(taken, /Took away/);
    assert.equal(t.managers().length, 0);
    assert.equal(
      t.kinds('account vault').filter((one) => one.data?.props?.['account']).length,
      1,
      'the rented one stays',
    );
  });
});
