import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { MultiData } from '../src/world/multis.ts';
import {
  DOOR_CLOSED,
  SIGN,
  TEST_CITIES,
  TEST_HOUSE,
  TEST_MAPS,
  buildMultiFiles,
  writeClientData,
} from './support/terrain.ts';

const N = 0,
  S = 4;
const DOOR_OPEN = DOOR_CLOSED + 1;

describe('multi definitions', () => {
  test('a house is split into its fixed structure and its door and sign', () => {
    const { index, data } = buildMultiFiles();
    const house = MultiData.parse(index, data).get(TEST_HOUSE);
    assert.ok(house);
    assert.deepEqual([house.minX, house.maxX, house.minY, house.maxY], [-2, 2, -2, 2]);
    assert.deepEqual(
      house.fittings.map((f) => [f.itemId, f.x, f.y]),
      [
        [DOOR_CLOSED, 0, 2],
        [SIGN, 2, 3],
      ],
    );
    assert.equal(house.at.get('0,0')?.length, 1, 'the middle is floor only');
    assert.equal(house.at.get('2,2')?.length, 2, 'a corner is floor and wall');
    assert.equal(house.at.get('0,2')?.length, 1, 'the doorway has no wall');
    assert.equal(MultiData.parse(index, data).get(0x10), undefined);
  });
});

/** Houses and doors, driven by the headless client on the test map (see support/terrain.ts). */
describe('houses and doors', () => {
  let uoDataDir: string;
  let dataDir: string;
  let config: Config;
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
        cityIndex: 1,
      });
    return client;
  };
  const command = async (client: UoClient, line: string): Promise<string[]> => {
    const before = client.systemMessages.length;
    client.say(line);
    await client.until(() => client.systemMessages.length > before, `a reply to ${line}`);
    await client.ping();
    return client.systemMessages.slice(before);
  };
  const go = async (client: UoClient, x: number, y: number): Promise<void> => {
    client.say(`[go ${x} ${y}`);
    await client.until(() => client.position.x === x && client.position.y === y, 'the teleport');
  };
  const ground = (
    client: UoClient,
    itemId: number,
  ): { serial: number; x: number; y: number } | undefined => {
    const item = client.groundItems().find((i) => i.itemId === itemId);
    return item && item.where.kind === 'world'
      ? { serial: item.serial, x: item.where.x, y: item.where.y }
      : undefined;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-house-'));
    config = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      saveIntervalMs: 100,
      staffAccounts: { boss: 'admin' },
    };
    server = await UoServer.create(config);
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a house is built with its door and sign, and cannot be built on water or another house', async () => {
    const boss = await join_('boss');
    // Standing at (20,13) the house would cover the water at (20,10).
    await go(boss, 20, 13);
    assert.match((await command(boss, '[house 0x64'))[0] ?? '', /not fit to build on/);
    assert.match((await command(boss, '[house 0x10'))[0] ?? '', /Usage/);

    // Open, level ground. The house is centred four tiles north of the builder.
    await go(boss, 50, 30);
    assert.match((await command(boss, '[house 0x64 Castle Test'))[0] ?? '', /Built "Castle Test"/);
    assert.deepEqual([...boss.houses.values()], [{ multiId: TEST_HOUSE, x: 50, y: 26, z: 0 }]);
    assert.deepEqual(ground(boss, DOOR_CLOSED), {
      serial: ground(boss, DOOR_CLOSED)?.serial,
      x: 50,
      y: 28,
    });
    assert.deepEqual([ground(boss, SIGN)?.x, ground(boss, SIGN)?.y], [52, 29]);

    await go(boss, 50, 31);
    assert.match((await command(boss, '[house 0x64'))[0] ?? '', /Another building is in the way/);
    assert.match(
      (await command(boss, '[houses'))[0] ?? '',
      /^"Castle Test" at 50, 26 \(multi 0x64, owner Boss\)/,
    );
    boss.disconnect();
  });

  test('walls and the closed door block, the door is locked to strangers, and the sign names the house', async () => {
    const boss = await join_('boss');
    const stranger = await join_('stranger');
    await go(boss, 55, 40);

    // Staff cannot move a player, so the stranger walks: from (50,50) north to the door is 21 steps.
    assert.equal(await stranger.walk(Array<number>(21).fill(N), true), 21);
    assert.deepEqual([stranger.walker.confirmed.x, stranger.walker.confirmed.y], [50, 29]);
    assert.equal(await stranger.walk([N]), 0, 'walked through a closed door');

    const door = ground(stranger, DOOR_CLOSED);
    const sign = ground(stranger, SIGN);
    assert.ok(door && sign);
    const before = stranger.clilocs.length;
    await stranger.use(door.serial);
    await stranger.until(() => stranger.clilocs.length > before, 'being told');
    assert.deepEqual(stranger.clilocs.slice(before), [502503], 'That is locked.');
    assert.equal(stranger.items.get(door.serial)?.itemId, DOOR_CLOSED);
    assert.equal(await stranger.look(sign.serial), 'Castle Test');
    assert.equal(await stranger.lift(door.serial), false, 'a door was picked up');
    assert.equal(await stranger.lift(sign.serial), false, 'a house sign was picked up');

    // Round the side: the wall stops a walk into the house from the west.
    assert.equal(await stranger.walk([6, 6, 6, N, N, N]), 6);
    assert.deepEqual([stranger.walker.confirmed.x, stranger.walker.confirmed.y], [47, 26]);
    assert.equal(await stranger.walk([2]), 0, 'walked through a wall');
    for (const client of [boss, stranger]) client.disconnect();
  });

  test('the owner opens the door and walks in, and the house survives a restart', async () => {
    let boss = await join_('boss');
    await go(boss, 50, 29);
    const door = ground(boss, DOOR_CLOSED);
    assert.ok(door);
    await boss.use(door.serial);
    // A door swings aside when it opens: this one moves one tile west and one south.
    assert.deepEqual(boss.items.get(door.serial), {
      serial: door.serial,
      itemId: DOOR_OPEN,
      hue: 0,
      amount: 1,
      where: { kind: 'world', x: 49, y: 29, z: 0 },
    });
    assert.ok(boss.sounds.includes(0xea));

    // Through the doorway and across the floor, until the back wall.
    assert.equal(await boss.walk([N, N, N, N, N]), 4);
    assert.deepEqual([boss.walker.confirmed.x, boss.walker.confirmed.y], [50, 25]);
    boss.disconnect();

    await server.stop();
    server = await UoServer.create(config);
    await server.listen();
    assert.equal(server.ctx.world.houses.size, 1);
    boss = await join_('boss');
    assert.deepEqual([...boss.houses.values()], [{ multiId: TEST_HOUSE, x: 50, y: 26, z: 0 }]);
    // Still inside, and the walls are still walls.
    assert.equal(await boss.walk([6, 6, 6]), 1);
    assert.deepEqual([boss.walker.confirmed.x, boss.walker.confirmed.y], [49, 25]);
    boss.disconnect();
  });

  test('demolishing removes the house, its door and its sign, and the ground is open again', async () => {
    const boss = await join_('boss');
    assert.match((await command(boss, '[demolish'))[0] ?? '', /Demolished "Castle Test"/);
    assert.equal(boss.houses.size, 0);
    assert.equal(ground(boss, SIGN), undefined);
    assert.equal(
      boss.groundItems().some((i) => i.itemId === DOOR_CLOSED || i.itemId === DOOR_OPEN),
      false,
    );
    // Straight through where the back wall was.
    assert.equal(await boss.walk([N, N, N]), 3);
    assert.match((await command(boss, '[demolish'))[0] ?? '', /no house here/);
    assert.equal(await boss.walk([S]), 1);
    boss.disconnect();

    await server.stop();
    server = await UoServer.create(config);
    await server.listen();
    assert.equal(server.ctx.world.houses.size, 0);
  });
});
