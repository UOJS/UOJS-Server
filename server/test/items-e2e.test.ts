import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { startTestServer, type TestServer } from './support/client.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  BACKPACK = 0x0e75;
const ONE_HANDED = 1,
  SHIRT = 5,
  /** A doublet, which a new character may wear in place of a shirt. */
  MIDDLE_TORSO = 17,
  BOOK = 0x0ff1,
  CANDLE = 0x0a28;
const FAR_CITY = 1;

/** Items, equipment, containers and speech, driven by the headless client on the test map. */
describe('items and speech', () => {
  let ts: TestServer;
  let uoDataDir: string;
  const clients: UoClient[] = [];

  const join_ = async (account: string, cityIndex = 0): Promise<UoClient> => {
    const client = new UoClient({ port: ts.port });
    clients.push(client);
    await client.login(account, 'secret');
    await client.createCharacter({ name: account[0]?.toUpperCase() + account.slice(1), cityIndex });
    return client;
  };
  const serialOf = (client: UoClient): number => client.player?.serial ?? -1;
  const packItem = async (client: UoClient, itemId: number): Promise<number> => {
    const pack = client.backpack;
    assert.ok(pack, 'no backpack');
    const item = (await client.openContainer(pack.serial)).find((i) => i.itemId === itemId);
    assert.ok(item, `no item 0x${itemId.toString(16)} in the pack`);
    return item.serial;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    ts = await startTestServer({ uoDataDir, maps: TEST_MAPS, startCities: TEST_CITIES });
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await ts.stop();
    await rm(uoDataDir, { recursive: true, force: true });
  });

  test('a new character is dressed, and others see what it wears', async () => {
    const anna = await join_('anna');
    assert.deepEqual(
      anna
        .equipment()
        .map((i) => (i.where.kind === 'equipped' ? i.where.layer : 0))
        // A shirt or a fancy shirt, or a doublet: shown as one, a shirt.
        .map((layer) => (layer === MIDDLE_TORSO ? SHIRT : layer))
        .sort((a, b) => a - b),
      [3, 4, 5, 21],
    );
    assert.equal(anna.backpack?.itemId, BACKPACK);

    const contents = await anna.openContainer(anna.backpack?.serial ?? 0);
    assert.deepEqual(
      contents.map((i) => [i.itemId, i.amount]).sort(),
      [
        [GOLD, 1000],
        [DAGGER, 1],
        [BOOK, 1],
        [CANDLE, 1],
      ].sort(),
    );

    const bert = await join_('bert');
    assert.equal(bert.equipment(serialOf(anna)).length, 4);
    await anna.until(
      () => anna.equipment(serialOf(bert)).length === 4,
      'the newcomer to appear dressed',
    );

    assert.deepEqual(await anna.openPaperdoll(), { title: 'Anna', own: true });
    assert.deepEqual(await anna.openPaperdoll(serialOf(bert)), { title: 'Bert', own: false });
    assert.equal(await anna.look(serialOf(bert)), 'Bert');
    assert.equal(await anna.look(await packItem(anna, DAGGER)), 1020000 + DAGGER);
  });

  test('an item goes from pack to ground to hand, and everyone nearby sees each step', async () => {
    const carl = await join_('carl');
    const dora = await join_('dora');
    const dagger = await packItem(carl, DAGGER);
    const { x, y } = carl.position;

    assert.equal(await carl.lift(dagger), true);
    assert.equal(await carl.dropOnGround(x + 1, y, 0), true);
    assert.deepEqual(carl.items.get(dagger)?.where, { kind: 'world', x: x + 1, y, z: 0 });
    await dora.until(
      () => dora.items.get(dagger)?.where.kind === 'world',
      'the dropped item to appear',
    );

    // Someone arriving afterwards is shown what is lying about.
    const late = await join_('late');
    assert.equal(late.items.get(dagger)?.where.kind, 'world');

    assert.equal(await carl.lift(dagger), true);
    await dora.until(() => !dora.items.has(dagger), 'the lifted item to vanish');
    assert.equal(await carl.equip(ONE_HANDED), true);
    assert.deepEqual(carl.items.get(dagger)?.where, {
      kind: 'equipped',
      parent: serialOf(carl),
      layer: ONE_HANDED,
    });
    await dora.until(
      () => dora.equipment(serialOf(carl)).some((i) => i.serial === dagger),
      'the weapon to show as worn',
    );

    // And back into the pack by dropping it on oneself.
    assert.equal(await carl.lift(dagger), true);
    assert.equal(await carl.dropOnto(serialOf(carl)), true);
    assert.equal(carl.items.get(dagger)?.where.kind, 'container');
    await dora.until(
      () => !dora.equipment(serialOf(carl)).some((i) => i.serial === dagger),
      'the weapon to be unworn',
    );
  });

  test('part of a stack can be taken, and stacks merge when dropped together', async () => {
    const erik = await join_('erik');
    const gold = await packItem(erik, GOLD);
    const pack = erik.backpack?.serial ?? 0;
    const { x, y } = erik.position;

    assert.equal(await erik.lift(gold, 300), true);
    assert.equal(await erik.dropOnGround(x, y + 1, 0), true);
    assert.equal(erik.items.get(gold)?.amount, 300);
    const rest = erik.contentsOf(pack).find((i) => i.itemId === GOLD);
    assert.equal(rest?.amount, 700);

    assert.equal(await erik.lift(gold), true);
    assert.equal(await erik.dropOnto(rest?.serial ?? 0), true);
    assert.equal(erik.items.get(rest?.serial ?? 0)?.amount, 1000);
    assert.equal((await erik.openContainer(pack)).filter((i) => i.itemId === GOLD).length, 1);
  });

  test('who puts something down hears it: on the ground, on a pile, in a container, and coins clink', async () => {
    const sol = await join_('sol');
    const tia = await join_('tia');
    const { items } = ts.server.ctx.world;
    const dagger = await packItem(sol, DAGGER);
    const gold = await packItem(sol, GOLD);
    const pack = sol.backpack?.serial ?? 0;
    const { x, y } = sol.position;
    const heard = async (what: string, sound: number) => {
      await sol.until(() => sol.sounds.at(-1) === sound, what);
      sol.sounds.length = 0;
    };
    await tia.until(() => tia.equipment(serialOf(sol)).length > 0, 'Sol to be seen');
    tia.sounds.length = 0;
    sol.sounds.length = 0;

    assert.equal(await sol.lift(dagger), true);
    await heard('a thing picked up', 0x57);
    assert.equal(await sol.dropOnGround(x + 1, y, 0), true);
    await heard('a thing put on the ground', 0x42);
    // One coin, then three more onto it: four clink as a few do.
    assert.equal(await sol.lift(gold, 1), true);
    assert.equal(await sol.dropOnGround(x, y + 1, 0), true);
    await heard('a coin put down', 0x2e4);
    const rest = sol.contentsOf(pack).find((i) => i.itemId === GOLD);
    assert.equal(await sol.lift(rest?.serial ?? 0, 3), true);
    assert.equal(await sol.dropOnto(gold), true);
    await heard('coins put on coins', 0x2e5);
    // On oneself, into the pack: a bag's sound.
    assert.equal(await sol.lift(dagger), true);
    assert.equal(await sol.dropOnto(serialOf(sol)), true);
    await heard('a thing put in the pack', 0x48);
    // In a gift box, whose sound is of wood; a pile of coins in it clinks instead.
    const box = items.create(0x232a, { kind: 'container', parent: pack, x: 1, y: 1 });
    assert.equal(await sol.lift(dagger), true);
    assert.equal(await sol.dropOnto(box.serial), true);
    await heard('a thing put in a box', 0x42);
    const coins = items.childrenOf(pack).find((i) => i.itemId === GOLD);
    assert.equal(await sol.lift(coins?.serial ?? 0, 10), true);
    assert.equal(await sol.dropOnto(box.serial), true);
    await heard('coins put in a box', 0x2e6);
    // Nobody else hears any of it.
    await new Promise((done) => setTimeout(done, 100));
    assert.deepEqual(tia.sounds, []);
  });

  test('a pile dropped on a closed bag or on oneself joins the same inside; put at a place in it, it stays its own', async () => {
    const pia = await join_('pia');
    const { items } = ts.server.ctx.world;
    const PEARLS = GOLD; // piles on the test map's tiledata
    const pack = items.get(pia.backpack?.serial ?? 0);
    assert.ok(pack);
    for (const own of items.childrenOf(pack.serial)) if (own.itemId === PEARLS) items.delete(own);
    const bag = items.create(BACKPACK, { kind: 'container', parent: pack.serial, x: 1, y: 1 });
    const pile = (parent: number, amount: number, hue = 0) =>
      items.create(PEARLS, { kind: 'container', parent, x: 1, y: 1 }, amount, hue);
    const piles = (parent: number): number[] =>
      items
        .childrenOf(parent)
        .filter((item) => item.itemId === PEARLS)
        .map((item) => item.amount)
        .sort((a, b) => a - b);
    const carry = async (
      item: { serial: number; amount: number },
      ...to: [number, number?, number?]
    ) => {
      assert.equal(await pia.lift(item.serial, item.amount), true);
      assert.equal(await pia.dropOnto(...to), true);
    };

    // On the bag: one pile of both.
    const inBag = pile(bag.serial, 20);
    await carry(pile(pack.serial, 30), bag.serial);
    assert.deepEqual(piles(bag.serial), [50]);
    assert.equal(inBag.amount, 50);
    assert.deepEqual(piles(pack.serial), []);

    // On oneself: into the pack's own pile.
    pile(pack.serial, 5);
    await carry(pile(bag.serial, 7, 0), serialOf(pia));
    assert.deepEqual(piles(pack.serial), [12]);

    // At a place in the open bag: where it was put.
    await carry(pile(pack.serial, 3), bag.serial, 40, 70);
    assert.deepEqual(piles(bag.serial), [3, 50]);

    // Of another colour, blessed, or more than a pile holds: beside it.
    for (const item of items.childrenOf(bag.serial)) items.delete(item);
    const full = pile(bag.serial, 10);
    await carry(pile(pack.serial, 1, 33), bag.serial);
    const blessed = pile(pack.serial, 2);
    items.setData(blessed, { props: { blessed: true } });
    await carry(blessed, bag.serial);
    assert.deepEqual(piles(bag.serial), [1, 2, 10]);
    // More than the bag may weigh: back where it was, and nothing joined.
    const heavy = pile(pack.serial, 19_000);
    items.setAmount(full, 5_000);
    assert.equal(await pia.lift(heavy.serial, heavy.amount), true);
    assert.equal(await pia.dropOnto(bag.serial), false);
    assert.deepEqual(piles(bag.serial), [1, 2, 5_000]);
    assert.ok(piles(pack.serial).includes(19_000));
    items.delete(heavy);
    for (const roomy of [pack, bag]) items.setData(roomy, { ...roomy.data, holds: 5_000 });
    items.setAmount(full, 59_999);
    await carry(pile(pack.serial, 4), bag.serial);
    assert.deepEqual(piles(bag.serial), [1, 2, 4, 59_999]);
  });

  test('lifts and drops that should not work are refused and nothing is lost', async () => {
    const fay = await join_('fay');
    const gus = await join_('gus');
    const pack = fay.backpack?.serial ?? 0;
    const gold = await packItem(fay, GOLD);

    assert.equal(await fay.lift(pack), false, 'the backpack cannot be taken off');
    assert.equal(fay.lastLiftRejection, 0);

    const shirt = fay
      .equipment(serialOf(gus))
      .find(
        (i) =>
          i.where.kind === 'equipped' &&
          (i.where.layer === SHIRT || i.where.layer === MIDDLE_TORSO),
      );
    assert.equal(await fay.lift(shirt?.serial ?? 0), false, "another player's clothes");
    assert.equal(fay.lastLiftRejection, 3);
    assert.equal(await fay.lift(0x7ffffff0), false, 'an item that does not exist');

    // Too far to drop, and not wearable: both come back to the pack.
    assert.equal(await fay.lift(gold), true);
    assert.equal(await fay.dropOnGround(fay.position.x + 5, fay.position.y, 0), false);
    assert.equal(fay.items.get(gold)?.where.kind, 'container');
    assert.equal(await fay.lift(gold), true);
    assert.equal(await fay.equip(ONE_HANDED), false);
    assert.equal(fay.items.get(gold)?.where.kind, 'container');

    // A second lift while holding is refused, and the first item is still held.
    const dagger = await packItem(fay, DAGGER);
    assert.equal(await fay.lift(gold), true);
    assert.equal(await fay.lift(dagger), false);
    assert.equal(fay.lastLiftRejection, 4);
    fay.holding = gold;
    assert.equal(await fay.dropOnto(pack), true);
    assert.deepEqual(
      (await fay.openContainer(pack)).map((i) => i.amount).sort((a, b) => a - b),
      [1, 1, 1, 1000],
    );
  });

  test('a ground item out of reach cannot be lifted', async () => {
    const hal = await join_('hal');
    const dagger = await packItem(hal, DAGGER);
    assert.equal(await hal.lift(dagger), true);
    assert.equal(await hal.dropOnGround(hal.position.x - 2, hal.position.y, 0), true);

    // Walk away south, then try to take it from five tiles off.
    assert.equal(await hal.walk([4, 4, 4, 4, 4], true), 5);
    assert.equal(await hal.lift(dagger), false);
    assert.equal(hal.lastLiftRejection, 1);
  });

  test('speech is heard nearby, in both wire forms, and not far away', async () => {
    const ivy = await join_('ivy');
    const jon = await join_('jon');
    const far = await join_('kim', FAR_CITY);

    ivy.say('hello there');
    await jon.until(() => jon.heard.length === 1, 'speech to arrive');
    assert.deepEqual(jon.heard[0], {
      serial: serialOf(ivy),
      name: 'Ivy',
      type: 0,
      text: 'hello there',
    });
    await ivy.until(() => ivy.heard.length === 1, 'our own speech to come back');

    // The form a real client uses when it recognises keywords: packed keyword numbers, UTF-8 text.
    ivy.say('bank, guards! Ã©', 0, [0x0002, 0x0007, 0x0102]);
    await jon.until(() => jon.heard.length === 2, 'keyword speech to arrive');
    assert.equal(jon.heard[1]?.text, 'bank, guards! Ã©');

    ivy.say(`${'x'.repeat(200)}\u0007`);
    await jon.until(() => jon.heard.length === 3, 'long speech to arrive');
    assert.equal(jon.heard[2]?.text, 'x'.repeat(128));

    await far.ping();
    assert.equal(far.heard.length, 0);
  });
});

describe('world database', () => {
  let uoDataDir: string;
  const folders: string[] = [];

  const freshConfig = async (overrides: Partial<Config> = {}): Promise<Config> => {
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-save-'));
    folders.push(dataDir);
    return {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      ...overrides,
    };
  };
  const connect = async (server: UoServer, account = 'saver'): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort });
    await client.login(account, 'secret');
    return client;
  };
  /** Reads a world database the way the server does at start-up, without disturbing a server that has it open. */
  const readBack = (config: Config): { world: World; accounts: number } => {
    const store = SqliteStore.open(join(config.dataDir, 'world.db'));
    const world = new World(TEST_MAPS);
    const accounts = store.load(world).length;
    store.close();
    return { world, accounts };
  };

  before(async () => {
    uoDataDir = await writeClientData();
  });

  after(async () => {
    for (const folder of [uoDataDir, ...folders])
      await rm(folder, { recursive: true, force: true });
  });

  test('items and characters survive a restart, including an item left on the cursor', async () => {
    const config = await freshConfig();
    let server = await UoServer.create(config);
    await server.listen();
    let client = await connect(server);
    await client.createCharacter({ name: 'Saver' });
    const pack = client.backpack?.serial ?? 0;
    const contents = await client.openContainer(pack);
    const dagger = contents.find((i) => i.itemId === DAGGER)?.serial ?? 0;
    const gold = contents.find((i) => i.itemId === GOLD)?.serial ?? 0;

    assert.equal(await client.lift(dagger), true);
    assert.equal(await client.dropOnGround(client.position.x + 1, client.position.y, 0), true);
    // Shut down while the gold is on the cursor: it must go back, not vanish.
    assert.equal(await client.lift(gold), true);
    await server.stop();

    server = await UoServer.create(config);
    await server.listen();
    client = await connect(server);
    assert.deepEqual(client.characters, ['Saver', null, null, null, null]);
    await client.playCharacter(0);
    assert.equal(client.equipment().length, 4);
    assert.equal(client.items.get(dagger)?.where.kind, 'world');
    assert.deepEqual(
      (await client.openContainer(pack))
        .filter((i) => i.itemId === GOLD || i.itemId === DAGGER)
        .map((i) => [i.serial, i.amount]),
      [[gold, 1000]],
    );
    client.disconnect();
    await server.stop();
  });

  test('changes reach the disk within the save interval, with no shutdown', async () => {
    const config = await freshConfig({ saveIntervalMs: 100 });
    const server = await UoServer.create(config);
    await server.listen();
    const client = await connect(server);
    await client.createCharacter({ name: 'Saver' });
    const serial = client.player?.serial ?? 0;
    const gold =
      (await client.openContainer(client.backpack?.serial ?? 0)).find((i) => i.itemId === GOLD)
        ?.serial ?? 0;

    // Walk, split a stack onto the ground, then hold an item on the cursor.
    assert.equal(await client.walk([4, 4], false), 2);
    assert.equal(await client.lift(gold, 250), true);
    assert.equal(await client.dropOnGround(10, 13, 0), true);
    const rest = client.contentsOf(client.backpack?.serial ?? 0).find((i) => i.itemId === GOLD);
    assert.equal(await client.lift(rest?.serial ?? 0), true);
    await new Promise((resolve) => setTimeout(resolve, 400));

    // What a server restarted after a crash at this moment would load.
    const { world, accounts } = readBack(config);
    assert.equal(accounts, 1);
    const saved = world.characters.get(serial);
    assert.deepEqual([saved?.x, saved?.y], [10, 12]);
    assert.deepEqual(world.items.get(gold)?.place, { kind: 'world', map: 0, x: 10, y: 13, z: 0 });
    assert.equal(world.items.get(gold)?.amount, 250);
    // The item on the cursor is on disk where it was taken from.
    assert.equal(world.items.get(rest?.serial ?? 0)?.place.kind, 'container');
    assert.equal(world.items.get(rest?.serial ?? 0)?.amount, 750);

    client.disconnect();
    await server.stop();
  });

  test('a deleted character and its belongings are gone from the database, and the slot is free', async () => {
    const config = await freshConfig();
    let server = await UoServer.create(config);
    await server.listen();
    // One who lingers in the world after their connection closes is being played, and is not deleted: here nobody lingers.
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    let client = await connect(server);
    await client.createCharacter({ name: 'Doomed' });
    client.disconnect();
    client = await connect(server);
    // A character made this moment is too young to delete: this one is made older than the seven days.
    const doomed = server.ctx.world.characters.get(
      server.ctx.accounts.get('saver')?.characters[0] ?? 0,
    );
    assert.ok(doomed);
    doomed.createdAt = Date.now() - 8 * 24 * 60 * 60 * 1000;
    await client.deleteCharacter(0);
    assert.ok(client.characters.every((name) => name === null));
    client.disconnect();
    await server.stop();

    const { world } = readBack(config);
    assert.equal(world.characters.size, 0);
    assert.equal(world.items.size, 0);

    server = await UoServer.create(config);
    await server.listen();
    client = await connect(server);
    await client.createCharacter({ name: 'Second' });
    assert.equal(client.player?.name, 'Second');
    client.disconnect();
    await server.stop();
  });

  test('backups can be taken while running, are complete, and old ones are removed', async () => {
    const config = await freshConfig();
    const server = await UoServer.create(config);
    await server.listen();
    const client = await connect(server);
    await client.createCharacter({ name: 'Saver' });
    await server.ctx.save();

    const backups = join(config.dataDir, 'backups');
    const made: string[] = [];
    for (let i = 0; i < 3; i++) {
      made.push(await server.store.backup(backups, 2));
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    assert.deepEqual(
      (await readdir(backups)).sort(),
      made
        .slice(1)
        .map((p) => p.split(/[\\/]/).pop())
        .sort(),
    );

    const copy = SqliteStore.open(made[2] ?? '');
    const world = new World(TEST_MAPS);
    assert.equal(copy.load(world).length, 1);
    copy.close();
    assert.equal(world.characters.size, 1);
    // A pack, a shirt, trousers and shoes, and a book, gold, a candle and a dagger.
    assert.equal(world.items.size, 8);

    client.disconnect();
    await server.stop();
  });

  test('the JSON saves from before the database are imported once', async () => {
    const config = await freshConfig();
    const salt = Buffer.from('0123456789abcdef0123456789abcdef', 'hex');
    const hash = scryptSync('secret', salt, 32).toString('hex');
    const account = (username: string, characters: unknown[]): unknown => ({
      username,
      salt: salt.toString('hex'),
      hash,
      banned: false,
      created: '2026-11-23T00:00:00.000Z',
      characters,
    });
    const character = (serial: number, name: string): unknown => ({
      serial,
      name,
      female: false,
      body: 400,
      hue: 0x83ea,
      map: 0,
      x: 10,
      y: 10,
      z: 0,
      direction: 4,
      str: 40,
      dex: 30,
      int: 20,
    });
    // Two generations of old save: one account pointing into world.json, and one from the
    // very first format with its character inside the accounts file.
    await writeFile(
      join(config.dataDir, 'accounts.json.imported'),
      JSON.stringify({
        nextMobileSerial: 3,
        accounts: {
          newer: account('newer', [1, null, null, null, null]),
          oldest: account('Oldest', [character(2, 'Elder'), null, null, null, null]),
        },
      }),
    );
    await writeFile(
      join(config.dataDir, 'world.json'),
      JSON.stringify({
        version: 1,
        nextMobileSerial: 2,
        nextItemSerial: 0x40000003,
        characters: [character(1, 'Newer')],
        items: [
          {
            serial: 0x40000001,
            itemId: BACKPACK,
            hue: 0,
            amount: 1,
            place: { kind: 'equipped', parent: 1, layer: 21 },
          },
          {
            serial: 0x40000002,
            itemId: GOLD,
            hue: 0,
            amount: 42,
            place: { kind: 'container', parent: 0x40000001, x: 60, y: 80 },
          },
        ],
      }),
    );

    // A previous startup made the schema and archived just the first file.
    const database = join(config.dataDir, 'world.db');
    SqliteStore.open(database).close();
    let server = await UoServer.create(config);
    const saved = SqliteStore.open(database);
    const imported = new World(TEST_MAPS);
    assert.equal(saved.load(imported).length, 2);
    assert.deepEqual([...imported.characters.keys()].sort(), [1, 2]);
    assert.equal(imported.items.get(0x40000002)?.amount, 42);
    assert.equal(saved.jsonArchiveMask(), 0);
    saved.close();
    await server.listen();
    assert.equal(existsSync(join(config.dataDir, 'accounts.json')), false);
    assert.equal(existsSync(join(config.dataDir, 'accounts.json.imported')), true);
    assert.equal(existsSync(join(config.dataDir, 'world.json.imported')), true);

    const newer = await connect(server, 'newer');
    assert.deepEqual(newer.characters, ['Newer', null, null, null, null]);
    await newer.playCharacter(0);
    assert.deepEqual(
      (await newer.openContainer(newer.backpack?.serial ?? 0)).map((i) => i.amount),
      [42],
    );
    newer.disconnect();

    // The oldest character had no items at all; it gets clothes and an empty pack.
    const oldest = await connect(server, 'oldest');
    assert.deepEqual(oldest.characters, ['Elder', null, null, null, null]);
    await oldest.playCharacter(0);
    assert.equal(oldest.equipment().length, 4);
    oldest.disconnect();
    await server.stop();

    // A second start reads the database and does not look at the JSON files again.
    server = await UoServer.create(config);
    assert.equal(server.ctx.accounts.size, 2);
    assert.equal(server.ctx.world.characters.size, 2);
    // New characters must not reuse a serial that the import brought in.
    assert.ok(server.ctx.world.allocateMobileSerial() >= 3);
    await server.stop();
  });

  test('an import retries the whole save after a row could not be written', async () => {
    const config = await freshConfig();
    const path = join(config.dataDir, 'world.json');
    const items = [1, 2].map((amount) => ({
      serial: 0x40000000 + amount,
      itemId: GOLD,
      hue: 0,
      amount,
      place: { kind: 'world', map: 0, x: 10, y: 10, z: 0 },
    }));
    await writeFile(path, JSON.stringify({ items: [items[0], { ...items[1], amount: null }] }));
    await assert.rejects(UoServer.create(config), /could not be saved/);
    const store = SqliteStore.open(join(config.dataDir, 'world.db'));
    assert.ok(store.emptyForJsonImport());
    store.close();
    assert.ok(existsSync(path));
    assert.equal(existsSync(`${path}.imported`), false);
    await writeFile(path, JSON.stringify({ items }));
    const server = await UoServer.create(config);
    assert.equal(server.ctx.world.items.get(items[0]!.serial)?.amount, 1);
    assert.equal(server.ctx.world.items.get(items[1]!.serial)?.amount, 2);
    await server.stop();
  });

  test('startup finishes pending JSON archival using the committed database', async () => {
    const config = await freshConfig();
    const path = join(config.dataDir, 'world.json');
    const world = new World(TEST_MAPS);
    const item = world.items.create(GOLD, { kind: 'world', x: 10, y: 10, z: 0, map: 0 }, 42);
    await writeFile(path, JSON.stringify({ items: [{ ...item, amount: 7 }] }));
    const store = SqliteStore.open(join(config.dataDir, 'world.db'));
    store.flush(world, 2);
    store.close();

    const server = await UoServer.create(config);
    assert.equal(server.ctx.world.items.get(item.serial)?.amount, 42);
    assert.equal(existsSync(path), false);
    assert.ok(existsSync(`${path}.imported`));
    assert.equal(server.store.jsonArchiveMask(), 0);
    await server.stop();
  });

  test('a database from a newer server is refused, not misread', async () => {
    const config = await freshConfig();
    const made = await UoServer.create(config);
    // Stopped, not only its database closed: the store's thread has let go of the file by then.
    await made.stop();
    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(join(config.dataDir, 'world.db'));
    db.exec('PRAGMA user_version = 99');
    db.close();
    await assert.rejects(UoServer.create(config), /version 99/);
  });
});
