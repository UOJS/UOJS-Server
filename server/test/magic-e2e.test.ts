import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient, outgoing } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const MAGERY = 25;
const HEAL = 4,
  MAGIC_ARROW = 5,
  TELEPORT = 22,
  GREATER_HEAL = 29,
  ENERGY_BOLT = 42;
const RABBIT = 205,
  SULFUROUS_ASH = 0x0f8c;

/** Targeting cursors and spells, driven by the headless client on the test map. */
describe('targeting and magic', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string, skills?: [number, number][]): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    // The staff character is built as a mage, with mana to spare; everyone else has the usual 10.
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        cityIndex: 1,
        skills,
        ...(account === 'gm' ? { str: 20, dex: 10, int: 60 } : {}),
      });
    return client;
  };
  const command = async (client: UoClient, line: string): Promise<string[]> => {
    const before = client.journal.length;
    client.say(line);
    await client.until(() => client.journal.length > before, `a reply to ${line}`);
    await client.ping();
    return client.journal.slice(before);
  };
  const go = async (client: UoClient, x: number, y: number): Promise<void> => {
    client.say(`[go ${x} ${y}`);
    await client.until(() => client.position.x === x && client.position.y === y, 'the teleport');
  };
  const spawnRabbit = async (gm: UoClient): Promise<number> => {
    const known = new Set(gm.mobiles.keys());
    await command(gm, '[spawn rabbit');
    await gm.until(
      () => [...gm.mobiles.values()].some((m) => m.body === RABBIT && !known.has(m.serial)),
      'the rabbit',
    );
    return (
      [...gm.mobiles.values()].find((m) => m.body === RABBIT && !known.has(m.serial))?.serial ?? 0
    );
  };
  /** Casts and waits for either the targeting cursor or the server saying why not. */
  const castAndWait = async (client: UoClient, spell: number): Promise<string | undefined> => {
    // A caster needs three quarters of a second between spells.
    await new Promise((resolve) => setTimeout(resolve, 800));
    const before = client.systemMessages.length;
    client.cast(spell);
    await client.until(
      () => client.targetCursor !== undefined || client.systemMessages.length > before,
      'the spell to be ready or refused',
    );
    return client.targetCursor
      ? undefined
      : client.systemMessages[client.systemMessages.length - 1];
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-magic-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      staffAccounts: { gm: 'gm' },
    });
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('a harmful spell is spoken, flies to its target, hurts it and costs mana', async () => {
    const gm = await join_('gm');
    const watcher = await join_('watcher');
    await go(gm, 52, 52);
    await command(gm, '[skill magery 100');
    const rabbit = await spawnRabbit(gm);
    const mana = gm.player?.mana ?? 0;

    assert.equal(await castAndWait(gm, MAGIC_ARROW), undefined);
    assert.deepEqual(
      [gm.targetCursor?.kind, gm.targetCursor?.mood],
      [0, 1],
      'an object cursor, marked harmful',
    );
    gm.targetObject(rabbit);
    await gm.until(() => gm.damageSeen.some((d) => d.serial === rabbit), 'the spell to land');

    assert.equal(gm.player?.mana, mana - 4);
    assert.ok(
      gm.effects.some((e) => e.graphic === 0x36e4 && e.target === rabbit),
      'no spell effect was shown',
    );
    assert.ok(gm.sounds.includes(0x1e5));
    await watcher.until(
      () => watcher.heard.some((h) => h.text === 'In Por Ylem' && h.type === 10),
      'the words of power',
    );
    await command(gm, '[clear 10');
    for (const client of [gm, watcher]) client.disconnect();
  });

  test('a cancelled or stale cursor casts nothing, and healing restores hit points', async () => {
    const gm = await join_('gm');
    const mana = gm.player?.mana ?? 0;

    assert.equal(await castAndWait(gm, HEAL), undefined);
    const cursor = gm.targetCursor;
    gm.cancelTarget();
    // An answer to a cursor that is no longer up, or was never issued, is ignored.
    gm.send(outgoing.targetReply(0, cursor?.id ?? 0, gm.player?.serial ?? 0, 0, 0, 0));
    gm.send(outgoing.targetReply(0, 0x7fffffff, gm.player?.serial ?? 0, 0, 0, 0));
    await gm.ping();
    assert.equal(gm.player?.mana, mana, 'mana was spent on a cancelled spell');

    assert.equal(await castAndWait(gm, HEAL), undefined);
    assert.equal(gm.targetCursor?.mood, 2, 'a helpful cursor');
    gm.targetObject(gm.player?.serial ?? 0);
    await gm.until(() => gm.effects.some((e) => e.graphic === 0x376a), 'the heal effect');
    assert.equal(gm.player?.mana, mana - 4);
    gm.disconnect();
  });

  test('teleport moves the caster to a spot that can be stood on, and nowhere else', async () => {
    const gm = await join_('gm');
    await go(gm, 22, 12);
    const refused = async (x: number, y: number): Promise<void> => {
      assert.equal(await castAndWait(gm, TELEPORT), undefined);
      assert.equal(gm.targetCursor?.kind, 1, 'a location cursor');
      const before = gm.systemMessages.length;
      gm.targetLocation(x, y, 0);
      await gm.until(() => gm.systemMessages.length > before, 'the refusal');
      assert.match(gm.systemMessages[gm.systemMessages.length - 1] ?? '', /cannot teleport there/);
      assert.deepEqual([gm.position.x, gm.position.y], [22, 12]);
    };
    await refused(20, 10); // water
    await refused(12, 10); // inside a wall
    await refused(40, 12); // too far

    assert.equal(await castAndWait(gm, TELEPORT), undefined);
    gm.targetLocation(28, 14, 0);
    await gm.until(() => gm.position.x === 28 && gm.position.y === 14, 'the teleport');
    assert.equal(await gm.walk([2]), 1, 'walking did not work after teleporting');
    gm.disconnect();
  });

  test('a player needs mana and reagents, and each cast uses one of each reagent', async () => {
    const gm = await join_('gm');
    // All 120 points, as a client spends them: Magery, with Meditation (46) and Evaluating Intelligence (16).
    const mage = await join_('mage', [
      [MAGERY, 50],
      [46, 50],
      [16, 20],
    ]);
    // A new mage starts with a bag of reagents: this one has used them up.
    const { items } = server.ctx.world;
    const pack = items.equippedOn(mage.player?.serial ?? 0, 21);
    for (const bag of pack ? items.childrenOf(pack.serial) : [])
      if (bag.itemId === 0x0e76) items.delete(bag);
    await go(gm, mage.position.x + 1, mage.position.y);
    // The book a new mage is given holds Magic Arrow and Greater Heal, among others, and not Energy Bolt.
    assert.match((await castAndWait(mage, ENERGY_BOLT)) ?? '', /do not have that spell/);
    assert.match((await castAndWait(mage, GREATER_HEAL)) ?? '', /Insufficient mana/);
    // Reagents are not looked for until the spell is let go: the cast begins, and comes to nothing at the target.
    const rabbitless = await spawnRabbit(gm);
    await mage.until(() => mage.mobiles.has(rabbitless), 'a rabbit to aim at');
    assert.equal(await castAndWait(mage, MAGIC_ARROW), undefined);
    const told = mage.systemMessages.length;
    mage.targetObject(rabbitless);
    await mage.until(() => mage.systemMessages.length > told, 'the refusal');
    assert.match(mage.systemMessages.at(-1) ?? '', /More reagents/);
    assert.equal(mage.player?.mana, 10, 'mana was spent on a spell with no reagents');
    assert.match((await castAndWait(mage, 99)) ?? '', /not available yet/);

    // Staff make the reagents and hand them over by way of the ground.
    await command(gm, '[add sulfurousAsh 3');
    const ash =
      (await gm.openContainer(gm.backpack?.serial ?? 0)).find((i) => i.itemId === SULFUROUS_ASH)
        ?.serial ?? 0;
    assert.equal(await gm.lift(ash), true);
    assert.equal(await gm.dropOnGround(mage.position.x, mage.position.y, 0), true);
    await mage.until(() => mage.items.has(ash), 'the reagents to appear');
    assert.equal(await mage.lift(ash), true);
    assert.equal(await mage.dropOnto(mage.player?.serial ?? 0), true);

    const rabbit = await spawnRabbit(gm);
    await mage.until(() => mage.mobiles.has(rabbit), 'the rabbit to be seen');
    assert.equal(await castAndWait(mage, MAGIC_ARROW), undefined);
    mage.targetObject(rabbit);
    await mage.until(() => mage.damageSeen.some((d) => d.serial === rabbit), 'the spell to land');
    assert.equal(mage.items.get(ash)?.amount, 2);
    assert.equal(mage.player?.mana, 6);
    // Magery at 50 was used, and may have risen; it never falls.
    assert.ok(((await mage.requestSkills()).get(MAGERY)?.value ?? 0) >= 50);
    await command(gm, '[clear 10');
    for (const client of [gm, mage]) client.disconnect();
  });
});
