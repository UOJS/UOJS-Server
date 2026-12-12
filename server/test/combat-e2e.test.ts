import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient, outgoing } from '@uojs/client';
import { defaultConfig, type Config } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { SqliteStore } from '../src/storage/sqlite-store.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const WRESTLING = 43,
  TACTICS = 27,
  FENCING = 42;
const RABBIT = 205,
  ORC = 17,
  MONGBAT = 39,
  CORPSE = 0x2006,
  GHOST = 403,
  GOLD = 0x0eed;

/** Skills, vitals, melee combat and death, driven by the headless client on the test map. */
describe('skills and combat', () => {
  let uoDataDir: string;
  let dataDir: string;
  let config: Config;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string, skills?: [number, number][]): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    if (client.characters[0]) await client.playCharacter(0);
    else
      await client.createCharacter({
        name: account[0]?.toUpperCase() + account.slice(1),
        female: true,
        cityIndex: 1,
        skills,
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
  const nearest = (client: UoClient, body: number): number =>
    [...client.mobiles.values()].find((m) => m.body === body)?.serial ?? 0;

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-combat-'));
    config = {
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      saveIntervalMs: 100,
      staffAccounts: { gm: 'gm' },
    };
    server = await UoServer.create(config);
    // Characters leave the world the moment their connection closes here; lingering is tested in logout.test.ts.
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('starting skills are kept within the rules, listed, and survive a restart with their locks', async () => {
    // All 120 points of a client that chooses four skills, none over 50: a choice that is not so gives no skill at all (wave2-core-edge.test.ts).
    let client = await join_('skilled', [
      [WRESTLING, 50],
      [TACTICS, 50],
      [FENCING, 20],
    ]);
    let skills = await client.requestSkills();
    assert.equal(skills.size, 58);
    assert.deepEqual(
      [skills.get(WRESTLING)?.value, skills.get(TACTICS)?.value, skills.get(FENCING)?.value],
      [50, 50, 20],
    );
    assert.deepEqual([client.player?.hits, client.player?.stam, client.player?.mana], [72, 35, 10]);

    client.setSkillLock(TACTICS, 2);
    await client.ping();
    client.disconnect();
    await server.stop();
    server = await UoServer.create(config);
    // Characters leave the world the moment their connection closes here; lingering is tested in logout.test.ts.
    server.ctx.scripts.setSetting('system:logout', 'lingerMinutes', 0);
    await server.listen();

    client = await join_('skilled');
    skills = await client.requestSkills();
    assert.deepEqual(skills.get(WRESTLING), { value: 50, lock: 0 });
    assert.deepEqual(skills.get(TACTICS), { value: 50, lock: 2 });
    client.disconnect();
  });

  test('a player kills a rabbit: damage, health bar, skill gain, death, corpse', async () => {
    const gm = await join_('gm');
    await go(gm, 40, 45);
    await command(gm, '[skill wrestling 60');
    // A rabbit runs when badly hurt, and this player stands still: this one is set to stay and be killed, as staff could set it.
    server.ctx.scripts.setSetting('creature:rabbit', 'flees', 0);
    await command(gm, '[spawn rabbit');
    await gm.until(() => nearest(gm, RABBIT) !== 0, 'the rabbit');
    const rabbit = nearest(gm, RABBIT);

    await gm.setWarMode(true);
    assert.equal(await gm.attack(rabbit), true);
    await gm.until(() => gm.deaths.has(rabbit), 'the rabbit to die', 60_000);

    assert.ok(
      gm.damageSeen.some((d) => d.serial === rabbit && d.amount > 0),
      'no damage number was shown',
    );
    assert.equal(gm.mobiles.has(rabbit), false);
    assert.equal(gm.fighting, undefined, 'the fight did not end with the death');
    // The corpse is an item showing the rabbit's body.
    assert.ok(gm.groundItems().some((i) => i.itemId === CORPSE && i.amount === RABBIT));
    // Tactics started at zero, and skills below 10 always rise when used.
    assert.ok((gm.skills.get(TACTICS)?.value ?? 0) > 0, 'tactics did not rise');
    gm.disconnect();
  });

  test('an attack on nothing, on yourself, or by the dead is refused', async () => {
    const gm = await join_('gm');
    assert.equal(await gm.attack(0x1234567), false);
    assert.equal(await gm.attack(gm.player?.serial ?? 0), false);
    gm.disconnect();
  });

  test('an orc attacks a player on sight, the player dies and becomes a ghost, and staff can resurrect them', async () => {
    const gm = await join_('gm');
    const victim = await join_('victim');
    const victimSerial = victim.player?.serial ?? 0;
    assert.deepEqual([victim.position.x, victim.position.y], [50, 50]);
    await go(gm, 52, 50);
    const staffDamageBefore = gm.damageSeen.length;
    await command(gm, '[spawn orc 3');

    // Hostile creatures leave staff alone and go for the player.
    await victim.until(() => victim.dead, 'the player to die', 120_000);
    assert.equal(victim.player?.body, GHOST);
    assert.equal(victim.player?.hits, 0);
    assert.ok(victim.damageSeen.some((d) => d.serial === victimSerial));
    // Staff may still be hurt from the rabbit fighting back earlier, so look at damage taken here, not health.
    const staffSerial = gm.player?.serial ?? 0;
    assert.equal(
      gm.damageSeen.slice(staffDamageBefore).some((d) => d.serial === staffSerial),
      false,
      'staff were attacked',
    );
    await gm.until(() => gm.mobiles.get(victimSerial)?.body === GHOST, 'others to see the ghost');

    // The dead cannot fight or pick things up, and the orcs lose interest.
    assert.equal(await victim.attack(nearest(victim, ORC)), false);
    assert.equal(await victim.lift(victim.backpack?.serial ?? 0), false);

    // Death is saved: a ghost who logs out is still a ghost.
    victim.disconnect();
    const again = await join_('victim');
    assert.equal(again.player?.body, GHOST);

    await command(gm, '[kill 10');
    assert.match((await command(gm, '[res 10'))[0] ?? '', /Resurrected Victim/);
    await again.until(() => again.player?.body === 401, 'the resurrection');
    assert.equal(again.dead, false);
    // Barely alive, as the game has always had it.
    assert.equal(again.player?.hits, 10);
    await gm.until(() => gm.mobiles.get(victimSerial)?.body === 401, 'others to see them alive');

    // Health comes back by itself.
    const hurt = again.player?.hits ?? 0;
    await again.until(() => (again.player?.hits ?? 0) > hurt, 'a hit point to regenerate', 15_000);
    again.disconnect();
    gm.disconnect();
  });

  test('a corpse can be opened and looted, and the loot is saved while the corpse is not', async () => {
    const gm = await join_('gm');
    await go(gm, 35, 55);
    await command(gm, '[spawn mongbat');
    await gm.until(() => nearest(gm, MONGBAT) !== 0, 'the mongbat');
    await command(gm, '[kill 3');
    // A corpse's amount is the body it shows, which tells this one from corpses left by earlier tests.
    const corpse = gm.groundItems().find((i) => i.itemId === CORPSE && i.amount === MONGBAT);
    assert.ok(corpse && corpse.where.kind === 'world', 'no corpse');
    await go(gm, corpse.where.x, corpse.where.y);

    const [loot] = await gm.openContainer(corpse.serial);
    assert.ok(
      loot && loot.itemId === GOLD && loot.amount >= 5 && loot.amount <= 15,
      'no gold on the corpse',
    );
    const pack = gm.backpack?.serial ?? 0;
    const purse = (await gm.openContainer(pack)).filter((i) => i.itemId === GOLD);
    assert.equal(purse.length, 1, 'a new character has one pile of gold');
    assert.equal(await gm.lift(loot.serial), true);
    assert.equal(await gm.dropOnto(gm.player?.serial ?? 0), true);
    await gm.ping();
    await new Promise((resolve) => setTimeout(resolve, 300));

    // What the database holds now: the gold in the pack, one pile with what was there, and the corpse with the time it decays, as it lies on
    // over a restart.
    const store = SqliteStore.open(join(dataDir, 'world.db'));
    const saved = new World(TEST_MAPS);
    store.load(saved);
    store.close();
    assert.deepEqual(
      saved.items
        .childrenOf(pack)
        .filter((i) => i.itemId === GOLD)
        .map((i) => [i.serial, i.amount]),
      [[purse[0]?.serial, (purse[0]?.amount ?? 0) + loot.amount]],
    );
    assert.equal(saved.items.get(loot.serial), undefined);
    assert.equal(typeof saved.items.get(corpse.serial)?.data?.decaysAt, 'number');
    gm.disconnect();
  });

  test('a healer cannot be attacked, is dressed, and brings a ghost who comes near back to life', async () => {
    const gm = await join_('gm');
    const victim = await join_('ghost');
    const victimSerial = victim.player?.serial ?? 0;
    await go(gm, 52, 50);
    await command(gm, '[spawn orc 3');
    await victim.until(() => victim.dead, 'the player to die', 120_000);

    await command(gm, '[spawn healer');
    // Killing the orcs must leave the healer standing.
    // (An orc may cry out in its own tongue as it dies, before the command's answer.)
    const killed = await command(gm, '[kill 10');
    assert.ok(
      killed.some((line) => /Killed 3 creatures/.test(line)),
      killed.join(' / '),
    );
    const healer = [...gm.mobiles.values()].find((m) => m.body === 400 || m.body === 401);
    assert.ok(healer, 'no healer appeared');
    assert.equal(healer.notoriety, 7);
    // Dressed as townsfolk are, with a healer's robe over it: hair, shoes and the rest.
    assert.ok(gm.equipment(healer.serial).length >= 3);
    assert.match((await gm.openPaperdoll(healer.serial)).title, / the healer$/);
    assert.equal(await gm.attack(healer.serial), false);

    // The healer offers; nothing happens until the ghost says yes, and a reply to a window that is not open is ignored.
    const offer = await victim.waitForGump(0x1001, 30_000);
    // The client's own resurrection window: its title, and a healer's reason.
    assert.match(offer.layout, /\b1011022\b/);
    assert.match(offer.layout, /\b1011025\b/);
    victim.send(outgoing.gumpReply(offer.serial + 1000, 0x1001, 1));
    await victim.ping();
    assert.equal(victim.dead, true);
    victim.pressGump(offer.serial, 1);
    await victim.until(
      () => !victim.dead && victim.player?.body === 401,
      'the resurrection',
      30_000,
    );
    assert.ok(
      victim.journal.some((line) => /the healer: Rise, Ghost\. Thou art whole again\./.test(line)),
      'the healer said nothing',
    );
    await gm.until(() => gm.mobiles.get(victimSerial)?.body === 401, 'others to see them alive');
    await command(gm, '[clear 10');
    victim.disconnect();
    gm.disconnect();
  });
  test('bandages over the wire: a double-click and a target, and the one-key way', async () => {
    const healer = await join_('medic');
    const patient = await join_('wounded');
    const { world, combat } = server.ctx;
    const medic = world.mobiles.get(healer.player?.serial ?? 0);
    const wounded = world.mobiles.get(patient.player?.serial ?? 0);
    assert.ok(medic && wounded);
    // A grandmaster with quick hands works in three seconds.
    medic.skills[17] = 1000;
    medic.skills[1] = 1000;
    medic.dex = 100;
    const pack = healer.backpack;
    assert.ok(pack);
    const bandages = world.items.create(
      0x0e21,
      { kind: 'container', parent: pack.serial, x: 50, y: 50 },
      10,
    );
    await healer.openContainer(pack.serial);
    assert.equal(healer.items.get(bandages.serial)?.amount, 10);

    // Nothing to heal: the one-key packet is understood, answered in the client's own words, and costs nothing.
    // (Half a second after opening the pack, as the action clock allows.)
    await new Promise((resolve) => setTimeout(resolve, 600));
    healer.useItemOn(bandages.serial, healer.player?.serial ?? 0);
    await healer.until(() => healer.clilocs.includes(500955), 'to be told nobody is hurt');
    assert.equal(bandages.amount, 10);

    combat.setHits(wounded, 20);
    await patient.until(() => patient.player?.hits === 20, 'the wound');
    // The one-key try took the action clock too: half a second before the next use.
    await new Promise((resolve) => setTimeout(resolve, 600));
    assert.equal(healer.clilocs.includes(500119), false);
    await healer.use(bandages.serial);
    await healer.waitForTarget();
    healer.targetObject(wounded.serial);
    await healer.until(
      () => healer.items.get(bandages.serial)?.amount === 9,
      'a bandage to be used',
    );
    await patient.until(
      () => patient.journal.some((line) => /Medic : Attempting to heal you./.test(line)),
      'the patient to be told',
    );
    await patient.until(() => (patient.player?.hits ?? 0) >= 63, 'the healing', 10_000);
    assert.ok(healer.clilocs.includes(500956) && healer.clilocs.includes(500969));
    healer.disconnect();
    patient.disconnect();
  });
});
