import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const KATANA = 0x13ff;
const PLATE_CHEST = 0x1415;
const GOLD = 0x0eed;
const SPELLBOOK = 0x0efa;
const label = (graphic: number): number => 1020000 + graphic;

/** A server whose world is in an era, with a katana and a plate chest that have Age of Shadows numbers, and a player in it. */
async function world(era: 'lbr' | 'aos') {
  const uoDataDir = await writeClientData();
  const dataDir = await mkdtemp(join(tmpdir(), 'uojs-tooltips-'));
  const server = await UoServer.create({
    ...defaultConfig,
    port: 0,
    dataDir,
    logLevel: 'silent',
    uoDataDir,
    maps: TEST_MAPS,
    startCities: TEST_CITIES,
  });
  const content = server.ctx.world.content;
  server.ctx.world.content = {
    ...content,
    weapons: new Map([
      ...content.weapons,
      [
        KATANA,
        {
          skill: SKILL_NAMES.indexOf('Swordsmanship'),
          damage: [5, 26],
          speed: 58,
          strength: 10,
          aos: { damage: [10, 14], speed: 46, strength: 25 },
        },
      ],
    ]),
    armor: new Map([...content.armor, [PLATE_CHEST, 40]]),
    resists: new Map([[PLATE_CHEST, { physical: 5, fire: 3, cold: 2, poison: 3, energy: 2 }]]),
  };
  if (era === 'aos') await server.ctx.changeEra('aos', 'a test');
  await server.listen();
  const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
  await client.login('reader', 'secret');
  await client.createCharacter({ name: 'Reader', cityIndex: 1 });
  const me = [...server.ctx.world.mobilesInRange(0, client.position.x, client.position.y, 1)].find(
    (m) => m.name === 'Reader',
  );
  assert.ok(me);
  const stop = async (): Promise<void> => {
    client.disconnect();
    await server.stop();
    await rm(dataDir, { recursive: true, force: true });
    await rm(uoDataDir, { recursive: true, force: true });
  };
  return { server, client, me, stop };
}

describe('tooltips', () => {
  const stops: (() => Promise<void>)[] = [];
  after(async () => {
    for (const stop of stops) await stop();
  });

  test('before Age of Shadows there are none: no revisions are told, and a request is not answered', async () => {
    const { client, me, stop } = await world('lbr');
    stops.push(stop);
    assert.equal(client.tooltipRevisions.size, 0);
    await assert.rejects(client.askTooltips([me.serial], 1000), /tooltips/);
  });

  test("from Age of Shadows on: revisions as things are shown, and lists in ServUO's words when asked", async () => {
    const { server, client, me, stop } = await world('aos');
    stops.push(stop);
    // The player and what they wear were told of as they were shown.
    assert.ok(client.tooltipRevisions.has(me.serial));
    const items = server.ctx.world.items;
    const pack = items.equippedOn(me.serial, 21);
    assert.ok(pack);
    const inPack = (graphic: number, amount = 1) =>
      items.create(graphic, { kind: 'container', parent: pack.serial, x: 1, y: 1 }, amount);
    const katana = inPack(KATANA);
    const plate = inPack(PLATE_CHEST);
    const gold = inPack(GOLD, 250);
    const book = inPack(SPELLBOOK);
    items.setData(book, { spells: '0000000000000007' });
    items.setData(katana, {
      props: {
        maker: 'Smith',
        quality: 'exceptional',
        properties: { spellChanneling: 1, hitChance: 10 },
        skillBonuses: { Tactics: 5 },
      },
    });

    await client.askTooltips([me.serial, katana.serial, plate.serial, gold.serial, book.serial]);
    const lines = (serial: number): [number, string][] =>
      (client.tooltips.get(serial)?.lines ?? []).map((line) => [line.cliloc, line.args]);
    assert.deepEqual(lines(me.serial), [[1050045, ' \tReader\t ']]);
    // Every weapon and piece of armour says its condition, rolled as it is made: 31 to 80, whole.
    const withCondition = (serial: number): [number, string][] => {
      const all = lines(serial);
      const [cliloc, args] = all.at(-1) ?? [0, ''];
      assert.equal(cliloc, 1060639, 'durability ~1_val~ / ~2_val~');
      const [hits, most] = args.split('\t').map(Number);
      assert.ok(hits === most && most! >= 31 && most! <= 80, args);
      return all.slice(0, -1);
    };
    assert.deepEqual(withCondition(katana.serial), [
      [label(KATANA), ''],
      [1050043, 'Smith'],
      [1060636, ''],
      [1060451, `#${1044060 + SKILL_NAMES.indexOf('Tactics')}\t5`],
      [1060415, '10'],
      [1060482, ''],
      [1060403, '100'],
      [1061168, '11\t13'], // a katana's damage before Publish 81
      [1061167, '46'],
      [1061170, '25'],
      [1061824, ''],
      [1061172, ''],
    ]);
    assert.deepEqual(withCondition(plate.serial), [
      [label(PLATE_CHEST), ''],
      [1060448, '5'],
      [1060447, '3'],
      [1060445, '2'],
      [1060449, '3'],
      [1060446, '2'],
      [1061170, '95'], // strength requirement ~1_val~
    ]);
    assert.deepEqual(lines(gold.serial), [[1050039, `250\t#${label(GOLD)}`]]);
    assert.deepEqual(lines(book.serial), [
      [label(SPELLBOOK), ''],
      [1042886, '3'],
    ]);

    // A change that alters what it says is told as a new revision.
    const before = client.tooltips.get(gold.serial)?.hash ?? 0;
    items.setAmount(gold, 100);
    await client.askTooltips([gold.serial]);
    assert.notEqual(client.tooltips.get(gold.serial)?.hash, before);
    assert.deepEqual(lines(gold.serial), [[1050039, `100\t#${label(GOLD)}`]]);

    // Nothing is said of what is out of sight.
    const far = items.create(KATANA, { kind: 'world', map: 0, x: me.x + 40, y: me.y, z: 0 });
    client.tooltips.delete(far.serial);
    await assert.rejects(client.askTooltips([far.serial], 1000), /tooltips/);
  });
});
