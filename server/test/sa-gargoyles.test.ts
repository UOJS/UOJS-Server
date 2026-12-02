import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { UoClient } from '@uojs/client';
import { defaultConfig } from '../src/config.ts';
import { UoServer } from '../src/server.ts';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { Mobile, MobileFlag, ghostBodyOf, raceOfBody } from '../src/world/mobile.ts';
import { canFit, checkMovement, overFlightPath, type Terrain } from '../src/world/movement.ts';
import { HORN_HUES, bodyOfRace, hairHueOfRace, skinOfRace } from '../src/world/race.ts';
import { TileFlag, type TileData } from '../src/world/tile-data.ts';
import { stepMs } from '../src/network/handlers/movement.ts';
import { gargoyleAction, newAnimation } from '../src/network/outgoing/combat.ts';
import { mobileStatus } from '../src/network/outgoing/world.ts';
import { berserkOf } from '../scripts/game/people/_gargoyles.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { TEST_CITIES, TEST_MAPS, writeClientData } from './support/terrain.ts';

/**
 * Stygian Abyss's gargoyles: the race (bodies, ghosts, horns and skins),
 * the packets they need (0xE2, their movements' numbers, the flying flag,
 * the flying toggle), flight, their gifts, and who may wear what.
 */

const FLY_ICON = 0x41e;
const BERSERK_ICON = 0x41c;

interface Flying {
  toggle(who: Being): void;
  land(who: Being, why?: string): boolean;
  ground(who: Being): boolean;
  status(): { flying: { serial: number; name: string; takingOff: boolean }[] };
}
interface Mounts {
  ride(rider: Being, creature: Creature): string | undefined;
  dismount(rider: Being, options?: { dazedSeconds?: number }): unknown;
  isMounted(who: Being): boolean;
  unseatable(who: Being): boolean;
}
interface Rules {
  hitChance(attacker: Being, target: Being, weapon: Being['weapon']): number;
  manaMs(who: Being): number;
}

/** A world in an era, its scripts read. */
async function world(era: EraKey = 'sa') {
  const s = scene();
  for (const kind of await bestiary()) if (kind.key === 'horse') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** A player of a race: a gargoyle unless said. */
  const player = (
    serial: number,
    x: number,
    race: 'human' | 'elf' | 'gargoyle' = 'gargoyle',
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, skills);
    m.record.race = m.race = race;
    m.record.body = m.body = bodyOfRace(race, false);
    return m;
  };
  const enter = (m: Mobile): void =>
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
  /** Whether a buff icon is shown to a player now. */
  const iconOn = (m: Mobile, icon: number): boolean => m.buffs.has(icon);
  return { s, being, service, player, enter, iconOn };
}

describe('the gargoyle race', () => {
  test("a gargoyle's ghost is 694 for a man and 695 for a woman, as the client's mobtypes.txt has them", () => {
    assert.equal(ghostBodyOf('gargoyle', false), 694);
    assert.equal(ghostBodyOf('gargoyle', true), 695);
    assert.equal(bodyOfRace('gargoyle', true, true), 695);
    assert.deepEqual([666, 667, 694, 695].map(raceOfBody), [
      'gargoyle',
      'gargoyle',
      'gargoyle',
      'gargoyle',
    ]);
    // Saved dead, each comes back as a ghost of their own people: before, every ghost was a human's.
    const record = {
      serial: 7,
      name: 'Dead',
      female: true,
      body: 667,
      race: 'gargoyle' as const,
      hue: 0,
      map: 0,
      x: 1,
      y: 1,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
      dead: true,
    };
    assert.equal(new Mobile(record).body, 695);
    assert.equal(new Mobile({ ...record, body: 606, race: 'elf' }).body, 608);
    assert.equal(new Mobile({ ...record, body: 401, race: 'human' }).body, 403);
  });

  test("horns are of the horns' colours; a gargoyle's skin one of the gargoyles'", () => {
    assert.equal(hairHueOfRace(0x70b, 'gargoyle'), 0x70b);
    assert.equal(hairHueOfRace(0x44e, 'gargoyle'), HORN_HUES[0]);
    assert.equal(hairHueOfRace(0x44e, 'human'), 0x44e, 'anyone else as asked');
    assert.equal(skinOfRace(0x6e0, 'gargoyle'), 0x6e0 | 0x8000);
    assert.equal(skinOfRace(0x3ea, 'gargoyle'), 0x6db | 0x8000);
  });

  test('the status bar says a gargoyle is one (3)', () => {
    const m = new Mobile({
      serial: 8,
      name: 'Garg',
      female: false,
      body: 666,
      race: 'gargoyle',
      hue: 0,
      map: 0,
      x: 1,
      y: 1,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    });
    const packet = mobileStatus(
      m,
      { gold: 0, armour: 0, weight: 0, maxWeight: 400 },
      undefined,
      true,
    );
    assert.equal(packet[68], 3);
  });

  test('a dying gargoyle becomes its own ghost', async () => {
    const { s, being, player } = await world();
    const garg = player(1, 30);
    being(garg).slay();
    assert.equal(garg.dead, true);
    assert.equal(garg.body, 694);
    void s;
  });

  test("a gargoyle has its people's skills at least: Mysticism and Imbuing 30, Throwing 20; and learns no Archery, nor anyone else Throwing", async () => {
    const { s, being, player } = await world();
    const garg = being(player(1, 30));
    const human = being(player(2, 32, 'human'));
    assert.deepEqual(
      ['Mysticism', 'Imbuing', 'Throwing', 'Archery'].map((name) => garg.skill(name)),
      [30, 30, 20, 0],
    );
    assert.equal(garg.baseSkill('Imbuing'), 0, 'not learnt, nor shown');
    assert.equal(human.skill('Throwing'), 20, "a human's twenty");
    const gain = (who: Mobile, name: string): number | undefined =>
      s.world.adjusted?.('skillGain', who, name, 0.5);
    assert.equal(gain(s.world.mobiles.get(1)!, 'Archery'), 0);
    assert.equal(gain(s.world.mobiles.get(1)!, 'Throwing'), 0.5);
    assert.equal(gain(s.world.mobiles.get(2)!, 'Throwing'), 0);
    assert.equal(gain(s.world.mobiles.get(2)!, 'Archery'), 0.5);
  });

  test("before Stygian Abyss none of the gargoyles' own is had", async () => {
    const { being, player } = await world('ml');
    const garg = being(player(1, 30));
    assert.equal(garg.skill('Imbuing'), 0);
    assert.equal(garg.skill('Throwing'), 0, "nor the humans' twenty");
  });
});

describe('the packets gargoyles need', () => {
  test("0xE2 carries a movement by its kind; a gargoyle's old movement numbers go to its own frames", () => {
    const packet = newAnimation(0x1234, 9, 0, 0);
    assert.deepEqual([...packet], [0xe2, 0, 0, 0x12, 0x34, 0, 9, 0, 0, 0]);
    // On the ground: a one-handed swing 9 to 13, a stab 10 to 14, two-handed swings to 12, a shot to 9.
    assert.deepEqual(
      [9, 10, 11, 12, 13, 14, 18, 19, 16, 34].map((a) => gargoyleAction(a, false)),
      [13, 14, 13, 12, 12, 12, 9, 9, 16, 34],
    );
    // In the air: its flying swings, shot and hit.
    assert.deepEqual(
      [9, 12, 18, 20, 31, 34, 5].map((a) => gargoyleAction(a, true)),
      [71, 72, 71, 77, 71, 78, 5],
    );
  });

  test("a gargoyle's movements are sent in its own numbers, ten frames; 0xE2 only to clients of 7.0.0.0 and later", async () => {
    const { s, being, player } = await world();
    const garg = player(1, 30);
    being(garg).animate(9);
    const sent = s.packets(garg, 0x6e).at(-1);
    assert.ok(sent);
    assert.equal(sent.readUInt16BE(5), 13);
    assert.equal(sent.readUInt16BE(7), 10);
    garg.flying = true;
    being(garg).animate(9);
    assert.equal(s.packets(garg, 0x6e).at(-1)?.readUInt16BE(5), 71);
    // A human's are as they are.
    const human = player(2, 31, 'human');
    being(human).animate(9);
    assert.equal(s.packets(human, 0x6e).at(-1)?.readUInt16BE(5), 9);
    being(garg).animateAs('land');
    assert.equal(s.packets(garg, 0xe2).length, 0, 'an older client is not sent it');
    const packets: Buffer[] = [];
    garg.client = {
      version: { major: 7, minor: 0, revision: 15, patch: 1 } as never,
      send: (p) => void packets.push(p),
    };
    being(garg).animateAs('land');
    assert.equal(packets.find((p) => p[0] === 0xe2)?.readUInt16BE(5), 10);
  });

  test('a mobile in the air carries the flying flag (0x04)', () => {
    const m = new Mobile({
      serial: 9,
      name: 'Garg',
      female: true,
      body: 667,
      race: 'gargoyle',
      hue: 0,
      map: 0,
      x: 1,
      y: 1,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    });
    assert.equal(m.packetFlags & MobileFlag.flying, 0);
    m.flying = true;
    assert.equal(m.packetFlags, MobileFlag.flying | MobileFlag.female);
  });
});

/** A strip of ground at height 0 (x 0 to 9), a chasm (x 3 to 5) with a flight path across at x 4 and 5, and a ledge. */
function chasm(): Terrain {
  const IMPASSABLE = 0x40;
  const GRASS = 3,
    VOID = 0x244,
    HOVER = 0x500,
    NAMED = 0x501;
  const land = new Map([[VOID, IMPASSABLE]]);
  const items = new Map<number, { flags: number; height: number; name: string }>([
    [HOVER, { flags: TileFlag.hoverOver, height: 0, name: '' }],
    [NAMED, { flags: 0, height: 0, name: 'hover over' }],
  ]);
  const data = {
    landFlag: (id: number) => land.get(id) ?? 0,
    itemFlag: (id: number) => items.get(id)?.flags ?? 0,
    itemHeight: (id: number) => items.get(id)?.height ?? 0,
    itemCalcHeight: (id: number) => items.get(id)?.height ?? 0,
    itemName: (id: number) => items.get(id)?.name ?? '',
  } as unknown as TileData;
  return {
    data,
    tiles: {
      contains: (x, y) => x >= 0 && x < 10 && y >= 0 && y < 10,
      landId: (x) => (x >= 3 && x <= 5 ? VOID : GRASS),
      landZ: () => 0,
      staticsAt: (x) => (x === 4 ? [{ id: HOVER, z: 0 }] : x === 5 ? [{ id: NAMED, z: 0 }] : []),
    },
  };
}

describe('flight over the tiles made to be flown over', () => {
  const EAST = 2;
  test('only one in the air crosses a flight path, at its height; nobody crosses the chasm elsewhere', () => {
    const terrain = chasm();
    assert.equal(checkMovement(terrain, { x: 3, y: 1, z: 0 }, EAST), undefined, 'on foot');
    assert.equal(checkMovement(terrain, { x: 3, y: 1, z: 0 }, EAST, true), 0, 'flying');
    assert.equal(checkMovement(terrain, { x: 4, y: 1, z: 0 }, EAST, true), 0, 'named "hover over"');
    assert.equal(
      checkMovement(terrain, { x: 2, y: 1, z: 0 }, EAST, true),
      undefined,
      'no path at x 3',
    );
    assert.equal(overFlightPath(terrain, 4, 1), true);
    assert.equal(overFlightPath(terrain, 2, 1), false);
  });

  test('one lands only where a person fits on something to stand on', () => {
    const terrain = chasm();
    assert.equal(canFit(terrain, 2, 1, 0), true);
    assert.equal(canFit(terrain, 4, 1, 0), false, 'over the flight path');
    assert.equal(canFit(terrain, 2, 1, 5), false, 'in the air over the ground');
  });

  test('in the air a gargoyle is paced as a rider', async () => {
    const { s, player } = await world();
    const garg = player(1, 30);
    const walk = stepMs(s.world, garg, false);
    garg.flying = true;
    assert.equal(stepMs(s.world, garg, false), walk / 2);
  });
});

describe('flying', () => {
  test('the toggle (0xBF 0x32) takes a gargoyle up at once, with its icon; two seconds unable to step; three before it may land', async () => {
    const { s, being, player, iconOn } = await world();
    const garg = player(1, 30);
    const toggle = Buffer.from([0xbf, 0, 5, 0, 0x32]);
    assert.equal(s.scripts.packet(garg, 0xbf, toggle), true);
    assert.equal(garg.flying, true);
    assert.ok(iconOn(garg, FLY_ICON));
    assert.ok(s.events.some((e) => e.type === 'flying.takeoff'));
    assert.equal(s.world.forbidden?.('step', garg, { x: 31, y: 30, z: 0 }), '#500111');
    assert.equal(
      s.world.forbidden?.('cast', garg, 'Magic Arrow'),
      'You are already casting a spell.',
    );
    s.clock.advance(2100);
    assert.equal(s.world.forbidden?.('step', garg, { x: 31, y: 30, z: 0 }), undefined);
    // Too soon to land.
    s.scripts.packet(garg, 0xbf, toggle);
    assert.equal(garg.flying, true);
    assert.ok(s.clilocs(garg).includes(1075124));
    s.clock.advance(1000);
    s.scripts.packet(garg, 0xbf, toggle);
    assert.equal(garg.flying, false);
    assert.ok(!iconOn(garg, FLY_ICON));
    const landed = s.events.find((e) => e.type === 'flying.landed');
    assert.equal(landed?.data['why'], 'landed');
    void being;
  });

  test('not taken off: by one not a gargoyle, the held, the dead, one in another body', async () => {
    const { s, being, service, player } = await world();
    const flying = service<Flying>('flying');
    const human = player(1, 30, 'human');
    flying.toggle(being(human));
    assert.equal(human.flying, false);
    const held = player(2, 32);
    held.paralyzed = true;
    flying.toggle(being(held));
    assert.equal(held.flying, false);
    assert.ok(s.clilocs(held).includes(1060170));
    const changed = player(3, 34);
    being(changed).setBody(0x33);
    flying.toggle(being(changed));
    assert.equal(changed.flying, false);
    assert.ok(s.clilocs(changed).includes(1112453));
    const dead = player(4, 36);
    being(dead).slay();
    flying.toggle(being(dead));
    assert.equal(dead.flying, false);
    assert.ok(s.clilocs(dead).includes(1113082));
  });

  test('harm while taking off brings a gargoyle down', async () => {
    const { s, being, service, player } = await world();
    const garg = player(1, 30);
    service<Flying>('flying').toggle(being(garg));
    assert.equal(garg.flying, true);
    being(garg).damage(3);
    assert.equal(garg.flying, false);
    assert.ok(s.clilocs(garg).includes(1113192));
    assert.equal(s.events.find((e) => e.type === 'flying.landed')?.data['why'], 'disrupted');
  });

  test('it may not land, nor be knocked down, over a flight path; elsewhere a Dismount brings it down, held a second', async () => {
    const { s, being, service, player } = await world();
    const garg = player(1, 30);
    const flying = service<Flying>('flying');
    const mounts = service<Mounts>('mounts');
    flying.toggle(being(garg));
    s.clock.advance(3100);
    assert.equal(mounts.isMounted(being(garg)), true, 'counts as mounted');
    assert.equal(mounts.unseatable(being(garg)), true);
    const world_ = s.world as unknown as {
      canFit: (...a: unknown[]) => boolean;
      overFlightPath: (...a: unknown[]) => boolean;
    };
    const [canFitWas, overWas] = [world_.canFit, world_.overFlightPath];
    world_.canFit = () => false;
    world_.overFlightPath = () => true;
    try {
      flying.toggle(being(garg));
      assert.equal(garg.flying, true);
      assert.ok(s.clilocs(garg).includes(1113081));
      mounts.dismount(being(garg), { dazedSeconds: 10 });
      assert.equal(garg.flying, true, 'not over a flight path');
    } finally {
      world_.canFit = canFitWas;
      world_.overFlightPath = overWas;
    }
    mounts.dismount(being(garg), { dazedSeconds: 10 });
    assert.equal(garg.flying, false);
    assert.equal(garg.paralyzed, true, 'held where it fell');
    assert.equal(
      s.events.filter((e) => e.type === 'flying.landed').at(-1)?.data['why'],
      'knocked down',
    );
    s.clock.advance(1100);
    assert.equal(garg.paralyzed, false);
    // Dazed as a rider would be: not back up for a while.
    s.clock.advance(3000);
    service<Flying>('flying').toggle(being(garg));
    assert.equal(garg.flying, false);
    assert.ok(s.clilocs(garg).includes(1112457));
  });

  test('in the air: no spell over a flight path, no Polymorph or form of the spells, no Stealth; dying brings it down', async () => {
    const { s, being, service, player } = await world();
    const garg = player(1, 30);
    service<Flying>('flying').toggle(being(garg));
    s.clock.advance(2100);
    assert.equal(s.world.forbidden?.('cast', garg, 'Magic Arrow'), undefined);
    assert.equal(
      s.world.forbidden?.('cast', garg, 'Polymorph'),
      'You cannot use this ability while flying.',
    );
    assert.equal(s.world.forbidden?.('cast', garg, 'Lich Form'), 'You are flying.');
    assert.equal(s.world.forbidden?.('cast', garg, 'Vampiric Embrace'), undefined);
    const world_ = s.world as unknown as { overFlightPath: (...a: unknown[]) => boolean };
    const was = world_.overFlightPath;
    world_.overFlightPath = () => true;
    try {
      assert.equal(
        s.world.forbidden?.('cast', garg, 'Magic Arrow'),
        'You may not cast spells while flying over such precarious terrain.',
      );
    } finally {
      world_.overFlightPath = was;
    }
    assert.equal(
      s.world.forbidden?.('skill', garg, 'Stealth'),
      'You cannot use this ability while flying.',
    );
    being(garg).slay();
    assert.equal(garg.flying, false);
    assert.equal(s.events.filter((e) => e.type === 'flying.landed').at(-1)?.data['why'], 'died');
  });

  test('a gargoyle player rides nothing', async () => {
    const { being, service, player } = await world();
    const garg = being(player(1, 30));
    const horse = garg.engine.spawnAt('horse', garg, 1);
    assert.ok(horse);
    assert.equal(service<Mounts>('mounts').ride(garg, horse), 'refused (1112281)');
  });

  test('not saved: one who comes back comes back on foot, unless where they are cannot be stood on', async () => {
    const { s, player, enter } = await world();
    const garg = player(1, 30);
    enter(garg);
    assert.equal(garg.flying, false);
    const world_ = s.world as unknown as {
      canFit: (...a: unknown[]) => boolean;
      overFlightPath: (...a: unknown[]) => boolean;
    };
    const [canFitWas, overWas] = [world_.canFit, world_.overFlightPath];
    world_.canFit = () => false;
    world_.overFlightPath = () => true;
    try {
      enter(garg);
      assert.equal(garg.flying, true);
    } finally {
      world_.canFit = canFitWas;
      world_.overFlightPath = overWas;
    }
  });
});

describe("the gargoyles' gifts", () => {
  test('Berserk: 15% weapon and 3% spell damage for each fifth of health lost, at most four fifths', () => {
    assert.deepEqual(berserkOf(100, 100), { damage: 0, spell: 0 });
    assert.deepEqual(berserkOf(81, 100), { damage: 0, spell: 0 });
    assert.deepEqual(berserkOf(80, 100), { damage: 15, spell: 3 });
    assert.deepEqual(berserkOf(50, 100), { damage: 30, spell: 6 });
    assert.deepEqual(berserkOf(40, 100), { damage: 45, spell: 9 });
    assert.deepEqual(berserkOf(1, 100), { damage: 60, spell: 12 });
  });

  test('Berserk is laid on a hurt gargoyle with its icon, and taken off as it mends', async () => {
    const { s, being, player, iconOn } = await world();
    const garg = player(1, 30);
    being(garg).damage(Math.ceil(garg.hitsMax / 2));
    assert.deepEqual(being(garg).data['laid berserk'], { damageIncrease: 30, spellDamage: 6 });
    assert.ok(iconOn(garg, BERSERK_ICON));
    assert.equal(garg.buffs.get(BERSERK_ICON)?.args, '30\t6');
    garg.hits = garg.hitsMax;
    s.clock.advance(1100);
    assert.equal(being(garg).data['laid berserk'], undefined);
    assert.ok(!iconOn(garg, BERSERK_ICON));
    // Not a human's.
    const human = player(2, 32, 'human');
    being(human).damage(Math.ceil(human.hitsMax / 2));
    assert.equal(being(human).data['laid berserk'], undefined);
  });

  test('Deadly Aim: five more Hit Chance Increase, and a cap of fifty; two more points of Mana Regeneration', async () => {
    const { s, being, service, player } = await world();
    const rules = service<Rules>('combat-rules');
    const garg = being(player(1, 30, 'gargoyle', { 43: 80 }));
    const human = being(player(2, 31, 'human', { 43: 80 }));
    const target = being(player(3, 32, 'human', { 43: 80 }));
    const chance = (who: Being): number => rules.hitChance(who, target, who.weapon);
    assert.ok(Math.abs(chance(garg) / chance(human) - 1.05) < 1e-9);
    for (const who of [garg, human]) who.data['laid test'] = { hitChance: 60 };
    assert.ok(Math.abs(chance(garg) / chance(human) - 150 / 145) < 1e-9);
    assert.ok(rules.manaMs(garg) < rules.manaMs(human));
    void s;
  });
});

describe('who may wear what', () => {
  test("a gargoyle wears its own and what is made for it; nobody else the gargoyles' own; the elves' own an elf only", async () => {
    const { s, player } = await world();
    const garg = player(1, 30);
    const human = player(2, 31, 'human');
    const elf = player(3, 32, 'elf');
    // Strong enough for any plate: it is who may wear what that is asked here, not the strength it asks.
    for (const one of [garg, human, elf]) one.str = 100;
    const make = (graphic: number) =>
      s.world.items.create(graphic, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    const plate = make(0x1415),
      gargishPlate = make(0x30a),
      robe = make(0x1f03),
      ring = make(0x108a),
      bow = make(0x13b2),
      leaf = make(0x2fc5);
    const may = (who: Mobile, item: ReturnType<typeof make>) =>
      s.world.forbidden?.('equip', who, item);
    assert.equal(may(garg, plate), "Gargoyles can't wear this.");
    assert.equal(may(garg, bow), "Gargoyles can't wear this.", 'no bow: Archery is not theirs');
    assert.equal(may(garg, gargishPlate), undefined);
    assert.equal(may(garg, robe), undefined, 'robes are for everyone');
    assert.equal(may(garg, ring), undefined, 'jewels are for everyone');
    assert.equal(may(human, gargishPlate), 'Only gargoyles can wear this.');
    assert.equal(may(human, plate), undefined);
    assert.equal(may(human, leaf), 'Only Elves may use this.');
    assert.equal(may(elf, leaf), undefined);
    const tooltips = s.world.services.get('tooltips') as unknown as {
      item(thing: unknown): { cliloc: number }[];
    };
    const lines = tooltips.item(s.scripts.thing(gargishPlate)).map((line) => line.cliloc);
    assert.ok(lines.includes(1111709), 'Gargoyles Only');
  });

  test('what a gargoyle may not wear goes to its pack as it comes in', async () => {
    const { s, player, enter } = await world();
    const garg = player(1, 30);
    const plate = s.world.items.create(0x1415, {
      kind: 'equipped',
      parent: garg.serial,
      layer: 13,
    });
    enter(garg);
    assert.equal(plate.place.kind, 'container');
  });

  test("before Stygian Abyss a gargoyle's rule is not asked; the elves' is from Mondain's Legacy", async () => {
    const { s, player } = await world('ml');
    const human = player(2, 31, 'human');
    const leaf = s.world.items.create(0x2fc5, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    assert.equal(s.world.forbidden?.('equip', human, leaf), 'Only Elves may use this.');
  });

  test('the heritage givers have nothing for a gargoyle', async () => {
    const { being, service, player } = await world();
    const heritage = service<{ check(who: Being): number | undefined }>('heritage');
    assert.equal(heritage.check(being(player(1, 30))), 1074017);
  });
});

describe('a gargoyle made and flown, end to end', () => {
  let uoDataDir: string;
  let dataDir: string;
  let server: UoServer;
  let base = '';
  let cookie = '';
  const clients: UoClient[] = [];
  const call = async (
    path: string,
    body?: unknown,
  ): Promise<{ status: number; data: Record<string, unknown> }> => {
    const response = await fetch(base + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Cookie: cookie,
        ...(body === undefined ? {} : { Origin: base, 'Content-Type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: response.status, data: (await response.json()) as Record<string, unknown> };
  };

  before(async () => {
    uoDataDir = await writeClientData();
    dataDir = await mkdtemp(join(tmpdir(), 'uojs-gargoyles-'));
    server = await UoServer.create({
      ...defaultConfig,
      port: 0,
      dataDir,
      logLevel: 'silent',
      uoDataDir,
      maps: TEST_MAPS,
      startCities: TEST_CITIES,
      adminPort: 0,
      staffAccounts: { boss: 'admin' },
    });
    await server.listen();
    await server.ctx.changeEra('sa', 'a test');
    base = `http://127.0.0.1:${server.admin?.port ?? 0}`;
  });
  after(async () => {
    for (const client of clients) client.disconnect();
    await server.stop();
    await rm(uoDataDir, { recursive: true, force: true });
    await rm(dataDir, { recursive: true, force: true });
  });

  test('made with horns of a colour not theirs, it gets the first of theirs; it flies, the panel says so, and staff bring it down', async () => {
    const client = new UoClient({ port: server.ctx.listenPort, timeoutMs: 20_000 });
    clients.push(client);
    await client.login('boss', 'secret');
    await client.createCharacter({
      name: 'Garg',
      race: 'gargoyle',
      skinHue: 0x83ea,
      hair: { graphic: 0x4258, hue: 0x44e },
      cityIndex: 0,
    });
    const serial = client.player?.serial ?? 0;
    const mobile = server.ctx.world.mobiles.get(serial);
    assert.ok(mobile);
    assert.deepEqual([mobile.body, mobile.race, mobile.hue], [666, 'gargoyle', 0x6db | 0x8000]);
    const horns = server.ctx.world.items
      .childrenOf(serial)
      .find((item) => item.place.kind === 'equipped' && item.place.layer === 11);
    assert.deepEqual([horns?.itemId, horns?.hue], [0x4258, HORN_HUES[0]]);

    const signedIn = await fetch(`${base}/api/login`, {
      method: 'POST',
      headers: { Origin: base, 'Content-Type': 'application/json' },
      body: JSON.stringify({ account: 'boss', password: 'secret' }),
    });
    cookie = (signedIn.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const state = async (): Promise<Record<string, unknown>> =>
      (await call(`/api/character?serial=${serial}`)).data['state'] as Record<string, unknown>;
    assert.equal((await call(`/api/character?serial=${serial}`)).data['race'], 'gargoyle');
    assert.equal((await state())['flying'], false);
    assert.equal((await call('/api/characters/land', { serial })).status, 400, 'not flying');

    client.send(Buffer.from([0xbf, 0, 5, 0, 0x32]));
    await client.until(() => mobile.flying, 'taking off');
    assert.equal((await state())['flying'], true);
    const landed = await call('/api/characters/land', { serial });
    assert.equal(landed.status, 200, JSON.stringify(landed.data));
    assert.equal(mobile.flying, false);
    assert.equal((await state())['flying'], false);
  });
});
