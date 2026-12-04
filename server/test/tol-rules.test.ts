import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, PacketWriter } from '@uojs/protocol';
import { creature, type Being } from '../src/scripting/index.ts';
import { eraChangeProblem, eraOf, type EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { moveMobile } from '../src/world/presence.ts';
import { buildHandlers } from '../src/network/handlers/index.ts';
import { pvpSpellDamageCap } from '../scripts/game/magic/_spell-focus.ts';
import { stallsFor } from '../scripts/game/creatures/stables.ts';
import hailStorm from '../scripts/game/spells/mysticism/hail-storm.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Time of Legends' rules (Publishes 90 to 98.2, 8 October 2015 to October
 * 2017), each against High Seas before it: the era in development and its
 * client; Publish 96's combat pass (the weapon moves' skill, Block, Disarm,
 * Double Shot, Moving Shot, Armor Ignore's cap, the spell damage caps and
 * Parry, Hail Storm, Splintering); Publish 94's Mortal Strike; Publish 90's
 * Frenzied Whirlwind, sextant, stables and Horrific Beast; the pets of
 * Publishes 97 and 98.1; and the view range of 24 (Publish 96).
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  FENCING = skill('Fencing'),
  MACING = skill('Mace Fighting'),
  ARCHERY = skill('Archery'),
  WRESTLING = skill('Wrestling'),
  TACTICS = skill('Tactics'),
  BUSHIDO = skill('Bushido'),
  MAGERY = skill('Magery'),
  PARRYING = skill('Parrying'),
  NECROMANCY = skill('Necromancy'),
  TAMING = skill('Animal Taming');
const NUNCHAKU = 0x27ae, // Block
  SCEPTER = 0x26bc, // Crushing Blow and Mortal Strike
  BOW = 0x13b2, // Paralyzing Blow and Mortal Strike
  COMPOSITE_BOW = 0x26c2, // Armor Ignore and Moving Shot
  KATANA = 0x13ff, // Double Strike and Armor Ignore
  ORNATE_AXE = 0x2d28, // Disarm
  SAI = 0x27af,
  TETSUBO = 0x27a6, // Frenzied Whirlwind
  YUMI = 0x27a5; // Armor Pierce and Double Shot
const MOVE = {
  ArmorIgnore: 1,
  CrushingBlow: 4,
  Disarm: 5,
  MortalStrike: 9,
  MovingShot: 10,
  FrenziedWhirlwind: 15,
  Block: 16,
  DoubleShot: 22,
} as const;

interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  accuracy(who: Being): number;
  allPhysical(who: Being): boolean;
  beforeSwing(attacker: Being, target: Being): void;
  forBlow(
    attacker: Being,
    target?: Being,
  ): { scalar: number; ignoreArmour: boolean; cap?: number } | undefined;
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): boolean;
  wounded(who: Being): boolean;
  bleeding(who: Being): boolean;
}

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(
    creature('test fiend', {
      name: 'a fiend',
      bodies: [9],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      fame: 12000,
      karma: -12000,
    }),
  );
  s.scripts.builtin(
    creature('test brawler', {
      name: 'a brawler',
      bodies: [9],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 100,
      skills: { Parrying: 80 },
    }),
  );
  s.scripts.builtin(
    creature('chaos daemon', {
      name: 'a chaos daemon',
      bodies: [9],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 100,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const specials = s.world.services.get('weapon-abilities') as unknown as Specials;
  const fighter = (
    serial: number,
    x: number,
    graphic: number,
    skills: Record<number, number> = {},
  ): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, {
      [TACTICS]: 100,
      [SWORDS]: 100,
      [FENCING]: 100,
      [MACING]: 100,
      [ARCHERY]: 100,
      [WRESTLING]: 100,
      ...skills,
    });
    m.mana = m.manaMax = 100;
    const held = being(m).give(graphic, 1)!;
    s.world.items.move(s.world.items.get(held.serial)!, {
      kind: 'equipped',
      parent: m.serial,
      layer: 2,
    });
    return m;
  };
  const land = (a: Mobile, b: Mobile, luck = 0.99): boolean =>
    withLuck(luck, () => {
      specials.beforeSwing(being(a), being(b));
      return specials.landed(being(a), being(b), being(a).weapon, 5);
    });
  const spawn = (kind: string, x: number): Mobile =>
    s.npcs.spawn(kind, { map: 0, x, y: 30, z: 0 }, 0)!;
  return { s, being, specials, fighter, land, spawn };
}

describe('Time of Legends: the era', () => {
  test('Time of Legends is built, as High Seas is; its content needs the 7.0.45.65 client', () => {
    const tol = eraOf('tol');
    assert.equal(tol.state, 'built');
    assert.match(tol.about, /^The Time of Legends rules/);
    assert.match(tol.about, /Humility/);
    assert.match(tol.about, /Shadowguard/);
    assert.equal(tol.client, '7.0.45.65');
    assert.equal(eraOf('hs').state, 'built');
    assert.equal(eraOf('hs').client, '7.0.9.0');
    assert.equal(eraChangeProblem('hs', 'tol', true), undefined);
    assert.equal(eraChangeProblem('tol', 'ej', true), undefined);
  });
});

describe("Time of Legends: Publish 96's weapon moves", () => {
  test('Tactics 30 for the primary and 60 for the secondary, the weapon skill still 70 and 90', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, fighter } = await world(era);
      const swordsman = fighter(1, 30, KATANA, { [TACTICS]: 40 });
      specials.choose(being(swordsman), 7); // Double Strike, the primary
      assert.equal(specials.chosen(being(swordsman)), era === 'tol' ? 'DoubleStrike' : undefined);
      specials.choose(being(swordsman), MOVE.ArmorIgnore); // the secondary
      assert.equal(specials.chosen(being(swordsman)), undefined, era);
      const said = s.clilocs(swordsman);
      // You need ~1_SKILL_REQUIREMENT~ tactics skill to perform that attack / weapon and tactics skill
      assert.equal(said.includes(1157351), era === 'tol', era);
      assert.equal(said.includes(1079308), era === 'hs', era);
    }
  });

  test('Block holds six seconds; Disarm spares fifteen seconds after a melee weapon; Double Shot costs five less; Moving Shot is likelier to miss and all physical', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const monk = fighter(1, 30, NUNCHAKU, { [BUSHIDO]: 120 });
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(monk), MOVE.Block);
      land(monk, foe);
      s.clock.advance(4000);
      assert.equal(being(monk).data['laid block'] !== undefined, era === 'tol', `${era}: at 4 s`);
      s.clock.advance(2500);
      assert.equal(being(monk).data['laid block'], undefined, `${era}: at 6.5 s`);

      const thief = fighter(5, 30, ORNATE_AXE);
      const armed = fighter(6, 31, SAI);
      thief.mana = 100;
      specials.choose(being(thief), MOVE.Disarm);
      land(thief, armed);
      assert.equal(being(armed).weapon.thing, undefined, `${era}: disarmed`);
      const sai = s.world.items
        .childrenOf(s.world.items.equippedOn(armed.serial, 21)!.serial)
        .find((one) => one.itemId === SAI) as ItemRecord;
      s.clock.advance(12_000);
      s.world.items.move(sai, { kind: 'equipped', parent: armed.serial, layer: 2 });
      thief.mana = 100;
      specials.choose(being(thief), MOVE.Disarm);
      land(thief, armed);
      assert.equal(
        being(armed).weapon.thing !== undefined,
        era === 'tol',
        `${era}: spared at 12 s`,
      );

      // Double Shot: 35 less ten for a fighter of 300 points in High Seas, 30 less ten in Time of Legends; it then asks to be mounted.
      // With the Bushido it asks as its second skill (sixty for a secondary from Time of Legends, fifty before).
      const archer = fighter(7, 30, YUMI, { [BUSHIDO]: 60 });
      archer.mana = 22;
      specials.choose(being(archer), MOVE.DoubleShot);
      assert.equal(s.clilocs(archer).includes(1070770), era === 'tol', `${era}: mana enough`);
      assert.equal(s.clilocs(archer).includes(1060181), era === 'hs', `${era}: too little mana`);

      const bowman = fighter(8, 30, COMPOSITE_BOW);
      specials.choose(being(bowman), MOVE.MovingShot);
      assert.equal(specials.accuracy(being(bowman)), era === 'tol' ? -35 : -25, era);
      assert.equal(specials.allPhysical(being(bowman)), era === 'tol', era);
    }
  });

  test('Armor Ignore between players is held to 35, and from a bow to 30', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, fighter, spawn } = await world(era);
      const foe = s.person(2, 'Foe', 31, 30);
      const archer = fighter(1, 30, COMPOSITE_BOW);
      specials.choose(being(archer), MOVE.ArmorIgnore);
      assert.equal(
        specials.forBlow(being(archer), being(foe))?.cap,
        era === 'tol' ? 30 : undefined,
      );
      const swordsman = fighter(3, 30, KATANA);
      specials.choose(being(swordsman), MOVE.ArmorIgnore);
      assert.equal(
        specials.forBlow(being(swordsman), being(foe))?.cap,
        era === 'tol' ? 35 : undefined,
      );
      // Not against a creature.
      const fiend = spawn('testfiend', 32);
      assert.equal(specials.forBlow(being(swordsman), being(fiend))?.cap, undefined);
    }
  });

  test("Publish 94's Mortal Strike: 70% on the unwounded, 130% on the wounded or immune; eight seconds on a player, half from a bow; eight seconds' immunity after", async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, fighter, land } = await world(era);
      const smasher = fighter(1, 30, SCEPTER);
      const foe = s.person(2, 'Foe', 31, 30);
      specials.choose(being(smasher), MOVE.MortalStrike);
      assert.equal(specials.forBlow(being(smasher), being(foe))?.scalar, era === 'tol' ? 0.7 : 1);
      land(smasher, foe);
      assert.equal(specials.wounded(being(foe)), true);
      s.clock.advance(7000);
      assert.equal(specials.wounded(being(foe)), era === 'tol', `${era}: at 7 s`);
      s.clock.advance(1500);
      assert.equal(specials.wounded(being(foe)), false, `${era}: at 8.5 s`);
      // Immune for eight seconds: the blow is harder, and wounds nobody.
      smasher.mana = 100;
      specials.choose(being(smasher), MOVE.MortalStrike);
      assert.equal(specials.forBlow(being(smasher), being(foe))?.scalar, era === 'tol' ? 1.3 : 1);
      land(smasher, foe);
      assert.equal(specials.wounded(being(foe)), era === 'hs', `${era}: wounded while immune`);
      s.clock.advance(9000);
      smasher.mana = 100;
      specials.choose(being(smasher), MOVE.MortalStrike);
      assert.equal(specials.forBlow(being(smasher), being(foe))?.scalar, era === 'tol' ? 0.7 : 1);

      // From a bow, half as long: four seconds on a player.
      const archer = fighter(3, 30, BOW);
      const other = s.person(4, 'Other', 31, 31);
      specials.choose(being(archer), MOVE.MortalStrike);
      land(archer, other);
      s.clock.advance(4500);
      assert.equal(specials.wounded(being(other)), era === 'hs', `${era}: a bow's at 4.5 s`);
    }
  });

  test('Splintering does not splinter on a Disarm (Publish 96); Frenzied Whirlwind slows a player a second and a half (Publish 90), four seconds before', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, fighter } = await world(era);
      const thief = fighter(1, 30, ORNATE_AXE);
      const foe = fighter(2, 31, SAI);
      const axe = being(thief).weapon.thing!;
      axe.set('properties', { splintering: 100 });
      specials.choose(being(thief), MOVE.Disarm);
      const sa = s.world.services.get('sa-properties') as unknown as {
        landed(a: Being, t: Being, w: Being['weapon'], dealt: number, scale: number): void;
      };
      withLuck(0, () => sa.landed(being(thief), being(foe), being(thief).weapon, 10, 1));
      assert.equal(specials.bleeding(being(foe)), era === 'hs', `${era}: splintered`);

      const whirler = fighter(3, 30, TETSUBO, { [BUSHIDO]: 100 });
      const near = s.person(4, 'Near', 31, 31);
      // A criminal: the whirlwind spares the innocent.
      being(near).setCriminal(true);
      specials.choose(being(whirler), MOVE.FrenziedWhirlwind);
      withLuck(0.99, () => {
        specials.beforeSwing(being(whirler), being(near));
        specials.landed(being(whirler), being(near), being(whirler).weapon, 5);
      });
      assert.equal(being(near).speed, 'walk', era);
      s.clock.advance(2000);
      assert.equal(being(near).speed, era === 'tol' ? 'normal' : 'walk', `${era}: at 2 s`);
      s.clock.advance(2500);
      assert.equal(being(near).speed, 'normal', `${era}: at 4.5 s`);
    }
  });
});

describe("Time of Legends: Publish 96's spells, and Publish 90's others", () => {
  test('Spell Damage Increase between players: 20%, and 25% for one who keeps to a school, Parrying one of the others', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
      const engine = s.scripts.engine.era;
      assert.equal(pvpSpellDamageCap(engine, being(mage), 'Magery'), era === 'tol' ? 25 : 30);
      const parrier = s.person(2, 'Parrier', 31, 30, { [MAGERY]: 100, [PARRYING]: 100 });
      assert.equal(pvpSpellDamageCap(engine, being(parrier), 'Magery'), era === 'tol' ? 20 : 30);
      const both = s.person(3, 'Both', 32, 30, { [MAGERY]: 100, [NECROMANCY]: 100 });
      assert.equal(pvpSpellDamageCap(engine, being(both), 'Magery'), era === 'tol' ? 20 : 15);
    }
  });

  test("Hail Storm costs 50 mana from Time of Legends, its circle's 40 before", async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s } = await world(era);
      const mystic = s.person(1, 'Mystic', 30, 30);
      assert.equal(
        hailStorm.script.manaFor?.(s.scripts.being(mystic)),
        era === 'tol' ? 50 : undefined,
      );
    }
  });

  test('two more stalls for every tamer; a sextant tells X, Y and Z; a focused necromancer casts in Horrific Beast', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being } = await world(era);
      const tamer = s.person(1, 'Tamer', 30, 30, { [TAMING]: 100 });
      assert.equal(stallsFor(being(tamer)), era === 'tol' ? 7 : 5, era); // Stygian Abyss's two in both

      const fishing = s.world.services.get('fishing') as unknown as { sextant(by: Being): void };
      const navigator = s.person(2, 'Navigator', 1000, 1000);
      navigator.z = 5;
      fishing.sextant(being(navigator));
      assert.equal(s.told(navigator).includes('1000, 1000, 5'), era === 'tol', era);

      const necro = s.person(3, 'Necro', 31, 30, { [NECROMANCY]: 100 });
      const forms = s.world.services.get('transformations') as unknown as {
        take(who: Being, shape: { key: string; source: string; body: number }): void;
      };
      const necromancy = s.world.services.get('necromancy') as unknown as {
        castProblem(caster: Being, spell: string, school?: string): string | undefined;
      };
      forms.take(being(necro), { key: 'horrific beast', source: 'necromancer form', body: 746 });
      assert.equal(
        necromancy.castProblem(being(necro), 'Pain Spike', 'necromancy') === undefined,
        era === 'tol',
        era,
      );
      assert.ok(necromancy.castProblem(being(necro), 'Fireball', 'magery'), `${era}: Magery`);
    }
  });
});

describe('Time of Legends: pets (Publishes 97 and 98.1)', () => {
  test('a pet deals half damage to a player once, for both typed and direct damage', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const victim = s.person(2, 'Victim', 31, 30);
      const pet = spawn('testfiend', 32);
      s.pets().adopt(s.scripts.being(pet), being(master));
      const combat = s.world.services.get('combat') as unknown as {
        harm(target: Being, amount: number, kinds: { physical: number }, from: Being): void;
      };
      const afterPetPenalty = era === 'tol' ? 20 : 40;
      const before = victim.hits;
      s.combat.damage(victim, 40, pet);
      assert.equal(before - victim.hits, afterPetPenalty, `${era}: direct damage`);
      victim.hits = victim.hitsMax;
      being(victim).setResistMod('test armour', { physical: 20 });
      const beforeTyped = victim.hits;
      combat.harm(being(victim), 40, { physical: 100 }, being(pet));
      assert.equal(beforeTyped - victim.hits, (afterPetPenalty * 4) / 5, `${era}: typed damage`);
      const wild = spawn('testfiend', 33);
      victim.hits = victim.hitsMax;
      const beforeWild = victim.hits;
      combat.harm(being(victim), 40, { physical: 100 }, being(wild));
      assert.equal(beforeWild - victim.hits, 32, `${era}: wild creature`);
    }
  });

  test('any creature of Grandmaster Wrestling may parry from Time of Legends', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const brawler = spawn('testbrawler', 40);
      const rules = s.world.services.get('combat-rules') as unknown as {
        defend(target: Being, dealt: number, weapon: Being['weapon'], struck: object): number;
      };
      const struck: { parried?: boolean } = {};
      withLuck(0, () => rules.defend(being(brawler), 20, being(master).weapon, struck));
      assert.equal(struck.parried === true, era === 'tol', `${era}: parried`);
    }
  });

  test('a pet makes a move at a player no oftener than every thirty seconds; at a creature as often as it may', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, specials, spawn } = await world(era);
      const master = s.person(1, 'Master', 30, 30);
      const victim = s.person(2, 'Victim', 31, 30);
      const daemon = spawn('chaosdaemon', 32);
      daemon.mana = daemon.manaMax = 200;
      s.pets().adopt(s.scripts.being(daemon), being(master));
      const readies = (target: Mobile): string | undefined =>
        withLuck(0, () => {
          specials.beforeSwing(being(daemon), being(target));
          return specials.chosen(being(daemon));
        });
      assert.equal(readies(victim), 'CrushingBlow', era);
      s.clock.advance(10_000);
      assert.equal(readies(victim), era === 'tol' ? undefined : 'CrushingBlow', `${era}: at 10 s`);
      const fiend = spawn('testfiend', 33);
      assert.equal(readies(fiend), 'CrushingBlow', `${era}: at a creature`);
      s.clock.advance(21_000);
      assert.equal(readies(victim), 'CrushingBlow', `${era}: at 31 s`);
    }
  });
});

describe('Time of Legends: the view range (Publish 96)', () => {
  const handlers = buildHandlers();
  const asks = (s: ReturnType<typeof scene>, mobile: Mobile, range: number): void => {
    const entry = handlers.get(0xc8)!;
    void entry.handle(
      {
        mobile,
        ctx: { world: s.world, scripts: s.scripts },
        send: (packet: Buffer) => mobile.client?.send(packet),
      } as never,
      new PacketReader(new PacketWriter(0xc8, 2).u8(range).finish(), 1),
    );
  };
  const seen = (s: ReturnType<typeof scene>, viewer: Mobile, other: Mobile): boolean =>
    s.packets(viewer, 0x78).some((p) => p.readUInt32BE(3) === other.serial);

  test('a client asking for 24 tiles is granted them from Time of Legends, and shown what comes into them; 18 before', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s } = await world(era);
      const viewer = s.person(1, 'Viewer', 100, 100);
      const far = s.person(2, 'Far', 122, 100);
      asks(s, viewer, 24);
      const granted = s.packets(viewer, 0xc8).at(-1)!;
      assert.equal(granted[1], era === 'tol' ? 24 : 18, era);
      assert.equal(s.world.viewRangeOf(viewer), era === 'tol' ? 24 : 18);
      // What came into sight with the wider range is shown at once.
      assert.equal(seen(s, viewer, far), era === 'tol', `${era}: shown on asking`);
      // The other, at 18 tiles, does not see the viewer at 22.
      assert.equal(seen(s, far, viewer), false, `${era}: not both ways`);
      // One who comes from 25 tiles to 23 is shown to the viewer; one who goes from 23 to 25 is taken away.
      const walker = s.person(3, 'Walker', 125, 105);
      moveMobile(s.world, walker, { x: 123, y: 105, z: 0 }, 6);
      assert.equal(seen(s, viewer, walker), era === 'tol', `${era}: walked into sight`);
      const before = s.packets(viewer, 0x1d).length;
      moveMobile(s.world, walker, { x: 125, y: 105, z: 0 }, 2);
      assert.equal(
        s.packets(viewer, 0x1d).length - before,
        era === 'tol' ? 1 : 0,
        `${era}: walked out of sight`,
      );
      // Asking for less again takes away what is now out of sight.
      asks(s, viewer, 18);
      assert.equal(s.world.viewRangeOf(viewer), 18);
      assert.ok(
        s.packets(viewer, 0x1d).some((p) => p.readUInt32BE(1) === far.serial) === (era === 'tol'),
        `${era}: taken away again`,
      );
      // A client asks for no less than 18, and no more than 24.
      asks(s, viewer, 5);
      assert.equal(s.packets(viewer, 0xc8).at(-1)![1], 18);
      asks(s, viewer, 40);
      assert.equal(s.packets(viewer, 0xc8).at(-1)![1], era === 'tol' ? 24 : 18);
    }
  });
});
