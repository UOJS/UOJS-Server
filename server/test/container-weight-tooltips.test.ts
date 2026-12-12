import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { burdenOf } from '../src/world/weight.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const BAG = 0x0e76;
const DAGGER = 0x0f52;
const GOLD = 0x0eed;
const WEIGHT_ONE = 1072788;
const WEIGHT = 1072789;

/**
 * From Mondain's Legacy on a container's tooltip says its weight with all it
 * holds. What goes into it or comes out, however deep, must change what it
 * says, and those who have read it must be told.
 */
describe("a container's weight in its tooltip", () => {
  let server: UoServer;
  let client: UoClient;
  const folders: string[] = [];

  before(async () => {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-container-weight-'));
    folders.push(uoDataDir, dataDir);
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.ctx.changeEra('ml', 'a test');
    await server.listen();
    client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    await client.login('porter', 'secret');
    await client.createCharacter({ name: 'Porter', cityIndex: 1 });
  });
  after(async () => {
    client.disconnect();
    await server.stop();
    for (const folder of folders) await rm(folder, { recursive: true, force: true });
  });

  const items = () => server.ctx.world.items;
  const within = (parent: ItemRecord, graphic: number, amount = 1): ItemRecord =>
    items().create(graphic, { kind: 'container', parent: parent.serial, x: 1, y: 1 }, amount);
  const pack = (): ItemRecord => {
    const found = items().get(client.backpack?.serial ?? 0);
    assert.ok(found);
    return found;
  };
  const said = async (item: ItemRecord): Promise<number | undefined> => {
    await client.askTooltips([item.serial]);
    const lines = client.tooltips.get(item.serial)?.lines ?? [];
    const line = lines.find(({ cliloc }) => cliloc === WEIGHT || cliloc === WEIGHT_ONE);
    return line && (line.cliloc === WEIGHT_ONE ? 1 : Number(line.args));
  };

  test('follows what is put in, taken out, piled up and deleted, through a bag in a bag', async () => {
    const outer = within(pack(), BAG);
    const inner = within(outer, BAG);
    /** Both bags say what they weigh, and the client that had read them was told before it asked. */
    const agree = async (what: string): Promise<void> => {
      for (const bag of [outer, inner]) {
        const before = client.tooltips.get(bag.serial)?.hash;
        if (before !== undefined)
          await client.until(() => {
            const told = client.tooltipRevisions.get(bag.serial);
            return told !== undefined && told !== (0x40000000 + before) >>> 0;
          }, `being told of the bag's new weight: ${what}`);
      }
      for (const bag of [outer, inner])
        assert.equal(await said(bag), burdenOf(server.ctx.world, bag).weight, what);
    };
    await agree('empty');
    const gold = within(inner, GOLD, 30_000);
    await agree('gold put in');
    items().setAmount(gold, 60_000);
    await agree('more on the pile');
    const heavy = within(inner, DAGGER);
    await agree('a dagger put in');
    items().setData(heavy, { props: { weight: 50 } });
    await agree('the dagger given a weight of its own');
    items().move(heavy, { kind: 'container', parent: pack().serial, x: 1, y: 1 });
    await agree('the dagger taken out');
    items().delete(gold);
    await agree('the gold gone');
  });

  test('a script that fails to describe a container does no harm when its contents change', async () => {
    const { world } = server.ctx;
    const bag = within(pack(), BAG);
    await said(bag);
    const describe = world.describe;
    assert.ok(describe);
    world.describe = {
      ...describe,
      item: () => {
        throw new Error('a script of a shard');
      },
    };
    try {
      within(bag, DAGGER);
      await new Promise((resolve) => setImmediate(resolve));
    } finally {
      world.describe = describe;
    }
    assert.equal(await said(bag), burdenOf(world, bag).weight);
  });

  test('many changes at once are told once, and what the pack weighs to nobody but its owner', async () => {
    const onlooker = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    await onlooker.login('onlooker', 'secret');
    await onlooker.createCharacter({ name: 'Onlooker', cityIndex: 1 });
    try {
      const mine = pack();
      const bag = within(mine, BAG);
      await said(bag);
      await said(mine);
      await onlooker.askTooltips([mine.serial]);
      await onlooker.ping();
      await client.ping();
      const before = client.received.get(0xdc) ?? 0;
      const theirs = onlooker.tooltipRevisions.get(mine.serial);
      for (let i = 0; i < 40; i++) within(bag, DAGGER);
      await client.ping();
      await onlooker.ping();
      assert.equal(
        (client.received.get(0xdc) ?? 0) - before,
        2,
        'once for the bag, once for the pack',
      );
      assert.equal(onlooker.tooltipRevisions.get(mine.serial), theirs);
      assert.equal(await said(bag), burdenOf(server.ctx.world, bag).weight);
      assert.equal(await said(mine), burdenOf(server.ctx.world, mine).weight);
    } finally {
      onlooker.disconnect();
    }
  });
});
