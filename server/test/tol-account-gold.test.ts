import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter, clientVersion, readGump } from '@uojs/protocol';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { AccountStore, sharedOf, type AccountRecord } from '../src/accounts/account-store.ts';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump, answerPrompt } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { scene } from './support/scene.ts';
import { TEST_MAPS } from './support/terrain.ts';
import { testRoles } from './support/roles.ts';

/**
 * Time of Legends' account gold (Publish 90): the currency account each
 * account shares on a shard, against High Seas' plain gold before it; the
 * bank's conversion, payments and deposits, the banker, platinum, the Bank
 * Actions window and the secure account; the account store and the save;
 * and the secure trade's gold and platinum for a 7.0.45.65 client.
 */

const GOLD = 0x0eed,
  CHECK = 0x14f0,
  BAG = 0x0e76;
const PLATINUM = 1_000_000_000;
const TOL_CLIENT = clientVersion(7, 0, 45, 65);

interface Bank {
  balance(who: Being): number;
  takeFromBank(who: Being, amount: number): boolean;
  depositInBank(who: Being, amount: number): number;
}
interface Gold {
  balance(who: Being): number;
  secure(who: Being): number;
  deposit(who: Being, amount: number, why: string): boolean;
}

async function world(era: EraKey) {
  const s = scene();
  // Gold piles up, as the client's own files have it.
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD
      ? { layer: 0, container: false, stackable: true }
      : graphic === BAG
        ? { layer: 0, container: true, stackable: false }
        : traits(graphic);
  // Accounts as a server keeps them: each character on one of its own.
  const store = new AccountStore([], () => undefined);
  const accountOf = new Map<number, string>();
  s.scripts.attach({
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accounts: (name) =>
        (store.get(name)?.characters ?? []).filter((one): one is number => one !== null),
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
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const banker = s.npcs.spawn('banker', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const being = (m: Mobile): Being => s.scripts.being(m);
  /** A player on an account of their own, with a client of a version. */
  const player = async (serial: number, name: string, x = 30, y = 30, version = TOL_CLIENT) => {
    const m = s.person(serial, name, x, y);
    m.client = { ...m.client!, version };
    await store.createAccount(name.toLowerCase(), 'secret');
    const account = store.get(name.toLowerCase())!;
    account.characters[0] = serial;
    accountOf.set(serial, account.username);
    return m;
  };
  const account = (m: Mobile): AccountRecord => store.get(accountOf.get(m.serial)!)!;
  const boxOf = (m: Mobile): ItemRecord => {
    void being(m).bankBox;
    return s.world.items.equippedOn(m.serial, 0x1d)!;
  };
  const inBox = (m: Mobile, graphic: number): ItemRecord[] =>
    s.world.items.childrenOf(boxOf(m).serial).filter((item) => item.itemId === graphic);
  /** Puts something in the bank by hand: lifted from the pack and dropped into the open box. */
  const bankIt = (m: Mobile, item: ItemRecord): void => {
    s.say(m, 'bank');
    lift(s.world, m, item.serial, item.amount);
    drop(s.world, m, item.serial, 50, 50, 0, boxOf(m).serial);
  };
  const heard = (m: Mobile): string[] =>
    s.packets(m, 0xae).map((p) =>
      Buffer.from(p.subarray(48, p.length - 2))
        .swap16()
        .toString('utf16le'),
    );
  /** The client's own words someone heard, by number, with what fills their blanks (0xC1). */
  const clilocArgs = (m: Mobile, cliloc: number): string[] =>
    s
      .packets(m, 0xc1)
      .filter((p) => p.readUInt32BE(14) === cliloc)
      .map((p) => p.subarray(48, p.length - 2).toString('utf16le'));
  const bank = (): Bank => s.world.services.get('trade') as unknown as Bank;
  const gold = (): Gold => s.world.services.get('account-gold') as unknown as Gold;
  const pressGump = (m: Mobile, kind: number, button: number): void => {
    const found = [...m.gumps.entries()].filter(([, open]) => open.typeId === kind).at(-1);
    assert.ok(found, `${m.name} has no window of kind ${kind} open`);
    answerGump(m, found[0], found[1].typeId, { button, switches: [], text: new Map() });
  };
  const type = (m: Mobile, text: string): void => {
    const asked = m.promptRequest;
    assert.ok(asked, `${m.name} has not been asked to type anything`);
    answerPrompt(m, m.serial, asked.id, true, text);
  };
  return {
    s,
    store,
    banker,
    being,
    player,
    account,
    boxOf,
    inBox,
    bankIt,
    heard,
    clilocArgs,
    bank,
    gold,
    pressGump,
    type,
  };
}

/** The Bank Actions window's kind, and its buttons in order. */
const BANK_ACTIONS = 0x5000 + 0x7a01;
const HELP = 1,
  DEPOSIT = 2,
  WITHDRAW = 3;

describe('account gold: the bank before and from Time of Legends', () => {
  test('before Time of Legends, gold put in the bank stays coins, and bankers write checks', async () => {
    const { s, player, account, inBox, bankIt, heard } = await world('hs');
    const ann = await player(1, 'Ann');
    bankIt(ann, s.give(ann, GOLD, 6000));
    assert.equal(
      inBox(ann, GOLD).reduce((sum, one) => sum + one.amount, 0),
      6000,
    );
    assert.equal(account(ann).gold, undefined, 'no account gold');
    s.say(ann, 'check 5000');
    assert.match(heard(ann).at(-1)!, /placed a check in the amount of: 5000/);
    assert.equal(s.world.trades.goldOffered(ann), undefined, 'in no trade');
  });

  test('from Time of Legends, gold and checks put in the bank, however deep, go into the account', async () => {
    const { s, player, account, inBox, bankIt, clilocArgs, being, gold } = await world('tol');
    const ann = await player(1, 'Ann');
    bankIt(ann, s.give(ann, GOLD, 6000));
    assert.equal(account(ann).gold, 6000);
    assert.equal(inBox(ann, GOLD).length, 0, 'the coins are gone into it');
    assert.deepEqual(clilocArgs(ann, 1042763), ['6,000']);
    // A check, and a bag with coins in it.
    const check = s.scripts.createItem('bank check', {
      kind: 'container',
      parent: s.world.items.equippedOn(ann.serial, 21)!.serial,
      x: 5,
      y: 5,
    })!;
    s.scripts.thing(check).set('worth', 25000);
    bankIt(ann, check);
    const bag = s.give(ann, BAG);
    s.world.items.create(GOLD, { kind: 'container', parent: bag.serial, x: 1, y: 1 }, 700);
    bankIt(ann, bag);
    assert.equal(account(ann).gold, 31700);
    assert.equal(s.world.items.childrenOf(bag.serial).length, 0, 'the bag stays, empty');
    assert.equal(inBox(ann, CHECK).length, 0);
    // Gold in the pack stays coins.
    s.give(ann, GOLD, 100);
    assert.equal(being(ann).gold, 100);
    assert.equal(gold().balance(being(ann)), 31700);
  });

  test("opening the bank puts in the coins and checks already there, and shows the account's window", async () => {
    const { s, player, account, boxOf, being, clilocArgs, pressGump } = await world('tol');
    const ann = await player(1, 'Ann');
    // What the box held before the change: coins and a check.
    s.world.items.create(GOLD, { kind: 'container', parent: boxOf(ann).serial, x: 1, y: 1 }, 900);
    const check = s.scripts.createItem('bank check', {
      kind: 'container',
      parent: boxOf(ann).serial,
      x: 1,
      y: 1,
    })!;
    s.scripts.thing(check).set('worth', 2_000_000_000);
    s.say(ann, 'bank');
    assert.equal(account(ann).gold, 2_000_000_900);
    assert.deepEqual(clilocArgs(ann, 1042763), ['2,000,000,900']);
    const window = [...ann.gumps.values()].find((open) => open.typeId === BANK_ACTIONS);
    assert.ok(window, 'the Bank Actions window');
    // The help.
    pressGump(ann, BANK_ACTIONS, HELP);
    assert.ok([...ann.gumps.values()].some((open) => open.typeId === 0x5000 + 0x7a02));
    void being;
  });

  test('the Bank Actions window, while it is open, shows the gold as it comes into the account and goes out of it', async () => {
    const { s, player, being, gold, boxOf, pressGump, type } = await world('tol');
    const ann = await player(1, 'Ann');
    gold().deposit(being(ann), 1000, 'test');
    /** The windows of the kind Ann was sent since last asked: the totals each showed, gold then platinum then the secure account. */
    let read = 0;
    const shown = (): string[][] => {
      const windows = [0xb0, 0xdd]
        .flatMap((id) => s.packets(ann, id))
        .map((packet) => readGump(packet))
        .filter((window) => window.typeId === BANK_ACTIONS);
      const fresh = windows.slice(read).map((window) => [...window.lines]);
      read = windows.length;
      return fresh;
    };
    const open = (): number =>
      [...ann.gumps.values()].filter((window) => window.typeId === BANK_ACTIONS).length;
    s.say(ann, 'bank');
    assert.deepEqual(shown(), [['1,000', '0', '0']]);
    // Coins put in the box go into the account, and the window is shown again with the new total: once, however many piles.
    const bag = s.give(ann, BAG);
    s.world.items.create(GOLD, { kind: 'container', parent: bag.serial, x: 1, y: 1 }, 300);
    s.world.items.create(GOLD, { kind: 'container', parent: bag.serial, x: 9, y: 9 }, 200);
    lift(s.world, ann, bag.serial, 1);
    drop(s.world, ann, bag.serial, 50, 50, 0, boxOf(ann).serial);
    assert.deepEqual(shown(), [], 'not before the putting in is done');
    s.clock.advance(50);
    assert.deepEqual(shown(), [['1,500', '0', '0']]);
    assert.equal(open(), 1, 'one window, not two');
    // Gold handed over by the banker comes out of it.
    s.say(ann, 'withdraw 300');
    s.clock.advance(50);
    assert.deepEqual(shown(), [['1,200', '0', '0']]);
    // Moved to the secure account through the window's own button: shown once, by the window itself.
    pressGump(ann, BANK_ACTIONS, DEPOSIT);
    type(ann, '200');
    s.clock.advance(50);
    assert.deepEqual(shown(), [['1,000', '0', '200']]);
    // Closed, it is not shown again when the gold changes.
    pressGump(ann, BANK_ACTIONS, 0);
    gold().deposit(being(ann), 50, 'test');
    s.clock.advance(50);
    assert.deepEqual([shown(), open()], [[], 0]);
    // One who leaves the game with it open is not shown it again when their gold next changes.
    s.say(ann, 'bank');
    assert.equal(shown().length, 1);
    s.world.events.emit('player.leave', { serial: ann.serial, name: ann.name });
    gold().deposit(being(ann), 50, 'test');
    s.clock.advance(50);
    assert.deepEqual(shown(), []);
  });

  test('the banker says the balance in platinum and gold, and writes no checks', async () => {
    const { s, player, gold, being, clilocArgs, heard } = await world('tol');
    const ann = await player(1, 'Ann');
    gold().deposit(being(ann), 1_500_000_000, 'test');
    s.say(ann, 'balance');
    assert.deepEqual(clilocArgs(ann, 1155855), ['1\t500,000,000']);
    assert.deepEqual(clilocArgs(ann, 1155848), ['0']);
    s.say(ann, 'check 5000');
    assert.match(heard(ann).at(-1)!, /no longer offer a checking service/);
  });

  test("what is paid from the bank comes from the account first, then the box's coins and checks, all or nothing", async () => {
    const { s, player, account, boxOf, inBox, being, bank, gold } = await world('tol');
    const ann = await player(1, 'Ann');
    gold().deposit(being(ann), 500, 'test');
    // Coins left in the box from before (not yet opened).
    s.world.items.create(GOLD, { kind: 'container', parent: boxOf(ann).serial, x: 1, y: 1 }, 600);
    assert.equal(bank().balance(being(ann)), 1100);
    assert.equal(bank().takeFromBank(being(ann), 2000), false);
    assert.deepEqual([account(ann).gold, inBox(ann, GOLD)[0]?.amount], [500, 600], 'nothing taken');
    assert.equal(bank().takeFromBank(being(ann), 1000), true);
    assert.deepEqual([account(ann).gold, inBox(ann, GOLD)[0]?.amount], [undefined, 100]);
    // Paid into the bank, into the account.
    assert.equal(bank().depositInBank(being(ann), 3_000_000), 3_000_000);
    assert.equal(account(ann).gold, 3_000_000);
    assert.equal(inBox(ann, CHECK).length, 0, 'no checks written');
  });

  test('a banker hands over gold from the account', async () => {
    const { s, player, account, being, gold } = await world('tol');
    const ann = await player(1, 'Ann');
    gold().deposit(being(ann), 70000, 'test');
    s.say(ann, 'withdraw 60000');
    assert.equal(being(ann).gold, 60000);
    assert.equal(account(ann).gold, 10000);
  });

  test('the secure account takes from the bank, up to a hundred million, and gives back to the account', async () => {
    const { player, account, being, gold, pressGump, type, s, clilocArgs } = await world('tol');
    const ann = await player(1, 'Ann');
    gold().deposit(being(ann), 150_000_000, 'test');
    s.say(ann, 'bank');
    pressGump(ann, BANK_ACTIONS, DEPOSIT);
    type(ann, '120000000');
    assert.ok(s.clilocs(ann).includes(1155867), 'more than it holds is refused');
    assert.equal(gold().secure(being(ann)), 0);
    pressGump(ann, BANK_ACTIONS, DEPOSIT);
    type(ann, '100,000,000');
    assert.equal(gold().secure(being(ann)), 100_000_000);
    assert.equal(account(ann).gold, 50_000_000);
    assert.deepEqual(clilocArgs(ann, 1155856), ['100,000,000']);
    pressGump(ann, BANK_ACTIONS, WITHDRAW);
    type(ann, '40000000');
    assert.equal(gold().secure(being(ann)), 60_000_000);
    assert.equal(account(ann).gold, 90_000_000);
    pressGump(ann, BANK_ACTIONS, WITHDRAW);
    type(ann, 'lots');
    assert.equal(gold().secure(being(ann)), 60_000_000);
    // The secure account is the character's own.
    assert.equal(being(ann).saved['secureGold'], 60_000_000);
  });

  test("the account gold is each shard's own: it is not shared with the login service, and is kept as the service changes the account", async () => {
    const { store } = await world('tol');
    await store.createAccount('bob', 'secret');
    const bob = store.get('bob')!;
    assert.equal(store.setGold(bob, 1234), true);
    assert.equal(store.setGold(bob, -1), false);
    assert.equal(store.setGold(bob, 1.5), false);
    assert.equal('gold' in sharedOf(bob), false, 'not sent to the service');
    // The service's copy of the account, with a gold of its own that must not be believed.
    store.share({ ...sharedOf(bob), banned: true, gold: 99 } as never);
    assert.deepEqual([store.get('bob')!.banned, store.get('bob')!.gold], [true, 1234]);
  });
});

describe('account gold through the API', () => {
  async function api(era: EraKey) {
    const w = await world(era);
    const built = buildApi({
      ctx: {
        world: w.s.world,
        scripts: w.s.scripts,
        npcs: w.s.npcs,
        combat: w.s.combat,
        accounts: w.store,
        sessions: new Map(),
        roles: testRoles(),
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
    const act = async (path: string, body: object): Promise<string> => {
      try {
        const said = await built.actions[path]!.run(body as never, 'boss');
        return typeof said === 'string' ? said : String((said as { message: string }).message);
      } catch (error) {
        return `${(error as { status?: number }).status}: ${(error as Error).message}`;
      }
    };
    return { ...w, built, act };
  }

  test("staff set and change an account's gold, its character's read shows it with their secure account, and the accounts' read too", async () => {
    const { player, act, account, built, being, events } = await api('tol').then((w) => ({
      ...w,
      events: w.s.events,
    }));
    const ann = await player(1, 'Ann');
    assert.match(
      await act('/api/accounts/gold', { account: 'ann', gold: 2 * PLATINUM }),
      /2,000,000,000 gold/,
    );
    assert.match(await act('/api/accounts/gold', { account: 'ann', add: -500 }), /1,999,999,500/);
    assert.equal(account(ann).gold, 2 * PLATINUM - 500);
    assert.match(await act('/api/accounts/gold', { account: 'ann', add: -3 * PLATINUM }), /^400/);
    assert.match(await act('/api/accounts/gold', { account: 'nobody', gold: 5 }), /^404/);
    assert.ok(events.some((e) => e.type === 'account.gold' && e.data['why'] === 'staff'));
    being(ann).save('secureGold', 1234);
    const read = built.reads['/api/character']!(
      'boss',
      new URLSearchParams({ serial: String(ann.serial) }),
    ) as { accountGold: unknown };
    assert.deepEqual(read.accountGold, {
      gold: 2 * PLATINUM - 500,
      platinum: 1,
      remainder: PLATINUM - 500,
      secure: 1234,
    });
    const listed = built.reads['/api/accounts']!('boss', new URLSearchParams()) as {
      username: string;
      gold: number | null;
    }[];
    assert.equal(listed.find((one) => one.username === 'ann')?.gold, 2 * PLATINUM - 500);
  });

  test('before Time of Legends there is no account gold to set, and none to read', async () => {
    const { player, act, built } = await api('hs');
    const ann = await player(1, 'Ann');
    assert.match(await act('/api/accounts/gold', { account: 'ann', gold: 5 }), /^409/);
    const read = built.reads['/api/character']!(
      'boss',
      new URLSearchParams({ serial: String(ann.serial) }),
    ) as { accountGold: unknown };
    assert.equal(read.accountGold, null);
    const listed = built.reads['/api/accounts']!('boss', new URLSearchParams()) as {
      gold: number | null;
    }[];
    assert.equal(listed[0]?.gold, null);
  });
});

describe('account gold in the save', () => {
  test("an account's gold is written with it and read back, and an account with none has none", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-gold-'));
    try {
      const path = join(dir, 'world.db');
      const store = SqliteStore.open(path);
      const world = new World(TEST_MAPS);
      const rich: AccountRecord = {
        username: 'Rich',
        salt: '',
        hash: '',
        banned: false,
        created: new Date(0).toISOString(),
        characters: [null, null, null, null, null],
        gold: 3 * PLATINUM + 25,
      };
      const poor: AccountRecord = { ...rich, username: 'Poor', gold: undefined };
      world.changes.account(rich);
      world.changes.account(poor);
      store.flush(world);
      store.close();
      const again = SqliteStore.open(path);
      const read = again.load(new World(TEST_MAPS));
      again.close();
      assert.deepEqual(read.map((one) => [one.username, one.gold]).sort(), [
        ['Poor', undefined],
        ['Rich', 3 * PLATINUM + 25],
      ]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('account gold in a secure trade', () => {
  async function traders(version = TOL_CLIENT) {
    const w = await world('tol');
    const ann = await w.player(1, 'Ann', 30, 30);
    const bob = await w.player(2, 'Bob', 31, 30, version);
    return { ...w, ann, bob };
  }
  /** The 0x6F packets of a kind someone was sent: their box, then the two numbers. */
  const trades = (s: ReturnType<typeof scene>, m: Mobile, kind: number) =>
    s
      .packets(m, 0x6f)
      .filter((p) => p[3] === kind)
      .map((p) => [p.readUInt32BE(4), p.readUInt32BE(8), p.readUInt32BE(12)]);

  test('"Trade" on another player opens an empty trade; each is shown their ledger, and an offer of gold and platinum is shown the other', async () => {
    const { s, ann, bob, being, gold } = await traders();
    gold().deposit(being(ann), 2 * PLATINUM + 5000, 'test');
    const trade = s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    // The menu on Bob: "Trade" is its only entry here.
    trade.chooseMenu(being(ann), bob.serial, 0);
    const offered = s.world.trades.goldOffered(ann);
    assert.deepEqual(offered, { mine: 0, theirs: 0 }, 'a trade is open');
    const box = s.world.trades.tradeOf(ann)!;
    const annBox = box.one.mobile === ann ? box.one.box : box.other.box;
    const bobBox = box.one.mobile === bob ? box.one.box : box.other.box;
    assert.deepEqual(
      trades(s, ann, 4).at(-1),
      [annBox.serial, 5000, 2],
      'the ledger: gold, platinum',
    );
    s.world.trades.offerGold(ann, annBox.serial, 1000, 1);
    assert.deepEqual(trades(s, bob, 3).at(-1), [bobBox.serial, 1000, 1]);
    assert.deepEqual(s.world.trades.goldOffered(bob), { mine: 0, theirs: PLATINUM + 1000 });
  });

  test('"Trade" on a player opens the window with nothing in it, and no rule on trading goes wrong for want of a thing', async () => {
    const { s, ann, bob, being } = await traders();
    assert.deepEqual(s.scripts.errors, []);
    assert.equal(s.scripts.engine.openTrade(being(ann), being(bob)), true);
    assert.ok(s.world.trades.tradeOf(ann));
    assert.deepEqual(s.scripts.errors, []);
  });

  test('a rule is told there is nothing offered yet, and may still forbid the trade altogether', async () => {
    const { s, ann, bob, being } = await traders();
    const folder = await mkdtemp(join(import.meta.dirname, '.trade-rule-'));
    try {
      await writeFile(
        join(folder, 'no-trading.ts'),
        [
          "import { system } from '@uojs/server/scripting';",
          "export default system('no-trading', ({ forbid }) => {",
          "  forbid('trade', (_by, { to, thing }) =>",
          '    thing ? undefined : `Nothing is offered to ${to.name}.`,',
          '  );',
          '});',
        ].join('\n'),
      );
      await s.scripts.load(folder);
      assert.deepEqual(s.scripts.errors, []);
      // Asked beforehand, the rules say what they will say.
      assert.equal(
        s.scripts.engine.forbidden('trade', being(ann), { to: being(bob) }),
        'Nothing is offered to Bob.',
      );
      assert.equal(s.scripts.engine.openTrade(being(ann), being(bob)), false);
      assert.equal(s.world.trades.tradeOf(ann), undefined);
      assert.ok(s.told(ann).includes('Nothing is offered to Bob.'));
      assert.deepEqual(s.scripts.errors, []);
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });

  test('both tick and the gold moves between the accounts; an offer changed takes the ticks away; one short is not done', async () => {
    const { s, ann, bob, being, gold, account } = await traders();
    gold().deposit(being(ann), 10000, 'test');
    gold().deposit(being(bob), 300, 'test');
    s.world.trades.begin(ann, bob);
    const trade = s.world.trades.tradeOf(ann)!;
    const [annBox, bobBox] =
      trade.one.mobile === ann
        ? [trade.one.box, trade.other.box]
        : [trade.other.box, trade.one.box];
    s.world.trades.offerGold(ann, annBox.serial, 4000, 0);
    s.world.trades.accept(bob, bobBox.serial, true);
    // Lowered after Bob ticked: his tick goes.
    s.world.trades.offerGold(ann, annBox.serial, 2500, 0);
    s.world.trades.accept(ann, annBox.serial, true);
    assert.ok(s.world.trades.tradeOf(ann), 'not done: Bob must tick again');
    // Bob offers more than he has.
    s.world.trades.offerGold(bob, bobBox.serial, 500, 0);
    s.world.trades.accept(ann, annBox.serial, true);
    s.world.trades.accept(bob, bobBox.serial, true);
    assert.ok(s.world.trades.tradeOf(ann), 'not done: Bob is short');
    assert.ok(s.told(bob).some((line) => /not have enough currency/.test(line)));
    s.world.trades.offerGold(bob, bobBox.serial, 200, 0);
    s.world.trades.accept(ann, annBox.serial, true);
    s.world.trades.accept(bob, bobBox.serial, true);
    assert.equal(s.world.trades.tradeOf(ann), undefined, 'done');
    assert.deepEqual([account(ann).gold, account(bob).gold], [7700, 2600]);
    assert.ok(s.told(ann).includes('You traded 2,500 gold to Bob.'));
    assert.ok(s.told(ann).includes('You received 200 gold from Bob.'));
    const done = s.events.filter((e) => e.type === 'trade.completed').at(-1)!;
    assert.deepEqual([done.data['oneGaveGold'], done.data['otherGaveGold']], [2500, 200]);
  });

  test('the account capacity applies to the final balances and both boxes settle together', async () => {
    const { s, ann, bob, being, gold, account } = await traders();
    const limit = Number.MAX_SAFE_INTEGER;
    gold().deposit(being(ann), 1000, 'test');
    gold().deposit(being(bob), limit, 'test');
    const annItem = s.give(ann, GOLD, 12);
    const bobItem = s.give(bob, GOLD, 5);
    for (const [from, to, item] of [
      [ann, bob, annItem],
      [bob, ann, bobItem],
    ] as const) {
      lift(s.world, from, item.serial, item.amount);
      drop(s.world, from, item.serial, 0, 0, 0, to.serial);
    }
    const { one, other } = s.world.trades.tradeOf(ann)!;
    const contents = (parent: number) =>
      s.world.items.childrenOf(parent).map((i) => [i.serial, i.amount]);
    const annPack = s.world.items.equippedOn(ann.serial, 21)!.serial;
    const bobPack = s.world.items.equippedOn(bob.serial, 21)!.serial;
    const beforeAnn = contents(annPack);
    const beforeBob = contents(bobPack);
    const accept = () => {
      s.world.trades.accept(ann, one.box.serial, true);
      s.world.trades.accept(bob, other.box.serial, true);
    };
    s.world.trades.offerGold(ann, one.box.serial, 10, 0);
    s.world.trades.offerGold(bob, other.box.serial, 5, 0);
    accept();
    assert.deepEqual([account(ann).gold, account(bob).gold], [1000, limit]);
    assert.deepEqual(contents(one.box.serial), [[annItem.serial, 12]]);
    assert.deepEqual(contents(other.box.serial), [[bobItem.serial, 5]]);
    assert.deepEqual([one.accepted, other.accepted], [false, false]);
    assert.equal(s.events.filter((e) => e.type === 'trade.completed').length, 0);

    s.world.trades.offerGold(bob, other.box.serial, 15, 0);
    accept();
    assert.deepEqual([account(ann).gold, account(bob).gold], [1005, limit - 5]);
    assert.deepEqual(contents(annPack), [...beforeAnn, [bobItem.serial, 5]]);
    assert.deepEqual(contents(bobPack), [...beforeBob, [annItem.serial, 12]]);
    assert.equal(s.events.filter((e) => e.type === 'trade.completed').length, 1);
  });

  test('the client\'s 0x6F "update gold" offers gold and platinum from the account', async () => {
    const { s, ann, bob, being, gold } = await traders();
    gold().deposit(being(ann), 3 * PLATINUM, 'test');
    s.world.trades.begin(ann, bob);
    const trade = s.world.trades.tradeOf(ann)!;
    const annBox = trade.one.mobile === ann ? trade.one.box : trade.other.box;
    void buildHandlers()
      .get(0x6f)!
      .handle(
        { mobile: ann, ctx: { world: s.world, scripts: s.scripts } } as never,
        new PacketReader(
          new PacketWriter(0x6f).u8(3).u32(annBox.serial).u32(250).u32(2).finish(),
          3,
        ),
      );
    assert.deepEqual(s.world.trades.goldOffered(bob), { mine: 0, theirs: 2 * PLATINUM + 250 });
  });

  test('a client older than 7.0.45.65 offers no account gold, and a negative or huge offer is not believed', async () => {
    const { s, ann, bob, being, gold } = await traders(clientVersion(7, 0, 33, 1));
    gold().deposit(being(bob), 10000, 'test');
    s.world.trades.begin(ann, bob);
    const trade = s.world.trades.tradeOf(ann)!;
    const bobBox = trade.one.mobile === bob ? trade.one.box : trade.other.box;
    const annBox = trade.one.mobile === ann ? trade.one.box : trade.other.box;
    assert.equal(trades(s, bob, 4).length, 0, 'no ledger');
    s.world.trades.offerGold(bob, bobBox.serial, 5000, 0);
    assert.deepEqual(s.world.trades.goldOffered(ann), { mine: 0, theirs: 0 });
    s.world.trades.offerGold(ann, annBox.serial, -5, 0);
    s.world.trades.offerGold(ann, annBox.serial, 0, 0x80000000);
    assert.deepEqual(s.world.trades.goldOffered(ann), { mine: 0, theirs: 0 });
  });

  test('before Time of Legends there is no "Trade" on a player and no account to offer from', async () => {
    const w = await world('hs');
    const ann = await w.player(1, 'Ann', 30, 30);
    const bob = await w.player(2, 'Bob', 31, 30);
    const trade = w.s.world.services.get('trade') as unknown as {
      chooseMenu(viewer: Being, serial: number, index: number): void;
    };
    trade.chooseMenu(w.being(ann), bob.serial, 0);
    assert.equal(w.s.world.trades.tradeOf(ann), undefined);
    w.s.world.trades.begin(ann, bob);
    const t = w.s.world.trades.tradeOf(ann)!;
    const annBox = t.one.mobile === ann ? t.one.box : t.other.box;
    w.s.world.trades.offerGold(ann, annBox.serial, 10, 0);
    assert.deepEqual(w.s.world.trades.goldOffered(ann), { mine: 0, theirs: 0 });
  });
});
