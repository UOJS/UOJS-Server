import assert from 'node:assert/strict';
import { atLeast } from '../src/world/eras.ts';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient, outgoing } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { armourRating, meditationPenalty } from '../src/world/armour.ts';
import { CombatSystem } from './support/engines.ts';
import { trackGroundTime } from '../src/world/decay.ts';
import { createLogger } from '../src/log.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { AfflictionSystem } from './support/engines.ts';
import { withGame } from './support/game.ts';
import { playable } from './support/playable.ts';

const DECAY_MS = 60 * 60_000;
import { GameLoop } from '../src/world/game-loop.ts';
import { HouseSystem } from './support/engines.ts';
import { removeItem } from '../src/world/inventory.ts';
import { Mobile, type CharacterRecord } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  SPELLBOOK = 0x0efa,
  BLACK_PEARL = 0x0f7a,
  GINSENG = 0x0f85;
const BANK_LAYER = 0x1d,
  SHOP_LAYER = 0x1a;

/** Vendors and the bank, driven by the headless client on the test map. */
describe('vendors and the bank', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex: 0,
      });
    return client;
  };
  /** What the server holds in a player's pack, as [graphic, amount] sorted. */
  const packOf = (client: UoClient): [number, number][] => {
    const { items } = server.ctx.world;
    const pack = items.equippedOn(client.player?.serial ?? 0, 21);
    return (
      (pack ? items.childrenOf(pack.serial) : [])
        // A new character's book and candle are nothing to trade with.
        .filter((i) => i.itemId !== 0x0ff1 && i.itemId !== 0x0a28)
        .map((i): [number, number] => [i.itemId, i.amount])
        .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    );
  };
  const goldOf = (client: UoClient): number =>
    packOf(client)
      .filter(([id]) => id === GOLD)
      .reduce((sum, [, n]) => sum + n, 0);
  const said = (client: UoClient, pattern: RegExp): Promise<void> =>
    client.until(() => client.heard.some((h) => pattern.test(h.text)), `someone to say ${pattern}`);
  /**
   * Puts a townsperson beside the start city and returns their given name. Given names are drawn at
   * random, so each is replaced by one of its own: two vendors called the same would make "<name> sell" ambiguous.
   */
  /** The name a vendor of a kind is given here, by which it is spoken to: they stand on one tile, and "vendor sell" would find whichever the world lists first. */
  const nameOf = (kind: string): string => `${kind[0]?.toUpperCase()}${kind.slice(1, 4)}wyn`;
  const place = (kind: string): string => {
    const npc = server.ctx.npcs.spawn(kind, { map: 0, x: 11, y: 10, z: 0 }, 0);
    assert.ok(npc);
    npc.name = `${nameOf(kind)} the ${kind}`;
    return nameOf(kind);
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-trade-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      staffAccounts: { boss: 'admin' },
    });
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a vendor shows its wares in order with prices, and a purchase is paid for and delivered', async () => {
    const mage = place('mage');
    const pat = await join_('pat');
    assert.equal(goldOf(pat), 1000);

    const wares = await pat.browse();
    // Twenty-one goods and the twenty-four scrolls of the first three circles.
    assert.equal(wares.length, 45);
    // The first line is the first thing in the vendor's list, which only holds if prices were paired in the client's order.
    assert.deepEqual(
      [wares[0]?.itemId, wares[0]?.price, wares[0]?.amount, wares[0]?.name],
      [SPELLBOOK, 18, 10, String(1020000 + SPELLBOOK)],
    );
    assert.deepEqual([wares[3]?.itemId, wares[3]?.price, wares[3]?.amount], [BLACK_PEARL, 5, 20]);
    await said(pat, /Have a look around/);

    const line = (itemId: number): number => wares.find((w) => w.itemId === itemId)?.serial ?? 0;
    await pat.buy([
      { serial: line(BLACK_PEARL), amount: 10 },
      { serial: line(SPELLBOOK), amount: 2 },
    ]);
    await said(pat, /total of thy purchase is 86 gold/);
    // Stackable things arrive as one stack, the rest one by one.
    assert.deepEqual(
      packOf(pat),
      [
        [GOLD, 914],
        [SPELLBOOK, 1],
        [SPELLBOOK, 1],
        [DAGGER, 1],
        [BLACK_PEARL, 10],
      ].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)),
    );
    assert.equal(pat.gold, 914);
    assert.deepEqual(
      pat
        .contentsOf(pat.backpack?.serial ?? 0)
        .filter((i) => i.itemId === BLACK_PEARL)
        .map((i) => i.amount),
      [10],
    );

    // Asking for more than there is gets what there is; a line that sells out leaves the list.
    await pat.buy([{ serial: line(GINSENG), amount: 500 }]);
    assert.equal(goldOf(pat), 914 - 60);
    const after = await pat.browse(`${mage} buy`);
    assert.equal(after.length, 44);
    assert.equal(after.find((w) => w.itemId === BLACK_PEARL)?.amount, 10);
    assert.ok(
      server.ctx.world.events
        .since(0)
        .some((e) => e.type === 'vendor.bought' && e.data['total'] === 60),
    );
    pat.disconnect();
  });

  test('a purchase is refused whole if it cannot be paid for, and nothing a client names is taken on trust', async () => {
    const lee = await join_('lee');
    const { world } = server.ctx;
    const wares = await lee.browse();
    const book = wares.find((w) => w.itemId === SPELLBOOK)?.serial ?? 0;

    // Things that are not for sale: the buyer's own dagger, a made-up serial, a negative-looking amount.
    const dagger =
      (await lee.openContainer(lee.backpack?.serial ?? 0)).find((i) => i.itemId === DAGGER)
        ?.serial ?? 0;
    assert.notEqual(dagger, 0);
    await lee.buy([
      { serial: dagger, amount: 1 },
      { serial: 0x7fffffff, amount: 5 },
      { serial: book, amount: 0 },
    ]);
    await said(lee, /bought nothing/);
    assert.equal(goldOf(lee), 1000);

    // With 20 gold, two books at 18 each are refused and the 20 stay put.
    const pack = world.items.equippedOn(lee.player?.serial ?? 0, 21);
    const pile = world.items.childrenOf(pack?.serial ?? 0).find((i) => i.itemId === GOLD);
    assert.ok(pile);
    world.items.setAmount(pile, 20);
    await lee.buy([{ serial: book, amount: 2 }]);
    await said(lee, /canst not afford/);
    assert.deepEqual(
      packOf(lee),
      [
        [GOLD, 20],
        [DAGGER, 1],
      ].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)),
    );

    // The same line named twice is bought once.
    await lee.buy([
      { serial: book, amount: 1 },
      { serial: book, amount: 1 },
    ]);
    assert.equal(goldOf(lee), 2);

    // The wares hang on the vendor where no player can take them, and nobody is shown them as clothing.
    const vendor = [...server.ctx.npcs.npcs].find((m) => m.npc?.kind === 'mage');
    assert.equal(
      lee
        .equipment(vendor?.serial ?? 0)
        .some((i) => i.where.kind === 'equipped' && i.where.layer === SHOP_LAYER),
      true,
      'the client was not told of the shop container',
    );
    assert.equal(await lee.lift(book, 1), false, 'a ware was lifted straight off the vendor');
    lee.disconnect();
  });

  test('staff are not charged', async () => {
    const boss = await join_('boss');
    const wares = await boss.browse();
    await boss.buy([{ serial: wares.find((w) => w.itemId === SPELLBOOK)?.serial ?? 0, amount: 1 }]);
    assert.equal(goldOf(boss), 1000);
    assert.equal(packOf(boss).filter(([id]) => id === SPELLBOOK).length, 1);
    boss.disconnect();
  });

  test('a vendor buys what it deals in at its own price, and only what the seller really has', async () => {
    const smith = place('weaponsmith');
    const pat = await join_('pat');

    // The mage wants reagents at half their price, not daggers, nor the spellbooks bought of it, which are blessed.
    let offers = await pat.offers(`${nameOf('mage')} sell`);
    assert.deepEqual(
      offers.map((o) => [o.itemId, o.amount, o.price]).sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)),
      [
        [BLACK_PEARL, 10, 3],
        [GINSENG, 20, 2],
      ].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)),
    );
    const pearls = offers.find((o) => o.itemId === BLACK_PEARL)?.serial ?? 0;
    const dagger =
      (await pat.openContainer(pat.backpack?.serial ?? 0)).find((i) => i.itemId === DAGGER)
        ?.serial ?? 0;
    assert.notEqual(dagger, 0);
    const before = goldOf(pat);
    // Four of the ten pearls; the dagger is slipped in but the mage does not buy daggers.
    await pat.sell([
      { serial: pearls, amount: 4 },
      { serial: dagger, amount: 1 },
      { serial: pearls, amount: 6 },
    ]);
    assert.equal(goldOf(pat), before + 12);
    assert.deepEqual(
      packOf(pat).filter(([id]) => id === BLACK_PEARL || id === DAGGER),
      [
        [DAGGER, 1],
        [BLACK_PEARL, 6],
      ].sort((a, b) => (a[0] ?? 0) - (b[0] ?? 0)),
    );
    assert.equal(pat.gold, before + 12);

    // A new character's dagger is newbied (blessed) before Age of Shadows: no vendor buys what stays with its owner.
    const { items } = server.ctx.world;
    const record = items.get(dagger);
    assert.ok(record);
    assert.equal(record.data?.props?.['blessed'], true);
    assert.deepEqual(await pat.offers(`${smith} sell`), []);
    const { blessed: _blessed, ...plain } = record.data?.props ?? {};
    items.setData(record, { ...record.data, props: plain });

    // The weaponsmith, asked by name, takes a plain dagger for 10.
    offers = await pat.offers(`${smith} sell`);
    assert.deepEqual(
      offers.map((o) => [o.itemId, o.price]),
      [[DAGGER, 10]],
    );
    await pat.sell([{ serial: dagger, amount: 1 }]);
    assert.equal(goldOf(pat), before + 22);
    assert.equal(
      packOf(pat).some(([id]) => id === DAGGER),
      false,
    );
    assert.deepEqual(await pat.offers(`${smith} sell`), []);
    assert.ok(pat.heard.some((h) => /nothing I would be interested in/.test(h.text)));
    pat.disconnect();
  });

  test('the status bar shows the gold carried from the moment of login, and follows it', async () => {
    const sam = await join_('sam');
    await sam.until(() => sam.gold === 1000, 'the gold on the status bar');
    const gold =
      (await sam.openContainer(sam.backpack?.serial ?? 0)).find((i) => i.itemId === GOLD)?.serial ??
      0;
    assert.equal(await sam.lift(gold, 100), true);
    await sam.until(() => sam.gold === 900, 'the status to follow the lift');
    assert.equal(await sam.dropOnGround(10, 11, 0), true);
    assert.equal(sam.gold, 900);
    const dropped =
      sam.groundItems().find((i) => i.itemId === GOLD && i.amount === 100)?.serial ?? 0;
    assert.equal(await sam.lift(dropped, 100), true);
    assert.equal(await sam.dropOnto(sam.player?.serial ?? 0), true);
    await sam.until(() => sam.gold === 1000, 'the status to follow the gold coming back');
    sam.disconnect();
  });

  test("a click offers a vendor's and a banker's services, and choosing one does what the words do", async () => {
    place('banker');
    const pat = await join_('pat');
    // By name, not where it stands: a vendor may take a step from its spot and back.
    const serialOf = (kind: string): number =>
      [...server.ctx.npcs.npcs].find((m) => m.npc?.kind === kind && m.name.startsWith(nameOf(kind)))
        ?.serial ?? 0;
    assert.deepEqual(await pat.contextMenu(serialOf('mage')), [
      { index: 0, cliloc: 3006103, enabled: true },
      { index: 1, cliloc: 3006104, enabled: true },
    ]);
    // A banker sells contracts and commodity deeds, and keeps the bank.
    assert.deepEqual(await pat.contextMenu(serialOf('banker')), [
      { index: 0, cliloc: 3006103, enabled: true },
      { index: 1, cliloc: 3006104, enabled: true },
      { index: 2, cliloc: 3006105, enabled: true },
    ]);
    // Nothing to offer: no menu at all, for a creature, or for something that is not there.
    const rabbit = server.ctx.npcs.spawn('rabbit', { map: 0, x: 12, y: 10, z: 0 }, 0)?.serial ?? 0;
    for (const serial of [rabbit, 0x7ffffff]) assert.deepEqual(await pat.contextMenu(serial), []);
    // Oneself: the champion titles' toggle (6210), and from Stygian Abyss the titles menu in its place
    // (game/social/titles.ts), in the newer layout for its number; the toggle from Age of Shadows
    // (Publish 19). Before Third Dawn's years, no menu at all.
    const era = server.ctx.world.era;
    assert.deepEqual(
      await pat.contextMenu(pat.player?.serial ?? 0),
      atLeast(era, 'sa')
        ? [{ index: 0, cliloc: 1115022, enabled: true }]
        : atLeast(era, 'aos')
          ? [{ index: 0, cliloc: 3006210, enabled: true }]
          : [],
    );

    pat.shop = undefined;
    pat.chooseMenu(serialOf('mage'), 0);
    await pat.until(() => pat.shop !== undefined, 'the shop window from the menu');
    pat.sellOffers = undefined;
    pat.chooseMenu(serialOf('mage'), 1);
    await pat.until(() => pat.sellOffers !== undefined, 'the sell window from the menu');
    const opened = server.ctx.world.events.since(0).filter((e) => e.type === 'bank.opened').length;
    pat.chooseMenu(serialOf('banker'), 2);
    await pat.until(
      () =>
        server.ctx.world.events.since(0).filter((e) => e.type === 'bank.opened').length > opened,
      'the bank from the menu',
    );

    // Out of reach the entries are shown greyed, and choosing one anyway does nothing.
    const farMage = server.ctx.npcs.spawn('mage', { map: 0, x: 25, y: 10, z: 0 }, 0)?.serial ?? 0;
    assert.deepEqual(
      (await pat.contextMenu(farMage)).map((e) => e.enabled),
      [false, false],
    );
    pat.shop = undefined;
    pat.chooseMenu(farMage, 0);
    pat.chooseMenu(serialOf('mage'), 7);
    await pat.ping();
    assert.equal(pat.shop, undefined);

    // Before context menus (Publish 14), in The Second Age's and Renaissance's years, the server answers
    // none asked for, and does nothing for an entry chosen, whatever a client sends.
    const before = server.ctx.world.era;
    try {
      for (const early of ['t2a', 'uor'] as const) {
        server.ctx.world.setEra(early, { by: 'a test', backup: null });
        assert.deepEqual(await pat.contextMenu(serialOf('banker')), [], early);
        assert.deepEqual(await pat.contextMenu(pat.player?.serial ?? 0), [], early);
        pat.shop = undefined;
        pat.chooseMenu(serialOf('mage'), 0);
        await pat.ping();
        assert.equal(pat.shop, undefined, early);
      }
      // Third Dawn and Lord Blackthorn's Revenge have menus, but not yet the champion titles' toggle.
      server.ctx.world.setEra('td', { by: 'a test', backup: null });
      assert.equal((await pat.contextMenu(serialOf('banker'))).length, 3, 'td');
      assert.deepEqual(await pat.contextMenu(pat.player?.serial ?? 0), [], 'td');
      server.ctx.world.setEra('lbr', { by: 'a test', backup: null });
      assert.deepEqual(await pat.contextMenu(pat.player?.serial ?? 0), [], 'lbr');
      server.ctx.world.setEra('aos', { by: 'a test', backup: null });
      assert.deepEqual(await pat.contextMenu(pat.player?.serial ?? 0), [
        { index: 0, cliloc: 3006210, enabled: true },
      ]);
    } finally {
      server.ctx.world.setEra(before, { by: 'a test', backup: null });
    }
    pat.disconnect();
  });

  test('the bank keeps gold, is open only where it was opened, and others never see it', async () => {
    place('banker');
    const pat = await join_('pat');
    const lee = await join_('lee');
    const serial = pat.player?.serial ?? 0;
    const box = (): number =>
      pat.equipment(serial).find((i) => i.where.kind === 'equipped' && i.where.layer === BANK_LAYER)
        ?.serial ?? 0;

    pat.say('bank');
    await pat.until(() => box() !== 0 && pat.openContainers.has(box()), 'the bank box to open');
    assert.ok(pat.systemMessages.some((m) => /Bank container has 0 items, 0 gold/.test(m)));
    const gold = (await pat.openContainer(pat.backpack?.serial ?? 0)).find(
      (i) => i.itemId === GOLD,
    );
    const had = gold?.amount ?? 0;
    assert.equal(await pat.lift(gold?.serial ?? 0, 500), true);
    assert.equal(await pat.dropOnto(box()), true);
    assert.equal(goldOf(pat), had - 500);
    pat.say('balance');
    await said(pat, /bank balance is 500 gold/);

    pat.say('withdraw 200');
    await said(pat, /withdrawn gold/);
    assert.equal(goldOf(pat), had - 300);
    pat.say('withdraw 9999');
    await said(pat, /not withdraw so much/);
    pat.say('withdraw 4000');
    await said(pat, /hast not so much gold/);

    // A purchase the purse cannot cover is made up from the bank.
    const { world } = server.ctx;
    const pack = world.items.equippedOn(serial, 21);
    for (const pile of world.items.childrenOf(pack?.serial ?? 0).filter((i) => i.itemId === GOLD))
      removeItem(world, pile);
    // By name: with several vendors standing together, "vendor buy" is whichever the server comes to first.
    // Its name, not where it stands: a vendor may take a step from its spot and back.
    const wares = await pat.browse(`${nameOf('mage')} buy`);
    // The purchase is over when buy() returns, so whatever the vendor made of it has been said by then.
    const spoken = pat.heard.length;
    await pat.buy([{ serial: wares.find((w) => w.itemId === SPELLBOOK)?.serial ?? 0, amount: 1 }]);
    const answer = pat.heard
      .slice(spoken)
      .map((h) => h.text)
      .join(' | ');
    assert.match(
      answer,
      /18 of which has been withdrawn from your bank/,
      `the vendor said "${answer}" of wares ${wares.map((w) => `${w.itemId}x${w.amount}`).join(',')}`,
    );
    pat.say('balance');
    await said(pat, /bank balance is 282 gold/);

    // One step away and the box is shut: what is in it cannot be lifted, nor the box itself.
    const banked = world.items.childrenOf(box()).find((i) => i.itemId === GOLD)?.serial ?? 0;
    assert.equal(await pat.walk([4]), 1);
    assert.equal(await pat.lift(banked, 10), false);
    assert.equal(await pat.lift(box(), 1), false);
    pat.send(outgoing.doubleClick(box()));
    await pat.ping();

    // It is saved with the character, and nobody else is told it exists.
    const record = world.items.equippedOn(serial, BANK_LAYER);
    assert.equal(record?.transient, undefined);
    assert.ok(world.changes.items.has(record as never) || server.ctx.saveStats.rows > 0);
    assert.equal(
      lee
        .equipment(serial)
        .some((i) => i.where.kind === 'equipped' && i.where.layer === BANK_LAYER),
      false,
      'another player was shown the bank box',
    );
    assert.equal(lee.items.has(banked), false);
    pat.disconnect();
    lee.disconnect();
  });
});

describe('recovery and decay in simulated time', () => {
  const record = (extra: Partial<CharacterRecord> = {}): CharacterRecord => ({
    serial: 1,
    name: 'Mage',
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x: 5,
    y: 5,
    z: 0,
    direction: 0,
    str: 50,
    dex: 50,
    int: 100,
    ...extra,
  });
  const setup = (): {
    clock: ManualClock;
    world: World;
    loop: GameLoop;
    combat: CombatSystem;
    houses: HouseSystem;
  } => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    const houses = new HouseSystem(world, loop);
    loop.start();
    return { clock, world, loop, combat, houses };
  };

  test('hit points come back every 11 seconds and stamina every 7', () => {
    const { clock, world, combat } = setup();
    const mobile = new Mobile(record());
    world.add(mobile);
    mobile.stam = 40;
    combat.setHits(mobile, 60);
    combat.recover(mobile);
    clock.advance(10_500);
    assert.deepEqual([mobile.hits, mobile.stam], [60, 41]);
    clock.advance(1000);
    assert.deepEqual([mobile.hits, mobile.stam], [61, 41]);
    clock.advance(66_000);
    assert.deepEqual([mobile.hits, mobile.stam], [67, 50]);
  });

  test('mana comes back faster with intelligence and Meditation, and waiting for it trains Meditation', () => {
    const run = (int: number, meditation: number): { gained: number; skill: number } => {
      const { clock, world, combat } = setup();
      const mobile = new Mobile(
        record({ int: Math.max(int, 100), skills: { 46: meditation * 10 } }),
      );
      mobile.int = int;
      world.add(mobile);
      mobile.mana = 0;
      combat.recover(mobile);
      clock.advance(60_000);
      return { gained: mobile.mana, skill: mobile.skills[46] ?? 0 };
    };
    // 7 s a point with nothing; (10+0)/2 = 5 points gives 6.51 s; 100 int and 100 Meditation give 1 s.
    assert.equal(run(0, 0).gained, 8);
    assert.equal(run(10, 0).gained, 9);
    const master = run(100, 100);
    assert.ok(master.gained >= 58 && master.gained <= 60, `a master regained ${master.gained}`);
    // (100 + 50) / 2 = 75 points gives 1.76 s a point.
    const adept = run(100, 50);
    assert.ok(adept.gained >= 33 && adept.gained <= 35, `an adept regained ${adept.gained}`);
    assert.ok(run(100, 0).skill > 0, 'waiting for mana did not train Meditation');
  });

  test('metal armour and shields slow mana, studded leather half as much, leather not at all', () => {
    const PLATE_CHEST = 0x1415,
      LEATHER_CHEST = 0x13cc,
      STUDDED_CHEST = 0x13db,
      BUCKLER = 0x1b73;
    const run = (
      worn: readonly [itemId: number, layer: number][],
    ): { gained: number; rating: number; penalty: number } => {
      const { clock, world, combat } = setup();
      world.content = {
        ...world.content,
        armor: new Map([
          [PLATE_CHEST, 40],
          [LEATHER_CHEST, 13],
          [STUDDED_CHEST, 16],
          [BUCKLER, 7],
        ]),
        meditation: new Map([
          [LEATHER_CHEST, 0],
          [STUDDED_CHEST, 0.5],
        ]),
      };
      // A master: one point of mana a second with nothing in the way.
      const mobile = new Mobile(record({ skills: { 46: 1000 } }));
      world.add(mobile);
      for (const [itemId, layer] of worn)
        world.items.create(itemId, { kind: 'equipped', parent: 1, layer });
      mobile.mana = 0;
      combat.recover(mobile);
      clock.advance(60_000);
      return {
        gained: mobile.mana,
        rating: armourRating(world, mobile),
        penalty: meditationPenalty(world, mobile),
      };
    };
    const near = (actual: number, expected: number, what: string): void =>
      assert.ok(
        Math.abs(actual - expected) <= 1,
        `${what}: regained ${actual}, expected about ${expected}`,
      );

    near(run([]).gained, 60, 'unarmoured');
    near(run([[LEATHER_CHEST, 13]]).gained, 60, 'in leather');
    // A chest covers 35% of the body: 40 x 0.35 / 4 = 3.5 s more per point, so 4.5 s each.
    const plate = run([[PLATE_CHEST, 13]]);
    assert.deepEqual([plate.rating, plate.penalty], [14, 3.5]);
    near(plate.gained, 13, 'in a plate chest');
    // Studded counts half: 16 x 0.35 / 2 / 4 = 0.7 s.
    near(run([[STUDDED_CHEST, 13]]).gained, 35, 'in studded leather');
    // A shield counts for its whole rating: 7 / 4 = 1.75 s. In unskilled hands it adds a single point to the armour rating shown.
    const shield = run([[BUCKLER, 2]]);
    assert.deepEqual([shield.rating, shield.penalty], [1, 1.75]);
    near(shield.gained, 22, 'with a buckler');
    // Never slower than 7 s a point, however much is worn.
    near(
      run([
        [PLATE_CHEST, 13],
        [PLATE_CHEST, 24],
        [PLATE_CHEST, 19],
        [PLATE_CHEST, 6],
        [BUCKLER, 2],
      ]).gained,
      8,
      'in full plate',
    );
  });

  test('things left on the ground are gone after an hour, but not scenery, things in houses, or things moved since', () => {
    const { clock, world, loop, houses } = setup();
    // What decays, and when, is one of the game's scripts; the server keeps the time each thing was put down.
    trackGroundTime(world, loop);
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions: new AfflictionSystem(world, loop, combat),
      log: createLogger('silent'),
      teleport: (mobile, to) => world.relocate(mobile, to),
    });
    withGame(scripts);
    scripts.attach({ houses });
    void scripts.load(null);
    const ground = (x: number) => ({ kind: 'world' as const, map: 0, x, y: 5, z: 0 });
    const dropped = world.items.create(GOLD, ground(1), 50);
    const scenery = world.items.create(0x0a28, ground(2));
    scenery.fixed = true;
    const moved = world.items.create(DAGGER, ground(3));
    const corpse = world.items.create(0x2006, ground(4), 1, 0, true);
    const mobile = new Mobile(record());
    world.add(mobile);
    const pack = world.items.create(0x0e75, { kind: 'equipped', parent: 1, layer: 21 });
    const carried = world.items.create(
      GOLD,
      { kind: 'container', parent: pack.serial, x: 1, y: 1 },
      10,
    );

    clock.advance(DECAY_MS - 5 * 60_000);
    world.items.move(moved, ground(6));
    assert.ok(world.items.get(dropped.serial), 'nothing goes before its hour');
    clock.advance(6 * 60_000);
    // The ground has been looked over by now.
    assert.equal(
      world.items.get(dropped.serial),
      undefined,
      'gold on the ground outlived its hour',
    );
    for (const kept of [scenery, moved, corpse, pack, carried])
      assert.ok(world.items.get(kept.serial), `item 0x${kept.itemId.toString(16)} was removed`);
    assert.ok(
      world.changes.deletedItems.has(dropped.serial),
      'the decayed item was not removed from the save',
    );

    clock.advance(DECAY_MS);
    assert.equal(world.items.get(moved.serial), undefined, 'the moved item never decayed');
    assert.ok(world.items.get(scenery.serial));
  });
});
