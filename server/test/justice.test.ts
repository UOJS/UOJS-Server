import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { CombatSystem } from './support/engines.ts';
import type { CorpseRecord } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Law } from '../src/world/law.ts';
import { createLogger } from '../src/log.ts';
import { withGame } from './support/game.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { AfflictionSystem } from './support/engines.ts';
import { Mobile } from '../src/world/mobile.ts';
import { Noto } from '../src/world/law.ts';

/** The world of the scene in hand: how one mobile looks to another is its law's to say. */
let town: World | undefined;
const notoriety = (viewer: Mobile, target: Mobile): number =>
  town?.law.notoriety(viewer, target) ?? 0;
import { NpcSystem } from './support/engines.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const GOLD = 0x0eed,
  CORPSE = 0x2006;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

describe('justice in simulated time', () => {
  interface Scene {
    clock: ManualClock;
    world: World;
    npcs: NpcSystem;
    combat: CombatSystem;
    /** The law, and with it what a player says aloud, which the guards (a script) listen to. */
    justice: Law & { heard(speaker: Mobile, text: string, keywords: readonly number[]): void };
    /** A player in the world, with a client that keeps what it is sent. */
    player(serial: number, name: string, x?: number, y?: number): Mobile;
    /** System messages a player has been sent, oldest first. */
    told(mobile: Mobile): string[];
    /** The client's own words a player has been told, by number (0xC1), oldest first. */
    clilocs(mobile: Mobile): number[];
  }
  const scene = (): Scene => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    // A guarded town in one corner and a lawless one in another; the rest is wilderness.
    world.content = {
      ...world.content,
      regions: [
        { name: 'Lawful', guarded: true, rects: [[0, 0, 30, 30]] },
        { name: 'Lawless', guarded: false, rects: [[40, 40, 20, 20]] },
      ],
    };
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    npcs.combat = combat;
    // The law is one of the game's scripts: it is whatever the world has been given once those are read.
    const justice: Scene['justice'] = {
      heard: (speaker, text, keywords) => scripts.heard(speaker, text, keywords),
      notoriety: (viewer, target) => world.law.notoriety(viewer, target),
      seenAs: (target) => world.law.seenAs(target),
      isMurderer: (of) => world.law.isMurderer(of),
      refresh: (mobile) => world.law.refresh(mobile),
      harmful: (attacker, target) => world.law.harmful(attacker, target),
      beneficial: (helper, target) => world.law.beneficial(helper, target),
      criminalAction: (mobile, announce) => world.law.criminalAction(mobile, announce),
      entered: (mobile) => world.law.entered(mobile),
      left: (mobile) => world.law.left(mobile),
      playerDied: (victim) => world.law.playerDied(victim),
      pardon: (serial) => world.law.pardon(serial),
      murdererPenalty: (mobile) => world.law.murdererPenalty(mobile),
      corpseNotoriety: (looter, corpse) => world.law.corpseNotoriety(looter, corpse),
      lootingIsCrime: (looter, corpse) => world.law.lootingIsCrime(looter, corpse),
    };
    town = world;
    // What a guard does when it is sent for someone is in the guard's script.
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions: new AfflictionSystem(world, loop, combat),
      log: createLogger('silent'),
      teleport: (mobile, to) => world.relocate(mobile, to),
    });
    npcs.scripts = scripts;
    withGame(scripts);
    void scripts.load(null);
    loop.start();
    const sent = new Map<Mobile, Buffer[]>();
    return {
      clock,
      world,
      npcs,
      combat,
      justice,
      player(serial, name, x = 35, y = 35) {
        const record = {
          serial,
          name,
          female: false,
          body: 400,
          hue: 0,
          map: 0,
          x,
          y,
          z: 0,
          direction: 0,
          str: 50,
          dex: 50,
          int: 50,
        };
        world.addCharacter(record);
        const mobile = new Mobile(record);
        const packets: Buffer[] = [];
        sent.set(mobile, packets);
        mobile.client = { version: undefined, send: (packet) => void packets.push(packet) };
        world.add(mobile);
        justice.entered(mobile);
        return mobile;
      },
      // 0x1C: the text starts after the 44-byte header and ends with a NUL.
      told: (mobile) =>
        (sent.get(mobile) ?? [])
          .filter((p) => p[0] === 0x1c)
          .map((p) => p.subarray(44, p.length - 1).toString('latin1')),
      clilocs: (mobile) =>
        (sent.get(mobile) ?? []).filter((p) => p[0] === 0xc1).map((p) => p.readUInt32BE(14)),
    };
  };
  /** Presses a button on whatever gump the player has open. */
  const press = (mobile: Mobile, button: number): boolean => {
    const [serial, open] = [...mobile.gumps][0] ?? [];
    if (serial === undefined || !open) return false;
    answerGump(mobile, serial, open.typeId, { button, switches: [], text: new Map() });
    return true;
  };

  test('harming an innocent makes a criminal for two minutes; hitting back does not', () => {
    const { clock, justice, player, told } = scene();
    const thug = player(1, 'Thug');
    const farmer = player(2, 'Farmer');
    const passer = player(3, 'Passer');
    assert.deepEqual(
      [notoriety(farmer, thug), notoriety(thug, thug)],
      [Noto.innocent, Noto.innocent],
    );

    justice.harmful(thug, farmer);
    assert.equal(thug.criminal, true);
    // Grey to everyone, himself included; his victim is still innocent to him and to the world.
    assert.deepEqual(
      [notoriety(farmer, thug), notoriety(passer, thug), notoriety(thug, thug)],
      [Noto.criminal, Noto.criminal, Noto.criminal],
    );
    assert.deepEqual(
      [notoriety(thug, farmer), notoriety(passer, farmer)],
      [Noto.innocent, Noto.innocent],
    );
    assert.deepEqual(told(thug), [], 'a fight should not announce the crime');

    justice.harmful(farmer, thug);
    justice.harmful(passer, thug);
    assert.deepEqual(
      [farmer.criminal, passer.criminal],
      [false, false],
      'attacking a criminal was treated as a crime',
    );

    // Each fresh crime starts the two minutes again.
    clock.advance(90_000);
    justice.harmful(thug, farmer);
    clock.advance(90_000);
    assert.equal(thug.criminal, true);
    clock.advance(31_000);
    assert.equal(thug.criminal, false);
    assert.equal(notoriety(passer, thug), Noto.innocent);
  });

  test('a quarrel is between two people: an attacker is fair game to the one attacked, for two minutes after the last blow', () => {
    const { clock, justice, player } = scene();
    const duellist = player(1, 'Duellist');
    const outlaw = player(2, 'Outlaw');
    const passer = player(3, 'Passer');
    justice.criminalAction(outlaw, false);

    // Attacking a criminal is no crime, but it gives the criminal cause.
    justice.harmful(duellist, outlaw);
    assert.equal(duellist.criminal, false);
    assert.equal(notoriety(outlaw, duellist), Noto.attackable);
    assert.equal(notoriety(passer, duellist), Noto.innocent);
    // And the one attacked may hit back even once they are no longer a criminal.
    clock.advance(119_000);
    justice.harmful(duellist, outlaw);
    clock.advance(10_000);
    assert.equal(outlaw.criminal, false);
    justice.harmful(outlaw, duellist);
    assert.equal(outlaw.criminal, false, 'hitting back at an attacker was a crime');
    // The one who started it finds the other fair game too, because his attack was no crime.
    assert.equal(notoriety(duellist, outlaw), Noto.attackable);

    clock.advance(2 * MINUTE + 2000);
    assert.deepEqual(
      [notoriety(outlaw, duellist), notoriety(duellist, outlaw)],
      [Noto.innocent, Noto.innocent],
    );
    assert.deepEqual(
      [
        duellist.aggressors.size,
        duellist.aggressed.size,
        outlaw.aggressors.size,
        outlaw.aggressed.size,
      ],
      [0, 0, 0, 0],
    );
  });

  test("creatures keep the colour of their kind, staff are nobody's victim, and helping a criminal is a crime", () => {
    const { npcs, justice, player } = scene();
    const hero = player(1, 'Hero');
    const staff = player(2, 'Staff');
    staff.accessLevel = 2;
    const outlaw = player(3, 'Outlaw');
    const rabbit = npcs.spawn('rabbit', { map: 0, x: 36, y: 35, z: 0 }, 0);
    const banker = npcs.spawn('banker', { map: 0, x: 36, y: 36, z: 0 }, 0);
    assert.ok(rabbit && banker);
    assert.deepEqual(
      [notoriety(hero, rabbit), notoriety(hero, banker), notoriety(hero, staff)],
      [Noto.attackable, Noto.invulnerable, Noto.attackable],
    );

    justice.harmful(hero, rabbit);
    justice.harmful(hero, staff);
    justice.harmful(staff, hero);
    assert.deepEqual([hero.criminal, staff.criminal], [false, false]);

    justice.beneficial(hero, hero);
    justice.beneficial(hero, staff);
    assert.equal(hero.criminal, false);
    justice.criminalAction(outlaw, false);
    justice.beneficial(hero, outlaw);
    assert.equal(hero.criminal, true, 'healing a criminal should be a crime');
  });

  test('a victim may report their killer; five reports make a murderer, and the counts fade with time played', () => {
    const { clock, world, combat, justice, player, told, clilocs } = scene();
    const killer = player(1, 'Killer');
    const victim = player(2, 'Victim');
    const murder = (report: boolean): void => {
      justice.harmful(killer, victim);
      combat.kill(victim, killer);
      assert.equal(victim.gumps.size, 0, 'the question should wait a moment');
      clock.advance(4100);
      assert.equal(press(victim, report ? 1 : 2), true, 'the victim was not asked');
      combat.resurrect(victim);
    };

    murder(false);
    assert.deepEqual([killer.kills, killer.shortMurders], [0, 0], 'a murder let pass was counted');
    for (let i = 0; i < 4; i++) murder(true);
    assert.deepEqual(
      [killer.kills, killer.shortMurders, notoriety(victim, killer)],
      [4, 4, Noto.criminal],
    );
    murder(true);
    assert.deepEqual([killer.kills, world.characters.get(1)?.kills], [5, 5]);
    assert.ok(clilocs(killer).includes(502134), 'You are now known as a murderer!');
    assert.equal(clilocs(killer).filter((m) => m === 1049067).length, 5, 'told of each report');

    // Red to everyone, long after the criminal flag has gone; and killing a murderer is nobody's crime.
    clock.advance(3 * MINUTE);
    assert.deepEqual(
      [killer.criminal, notoriety(victim, killer), notoriety(killer, killer)],
      [false, Noto.murderer, Noto.murderer],
    );
    justice.harmful(victim, killer);
    combat.kill(killer, victim);
    clock.advance(5000);
    assert.equal(victim.criminal, false);
    assert.equal(
      killer.gumps.size,
      0,
      'a murderer was offered a report on the one who brought them down',
    );
    combat.resurrect(killer);

    // A death that was no crime is nothing to report: a fair fight, or a monster.
    justice.harmful(victim, killer);
    justice.harmful(killer, victim);
    combat.kill(victim, killer);
    clock.advance(5000);
    assert.equal(victim.gumps.size, 0, 'a killing in self-defence was offered for report');
    combat.resurrect(victim);

    // Eight hours of play takes one off the short count; forty takes one off the long.
    clock.advance(8 * HOUR + 2 * MINUTE);
    assert.deepEqual([killer.kills, killer.shortMurders], [5, 4]);
    clock.advance(32 * HOUR);
    assert.deepEqual([killer.kills, killer.shortMurders], [4, 0]);
    assert.equal(notoriety(victim, killer), Noto.innocent);

    justice.heard(killer, 'I must consider my sins', []);
    assert.deepEqual(told(killer).slice(-2), ['Short Term Murders : 0', 'Long Term Murders : 4']);
    assert.equal(justice.pardon(1), true);
    assert.deepEqual([killer.kills, world.characters.get(1)?.kills], [0, 0]);
  });

  test('a murderer raised by a spell is weaker for it', () => {
    const { justice, player } = scene();
    const red = player(1, 'Red');
    red.skills[25] = 1000;
    red.skills[27] = 300;
    assert.equal(justice.murdererPenalty(red), false);
    red.shortMurders = 5;
    assert.equal(justice.murdererPenalty(red), true);
    // Five recent murders cost a twentieth; what is already low is left alone.
    assert.deepEqual(
      [red.str, red.record.str, red.hitsMax, red.skills[25], red.skills[27]],
      [47, 47, 73, 950, 300],
    );
  });

  test('taking from the corpse of someone who gave no cause is a crime; from a criminal, or one who attacked you, it is not', () => {
    const { justice, player } = scene();
    const looter = player(1, 'Looter');
    const owner = player(2, 'Owner');
    const wronged = player(3, 'Wronged');
    const staff = player(4, 'Staff');
    staff.accessLevel = 1;
    const corpse = (extra: Partial<CorpseRecord> = {}): CorpseRecord => ({
      serial: 0x40000001,
      owner: 2,
      name: 'Owner',
      direction: 0,
      died: 0,
      bones: false,
      worn: [],
      hair: [],
      fairGame: [3],
      ...extra,
    });
    assert.equal(justice.lootingIsCrime(looter, corpse()), true);
    for (const free of [owner, wronged, staff])
      assert.equal(justice.lootingIsCrime(free, corpse()), false, free.name);
    assert.equal(justice.lootingIsCrime(looter, corpse({ criminal: true })), false);
    assert.equal(justice.lootingIsCrime(looter, corpse({ murderer: true })), false);
    assert.deepEqual(
      [
        justice.corpseNotoriety(looter, corpse()),
        justice.corpseNotoriety(wronged, corpse()),
        justice.corpseNotoriety(looter, corpse({ murderer: true })),
      ],
      [Noto.innocent, Noto.attackable, Noto.murderer],
    );
  });

  test('in a guarded town a crime may be answered with "guards", for fifteen seconds; outside one, never', () => {
    const { clock, npcs, justice, player, clilocs } = scene();
    const thug = player(1, 'Thug', 10, 10);
    const farmer = player(2, 'Farmer', 11, 10);
    const guards = (): number => [...npcs.npcs].filter((m) => m.npc?.kind === 'guard').length;

    justice.harmful(thug, farmer);
    assert.deepEqual(clilocs(thug), [502275], 'Guards can now be called on you!');
    // Too late: the moment has passed, though he is still a criminal.
    clock.advance(16_000);
    assert.equal(clilocs(thug).at(-1), 502276, 'Guards can no longer be called on you.');
    justice.heard(farmer, 'Guards!', []);
    assert.deepEqual([thug.dead, guards()], [false, 0]);

    justice.harmful(thug, farmer);
    justice.heard(farmer, 'help, guards', []);
    assert.deepEqual([thug.dead, guards()], [true, 1]);
    assert.equal(farmer.criminal, false);
    // The guard does not stay.
    clock.advance(43_000);
    assert.equal(guards(), 0);

    // The same crime in the wilderness and in a town without guards has no such answer.
    for (const [x, y] of [
      [35, 35],
      [45, 45],
    ] as const) {
      const lawless = scene();
      const a = lawless.player(1, 'Thug', x, y);
      const b = lawless.player(2, 'Farmer', x + 1, y);
      lawless.justice.harmful(a, b);
      lawless.justice.heard(b, 'guards', [0x07]);
      assert.deepEqual([a.criminal, a.dead, lawless.told(a)], [true, false, []], `at ${x},${y}`);
    }
  });

  test('townsfolk call the guards themselves; murderers and monsters are not suffered in town', () => {
    const witnessed = scene();
    witnessed.npcs.spawn('banker', { map: 0, x: 12, y: 12, z: 0 }, 0);
    const thug = witnessed.player(1, 'Thug', 10, 10);
    const farmer = witnessed.player(2, 'Farmer', 11, 10);
    witnessed.justice.harmful(thug, farmer);
    assert.equal(thug.dead, true, 'a crime in front of a banker went unanswered');
    assert.ok(
      witnessed.world.events
        .since(0)
        .some((e) => e.type === 'guards.called' && e.data['region'] === 'Lawful'),
    );

    // A murderer need do nothing: standing in town is enough, and anyone may call.
    const red = scene();
    const killer = red.player(1, 'Killer', 10, 10);
    const citizen = red.player(2, 'Citizen', 14, 10);
    killer.kills = 5;
    red.clock.advance(1100);
    assert.deepEqual(red.clilocs(killer), [502275], 'Guards can now be called on you!');
    red.clock.advance(60_000);
    red.justice.heard(citizen, 'guards', []);
    assert.equal(killer.dead, true, 'a murderer outlasted the fifteen seconds');

    // A monster that sets on someone in town is struck down at once.
    const beast = scene();
    const prey = beast.player(1, 'Prey', 10, 10);
    const orc = beast.npcs.spawn('orc', { map: 0, x: 11, y: 10, z: 0 }, 0);
    assert.ok(orc);
    beast.justice.harmful(orc, prey);
    assert.equal(beast.npcs.npcs.has(orc), false, 'the orc was left alive in a guarded town');
    assert.equal(prey.dead, false);

    // One that is somebody's is its master's to answer for: no call for the guards takes a pet standing in town,
    // and when it sets on someone it is its master the guards come for.
    const kept = scene();
    const master = kept.player(1, 'Master', 10, 10);
    const passer = kept.player(2, 'Passer', 12, 10);
    const pet = kept.npcs.spawn('orc', { map: 0, x: 11, y: 10, z: 0 }, 0);
    assert.ok(pet?.npc);
    pet.npc.master = master.serial;
    kept.justice.heard(passer, 'guards', [0x07]);
    assert.equal(kept.npcs.npcs.has(pet), true, 'a pet was struck down for standing in town');
    kept.justice.harmful(pet, passer);
    assert.equal(kept.npcs.npcs.has(pet), true, 'a pet was struck down in place of its master');
    assert.equal(master.criminal, true);
    kept.justice.heard(passer, 'guards', [0x07]);
    assert.deepEqual([master.dead, kept.npcs.npcs.has(pet)], [true, true]);
  });

  test('a guard posted somewhere stays; only one sent for someone leaves when its work is done', () => {
    const { clock, npcs } = scene();
    const posted = npcs.spawn('guard', { map: 0, x: 10, y: 10, z: 0 }, 2);
    assert.ok(posted);
    clock.advance(120_000);
    assert.equal(npcs.npcs.has(posted), true);
    // Sent for someone who is no longer there, it still goes away again.
    assert.equal(npcs.scripts?.order(posted, 'arrest'), true);
    clock.advance(43_000);
    assert.equal(npcs.npcs.has(posted), false);
  });

  test('a healer will not raise a criminal or a murderer', () => {
    const { npcs, combat, player } = scene();
    const healer = npcs.spawn('healer', { map: 0, x: 36, y: 35, z: 0 }, 0);
    assert.ok(healer);
    const good = player(1, 'Good', 35, 35);
    const bad = player(2, 'Bad', 35, 36);
    bad.kills = 5;
    combat.kill(good);
    combat.kill(bad);
    // What the healer's script does each time a healer looks about (scripting/builtin.ts).
    npcs.offerLife(healer);
    assert.equal(good.gumps.size, 1, 'the innocent ghost was not offered resurrection');
    assert.equal(bad.gumps.size, 0, 'a murderer was offered resurrection');
  });
});

/** The parts players see, driven by the headless client. */
describe('justice in play', () => {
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
  const mobileOf = (client: UoClient): Mobile => {
    const mobile = server.ctx.world.mobiles.get(client.player?.serial ?? 0);
    assert.ok(mobile);
    return mobile;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-justice-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
    });
    await server.listen();
  });

  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test("an attacker turns grey on everyone's screen, their own included, and the crime outlasts logging out", async () => {
    let thug = await join_('thug');
    const farmer = await join_('farmer');
    const serial = thug.player?.serial ?? 0;
    await farmer.until(() => farmer.mobiles.has(serial), 'the thug to be seen');
    assert.equal(farmer.mobiles.get(serial)?.notoriety, 1);

    assert.equal(await thug.attack(farmer.player?.serial ?? 0), true);
    await farmer.until(() => farmer.mobiles.get(serial)?.notoriety === 4, 'the thug to turn grey');
    // To the one attacked the thug is fair game either way; the farmer stays blue to the thug.
    assert.equal(thug.mobiles.get(farmer.player?.serial ?? 0)?.notoriety, 1);
    await thug.walk([4]);
    await thug.walk([4]);
    assert.equal(thug.notoriety, 4, "the thug's own client was not told");
    assert.equal(farmer.notoriety, 1);

    thug.disconnect();
    await thug.untilClosed();
    // The client's side closing comes a moment before the server has finished with the character.
    for (let i = 0; i < 200 && server.ctx.world.mobiles.has(serial); i++)
      await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(server.ctx.world.characters.get(serial)?.criminal, true);
    thug = await join_('thug');
    await farmer.until(
      () => farmer.mobiles.get(serial)?.notoriety === 4,
      'the thug to come back grey',
    );
    assert.equal(mobileOf(thug).criminal, true);
    thug.disconnect();
    farmer.disconnect();
  });

  test("a looter is warned on opening an innocent's corpse and flagged on taking from it; the panel can pardon", async () => {
    const vic = await join_('vic');
    const rob = await join_('rob');
    const { world, combat } = server.ctx;
    combat.kill(mobileOf(vic));
    await rob.until(() => rob.groundItems().some((i) => i.itemId === CORPSE), 'the corpse');
    const corpse = rob.groundItems().find((i) => i.itemId === CORPSE)?.serial ?? 0;

    const contents = await rob.openContainer(corpse);
    assert.ok(rob.systemMessages.includes('Looting this corpse will be a criminal act!'));
    assert.equal(mobileOf(rob).criminal, false, 'looking was treated as taking');
    const gold = contents.find((i) => i.itemId === GOLD)?.serial ?? 0;
    assert.equal(await rob.lift(gold, 50), true);
    await rob.until(
      () => rob.clilocs.includes(1005040), // You've committed a criminal act!!
      'being told of the crime',
    );
    assert.equal(await rob.dropOnto(rob.player?.serial ?? 0), true);
    await vic.until(
      () => vic.mobiles.get(rob.player?.serial ?? 0)?.notoriety === 4,
      'the looter to turn grey',
    );

    // The owner takes from their own corpse freely, once alive again.
    combat.resurrect(mobileOf(vic));
    await vic.until(() => !vic.dead, 'the resurrection');
    const before = vic.systemMessages.length;
    const left = await vic.openContainer(corpse);
    assert.equal(await vic.lift(left.find((i) => i.itemId === GOLD)?.serial ?? 0, 10), true);
    assert.equal(await vic.dropOnto(vic.player?.serial ?? 0), true);
    assert.deepEqual(
      vic.systemMessages.slice(before).filter((m) => /criminal/i.test(m)),
      [],
    );
    assert.equal(mobileOf(vic).criminal, false);

    rob.say('I must consider my sins');
    await rob.until(() => rob.systemMessages.includes('Long Term Murders : 0'), 'the count');
    const sheet = server.actions.reads['/api/character']?.(
      'test',
      new URLSearchParams({ serial: String(rob.player?.serial) }),
    ) as { criminal: boolean; kills: number };
    assert.deepEqual([sheet.criminal, sheet.kills], [true, 0]);
    await server.actions.actions['/api/characters/pardon']?.run(
      { serial: rob.player?.serial },
      'test',
    );
    assert.equal(mobileOf(rob).criminal, false);
    await vic.until(
      () => vic.mobiles.get(rob.player?.serial ?? 0)?.notoriety === 1,
      'the pardon to show',
    );
    assert.ok(world.events.since(0).some((e) => e.type === 'justice.criminal'));
    vic.disconnect();
    rob.disconnect();
  });
});
