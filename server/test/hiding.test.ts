import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import { AfflictionSystem } from './support/engines.ts';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { canSee, hide, reveal } from '../src/world/hiding.ts';
import { HouseSystem } from './support/engines.ts';
import { answerTarget } from '../src/world/interaction.ts';
import { MagicSystem } from './support/engines.ts';
import { Mobile } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { showMobile } from '../src/world/presence.ts';
import { SkillUseSystem } from '../src/world/skill-use.ts';
import { createLogger } from '../src/log.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { withGame } from './support/game.ts';
import { World } from '../src/world/world.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

const ANATOMY = 1,
  DETECT = 14,
  EVAL = 16,
  HIDING = 21,
  MAGERY = 25,
  MEDITATION = 46,
  STEALTH = 47;
const INVISIBILITY = 44,
  REVEAL = 48,
  MAGIC_ARROW = 5;

describe('hiding and the skills one uses, in simulated time', () => {
  interface Scene {
    clock: ManualClock;
    world: World;
    npcs: NpcSystem;
    combat: CombatSystem;
    magic: MagicSystem;
    skills: SkillUseSystem;
    person(
      serial: number,
      name: string,
      x: number,
      y: number,
      skills?: Record<number, number>,
    ): Mobile;
    told(mobile: Mobile): string[];
    /** Messages sent by number, which the client puts into words. */
    clilocs(mobile: Mobile): number[];
    /** Packet ids a mobile's client has been sent about a given serial since `mark`. */
    about(mobile: Mobile, serial: number, since?: number): number[];
    sentCount(mobile: Mobile): number;
    /** Uses a skill once the pause from the last has passed, and returns what the user was told: words as they are, the client's own by their number. */
    use(mobile: Mobile, skill: number): (string | number)[];
  }
  const scene = (): Scene => {
    const clock = new ManualClock();
    const world = new World(TEST_MAPS);
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    npcs.combat = combat;
    const afflictions = new AfflictionSystem(world, loop, combat);
    const magic = new MagicSystem(world, loop, combat, afflictions);
    const skills = new SkillUseSystem(world, loop);
    // What each skill does is a script; the game's own are read as a whole server reads them.
    const scripts = new ScriptSystem({
      world,
      loop,
      npcs,
      combat,
      afflictions,
      log: createLogger('silent'),
      teleport: (mobile, to) => world.relocate(mobile, to),
    });
    withGame(scripts);
    scripts.attach({ skills, houses: new HouseSystem(world, loop) });
    void scripts.load(null);
    loop.start();
    const sent = new Map<Mobile, Buffer[]>();
    const told: Scene['told'] = (mobile) =>
      (sent.get(mobile) ?? [])
        .filter((p) => p[0] === 0x1c)
        .map((p) => p.subarray(44, p.length - 1).toString('latin1'));
    return {
      clock,
      world,
      npcs,
      combat,
      magic,
      skills,
      told,
      clilocs: (mobile) =>
        (sent.get(mobile) ?? []).filter((p) => p[0] === 0xc1).map((p) => p.readUInt32BE(14)),
      sentCount: (mobile) => sent.get(mobile)?.length ?? 0,
      about: (mobile, serial, since = 0) =>
        (sent.get(mobile) ?? [])
          .slice(since)
          .filter((p) =>
            [0x1d, 0x77].includes(p[0] ?? 0)
              ? p.readUInt32BE(1) === serial
              : p[0] === 0x78 && p.readUInt32BE(3) === serial,
          )
          .map((p) => p[0] ?? 0),
      person(serial, name, x, y, skillSet = {}) {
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
          int: 100,
          skills: Object.fromEntries(
            Object.entries(skillSet).map(([id, points]) => [id, points * 10]),
          ),
        };
        world.addCharacter(record);
        const mobile = new Mobile(record);
        const packets: Buffer[] = [];
        sent.set(mobile, packets);
        mobile.client = { version: undefined, send: (packet) => void packets.push(packet) };
        world.add(mobile);
        return mobile;
      },
      use(mobile, skill) {
        const before = sent.get(mobile)?.length ?? 0;
        clock.advance(10_100);
        skills.use(mobile, skill);
        return (sent.get(mobile) ?? [])
          .slice(before)
          .filter((p) => p[0] === 0x1c || p[0] === 0xc1)
          .map((p) =>
            p[0] === 0xc1 ? p.readUInt32BE(14) : p.subarray(44, p.length - 1).toString('latin1'),
          );
      },
    };
  };
  const withLuck = <T>(roll: number, run: () => T): T => {
    const real = Math.random;
    Math.random = () => roll;
    try {
      return run();
    } finally {
      Math.random = real;
    }
  };

  test('the hidden are not told about to anyone but themselves and staff, and come back into sight for all', () => {
    const s = scene();
    const hider = s.person(1, 'Hider', 30, 30);
    const watcher = s.person(2, 'Watcher', 31, 30);
    const staff = s.person(3, 'Staff', 30, 31);
    staff.accessLevel = 1;
    assert.equal(canSee(watcher, hider, s.world), true);

    hider.warMode = true;
    hide(s.world, hider);
    assert.deepEqual(
      [
        canSee(watcher, hider, s.world),
        canSee(staff, hider, s.world),
        canSee(hider, hider, s.world),
        hider.warMode,
      ],
      [false, true, true, false],
    );
    // The watcher is told it has gone; the hider and staff are shown it afresh, flagged hidden.
    assert.deepEqual(s.about(watcher, 1), [0x1d]);
    assert.deepEqual(s.about(staff, 1), [0x78]);
    assert.deepEqual(s.about(hider, 1), [0x78]);
    assert.equal(hider.packetFlags & 0x80, 0x80);

    // Someone arriving is told nothing of it, and nothing of its movements after.
    const mark = s.sentCount(watcher);
    showMobile(s.world, watcher, hider);
    s.combat.setHits(hider, 40);
    assert.deepEqual(s.about(watcher, 1, mark), []);

    reveal(s.world, hider, 'You have been revealed!');
    assert.deepEqual(s.about(watcher, 1, mark), [0x78]);
    assert.deepEqual(
      [hider.hidden, hider.packetFlags & 0x80, s.told(hider).at(-1)],
      [false, 0, 'You have been revealed!'],
    );
    // Staff hide to watch, and nothing they do gives them away.
    hide(s.world, staff);
    reveal(s.world, staff);
    assert.equal(staff.hidden, true);
  });

  test('Hiding: skill decides it, a fight nearby forbids it, and one skill used is a wait before another', () => {
    const s = scene();
    const adept = s.person(1, 'Adept', 30, 30, { [HIDING]: 100 });
    const novice = s.person(2, 'Novice', 60, 60, { [HIDING]: 0 });
    assert.deepEqual(s.use(adept, HIDING), [501240]); // You have hidden yourself well.
    assert.equal(adept.hidden, true);
    // Ten seconds before any skill may be used again.
    s.skills.use(adept, HIDING);
    assert.equal(s.told(adept).at(-1), 'You must wait a few moments to use another skill.');
    assert.deepEqual(s.use(novice, HIDING), [501241]); // You fail to hide.
    assert.equal(novice.hidden, false);

    // Someone with a weapon raised against them at eight paces: no hiding, and no wait before trying again.
    const foe = s.person(3, 'Foe', 37, 30);
    reveal(s.world, adept);
    foe.combatant = adept;
    assert.deepEqual(s.use(adept, HIDING), [501237]); // You can't seem to hide right now.
    const waits = s.told(adept).length;
    s.skills.use(adept, HIDING);
    assert.equal(s.clilocs(adept).at(-1), 501237);
    assert.equal(s.told(adept).length, waits, 'no wait was said');
    // Further off than a master need worry about.
    s.world.relocate(foe, { x: 45, y: 30, z: 0 });
    assert.deepEqual(s.use(adept, HIDING), [501240]);

    assert.deepEqual(s.use(adept, 0), ['That skill cannot be used directly.']);
    s.combat.kill(novice);
    assert.deepEqual(s.use(novice, HIDING), ['You cannot do that while dead.']);
  });

  test('Stealth earns steps for those hidden well enough and lightly enough armoured', () => {
    const s = scene();
    const sneak = s.person(1, 'Sneak', 30, 30, { [HIDING]: 100, [STEALTH]: 85 });
    assert.deepEqual(s.use(sneak, STEALTH), [502725]); // You must hide first
    hide(s.world, sneak);
    assert.deepEqual(s.use(sneak, STEALTH), [502730]); // You begin to move quietly.
    // A step for each ten points of skill.
    assert.deepEqual([sneak.stealthSteps, sneak.hidden], [8, true]);

    // Not hidden well enough: the attempt itself gives them away.
    const clumsy = s.person(2, 'Clumsy', 40, 40, { [HIDING]: 79, [STEALTH]: 100 });
    hide(s.world, clumsy);
    assert.deepEqual(s.use(clumsy, STEALTH), [502726]); // You are not hidden well enough.  Become better at hiding.
    assert.equal(clumsy.hidden, false);

    // Plate is too loud.
    s.world.content = { ...s.world.content, armor: new Map([[0x1415, 80]]) };
    s.world.items.create(0x1415, { kind: 'equipped', parent: 1, layer: 13 });
    assert.deepEqual(s.use(sneak, STEALTH), [502727]); // You could not hope to move quietly wearing this much armor.
    assert.equal(sneak.hidden, false);
  });

  test('Detecting Hidden finds those it out-skills, within reach of where it looks', () => {
    const s = scene();
    const seeker = s.person(1, 'Seeker', 30, 30, { [DETECT]: 100 });
    const poor = s.person(2, 'Poor', 33, 30, { [HIDING]: 20 });
    // A hair past where the luck of the two could ever meet: the seeker's best is 110, and this one's worst is 111.
    const master = s.person(3, 'Master', 34, 30, { [HIDING]: 121 });
    const distant = s.person(4, 'Distant', 55, 30);
    for (const mobile of [poor, master, distant]) hide(s.world, mobile);
    // In the client's words: 500819 "Where will you search?", 500817 "You can see nothing hidden there.",
    // 500814 "You have been revealed!", 500446 "That is too far away."
    const search = (x: number, y: number): number[] => {
      const before = s.clilocs(seeker).length;
      s.clock.advance(10_100);
      s.skills.use(seeker, DETECT);
      assert.ok(seeker.targetRequest);
      answerTarget(seeker, seeker.targetRequest.id, false, { serial: 0, x, y, z: 0 });
      return s.clilocs(seeker).slice(before);
    };
    assert.deepEqual(search(33, 30), [500819]);
    assert.deepEqual([poor.hidden, master.hidden, distant.hidden], [false, true, true]);
    assert.equal(s.clilocs(poor).at(-1), 500814);
    assert.deepEqual(search(33, 30), [500819, 500817]);
    assert.deepEqual(search(60, 30), [500819, 500446]);
  });

  test('Meditation doubles how fast mana returns, and almost anything ends it', () => {
    const s = scene();
    const mage = s.person(1, 'Mage', 30, 30, { [MEDITATION]: 100 });
    assert.deepEqual(s.use(mage, MEDITATION), [501846]); // You are at peace.
    const dagger = s.world.items.create(0x0f52, { kind: 'equipped', parent: 1, layer: 1 });
    mage.mana = 0;
    assert.deepEqual(s.use(mage, MEDITATION), [502626]); // Your hands must be free to cast spells or meditate.
    s.world.items.delete(dagger);

    // A hundred points to recover against a hundred of skill: an even chance.
    assert.deepEqual(
      withLuck(0.6, () => s.use(mage, MEDITATION)),
      [501850], // You cannot focus your concentration.
    );
    mage.mana = 0;
    s.combat.recover(mage);
    assert.deepEqual(
      withLuck(0.4, () => s.use(mage, MEDITATION)),
      [501851], // You enter a meditative trance.
    );
    assert.equal(mage.meditating, true);
    // Intelligence 100 and Meditation 100 is a point a second; in a trance, two.
    const before = mage.mana;
    s.clock.advance(20_000);
    assert.ok(
      mage.mana - before >= 38 && mage.mana - before <= 41,
      `a trance regained ${mage.mana - before} in twenty seconds`,
    );

    s.combat.damage(mage, 1);
    assert.deepEqual([mage.meditating, s.told(mage).at(-1)], [false, 'You stop meditating.']);
    const idle = mage.mana;
    s.clock.advance(10_000);
    assert.ok(
      mage.mana - idle >= 9 && mage.mana - idle <= 11,
      `out of a trance it regained ${mage.mana - idle} in ten seconds`,
    );

    // Sitting it out to the end.
    s.clock.advance(10_100);
    mage.mana = 90;
    withLuck(0.1, () => s.skills.use(mage, MEDITATION));
    assert.equal(mage.meditating, true);
    s.clock.advance(8000);
    assert.deepEqual(
      [mage.mana, mage.meditating, s.told(mage).at(-1)],
      [100, false, 'You are at peace.'],
    );
  });

  test("Anatomy and Evaluating Intelligence say what they see in the client's own numbered words", () => {
    const s = scene();
    const scholar = s.person(1, 'Scholar', 30, 30, { [ANATOMY]: 100, [EVAL]: 100 });
    const dunce = s.person(2, 'Dunce', 31, 31);
    const subject = s.person(3, 'Subject', 31, 30);
    subject.stam = 25;
    const examine = (who: Mobile, skill: number, at: Mobile): number[] => {
      const before = s.clilocs(who).length;
      s.clock.advance(1100);
      s.skills.use(who, skill);
      assert.ok(who.targetRequest);
      // Even a grandmaster misreads a mind one time in six; here the dice are held at their kindest.
      const real = Math.random;
      Math.random = () => 0;
      try {
        answerTarget(who, who.targetRequest.id, false, { serial: at.serial, x: 0, y: 0, z: 0 });
      } finally {
        Math.random = real;
      }
      return s.clilocs(who).slice(before);
    };
    // Strength 50 and dexterity 50 are the fifth step of eleven each; stamina at half its fifth.
    assert.deepEqual(examine(scholar, ANATOMY, subject), [
      500321,
      1038045 + 5 * 11 + 5,
      1038303 + 5,
    ]);
    // Intelligence 100 is the tenth step; a man; mana full.
    assert.deepEqual(examine(scholar, EVAL, subject), [500906, 1038169 + 10, 1038202 + 10]);
    assert.deepEqual(examine(scholar, ANATOMY, scholar), [500321, 500324]);
    assert.deepEqual(examine(scholar, EVAL, scholar), [500906, 500910]);
    // No skill, no insight.
    assert.deepEqual(examine(dunce, ANATOMY, subject), [500321, 1042666]);
    assert.deepEqual(examine(dunce, EVAL, subject), [500906, 1038166]);
    // Looking someone over is not a thing that gives a hider away.
    hide(s.world, scholar);
    examine(scholar, ANATOMY, subject);
    assert.equal(scholar.hidden, true);
  });

  test('what a hider cannot be made the target of, and what gives them away', () => {
    const s = scene();
    const hider = s.person(1, 'Hider', 30, 30, { [MAGERY]: 120 });
    const foe = s.person(2, 'Foe', 31, 30, { [MAGERY]: 120 });
    foe.accessLevel = 0;
    hide(s.world, hider);
    assert.equal(s.combat.attack(foe, hider), false, 'someone unseen was attacked');
    // A hostile creature walks past.
    const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(orc);
    s.world.remove(foe);
    s.clock.advance(5000);
    assert.equal(orc.combatant, undefined, 'a creature hunted someone hidden');
    s.npcs.remove(orc);
    s.world.add(foe);

    // Being hurt does not reveal; swinging, and beginning a spell, do.
    s.combat.damage(hider, 2);
    assert.equal(hider.hidden, true);
    hider.accessLevel = 1;
    s.magic.cast(hider, MAGIC_ARROW);
    assert.equal(hider.hidden, true, 'staff were given away by casting');
    s.magic.abandon(hider);
    hider.accessLevel = 0;
    s.clock.advance(2000);
    hider.accessLevel = 1;
    hider.accessLevel = 0;
    foe.accessLevel = 1;
    s.clock.advance(1000);
    s.magic.cast(foe, MAGIC_ARROW);
    s.clock.advance(1000);
    foe.accessLevel = 0;
    assert.ok(foe.targetRequest);
    answerTarget(foe, foe.targetRequest.id, false, { serial: 1, x: 0, y: 0, z: 0 });
    assert.equal(s.told(foe).at(-1), 'Target can not be seen.');
    s.combat.kill(hider);
    assert.equal(hider.hidden, false, 'the dead should not stay hidden');
  });

  test('Invisibility hides for a while, and Reveal shows everyone hidden within its reach', () => {
    const s = scene();
    assert.equal(s.magic.spells().length, 64);
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 120 });
    mage.accessLevel = 1;
    const friend = s.person(2, 'Friend', 31, 30, { [HIDING]: 100 });
    const cast = (spell: number, answer: { serial: number; x: number; y: number }): void => {
      s.clock.advance(1000);
      s.magic.cast(mage, spell);
      s.clock.advance(2500);
      assert.ok(mage.targetRequest, 'no target cursor');
      answerTarget(mage, mage.targetRequest.id, false, { ...answer, z: 0 });
    };
    cast(INVISIBILITY, { serial: 2, x: 0, y: 0 });
    assert.equal(friend.hidden, true);
    // A second and a fifth for each point of Magery: 144 seconds at 120.
    s.clock.advance(140_000);
    assert.equal(friend.hidden, true);
    s.clock.advance(5000);
    assert.equal(friend.hidden, false);

    // Hidden again by their own skill, the spell's old clock does not end it.
    cast(INVISIBILITY, { serial: 2, x: 0, y: 0 });
    reveal(s.world, friend);
    hide(s.world, friend);
    s.clock.advance(150_000);
    assert.equal(friend.hidden, true, "a finished spell's timer ended a later hiding");

    // Reveal reaches seven tiles from where it is cast at this skill.
    const far = s.person(3, 'Far', 45, 30);
    hide(s.world, far);
    cast(REVEAL, { serial: 0, x: 33, y: 30 });
    assert.deepEqual([friend.hidden, far.hidden], [false, true]);
    assert.equal(s.told(friend).at(-1), 'You have been revealed!');
  });
});

/** What players see of it, through the headless client. */
describe('hiding in play', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  const clients: UoClient[] = [];

  const join_ = async (account: string): Promise<UoClient> => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login(account, 'secret');
    await client.createCharacter({
      name: account[0]?.toUpperCase() + account.slice(1),
      cityIndex: 0,
    });
    return client;
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-hiding-'));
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

  test('a hider vanishes from other screens, walks unseen on Stealth, and is given away by a step too many, a run, or a word', async () => {
    const hider = await join_('hider');
    const watcher = await join_('watcher');
    const serial = hider.player?.serial ?? 0;
    const mobile = server.ctx.world.mobiles.get(serial);
    assert.ok(mobile);
    mobile.skills[HIDING] = 1000;
    mobile.skills[STEALTH] = 1000;
    await watcher.until(() => watcher.mobiles.has(serial), 'the hider to be seen');
    const hideNow = async (): Promise<void> => {
      mobile.nextSkillAt = 0;
      hider.useSkill(HIDING);
      await hider.until(() => hider.hidden, 'the hider to be hidden on their own screen');
      await watcher.until(
        () => !watcher.mobiles.has(serial),
        'the hider to vanish from the watcher',
      );
    };

    await hideNow();
    assert.ok(hider.clilocs.includes(501240), 'You have hidden yourself well.');
    // No stealth: the first step gives them away.
    assert.equal(await hider.walk([4, 4]), 2);
    await watcher.until(() => watcher.mobiles.has(serial), 'the hider to reappear');
    assert.equal(hider.hidden, false);

    // Steps earned are steps unseen; the one after the last is seen.
    await hideNow();
    mobile.nextSkillAt = 0;
    hider.useSkill(STEALTH);
    await hider.until(() => hider.clilocs.includes(502730), 'stealth');
    assert.equal(mobile.stealthSteps, 10);
    await hider.walk([6, 6, 6]);
    await hider.ping();
    assert.equal(mobile.hidden, true);
    assert.ok(
      mobile.stealthSteps < 10 && mobile.stealthSteps >= 7,
      `stealth steps left: ${mobile.stealthSteps}`,
    );
    assert.equal(watcher.mobiles.has(serial), false, 'a stealthy walker was shown');
    mobile.stealthSteps = 1;
    await hider.walk([6, 6, 6]);
    await watcher.until(
      () => watcher.mobiles.has(serial),
      'the hider to be seen after the last earned step',
    );

    // A word gives them away, and so does running even with steps to spare.
    await hideNow();
    hider.say('Boo');
    await watcher.until(
      () => watcher.mobiles.has(serial) && watcher.heard.some((h) => h.text === 'Boo'),
      'the speaker to be seen and heard',
    );
    await hideNow();
    mobile.stealthSteps = 5;
    assert.ok((await hider.walk([4, 4], true)) >= 1);
    await watcher.until(() => watcher.mobiles.has(serial), 'the runner to be seen');
    hider.disconnect();
    watcher.disconnect();
  });
});
