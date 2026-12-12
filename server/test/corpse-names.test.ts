import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const CORPSE = 0x2006;
const BONES = 0x0eca;

/**
 * What a corpse is called. A corpse item's amount is the body it shows (a
 * harpy's is 30), which is never to be read out as how many corpses there are.
 */
describe("corpses' names", () => {
  const stops: (() => Promise<void>)[] = [];
  after(async () => {
    for (const stop of stops) await stop();
  });

  async function world(era: 'lbr' | 'aos') {
    const uoDataDir = await writeClientData();
    const dataDir = await mkdtemp(join(tmpdir(), 'uojs-corpse-names-'));
    const server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    if (era === 'aos') await server.ctx.changeEra('aos', 'a test');
    await server.listen();
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    stops.push(async () => {
      client.disconnect();
      await server.stop();
      await rm(dataDir, { recursive: true, force: true });
      await rm(uoDataDir, { recursive: true, force: true });
    });
    await client.login('onlooker', 'secret');
    await client.createCharacter({ name: 'Onlooker', cityIndex: 1 });
    const { x, y, z } = client.position;
    const at = { map: 0, x: x + 1, y, z };
    const { items } = server.ctx.world;
    /** Kills a harpy beside the onlooker, and gives its corpse. */
    const harpyCorpse = () => {
      const harpy = server.ctx.npcs.spawn('harpy', at, 0);
      assert.ok(harpy, 'no harpy was made');
      server.ctx.combat.kill(harpy);
      const corpse = items.at(at.map, at.x, at.y).find((item) => item.itemId === CORPSE);
      assert.ok(corpse, 'the harpy left no corpse');
      assert.equal(corpse.amount, 30, 'the corpse shows the body of a harpy');
      return corpse;
    };
    const tooltip = async (serial: number): Promise<[number, string] | undefined> => {
      await client.askTooltips([serial]);
      const line = client.tooltips.get(serial)?.lines[0];
      return line && [line.cliloc, line.args];
    };
    return { server, client, items, at, harpyCorpse, tooltip };
  }

  test("from Age of Shadows on, a tooltip says whose a corpse is and never its body's number", async () => {
    const { server, client, items, at, harpyCorpse, tooltip } = await world('aos');
    const corpse = harpyCorpse();
    await client.until(() => client.items.has(corpse.serial), 'the corpse');
    assert.deepEqual(await tooltip(corpse.serial), [1042971, 'the remains of a harpy']);

    // One nobody named is a corpse, not thirty of them.
    const nobodys = items.create(CORPSE, { kind: 'world', ...at }, 30);
    assert.deepEqual(await tooltip(nobodys.serial), [1020000 + CORPSE, '']);

    // A player's, as a body and then as bones.
    const players = items.create(CORPSE, { kind: 'world', ...at }, 400);
    server.ctx.world.addCorpse({
      serial: players.serial,
      owner: 1,
      name: 'Vic',
      direction: 0,
      died: Date.now(),
      bones: false,
      worn: [],
      hair: [],
      criminal: false,
      murderer: false,
      fairGame: [],
    });
    assert.deepEqual(await tooltip(players.serial), [1046414, 'Vic']);
    items.setItemId(players, BONES);
    assert.deepEqual(await tooltip(players.serial), [1046414, 'Vic']);
  });

  test("before it, a click says the same, with no body's number after it", async () => {
    const { client, items, at, harpyCorpse } = await world('lbr');
    const corpse = harpyCorpse();
    await client.until(() => client.items.has(corpse.serial), 'the corpse');
    assert.equal(await client.look(corpse.serial), 'the remains of a harpy');
    const nobodys = items.create(CORPSE, { kind: 'world', ...at }, 30);
    assert.equal(await client.look(nobodys.serial), 1020000 + CORPSE);
  });
});
