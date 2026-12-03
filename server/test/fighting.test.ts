import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { AfflictionSystem } from './support/engines.ts';
import { armourRating } from '../src/world/armour.ts';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { createLogger } from '../src/log.ts';
import { ScriptSystem } from '../src/scripting/runtime.ts';
import { withGame } from './support/game.ts';

const BANDAGE = 0x0e21;
/** Bandaging is one of the game's scripts; this is how a client reaches it: a double-click, or the one-key packet that names bandage and patient. */
interface Bandaging {
  use(healer: Mobile, bandage: ItemRecord): boolean;
  useOn(healer: Mobile, bandage: number, patient: number): void;
}
import { answerGump, answerTarget } from '../src/world/interaction.ts';
import { equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { Mobile } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS } from './support/terrain.ts';

const ANATOMY = 1,
  LORE = 2,
  PARRYING = 5,
  EVAL = 16,
  HEALING = 17,
  TACTICS = 27,
  ARCHERY = 31,
  VETERINARY = 39,
  FENCING = 42,
  WRESTLING = 43;
const PACK = 0x0e75,
  DAGGER = 0x0f52,
  BOW = 0x13b2,
  ARROW = 0x0f3f,
  HEATER = 0x1b76,
  CORPSE = 0x2006;

interface Scene {
  clock: ManualClock;
  world: World;
  loop: GameLoop;
  npcs: NpcSystem;
  combat: CombatSystem;
  afflictions: AfflictionSystem;
  healing: Bandaging;
  /** Someone with a pack, strength and dexterity 50 unless said otherwise, and the skills given in points. */
  person(
    serial: number,
    x: number,
    y: number,
    skills?: Record<number, number>,
    stats?: { str?: number; dex?: number },
  ): Mobile;
  packOf(mobile: Mobile): ItemRecord;
  give(mobile: Mobile, itemId: number, amount?: number): ItemRecord;
  hold(mobile: Mobile, itemId: number, layer: number): ItemRecord;
  told(mobile: Mobile): string[];
  /** The numbers of the client's own messages the mobile was sent. */
  clilocs(mobile: Mobile): number[];
  packets(mobile: Mobile, id: number): Buffer[];
}

function scene(): Scene {
  const clock = new ManualClock();
  const world = new World(TEST_MAPS);
  const loop = new GameLoop(clock, 50, (error) => {
    throw error;
  });
  const npcs = new NpcSystem(world, loop);
  const combat = new CombatSystem(world, loop, npcs);
  npcs.combat = combat;
  const afflictions = new AfflictionSystem(world, loop, combat);
  const scripts = new ScriptSystem({
    world,
    loop,
    npcs,
    combat,
    afflictions,
    log: createLogger('silent'),
    teleport: (mobile, to) => world.relocate(mobile, to),
  });
  npcs.scripts = scripts;
  withGame(scripts);
  void scripts.load(null);
  const healing: Bandaging = {
    use: (healer, bandage) => scripts.use(healer, bandage),
    useOn(healer, bandage, patient) {
      const packet = Buffer.alloc(13);
      packet.writeUInt8(0xbf, 0);
      packet.writeUInt16BE(13, 1);
      packet.writeUInt16BE(0x2c, 3);
      packet.writeUInt32BE(bandage, 5);
      packet.writeUInt32BE(patient, 9);
      scripts.packet(healer, 0xbf, packet);
    },
  };
  loop.start();
  // Well past the start of the clock, so that nobody counts as having just moved.
  clock.advance(5000);
  const sent = new Map<Mobile, Buffer[]>();
  const packets: Scene['packets'] = (mobile, id) =>
    (sent.get(mobile) ?? []).filter((p) => p[0] === id);
  const packOf: Scene['packOf'] = (mobile) => {
    const pack = world.items.equippedOn(mobile.serial, 21);
    assert.ok(pack);
    return pack;
  };
  return {
    clock,
    world,
    loop,
    npcs,
    combat,
    afflictions,
    healing,
    packets,
    packOf,
    person(serial, x, y, skills = {}, stats = {}) {
      const record = {
        serial,
        name: `P${serial}`,
        female: false,
        body: 400,
        hue: 0,
        map: 0,
        x,
        y,
        z: 0,
        direction: 0,
        str: stats.str ?? 50,
        dex: stats.dex ?? 50,
        int: 10,
        skills: Object.fromEntries(Object.entries(skills).map(([id, points]) => [id, points * 10])),
      };
      world.addCharacter(record);
      const mobile = new Mobile(record);
      const mine: Buffer[] = [];
      sent.set(mobile, mine);
      mobile.client = { version: undefined, send: (packet) => void mine.push(packet) };
      world.add(mobile);
      world.items.create(PACK, { kind: 'equipped', parent: serial, layer: 21 });
      return mobile;
    },
    give: (mobile, itemId, amount = 1) =>
      world.items.create(
        itemId,
        { kind: 'container', parent: packOf(mobile).serial, x: 1, y: 1 },
        amount,
      ),
    hold: (mobile, itemId, layer) =>
      world.items.create(itemId, { kind: 'equipped', parent: mobile.serial, layer }),
    told: (mobile) =>
      packets(mobile, 0x1c).map((p) => p.subarray(44, p.length - 1).toString('latin1')),
    clilocs: (mobile) => packets(mobile, 0xc1).map((p) => p.readUInt32BE(14)),
  };
}

/** Runs with dice that always roll the same. */
function withLuck<T>(roll: number, run: () => T): T {
  const real = Math.random;
  Math.random = () => roll;
  try {
    return run();
  } finally {
    Math.random = real;
  }
}

describe('fighting by the numbers', () => {
  test('a blow grows with Tactics, strength and Anatomy, and counts half against a player', () => {
    const s = scene();
    const fighter = s.person(1, 30, 30, { [FENCING]: 100, [TACTICS]: 100, [ANATOMY]: 100 });
    s.hold(fighter, DAGGER, 1);
    const victim = s.person(2, 31, 30);
    const cow = s.npcs.spawn('cow', { map: 0, x: 30, y: 31, z: 0 });
    assert.ok(cow);

    // The dagger's least, 3: half again for Tactics is 4.5; strength 50 adds a tenth, Anatomy a fifth and a master's
    // tenth more, 6.75 in all, which is 6. Against a player that is 3.
    withLuck(0, () => {
      s.combat.attack(fighter, cow);
      s.clock.advance(50);
    });
    assert.equal(cow.hits, cow.hitsMax - 6);
    s.npcs.remove(cow);
    s.combat.stop(fighter);
    s.clock.advance(5000);
    withLuck(0, () => {
      s.combat.attack(fighter, victim);
      s.clock.advance(50);
    });
    // The first blow took a point off the dagger's condition (30 of 31), and a worn weapon hits the softer for it:
    // 98 per cent of 6 is 5, which against a player is 2.
    assert.equal(victim.hits, victim.hitsMax - 2);
    // Both blows are events, for whoever is following the fight from outside.
    const hits = s.world.events
      .since(0)
      .filter((event) => event.type === 'combat.hit')
      .map((event) => [
        (event.data['target'] as { name: string }).name,
        event.data['damage'],
        event.data['weapon'],
      ]);
    assert.deepEqual(hits, [
      ['a cow', 6, DAGGER],
      ['P2', 2, DAGGER],
    ]);
    // The swing is shown as a thrust, to everyone including the one making it.
    assert.ok(
      s
        .packets(fighter, 0x6e)
        .some((p) => p.readUInt32BE(1) === fighter.serial && p.readUInt16BE(5) === 10),
    );
  });

  test('bare hands defend with Wrestling, or with Anatomy and Evaluating Intelligence if that is better', () => {
    const s = scene();
    const fighter = s.person(1, 30, 30, { [FENCING]: 100 });
    s.hold(fighter, DAGGER, 1);
    const novice = s.person(2, 31, 30);
    const scholar = s.person(3, 30, 31, { [ANATOMY]: 100, [EVAL]: 100 });
    // Against no skill at all a master cannot miss; against 110 he lands fewer than half.
    withLuck(0.5, () => {
      s.combat.attack(fighter, novice);
      s.clock.advance(50);
    });
    assert.ok(novice.hits < novice.hitsMax);
    s.combat.stop(fighter);
    s.clock.advance(5000);
    withLuck(0.5, () => {
      s.combat.attack(fighter, scholar);
      s.clock.advance(50);
    });
    assert.equal(scholar.hits, scholar.hitsMax);
  });

  test('the first blow comes at once, the next after the weapon allows, and neither restarting nor changing weapons hurries it', () => {
    const s = scene();
    const fighter = s.person(1, 30, 30, { [FENCING]: 100 });
    const dagger = s.hold(fighter, DAGGER, 1);
    const dummy = s.person(2, 31, 30);
    dummy.hitsMax = dummy.hits = 10_000;
    const swings = (): number => s.packets(fighter, 0x2f).length;
    // Rolling high, the master still cannot miss and the dummy's fists never land.
    withLuck(0.99, () => {
      s.combat.attack(fighter, dummy);
      s.clock.advance(50);
      assert.equal(swings(), 1);
      // A dagger at 50 stamina: 15000 / (150 x 55) = 1.82 s.
      for (let i = 0; i < 17; i++) {
        s.combat.stop(fighter);
        s.combat.attack(fighter, dummy);
        s.clock.advance(100);
      }
      assert.equal(swings(), 1, 'stopping and starting bought a blow');
      s.clock.advance(150);
      assert.equal(swings(), 2);

      // Putting the dagger away costs the time of a punch: 15000 / (150 x 30) = 3.33 s from that moment.
      s.world.items.move(dagger, {
        kind: 'container',
        parent: s.packOf(fighter).serial,
        x: 1,
        y: 1,
      });
      s.clock.advance(3300);
      assert.equal(swings(), 2);
      s.clock.advance(100);
      assert.equal(swings(), 3);
    });
  });

  test('a wound tires, a scratch does not', () => {
    const s = scene();
    const victim = s.person(1, 30, 30);
    assert.deepEqual([victim.hits, victim.stam], [75, 50]);
    s.combat.damage(victim, 5);
    assert.equal(victim.stam, 50);
    // 20 x (75 / 70, whole) x full stamina, less 5.
    s.combat.damage(victim, 20);
    assert.equal(victim.stam, 35);
    assert.ok(s.packets(victim, 0xa3).length > 0, 'they were not told');
  });

  test('a shield is worth what Parrying makes of it, turns blows by skill, and stops arrows best', () => {
    const s = scene();
    const knight = s.person(1, 30, 30, { [PARRYING]: 100 });
    const squire = s.person(2, 32, 30);
    s.hold(knight, HEATER, 2);
    s.hold(squire, HEATER, 2);
    // A heater is rated 23: 100 x 23 / 200 + 1 = 12.5 in a master's hands, and 1 in anybody's.
    assert.deepEqual([armourRating(s.world, knight), armourRating(s.world, squire)], [12, 1]);

    const bow = s.world.content.weapons.get(BOW);
    assert.ok(bow);
    // Parried (and struck on the neck, where 12.5 counts for nothing): half its worth off a sword, all of it off an arrow.
    assert.equal(
      withLuck(0, () => s.combat.absorbed(knight, 100)),
      94,
    );
    assert.equal(
      withLuck(0, () => s.combat.absorbed(knight, 100, bow)),
      88,
    );
    assert.ok(
      s.packets(knight, 0x70).some((p) => p.readUInt16BE(10) === 0x37b9),
      'no glint off the shield',
    );
    // Not parried, struck on the chest: the armour as a whole takes its 35% share, 4.
    assert.equal(
      withLuck(0.99, () => s.combat.absorbed(knight, 100)),
      96,
    );
    // The chance is 100 - 2 x 12.5 = 75 in a hundred.
    assert.equal(withLuck(0.74, () => s.combat.absorbed(knight, 100)) < 96, true);
    assert.equal(withLuck(0.76, () => s.combat.absorbed(knight, 100)) >= 96, true);
  });

  test('a weapon needs the strength for it, two hands if it is that kind, and leaves room only for a shield', () => {
    const s = scene();
    const says = (mobile: Mobile, run: () => void): number[] => {
      const before = s.clilocs(mobile).length;
      run();
      return s.clilocs(mobile).slice(before);
    };
    const take = (mobile: Mobile, item: ItemRecord, layer: number): number[] =>
      says(mobile, () => {
        assert.equal(lift(s.world, mobile, item.serial, 1), undefined);
        equip(s.world, mobile, item.serial, layer, mobile.serial);
      });

    const weakling = s.person(1, 30, 30, {}, { str: 10 });
    const bow = s.give(weakling, BOW);
    assert.deepEqual(take(weakling, bow, 2), [500213]);
    assert.equal(bow.place.kind, 'container');

    // Strong enough for the shield too, which asks strength of its own.
    const fighter = s.person(2, 32, 30, {}, { str: 100 });
    const dagger = s.hold(fighter, DAGGER, 1);
    const ownBow = s.give(fighter, BOW);
    const shield = s.give(fighter, HEATER);
    assert.deepEqual(take(fighter, ownBow, 2), [500215]);
    assert.deepEqual(take(fighter, shield, 2), []);
    assert.equal(shield.place.kind, 'equipped');

    const pack = { kind: 'container', parent: s.packOf(fighter).serial, x: 1, y: 1 } as const;
    s.world.items.move(shield, pack);
    s.world.items.move(dagger, pack);
    assert.deepEqual(take(fighter, ownBow, 2), []);
    assert.deepEqual(take(fighter, dagger, 1), [500214]);
    assert.equal(dagger.place.kind, 'container');
  });
});

describe('archery by the numbers', () => {
  const archerAnd = (targetSkills: Record<number, number> = {}, distance = 6, arrows = 3) => {
    const s = scene();
    const archer = s.person(1, 30, 30, { [ARCHERY]: 100 });
    s.hold(archer, BOW, 2);
    const quiver = arrows > 0 ? s.give(archer, ARROW, arrows) : undefined;
    const target = s.person(2, 30 + distance, 30, targetSkills);
    return { s, archer, quiver, target };
  };

  test('an arrow is spent, seen to fly and heard to strike, from as far as the bow reaches and no farther', () => {
    const { s, archer, quiver, target } = archerAnd();
    withLuck(0, () => {
      s.combat.attack(archer, target);
      s.clock.advance(50);
    });
    assert.equal(quiver?.amount, 2);
    // The bow's least, 9, less half for no Tactics, a tenth more for strength 50: 4.95, which is 4, and half of that on a player.
    assert.equal(target.hits, target.hitsMax - 2);
    const flight = s.packets(target, 0x70).find((p) => p.readUInt16BE(10) === 0x0f42);
    assert.ok(flight, 'nothing was seen to fly');
    assert.deepEqual(
      [flight[1], flight.readUInt32BE(2), flight.readUInt32BE(6)],
      [0, archer.serial, target.serial],
    );
    assert.ok(
      s.packets(target, 0x54).some((p) => p.readUInt16BE(2) === 0x234),
      'the hit was not heard',
    );
    assert.ok(
      s.packets(archer, 0x6e).some((p) => p.readUInt16BE(5) === 18),
      'the bow was not seen drawn',
    );

    // The next comes after 15000 / (150 x 20) = 5 s.
    withLuck(0, () => s.clock.advance(4900));
    assert.equal(quiver?.amount, 2);
    withLuck(0, () => s.clock.advance(150));
    assert.equal(quiver?.amount, 1);

    const far = archerAnd({}, 11);
    withLuck(0, () => {
      far.s.combat.attack(far.archer, far.target);
      far.s.clock.advance(2000);
    });
    assert.equal(far.quiver?.amount, 3);
  });

  test('an archer who has just moved must stand a second before loosing', () => {
    const { s, archer, quiver, target } = archerAnd();
    archer.movingUntil = s.loop.now() + 400;
    withLuck(0, () => {
      s.combat.attack(archer, target);
      s.clock.advance(1300);
      assert.equal(quiver?.amount, 3);
      s.clock.advance(400);
      assert.equal(quiver?.amount, 2);
    });
  });

  test('with nothing to shoot the time is spent all the same, and the archer is told once', () => {
    const { s, archer, target } = archerAnd({}, 6, 0);
    withLuck(0, () => {
      s.combat.attack(archer, target);
      s.clock.advance(6000);
    });
    assert.equal(target.hits, target.hitsMax);
    assert.equal(s.packets(archer, 0x2f).length, 2);
    assert.deepEqual(s.told(archer), ['You have no arrows to shoot.']);
  });

  test('an arrow that misses may be found near the target, and one that strikes a beast on its body', () => {
    const { s, archer, quiver, target } = archerAnd({ [WRESTLING]: 100 });
    // (100 + 50) / ((100 + 50) x 2) is an even chance; 0.6 misses, and is no luck for the arrow either.
    withLuck(0.6, () => {
      s.combat.attack(archer, target);
      s.clock.advance(50);
    });
    assert.equal(target.hits, target.hitsMax);
    assert.equal(quiver?.amount, 2);
    assert.ok(
      s.packets(target, 0x54).some((p) => p.readUInt16BE(2) === 0x238),
      'the miss was not heard',
    );
    assert.equal(
      [...s.world.items.all()].filter(
        (item) => item.itemId === ARROW && item.place.kind === 'world',
      ).length,
      0,
    );

    const again = archerAnd({ [WRESTLING]: 200 });
    // One chance in three of hitting; 0.35 misses, and is under the four in ten that leave the arrow lying.
    withLuck(0.35, () => {
      again.s.combat.attack(again.archer, again.target);
      again.s.clock.advance(50);
    });
    const lying = [...again.s.world.items.all()].find(
      (item) => item.itemId === ARROW && item.place.kind === 'world',
    );
    assert.ok(lying, 'the arrow was lost');
    assert.deepEqual(lying.place, { kind: 'world', map: 0, x: 36, y: 30, z: 0 });

    const hunt = archerAnd({}, 20);
    // The smallest of rabbits: four hit points, as its script has it (the pre-AOS five thirds aside).
    const rabbit = withLuck(0, () => hunt.s.npcs.spawn('rabbit', { map: 0, x: 33, y: 30, z: 0 }));
    assert.ok(rabbit);
    rabbit.hitsMax = rabbit.hits = 4;
    withLuck(0, () => {
      hunt.s.combat.attack(hunt.archer, rabbit);
      hunt.s.clock.advance(50);
    });
    assert.equal(rabbit.dead, true);
    const corpse = hunt.s.world.items.at(0, 33, 30).find((item) => item.itemId === CORPSE);
    assert.ok(corpse);
    assert.deepEqual(
      hunt.s.world.items.childrenOf(corpse.serial).map((item) => [item.itemId, item.amount]),
      [[ARROW, 1]],
    );
  });
});

describe('bandages in simulated time', () => {
  const HEALER = { [HEALING]: 100, [ANATOMY]: 100 };
  /** Double-clicks the bandages and picks the patient. */
  const bandage = (s: Scene, healer: Mobile, bandages: ItemRecord, patient: Mobile): void => {
    assert.equal(s.healing.use(healer, bandages), true);
    const request = healer.targetRequest;
    assert.ok(request, 'no cursor');
    answerTarget(healer, request.id, false, { serial: patient.serial, x: 0, y: 0, z: 0 });
  };

  test('a bandage on oneself takes its time, heals by skill, and is used up at the start', () => {
    const s = scene();
    const healer = s.person(1, 30, 30, HEALER);
    const bandages = s.give(healer, BANDAGE, 5);

    bandage(s, healer, bandages, healer);
    assert.deepEqual(s.clilocs(healer), [500948, 500955]);
    assert.equal(bandages.amount, 5);

    s.combat.setHits(healer, 10);
    withLuck(0, () => {
      bandage(s, healer, bandages, healer);
      assert.equal(bandages.amount, 4);
      assert.deepEqual(s.clilocs(healer).slice(2), [500948, 500956]);
      // Dexterity 50: 9.4 + 0.6 x 7 = 13.6 s.
      s.clock.advance(13_500);
      const before = healer.hits;
      assert.ok(before <= 12, 'healed early');
      s.clock.advance(150);
      // At the least: 100 / 5 + 100 / 5 + 3.
      assert.equal(healer.hits, before + 43);
    });
    assert.equal(s.clilocs(healer).at(-1), 500969);
    assert.deepEqual(
      s.world.events
        .since(0)
        .filter((event) => event.type === 'player.healed')
        .map((event) => event.data['amount']),
      [43],
    );
    assert.ok(s.packets(healer, 0x54).some((p) => p.readUInt16BE(2) === 0x57));
  });

  test('every hurt meanwhile is a slip, and each slip costs four points', () => {
    const s = scene();
    const healer = s.person(1, 30, 30, HEALER);
    const bandages = s.give(healer, BANDAGE, 5);
    s.combat.setHits(healer, 30);
    withLuck(0, () => {
      bandage(s, healer, bandages, healer);
      s.combat.damage(healer, 2);
      s.combat.damage(healer, 2);
      assert.equal(s.clilocs(healer).filter((c) => c === 500961).length, 2);
      s.clock.advance(13_500);
      const before = healer.hits;
      s.clock.advance(150);
      assert.equal(healer.hits, before + 43 - 8);
    });
  });

  test('another is healed in a few seconds, if the healer is still beside them and alive', () => {
    const s = scene();
    const healer = s.person(1, 30, 30, HEALER);
    const patient = s.person(2, 31, 30);
    const bandages = s.give(healer, BANDAGE, 5);
    s.combat.setHits(patient, 10);

    withLuck(0, () => {
      bandage(s, healer, bandages, patient);
      assert.deepEqual(s.told(patient), ['P1 : Attempting to heal you.']);
      s.clock.advance(3900);
      assert.equal(patient.hits, 10);
      s.clock.advance(150);
      assert.equal(patient.hits, 53);

      // The patient walks off: the bandage is wasted.
      s.combat.setHits(patient, 10);
      bandage(s, healer, bandages, patient);
      s.world.relocate(patient, { x: 35, y: 30, z: 0 });
      s.clock.advance(4100);
      assert.equal(s.clilocs(healer).at(-1), 500963);
      // A point may have come back by itself meanwhile.
      assert.ok(patient.hits <= 11);
      assert.equal(bandages.amount, 3);

      // Too far to begin with: nothing is used.
      s.healing.useOn(healer, bandages.serial, patient.serial);
      assert.equal(s.clilocs(healer).at(-1), 500295);
      assert.equal(bandages.amount, 3);

      // The healer dies with the work in hand (half a second on: a bandage waits on the action clock).
      s.world.relocate(patient, { x: 31, y: 30, z: 0 });
      s.clock.advance(500);
      s.healing.useOn(healer, bandages.serial, patient.serial);
      s.combat.kill(healer);
      s.clock.advance(4100);
      assert.equal(s.clilocs(healer).at(-1), 500962);
      assert.ok(patient.hits <= 12);
    });
  });

  test('the poisoned are cured and not healed, by those who know enough', () => {
    const s = scene();
    const novice = s.person(1, 30, 30, { [HEALING]: 50, [ANATOMY]: 50 });
    const healer = s.person(2, 31, 31, HEALER);
    const patient = s.person(3, 31, 30);
    s.combat.setHits(patient, 40);
    assert.equal(s.afflictions.poison(patient, 1, undefined), true);

    withLuck(0, () => {
      s.healing.useOn(novice, s.give(novice, BANDAGE, 2).serial, patient.serial);
      s.clock.advance(4100);
    });
    assert.deepEqual(s.clilocs(novice).slice(-2), [500969, 1010060]);
    assert.ok(patient.poison, 'cured by someone who cannot');
    assert.ok(patient.hits <= 40);

    const hurt = patient.hits;
    withLuck(0, () => {
      s.healing.useOn(healer, s.give(healer, BANDAGE, 2).serial, patient.serial);
      s.clock.advance(4100);
    });
    assert.deepEqual(s.clilocs(healer).slice(-2), [500969, 1010058]);
    assert.equal(s.clilocs(patient).at(-1), 1010059);
    assert.equal(patient.poison, undefined);
    assert.ok(patient.hits <= hurt, 'healed as well as cured');
  });

  test('a master may raise the dead, who are asked first', () => {
    const s = scene();
    const adept = s.person(1, 30, 30, { [HEALING]: 79, [ANATOMY]: 100 });
    const healer = s.person(2, 31, 31, HEALER);
    const patient = s.person(3, 31, 30);
    s.combat.kill(patient);
    assert.equal(patient.dead, true);
    // A ghost shows itself in war mode, or the living could not see it to bandage it.
    patient.warMode = true;

    withLuck(0, () => {
      s.healing.useOn(adept, s.give(adept, BANDAGE, 2).serial, patient.serial);
      // Five seconds more than for the living.
      s.clock.advance(9100);
    });
    assert.equal(s.clilocs(adept).at(-1), 500966);
    assert.equal(patient.gumps.size, 0);

    withLuck(0, () => {
      s.healing.useOn(healer, s.give(healer, BANDAGE, 2).serial, patient.serial);
      s.clock.advance(8900);
      assert.equal(patient.gumps.size, 0);
      s.clock.advance(200);
    });
    assert.equal(s.clilocs(healer).at(-1), 500965);
    assert.equal(patient.dead, true, 'raised without being asked');
    const [serial] = [...patient.gumps.keys()];
    assert.ok(serial !== undefined, 'the ghost was not asked');
    answerGump(patient, serial, 0x1003, { button: 1, switches: [], text: new Map() });
    assert.equal(patient.dead, false);
    assert.equal(patient.hits, 10);
  });

  test('beasts are a veterinarian’s patients, and a new patient puts the old one aside', () => {
    const s = scene();
    const healer = s.person(1, 30, 30, HEALER);
    const vet = s.person(2, 30, 32, { [VETERINARY]: 100, [LORE]: 100 });
    const cow = s.npcs.spawn('cow', { map: 0, x: 30, y: 31, z: 0 });
    assert.ok(cow?.npc);
    // It stands still for this.
    (s.world.services.get('creatures') as { forget(creature: unknown): void }).forget(
      s.world.handleOf?.(cow),
    );
    s.combat.setHits(cow, 5);

    // No Veterinary: one chance in ten, and this is not it.
    withLuck(0.5, () => {
      s.healing.useOn(healer, s.give(healer, BANDAGE, 2).serial, cow.serial);
      s.clock.advance(4100);
    });
    assert.equal(s.clilocs(healer).at(-1), 500968);
    assert.equal(cow.hits, 5);

    const bandages = s.give(vet, BANDAGE, 5);
    s.combat.setHits(vet, 20);
    withLuck(0, () => {
      // Begun on themselves, then on the cow instead: the first bandage is gone and does nothing.
      s.healing.useOn(vet, bandages.serial, vet.serial);
      // Half a second on, as the action clock allows.
      s.clock.advance(500);
      s.healing.useOn(vet, bandages.serial, cow.serial);
      assert.equal(bandages.amount, 3);
      s.clock.advance(4100);
      assert.equal(cow.hits, cow.hitsMax);
      s.clock.advance(12_000);
    });
    assert.ok(vet.hits < 30, 'the abandoned bandage still healed');
  });
});
