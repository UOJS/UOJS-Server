import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { buildApi } from '../src/admin/admin-api.ts';
import { AccountStore, sharedOf, type AccountRecord } from '../src/accounts/account-store.ts';
import type { Connection } from '../src/network/connection.ts';
import { characterNames } from '../src/network/handlers/login.ts';
import type { Being, Thing } from '../src/scripting/index.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import type { EraKey } from '../src/world/eras.ts';
import { HouseSystem } from '../src/world/houses.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { MultiData } from '../src/world/multis.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { holdProblem } from '../src/world/weight.ts';
import { World } from '../src/world/world.ts';
import beetle from '../scripts/game/creatures/mounts/beetle.ts';
import type { EndlessAccounts } from '../scripts/game/social/endless-accounts.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import { scene, withLuck } from './support/scene.ts';
import { buildMultiFiles, TEST_CITIES, TEST_MAPS, testTerrain } from './support/terrain.ts';
import { testRoles } from './support/roles.ts';

/**
 * Endless Journey's free accounts (EJ part 1): an account's kind, the
 * shard's own and kept with its accounts; who is held to the limits (an
 * Endless Journey account's player from Endless Journey on, never staff);
 * the shard's settings for new accounts and the lapse; and Publish 99's
 * limits and the later publishes', each where it is hooked.
 */

const DAY = 24 * 60 * 60 * 1000;
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const MINING = skill('Mining');
const BLACKSMITHY = skill('Blacksmithy');
const PICKAXE = 0x0e86;
const MOUNTAIN = 220;
const SHORE = 22;
const DAGGER = 0x0f52;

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

type Ground = 'houses' | 'gathering' | 'none' | 'britannia';
/** Felucca and Trammel at their size, for what stands where the game has it. */
const BRITANNIA: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];

/** A shard of an era with accounts, whose kinds the scripts are told of. */
async function shard(era: EraKey = 'ej', ground: Ground = 'none') {
  const s = scene(ground === 'britannia' ? BRITANNIA : undefined);
  s.scripts.builtin(beetle);
  if (ground === 'houses') {
    const terrain = testTerrain();
    s.world.tileData = terrain.data;
    s.world.map(0).tiles = terrain.tiles;
    const { index, data } = buildMultiFiles();
    s.world.multis = MultiData.parse(index, data);
  }
  if (ground === 'gathering') {
    s.world.content = {
      ...s.world.content,
      harvest: { ...s.world.content.harvest, sand: { land: [SHORE], fixtures: [] } },
      bulkOrders: {
        Blacksmith: {
          small: { weapons: [{ type: 'Dagger', graphic: DAGGER }], armor: [] },
          large: {},
        },
      },
    };
    // The shore west of x 30, a mountainside east of x 40, plain ground between.
    s.world.map(0).tiles = {
      contains: () => true,
      landId: (x: number) => (x < 30 ? SHORE : x >= 40 ? MOUNTAIN : 3),
      landZ: () => 0,
      staticsAt: () => [],
    } as never;
  }
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  const store = new AccountStore([], () => undefined);
  store.announce = (type, account) => s.world.events.emit(type, { account: account.username });
  const accountOf = new Map<number, string>();
  s.scripts.attach({
    houses: new HouseSystem(s.world, s.loop),
    server: {
      save: async () => undefined,
      saveStats: { lastMs: 0, maxMs: 0, rows: 0 },
      cities: [],
      accounts: (name) =>
        store
          .get(name)
          ?.characters.filter((one): one is number => typeof one === 'number' && one > 0) ?? [],
      accountOf: (serial) => accountOf.get(serial),
      accountCreated: (name) => {
        const made = store.get(name)?.created;
        return made ? Date.parse(made) : undefined;
      },
      accountKind: (name) => {
        const account = store.get(name);
        return account ? (account.kind ?? 'full') : undefined;
      },
      setAccountKind: (name, kind) => {
        const account = store.get(name);
        return account !== undefined && store.setKind(account, kind);
      },
      accountLastSeen: (name) => {
        const account = store.get(name);
        return account ? (account.lastSeen ?? Date.parse(account.created)) : undefined;
      },
      accountNames: () => [...store.all()].map((one) => one.username),
    },
  });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  /** A character on an account (made if it is new) of a kind. */
  const person = async (
    serial: number,
    name: string,
    account: string,
    x: number,
    y: number,
    kind: 'full' | 'endless' = 'full',
    skills: Record<number, number> = {},
  ): Promise<Mobile> => {
    const m = s.person(serial, name, x, y, skills);
    if (!store.get(account)) await store.createAccount(account, 'secret');
    const record = store.get(account)!;
    record.characters[record.characters.indexOf(null)] = serial;
    accountOf.set(serial, account);
    store.setKind(record, kind);
    return m;
  };
  const account = (name: string): AccountRecord => store.get(name)!;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (item: ItemRecord | number): Thing =>
    s.scripts.thing(typeof item === 'number' ? s.world.items.get(item)! : item);
  const record = (one: Thing): ItemRecord => s.world.items.get(one.serial)!;
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const endless = (): EndlessAccounts => service<EndlessAccounts>('endless-accounts');
  const last = (m: Mobile): number | undefined => s.clilocs(m).at(-1);
  const told = (m: Mobile, cliloc: number): boolean => s.clilocs(m).includes(cliloc);
  /** Presses a button of the last window someone has open. */
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = [...m.gumps.entries()].at(-1)!;
    s.answer(m, serial, open.typeId, button);
  };
  return { s, store, person, account, being, thing, record, service, endless, last, told, press };
}

describe('Endless Journey accounts: the kind of an account', () => {
  test("the kind is the shard's own, as its gold is: never sent to a login service, kept when one sends the account", async () => {
    const store = new AccountStore([], () => undefined);
    await store.createAccount('pat', 'secret');
    const pat = store.get('pat')!;
    assert.equal(pat.kind, undefined, 'every account is full unless said');
    assert.equal(store.setKind(pat, 'endless'), true);
    store.seen(pat, 1234);
    assert.deepEqual([pat.kind, pat.lastSeen], ['endless', 1234]);
    assert.equal(store.setKind(pat, 'nonsense' as 'full'), false);
    const shared = sharedOf(pat) as Partial<AccountRecord>;
    assert.deepEqual(
      [shared.kind, shared.lastSeen, shared.characters],
      [undefined, undefined, undefined],
    );
    // What a login service sends of it, even with a kind of its own in it, keeps this shard's.
    store.share({ ...shared, kind: 'full', lastSeen: 1 } as never);
    assert.deepEqual([store.get('pat')?.kind, store.get('pat')?.lastSeen], ['endless', 1234]);
    // Full again is kept as no kind at all.
    store.setKind(store.get('pat')!, 'full');
    assert.equal('kind' in store.get('pat')!, false);
  });

  test("kept in the world database: its step 10 adds the kind and when it was last in the game, an older world's accounts counted from the upgrade", async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-ej-accounts-'));
    const path = join(dir, 'world.db');
    try {
      // The version 1 schema as released, with one account.
      const db = new DatabaseSync(path);
      db.exec(`
        CREATE TABLE meta (key TEXT PRIMARY KEY, value INTEGER NOT NULL) STRICT;
        CREATE TABLE accounts (key TEXT PRIMARY KEY, username TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL,
          banned INTEGER NOT NULL, created TEXT NOT NULL, characters TEXT NOT NULL) STRICT;
        CREATE TABLE characters (serial INTEGER PRIMARY KEY, name TEXT NOT NULL, map INTEGER NOT NULL, x INTEGER NOT NULL,
          y INTEGER NOT NULL, z INTEGER NOT NULL, direction INTEGER NOT NULL, data TEXT NOT NULL) STRICT;
        CREATE TABLE items (serial INTEGER PRIMARY KEY, item_id INTEGER NOT NULL, hue INTEGER NOT NULL, amount INTEGER NOT NULL,
          kind INTEGER NOT NULL, parent INTEGER, x INTEGER NOT NULL, y INTEGER NOT NULL, z INTEGER NOT NULL, extra INTEGER NOT NULL) STRICT;
        INSERT INTO accounts VALUES ('old', 'Old', '00', '00', 0, '2016-01-01T00:00:00.000Z', '[null,null,null,null,null]');
        PRAGMA user_version = 1;
      `);
      db.close();
      const opened = SqliteStore.open(path);
      assert.ok(
        opened.upgrade?.steps.includes(
          "10: accounts' kind on this shard, and when each was last in the game",
        ),
      );
      const world = new World(TEST_MAPS);
      const [old] = opened.load(world);
      assert.equal(old?.kind, undefined);
      assert.ok(
        typeof old?.lastSeen === 'number' && old.lastSeen > Date.parse(old.created),
        'an account of before is counted as seen at the upgrade, not as idle since it was made',
      );
      old!.kind = 'endless';
      old!.lastSeen = 5_000;
      world.changes.account(old!);
      opened.flush(world);
      opened.close();
      const again = SqliteStore.open(path);
      const [back] = again.load(new World(TEST_MAPS));
      assert.deepEqual([back?.kind, back?.lastSeen], ['endless', 5_000]);
      again.close();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  test('who is held: an Endless Journey account in a world of Endless Journey or later, its pets with it; never staff, nor a full account, nor before the era', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    const gm = await w.person(3, 'Gm', 'gm', 32, 30, 'endless');
    gm.accessLevel = 2;
    const e = w.endless();
    assert.deepEqual(
      [
        e.isEndless(w.being(pat)),
        e.isEndless(w.being(kim)),
        e.isEndless(w.being(gm)),
        e.isEndless('pat'),
        e.isEndless('kim'),
      ],
      [true, false, false, true, false],
    );
    const horse = w.s.npcs.spawn('horse', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
    w.s.pets().adopt(w.s.scripts.being(horse) as never, w.being(pat));
    assert.equal(e.isEndless(w.s.scripts.being(horse)), true, 'a pet answers for its master');
    assert.equal(e.characterSlots('pat'), 2);
    assert.equal(e.characterSlots('kim'), undefined);
    // Before Endless Journey the kind is kept, and does nothing.
    const tol = await shard('tol');
    const ann = await tol.person(1, 'Ann', 'ann', 30, 30, 'endless');
    assert.equal(tol.endless().isEndless(tol.being(ann)), false);
    assert.equal(tol.account('ann').kind, 'endless');
    assert.equal(tol.s.world.accountLimits?.characters?.('ann'), undefined);
  });

  test("new accounts are full, or by the setting Endless Journey ones; a full account idle past the setting's days lapses into one, never by default", async () => {
    const w = await shard();
    await w.store.createAccount('first', 'secret');
    assert.equal(w.account('first').kind, undefined);
    w.s.scripts.setSetting('system:endless-accounts', 'newAccounts', 'endless');
    await w.store.createAccount('second', 'secret');
    assert.equal(w.account('second').kind, 'endless');
    assert.ok(
      w.s.events.some(
        (one) =>
          one.type === 'account.changed' &&
          one.data['account'] === 'second' &&
          one.data['kind'] === 'endless' &&
          one.data['by'] === 'new account',
      ),
    );
    // The lapse is off by default: nobody lapses, however long idle.
    const made = Date.parse(w.account('first').created);
    assert.deepEqual(w.endless().lapse(made + 1000 * DAY), []);
    w.s.scripts.setSetting('system:endless-accounts', 'lapseDays', 120);
    w.store.seen(w.account('first'), made);
    assert.deepEqual(w.endless().lapse(made + 119 * DAY), [], 'not yet');
    // One in the game never lapses.
    const kim = await w.person(5, 'Kim', 'kim', 30, 30);
    w.store.seen(w.account('kim'), made);
    assert.deepEqual(w.endless().lapse(made + 121 * DAY), ['first']);
    assert.equal(w.account('first').kind, 'endless');
    assert.equal(w.account('kim').kind, undefined);
    void kim;
    assert.ok(
      w.s.events.some((one) => one.type === 'account.changed' && one.data['by'] === 'lapse'),
    );
  });
});

describe("Endless Journey accounts: Publish 99's limits of the account", () => {
  test('two characters: the list offers two slots, or as many as are taken; a full account all seven of the era', async () => {
    const w = await shard();
    await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const conn = { ctx: { world: w.s.world } } as unknown as Connection;
    assert.equal(characterNames(conn, w.account('pat')).length, 2);
    // A lapsed account keeps the characters it had, in whatever slots.
    w.account('pat').characters[3] = 1;
    assert.equal(characterNames(conn, w.account('pat')).length, 4);
    await w.person(2, 'Kim', 'kim', 31, 30);
    assert.equal(characterNames(conn, w.account('kim')).length, 7);
    assert.equal(w.s.world.accountLimits?.characters?.('pat'), 2);
  });

  test('two characters, through the game: an Endless Journey account is shown two slots, makes two, and no third', async () => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-ej-characters-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
    const clients: UoClient[] = [];
    const play = async (): Promise<UoClient> => {
      const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
      clients.push(client);
      await client.login('pat', 'secret');
      return client;
    };
    // Gone at once on leaving, so that the account's next character may come in (a lingering one holds it).
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    try {
      await server.ctx.changeEra('ej', 'a test');
      (await play()).disconnect();
      const pat = server.ctx.accounts.get('pat')!;
      server.ctx.accounts.setKind(pat, 'endless');
      const first = await play();
      assert.deepEqual(first.characters, [null, null], 'two slots');
      await first.createCharacter({ name: 'Pat One', cityIndex: 0 });
      first.disconnect();
      const second = await play();
      assert.deepEqual(second.characters, ['Pat One', null]);
      await second.createCharacter({ name: 'Pat Two', cityIndex: 0 });
      second.disconnect();
      const third = await play();
      assert.deepEqual(third.characters, ['Pat One', 'Pat Two'], 'no slot free');
      await assert.rejects(third.createCharacter({ name: 'Pat Three', cityIndex: 0 }));
      assert.equal(pat.characters.filter((one) => one !== null).length, 2);
      // Last in the game here: when a character of it came in or went.
      assert.ok(typeof pat.lastSeen === 'number');
      // A full account again has the era's seven.
      server.ctx.accounts.setKind(pat, 'full');
      const full = await play();
      assert.equal(full.characters.length, 7);
    } finally {
      for (const client of clients) client.disconnect();
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
    }
  });

  test('the bank box holds twenty things; over twenty it is looked into, but nothing is taken out', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    const bank = w.being(pat).bankBox;
    for (let n = 0; n < 20; n++) bank.add(0x0f7a + (n % 2), 1, { apart: true });
    assert.equal(w.endless().bankCount(bank), 20);
    const box = w.record(bank);
    assert.match(
      holdProblem(w.s.world, box, { weight: 1, items: 1 }) ?? '',
      /cannot hold more items/,
    );
    const theirs = w.record(w.being(kim).bankBox);
    assert.equal(holdProblem(w.s.world, theirs, { weight: 1, items: 1 }), undefined);
    // At twenty, things come out.
    const first = bank.contents()[0]!;
    assert.equal(w.s.world.forbidden?.('lift', pat, w.record(first)), undefined);
    // Over it, as a lapsed account's may be, nothing does.
    bank.add(0x0f7a, 1, { apart: true });
    assert.notEqual(w.s.world.forbidden?.('lift', pat, w.record(first)), undefined);
    assert.ok(w.told(pat, 1158335));
  });

  test('no Bag of Sending, nor commodity deeds; nor an EM event creature attacked or its things used', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    const bag = w.being(pat).give('bag of sending', 1)!;
    assert.notEqual(w.s.world.forbidden?.('use', pat, w.record(bag)), undefined);
    assert.ok(w.told(pat, 1158331));
    const deed = w.being(kim).give('commodity deed', 1)!;
    assert.equal(w.s.world.forbidden?.('use', kim, w.record(deed)), undefined);
    const rat = w.s.npcs.spawn('rabbit', { map: 0, x: 30, y: 31, z: 0 }, 0)!;
    assert.equal(w.s.world.forbidden?.('harm', pat, rat), undefined);
    w.endless().markEvent(w.s.scripts.being(rat), true);
    assert.notEqual(w.s.world.forbidden?.('harm', pat, rat), undefined);
    assert.equal(w.s.world.forbidden?.('harm', kim, rat), undefined);
    const prize = w.being(kim).give('gold', 5)!;
    w.endless().markEvent(prize, true);
    assert.equal(prize.data['emEvent'], true);
    assert.notEqual(w.s.world.forbidden?.('use', pat, w.record(prize)), undefined);
  });

  test('a house: none placed, nor its own private house entered, nor anything locked down in it', async () => {
    const w = await shard('ej', 'houses');
    const owner = await w.person(1, 'Owner', 'owner', 40, 46);
    const deed = w.being(owner).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(owner, w.record(deed));
    w.s.pick(owner, { x: 40, y: 44 });
    assert.ok(w.s.world.houses.size > 0, 'a full account builds');
    const pat = await w.person(2, 'Pat', 'pat', 50, 50, 'endless');
    const other = w.being(pat).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(pat, w.record(other));
    assert.equal(
      w.last(pat),
      1111864,
      'Endless Journey account players may not place, trade, receive, or own a house.',
    );
    assert.equal(pat.targetRequest, undefined, 'and is not asked where');
    // The owner's account becomes an Endless Journey one: its own private house is shut to it.
    w.s.world.relocate(owner, { map: 0, x: 40, y: 52, z: 0 });
    w.store.setKind(w.account('owner'), 'endless');
    assert.notEqual(
      w.s.world.forbidden?.('step', owner, { map: 0, x: 40, y: 40, z: 0 }),
      undefined,
    );
    assert.equal(w.last(owner), 1158410);
    // Inside it still, it locks nothing down.
    w.s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    w.s.say(owner, 'I wish to lock this down');
    const chair = w.s.world.items.create(0x0b4f, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
    if (owner.targetRequest) w.s.pick(owner, chair);
    assert.equal(w.last(owner), 1111865);
    w.store.setKind(w.account('owner'), 'full');
    assert.equal(w.s.world.forbidden?.('step', owner, { map: 0, x: 40, y: 40, z: 0 }), undefined);
  });

  test('a public house: entered, but its locked down containers and piles are not used, nor added to', async () => {
    const w = await shard('ej', 'houses');
    const owner = await w.person(1, 'Owner', 'owner', 40, 46);
    const deed = w.being(owner).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(owner, w.record(deed));
    w.s.pick(owner, { x: 40, y: 44 });
    const house = [...w.s.world.houses.values()][0]!;
    const kept = w.s.world.scriptData.get('houses')?.get(`house:${house.serial}`) as Record<
      string,
      unknown
    >;
    w.s.world.setScriptData('houses', `house:${house.serial}`, { ...kept, public: true });
    w.s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    const traits = w.s.world.traits.bind(w.s.world);
    w.s.world.traits = (graphic: number) =>
      graphic === 0x0e42 ? { layer: 0, container: true, stackable: false } : traits(graphic);
    const chest = w.s.world.items.create(0x0e42, { kind: 'world', map: 0, x: 39, y: 39, z: 0 });
    w.s.say(owner, 'I wish to lock this down');
    w.s.pick(owner, chest);
    const inside = w.thing(chest).add(0x0f7a, 5)!;
    const pat = await w.person(2, 'Pat', 'pat', 40, 52, 'endless');
    assert.equal(
      w.s.world.forbidden?.('step', pat, { map: 0, x: 40, y: 40, z: 0 }),
      undefined,
      'a public house is open to it',
    );
    w.s.world.relocate(pat, { map: 0, x: 39, y: 40, z: 0 });
    assert.notEqual(w.s.world.forbidden?.('use', pat, chest), undefined);
    assert.equal(w.last(pat), 1158290);
    assert.notEqual(w.s.world.forbidden?.('lift', pat, w.record(inside)), undefined);
    // A full account's player, not of the house, may open what is merely locked down, as before.
    const kim = await w.person(3, 'Kim', 'kim', 39, 41);
    assert.equal(w.s.world.forbidden?.('use', kim, chest), undefined);
  });

  test('safe logout only in inns: not in its house', async () => {
    const w = await shard('ej', 'houses');
    const owner = await w.person(1, 'Owner', 'owner', 40, 46);
    const deed = w.being(owner).give('stone-and-plaster house deed', 1)!;
    w.s.scripts.use(owner, w.record(deed));
    w.s.pick(owner, { x: 40, y: 44 });
    w.s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
    w.s.clock.advance(60_000);
    const logout = w.service<{ lingerSeconds(who: Being): number }>('logout');
    assert.equal(
      logout.lingerSeconds(w.being(owner)),
      0,
      'a full account leaves at once from its house',
    );
    w.store.setKind(w.account('owner'), 'endless');
    assert.equal(logout.lingerSeconds(w.being(owner)), 5 * 60);
  });

  test('no vendor placed, no guild founded; Justice neither offered, taken nor gained', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    const contract = w.being(pat).give('contract of employment', 1)!;
    w.service<{ place(deed: Thing, by: Being, kind: string): void }>('player-vendors').place(
      contract,
      w.being(pat),
      'vendor',
    );
    assert.equal(w.last(pat), 1158189);
    const virtues = w.service<{
      award(who: Being, virtue: string, amount: number): boolean;
      points(who: Being, virtue: string): number;
    }>('virtues');
    assert.equal(virtues.award(w.being(pat), 'justice', 100), false);
    assert.equal(virtues.award(w.being(kim), 'justice', 100), true);
    assert.equal(virtues.points(w.being(pat), 'justice'), 0);
    // Valor is theirs as any virtue is.
    assert.equal(virtues.award(w.being(pat), 'valor', 100), true);
  });

  test('Justice: an Endless Journey account offers no protection, and is offered none', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    const virtues = w.service<{ setPoints(who: Being, virtue: string, value: number): void }>(
      'virtues',
    );
    virtues.setPoints(w.being(pat), 'justice', 15_000);
    virtues.setPoints(w.being(kim), 'justice', 15_000);
    // The virtue gump's Justice button (109).
    w.s.world.virtueRequest?.(pat, pat.serial, 109, []);
    assert.equal(
      w.last(pat),
      1111860,
      'Endless Journey account players cannot offer protection to another player.',
    );
    assert.equal(pat.targetRequest, undefined);
    w.s.world.virtueRequest?.(kim, kim.serial, 109, []);
    w.s.pick(kim, pat);
    assert.equal(
      w.last(kim),
      1111861,
      'Endless Journey account players cannot be protected by another player.',
    );
  });

  test('a bulk order a day, and no bribe', async () => {
    const w = await shard('ej', 'gathering');
    const smith = await w.person(1, 'Smith', 'smith', 30, 30, 'endless', { [BLACKSMITHY]: 80 });
    const vendor = w.s.npcs.spawn('blacksmith', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    const bods = w.service<{
      menu(viewer: Being, target: Being): { cliloc: number; run(): void }[];
    }>('bulk-orders');
    const entry = (cliloc: number) =>
      bods.menu(w.being(smith), w.being(vendor)).find((one) => one.cliloc === cliloc)!;
    const now = Date.now();
    await at(now, async () => {
      withLuck(0.99, () => entry(3006152).run());
      await new Promise((resolve) => setImmediate(resolve));
      w.press(smith, 1); // Ok
      await new Promise((resolve) => setImmediate(resolve));
    });
    assert.ok(w.told(smith, 1045152), 'the first of the day is given');
    at(now + 60_000, () => entry(3006152).run());
    assert.equal(w.last(smith), 1072058, 'the next waits for the day, though orders are kept');
    at(now + DAY + 1000, () => entry(3006152).run());
    assert.equal(w.last(smith), 1049038, 'a day on, another');
    entry(1152294).run(); // Bribe
    assert.equal(w.last(smith), 1158189);
  });

  test('harvesting: plain ore and wood, no sand, no stone', async () => {
    const w = await shard('ej', 'gathering');
    const kim = await w.person(1, 'Kim', 'kim', 39, 30, 'full', { [MINING]: 100 });
    const pat = await w.person(2, 'Pat', 'pat', 39, 31, 'endless', { [MINING]: 100 });
    const dig = (
      m: Mobile,
      tool: ItemRecord,
      spot: { x: number; y: number },
      roll: number,
    ): void => {
      withLuck(roll, () => {
        w.s.scripts.use(m, tool);
        w.s.pick(m, spot);
        w.s.clock.advance(10_000);
      });
    };
    const ore = (m: Mobile): string[] =>
      w
        .being(m)
        .pack!.contents()
        .filter((one) => (one.kind ?? '').includes('ore'))
        .map((one) => one.kind ?? '');
    const kimPick = w.s.give(kim, PICKAXE);
    const patPick = w.s.give(pat, PICKAXE);
    w.thing(kimPick).set('uses', 1000);
    w.thing(patPick).set('uses', 1000);
    // A low roll makes the bank a vein of dull copper; a high one then gives its colour to one who may have it.
    dig(kim, kimPick, { x: 40, y: 30 }, 0.05);
    dig(kim, kimPick, { x: 40, y: 30 }, 0.9);
    assert.ok(
      ore(kim).some((one) => one === 'dull copper ore'),
      `a full account has the colour: ${ore(kim).join(', ')}`,
    );
    dig(pat, patPick, { x: 40, y: 30 }, 0.9);
    assert.ok(
      ore(pat).length > 0 && ore(pat).every((one) => one !== 'dull copper ore'),
      `plain ore: ${ore(pat).join(', ')}`,
    );
    // Sand, for one who has learnt it.
    w.being(pat).save('sandMining', true);
    const book = w.being(pat).give('sand mining book')!;
    w.s.scripts.use(pat, w.record(book));
    w.s.world.relocate(pat, { map: 0, x: 29, y: 30, z: 0 });
    dig(pat, patPick, { x: 28, y: 30 }, 0.5);
    assert.equal(w.last(pat), 1158189, 'no sand');
    // Stone, for one set to dig it.
    const stone = w.being(pat).give('stone mining book')!;
    w.s.scripts.use(pat, w.record(stone));
    w.service<{ setMineStone(by: Being, stone: boolean): boolean }>('gathering').setMineStone(
      w.being(pat),
      true,
    );
    w.s.world.relocate(pat, { map: 0, x: 39, y: 32, z: 0 });
    dig(pat, patPick, { x: 40, y: 32 }, 0.01);
    assert.equal(
      w
        .being(pat)
        .pack!.contents()
        .some((one) => one.kind === 'granite'),
      false,
      'no granite',
    );
  });

  test('the pack animal: not got on laden; one ridden laden is a warning as they come in', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 32, 30);
    const mounts = w.service<{
      ride(rider: Being, creature: Being): string | undefined;
      mountOf(who: Being): Thing | undefined;
    }>('mounts');
    const beetle = (master: Mobile, x: number) => {
      const made = w.s.npcs.spawn('beetle', { map: 0, x, y: 31, z: 0 }, 0)!;
      w.s.pets().adopt(w.s.scripts.being(made) as never, w.being(master));
      const animal = w.s.scripts.being(made);
      animal.pack?.add('gold', 10);
      return animal;
    };
    assert.match(mounts.ride(w.being(pat), beetle(pat, 30)) ?? '', /refused \(1158189\)/);
    // A full account rides it laden; the mount knows, should its account become an Endless Journey one.
    assert.equal(mounts.ride(w.being(kim), beetle(kim, 32)), undefined);
    assert.equal(mounts.mountOf(w.being(kim))?.data['packed'], true);
    w.store.setKind(w.account('kim'), 'endless');
    w.s.world.events.emit('player.enter', { serial: kim.serial, name: kim.name });
    assert.ok([...kim.gumps.values()].length > 0, 'a window warns of it (1158432)');
  });

  test("no election stone; no holiday gift; no veterans' reward", async () => {
    const w = await shard('ej');
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const loyalty = w.service<{ nominate(who: Being, city: string): string | undefined }>(
      'city-loyalty',
    );
    // No election is open; with one open, it is refused as an Endless Journey account's.
    w.s.world.setScriptData('city-loyalty', 'election:britain', {
      stage: 'nominating',
      startedAt: 0,
      nominationsEnd: Date.now() + DAY,
      votingEnd: Date.now() + 2 * DAY,
      month: '2019-06',
      candidates: [],
    });
    assert.equal(loyalty.nominate(w.being(pat), 'britain'), 'endless');
    assert.ok(w.told(pat, 1158189));
    const gifts = w.service<{ offerAll(who: Being): number[] }>('holiday-gifts');
    assert.deepEqual(gifts.offerAll(w.being(pat)), []);
    const rewards = w.service<{ openChoice(who: Being): void }>('veteran-rewards');
    rewards.openChoice(w.being(pat));
    assert.equal(w.last(pat), 1071537);
  });
});

describe('Endless Journey accounts: the later publishes', () => {
  test('Publish 107: no trade order; Publish 110: the Help channel only', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const minister = w.s.npcs.spawn('rabbit', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    w.service<{ takeOrder(by: Being, minister: Being): void }>('city-trades').takeOrder(
      w.being(pat),
      w.s.scripts.being(minister),
    );
    assert.equal(w.last(pat), 1158189, 'no trade order');
    const chat = w.service<{
      request(by: Being, asked: Record<string, unknown>): void;
      channels(): { name: string; users: { serial: number }[] }[];
    }>('chat');
    chat.request(w.being(pat), { kind: 'chat-open', name: 'Pat' });
    chat.request(w.being(pat), { kind: 'chat', action: 0x62, language: 'ENU', param: '"General"' });
    assert.ok(w.told(pat, 1151671));
    const where = (name: string): number[] =>
      chat
        .channels()
        .find((one) => one.name === name)
        ?.users.map((one) => one.serial) ?? [];
    assert.deepEqual([where('Help'), where('General')], [[pat.serial], []]);
    chat.request(w.being(pat), { kind: 'chat', action: 0x63, language: 'ENU', param: 'Secret' });
    assert.equal(
      chat.channels().some((one) => one.name === 'Secret'),
      false,
      'nor one of its own',
    );
  });

  test('Publish 108: no barrel broken by an Endless Journey account; a full account, unarmed, breaks it', async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 31, 30);
    w.s.world.setScriptData('house-collapse', 'site:7', {
      id: 7,
      map: 0,
      minX: 25,
      minY: 25,
      maxX: 35,
      maxY: 35,
      z: 0,
      name: 'a house',
      owner: 99,
      fellAt: 0,
      fence: [],
      barrels: [],
      packed: 0,
      deleted: 0,
    });
    const collapse = w.service<{ struck(thing: Thing, by: Being): number }>('house-collapse');
    const barrel = w.s.scripts.thing(
      w.s.world.items.create(0x0e77, { kind: 'world', map: 0, x: 30, y: 31, z: 0 }),
    );
    barrel.set('collapseBarrel', 7);
    assert.equal(collapse.struck(barrel, w.being(pat)), 0);
    assert.equal(w.last(pat), 1158189);
    assert.equal(collapse.struck(barrel, w.being(kim)), 1);
  });

  test("Publish 109: dead over thirty minutes in the game, taken beside the facet's nearest town moongate", async () => {
    const w = await shard('ej', 'britannia');
    const pat = await w.person(1, 'Pat', 'pat', 1300, 1900, 'endless');
    const kim = await w.person(2, 'Kim', 'kim', 1300, 1902);
    w.s.combat.kill(pat);
    w.s.combat.kill(kim);
    // Looked for every half minute.
    w.s.clock.advance(29 * 60 * 1000);
    assert.deepEqual([pat.x, pat.y], [1300, 1900], 'not yet');
    w.s.clock.advance(2 * 60 * 1000);
    assert.ok(
      Math.abs(pat.x - 1336) <= 2 && Math.abs(pat.y - 1997) <= 2,
      `beside Britain's moongate: ${pat.x},${pat.y}`,
    );
    assert.ok(w.told(pat, 1159484));
    assert.deepEqual([kim.x, kim.y], [1300, 1902], 'a full account stays');
    assert.ok(w.s.events.some((one) => one.type === 'account.ghost.moved'));
  });

  test("Endless Journey's own: no ethereal sand from the Mining Cooperative", async () => {
    const w = await shard();
    const pat = await w.person(1, 'Pat', 'pat', 30, 30, 'endless');
    const ff = w.service<{ buySand(by: Being): Thing | undefined }>('forsaken-foes');
    w.being(pat).pack!.add('gold', 100_000);
    assert.equal(ff.buySand(w.being(pat)), undefined);
    assert.equal(w.last(pat), 1159249);
  });

  test('a champion spawn gives an Endless Journey account nothing: no scroll of power', async () => {
    const run = async (kind: 'full' | 'endless'): Promise<number> => {
      const w = await shard('ej', 'britannia');
      const p = await w.person(1, 'Pat', 'pat', 5560, 826, kind);
      w.s.world.relocate(p, { map: 0, x: 5560, y: 826, z: 0 });
      w.s.world.setScriptData('champion-spawns', 'spawn:despise', {
        active: true,
        type: 'verminhorde',
        level: 16,
        kills: 0,
        whites: 0,
        expires: Date.now() + DAY,
        out: [],
        restarts: false,
        red: [],
        white: [],
        fixtures: [],
      });
      const champ = w.s.npcs.spawn('rabbit', { map: 0, x: 5559, y: 826, z: 0 }, 0)!;
      w.s.scripts.being(champ).data['championOf'] = 'despise';
      withLuck(0.99, () => w.s.combat.kill(champ, p));
      w.s.clock.advance(200);
      return w
        .being(p)
        .pack!.contents()
        .filter((one) => one.kind === 'power scroll').length;
    };
    assert.equal(await run('full'), 6);
    assert.equal(await run('endless'), 0);
  });

  test("the API: an account's kind read and set, with its event; the world's settings and its Endless Journey accounts", async () => {
    const w = await shard();
    await w.person(1, 'Pat', 'pat', 30, 30);
    const api = buildApi({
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
    const act = async (path: string, body: Record<string, unknown>): Promise<string> => {
      try {
        return String(await api.actions[path]!.run(body as never, 'boss'));
      } catch (error) {
        return `${(error as { status?: number }).status ?? ''} ${(error as Error).message}`;
      }
    };
    const read = (): { username: string; kind: string; lastSeen: string | null }[] =>
      api.reads['/api/accounts']!('boss', new URLSearchParams()) as never;
    assert.equal(read().find((one) => one.username === 'pat')?.kind, 'full');
    assert.match(
      await act('/api/accounts/kind', { account: 'pat', kind: 'endless' }),
      /is an Endless Journey account/,
    );
    assert.equal(read().find((one) => one.username === 'pat')?.kind, 'endless');
    assert.ok(
      w.s.events.some(
        (one) =>
          one.type === 'account.changed' &&
          one.data['what'] === 'kind' &&
          one.data['by'] === 'boss',
      ),
    );
    assert.match(await act('/api/accounts/kind', { account: 'pat', kind: 'trial' }), /^400/);
    assert.match(await act('/api/accounts/kind', { account: 'nobody', kind: 'full' }), /^404/);
    const world = (await api.reads['/api/world']!('boss', new URLSearchParams())) as Record<
      string,
      unknown
    >;
    assert.deepEqual(world['endlessAccounts'], {
      heeded: true,
      newAccounts: 'full',
      lapseDays: 0,
      characters: 2,
      bankItems: 20,
      ghostMinutes: 30,
      endless: ['pat'],
    });
  });
});
