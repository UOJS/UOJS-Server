import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clientVersion } from '@uojs/protocol';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_BUSHIDO } from '../src/world/spellbook.ts';
import { BUFF_ICONS } from '../scripts/game/combat/_buff-icons.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas' buff icons of fighting, healing and things worn (Publishes 71
 * and 80), and Time of Legends' Eodonian potions': the Bushido moves, Talon
 * Strike, the Hit Lower debuffs, Healing and Veterinary, the Publish 67
 * artifacts' and a potion's, each shown with its words and figures and taken
 * away when its effect ends; and none of High Seas' before it.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SWORDS = skill('Swordsmanship'),
  TACTICS = skill('Tactics'),
  PARRYING = skill('Parrying'),
  BUSHIDO = skill('Bushido'),
  RESIST = skill('Resisting Spells'),
  NINJITSU = skill('Ninjitsu'),
  FENCING = skill('Fencing'),
  HEALING = skill('Healing'),
  ANATOMY = skill('Anatomy'),
  VETERINARY = skill('Veterinary'),
  LORE = skill('Animal Lore');
const [
  HONORABLE_EXECUTION,
  CONFIDENCE,
  EVASION,
  COUNTER_ATTACK,
  LIGHTNING_STRIKE,
  MOMENTUM_STRIKE,
] = [401, 402, 403, 404, 405, 406];
const KATANA = 0x13ff,
  TEKAGI = 0x27ab,
  HEATER = 0x1b76,
  BANDAGE = 0x0e21,
  RING = 0x108a;
/** Talon Strike's place in the client's list of weapon moves, from one. */
const TALON_STRIKE = 19;
const NEW_CLIENT = clientVersion(7, 0, 50, 0);

/** One 0xDF as the client reads it. */
interface Told {
  icon: number;
  added: boolean;
  seconds?: number;
  title?: number;
  secondary?: number;
  args?: string;
}
const read = (p: Buffer): Told => {
  const icon = p.readUInt16BE(7);
  if (p.readUInt16BE(9) === 0) return { icon, added: false };
  return {
    icon,
    added: true,
    seconds: p.readUInt16BE(23),
    title: p.readUInt32BE(28),
    secondary: p.readUInt32BE(32),
    ...(p.length > 46 ? { args: p.subarray(46, p.length - 6).toString('utf16le') } : {}),
  };
};

interface Specials {
  choose(who: Being, index: number): void;
  beforeSwing(attacker: Being, target: Being): void;
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): boolean;
}
interface Rules {
  landed(attacker: Being, target: Being, weapon: Being['weapon'], dealt: number): void;
}
interface Bandaging {
  begin(healer: Being, bandage: Thing, patient: Being): boolean;
}
interface Artifacts {
  beginPhase(who: Being): boolean;
  spendPhase(who: Being): void;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}

async function world(era: EraKey = 'hs') {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [10, 28],
          speed: 56,
          aos: { damage: [10, 14], speed: 46, abilities: ['DoubleStrike', 'ArmorIgnore'] },
        },
      ],
    ]),
    armor: new Map([...s.world.content.armor, [HEATER, 23]]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** Someone in the game on a client that draws the icons, with plenty of mana and hit points. */
  const player = (serial: number, x: number, skills: Record<number, number> = {}): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, skills);
    m.client = { version: NEW_CLIENT, send: m.client!.send };
    m.mana = m.manaMax = 200;
    m.dex = 100;
    m.hits = m.hitsMax = 500;
    return m;
  };
  /** A samurai: a katana, the Book of Bushido and the skills said. */
  const samurai = (serial: number, x: number, skills: Record<number, number>): Mobile => {
    const m = player(serial, x, skills);
    s.give(m, BOOK_OF_BUSHIDO);
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    return m;
  };
  /** What their client was last told of an icon, if anything. */
  const last = (m: Mobile, kind: keyof typeof BUFF_ICONS): Told | undefined =>
    s
      .packets(m, 0xdf)
      .map(read)
      .filter((t) => t.icon === BUFF_ICONS[kind].icon)
      .at(-1);
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      s.clock.advance(5000);
      service<Combat>('combat').attack(being(a), being(b));
      s.clock.advance(60);
      service<Combat>('combat').stop(being(a));
      service<Combat>('combat').stop(being(b));
    });
  /** Casts something of the samurai's and lets its quarter second pass. */
  const take = (m: Mobile, id: number): void =>
    withLuck(0, () => {
      s.clock.advance(2000);
      s.magic.cast(m, id);
      s.clock.advance(200);
    });
  return { s, being, service, player, samurai, last, swing, take };
}

const gone = (kind: keyof typeof BUFF_ICONS): Told => ({
  icon: BUFF_ICONS[kind].icon,
  added: false,
});

describe("High Seas' Bushido icons (Publish 80)", () => {
  test('Honorable Execution: the swing speed for a kill, twenty seconds; the penalty for none, seven', async () => {
    const { s, samurai, player, last, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    s.cast(a, HONORABLE_EXECUTION);
    const weak = player(2, 31);
    weak.hits = 1;
    swing(a, weak);
    assert.ok(weak.dead);
    assert.deepEqual(last(a, 'honorable execution'), {
      icon: 0x444,
      added: true,
      seconds: 20,
      title: 1060595,
      secondary: 1153807,
      args: '13',
    });
    s.clock.advance(20_100);
    assert.deepEqual(last(a, 'honorable execution'), gone('honorable execution'));

    const b = player(3, 31);
    a.skills[RESIST] = 800;
    s.cast(a, HONORABLE_EXECUTION);
    swing(a, b);
    assert.deepEqual(last(a, 'honorable execution'), {
      icon: 0x444,
      added: true,
      seconds: 7,
      title: 1060595,
      secondary: 1153808,
      args: '80\t40\t40\t40\t40\t40',
    });
    s.clock.advance(7100);
    assert.deepEqual(last(a, 'honorable execution'), gone('honorable execution'));
  });

  test('Lightning Strike and Momentum Strike while readied: the hit chance and the chance through armour; gone with the swing or let go', async () => {
    const { s, samurai, player, last, swing } = await world();
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    const b = player(2, 31);
    s.cast(a, LIGHTNING_STRIKE);
    // 10000 / 720 = 13 per cent.
    assert.deepEqual(last(a, 'lightning strike'), {
      icon: 0x448,
      added: true,
      seconds: 0,
      title: 1060599,
      secondary: 1153811,
      args: '50\t13',
    });
    swing(a, b);
    assert.deepEqual(last(a, 'lightning strike'), gone('lightning strike'));

    s.cast(a, MOMENTUM_STRIKE);
    assert.deepEqual(last(a, 'momentum strike'), {
      icon: 0x449,
      added: true,
      seconds: 0,
      title: 1060600,
      secondary: 1063268,
    });
    // Readying Lightning Strike lets Momentum Strike go.
    s.cast(a, LIGHTNING_STRIKE);
    assert.deepEqual(last(a, 'momentum strike'), gone('momentum strike'));
    assert.equal(last(a, 'lightning strike')?.added, true);
    s.cast(a, LIGHTNING_STRIKE);
    assert.deepEqual(last(a, 'lightning strike'), gone('lightning strike'));
  });

  test("Confidence's four seconds, Evasion's while it lasts, Counter Attack's thirty; a stance taken ends another's icon", async () => {
    const { s, samurai, last, take } = await world();
    // Fifty points learnt in the weapon's skill for Evasion.
    const a = samurai(1, 30, { [BUSHIDO]: 100, [PARRYING]: 100, [SWORDS]: 100 });
    s.world.items.create(HEATER, { kind: 'equipped', parent: a.serial, layer: 2 });
    take(a, CONFIDENCE);
    // 100 / 12 = 8 hit points and 100 / 5 = 20 stamina at most from a parry, and the hundred of the first seconds.
    assert.deepEqual(last(a, 'confidence'), {
      icon: 0x445,
      added: true,
      seconds: 4,
      title: 1060596,
      secondary: 1153809,
      args: '8\t20\t100',
    });
    s.clock.advance(4000);
    assert.deepEqual(last(a, 'confidence'), gone('confidence'));

    take(a, EVASION);
    // Three seconds, and one for each twenty points of Bushido above sixty.
    assert.deepEqual(last(a, 'evasion'), {
      icon: 0x446,
      added: true,
      seconds: 5,
      title: 1060597,
      secondary: 1153810,
    });
    s.clock.advance(5100);
    assert.deepEqual(last(a, 'evasion'), gone('evasion'));

    take(a, COUNTER_ATTACK);
    assert.deepEqual(last(a, 'counter attack'), {
      icon: 0x447,
      added: true,
      seconds: 30,
      title: 1060598,
      secondary: 1063266,
    });
    take(a, CONFIDENCE);
    assert.deepEqual(last(a, 'counter attack'), gone('counter attack'));
    assert.equal(last(a, 'confidence')?.added, true);
  });
});

describe("High Seas' icons of the one struck (Publish 71)", () => {
  test("Talon Strike: the wound's three seconds, and the harm it does a second", async () => {
    const { s, being, service, player, last } = await world();
    const a = player(1, 30, { [NINJITSU]: 100, [FENCING]: 100, [TACTICS]: 100 });
    const held = being(a).give(TEKAGI, 1)!;
    s.world.items.move(s.world.items.get(held.serial)!, {
      kind: 'equipped',
      parent: a.serial,
      layer: 2,
    });
    const b = player(2, 31);
    const specials = service<Specials>('weapon-abilities');
    specials.choose(being(a), TALON_STRIKE);
    withLuck(0.99, () => {
      specials.beforeSwing(being(a), being(b));
      specials.landed(being(a), being(b), being(a).weapon, 5);
    });
    assert.deepEqual(last(b, 'talon strike'), {
      icon: 0x438,
      added: true,
      seconds: 3,
      title: 1028856,
      secondary: 1151309,
      args: '4',
    });
    s.clock.advance(3100);
    assert.deepEqual(last(b, 'talon strike'), gone('talon strike'));
  });

  test("Hit Lower Attack's twenty-five for ten seconds; Hit Lower Defense's share of a player's own for eight", async () => {
    const { s, being, service, player, last } = await world();
    const a = player(1, 30, { [SWORDS]: 100 });
    const b = player(2, 31);
    const sword = s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    s.world.items.setData(sword, {
      props: { properties: { hitLowerAttack: 100, hitLowerDefend: 100 } },
    });
    const ring = s.world.items.create(RING, { kind: 'equipped', parent: b.serial, layer: 8 });
    s.world.items.setData(ring, { props: { properties: { defendChance: 20 } } });
    withLuck(0, () =>
      service<Rules>('combat-rules').landed(being(a), being(b), being(a).weapon, 5),
    );
    assert.deepEqual(last(b, 'hit lower attack'), {
      icon: 0x427,
      added: true,
      seconds: 10,
      title: 1151315,
      secondary: 1151314,
      args: '25',
    });
    // 35 per cent of the twenty worn.
    assert.deepEqual(last(b, 'hit lower defense'), {
      icon: 0x428,
      added: true,
      seconds: 8,
      title: 1151313,
      secondary: 1151286,
      args: '7',
    });
    s.clock.advance(8100);
    assert.deepEqual(last(b, 'hit lower defense'), gone('hit lower defense'));
    assert.equal(last(b, 'hit lower attack')?.added, true);
    s.clock.advance(2000);
    assert.deepEqual(last(b, 'hit lower attack'), gone('hit lower attack'));
  });
});

describe('Healing and Veterinary on the healer (Publish 71)', () => {
  test("the patient's name, counting down to the bandage's end; another begun takes the first's away", async () => {
    const { s, being, service, player, last } = await world();
    const bandaging = service<Bandaging>('bandaging');
    const healer = player(1, 30, {
      [HEALING]: 100,
      [ANATOMY]: 100,
      [VETERINARY]: 100,
      [LORE]: 100,
    });
    const patient = player(2, 31);
    patient.hits = 100;
    const bandages = being(healer).give(BANDAGE, 5)!;
    assert.ok(withLuck(0, () => bandaging.begin(being(healer), bandages, being(patient))));
    const shown = last(healer, 'healing');
    assert.deepEqual(
      [shown?.added, shown?.title, shown?.secondary, shown?.args],
      [true, 1002082, 1151400, 'P2'],
    );
    assert.ok((shown?.seconds ?? 0) > 0);
    withLuck(0, () => s.clock.advance((shown!.seconds! + 1) * 1000));
    assert.deepEqual(last(healer, 'healing'), gone('healing'));

    // A beast is Veterinary's; begun over another's, the first is let go.
    patient.hits = 1;
    // (The last of the first bandages was spent: a fresh stack for each.)
    const more = (): Thing => being(healer).give(BANDAGE, 5)!;
    assert.ok(withLuck(0, () => bandaging.begin(being(healer), more(), being(patient))));
    assert.equal(last(healer, 'healing')?.added, true);
    const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 31, z: 0 }, 0)!;
    orc.hits = 1;
    assert.ok(withLuck(0, () => bandaging.begin(being(healer), more(), s.scripts.being(orc))));
    assert.deepEqual(last(healer, 'healing'), gone('healing'));
    const vet = last(healer, 'veterinary');
    assert.deepEqual(
      [vet?.added, vet?.title, vet?.secondary, vet?.args],
      [true, 1002167, 1151400, orc.name],
    );
    withLuck(0, () => s.clock.advance((vet!.seconds! + 1) * 1000));
    assert.deepEqual(last(healer, 'veterinary'), gone('veterinary'));
  });
});

describe('the Mana Phasing Orb, from High Seas (Publish 80)', () => {
  test('its phase has an icon until its two uses are spent', async () => {
    const { being, service, player, last } = await world();
    const m = player(1, 30);
    const orb = service<Artifacts>('treasure-artifacts');
    assert.ok(orb.beginPhase(being(m)));
    assert.deepEqual(last(m, 'mana phase'), {
      icon: 0x450,
      added: true,
      seconds: 0,
      title: 1116158,
      secondary: 1153816,
    });
    orb.spendPhase(being(m));
    assert.equal(last(m, 'mana phase')?.added, true);
    orb.spendPhase(being(m));
    assert.deepEqual(last(m, 'mana phase'), gone('mana phase'));
  });
});

describe("Time of Legends' Eodonian potions", () => {
  test("a Barrab concentrate's icon by its figures for its twenty minutes; death ends it", async () => {
    const { s, being, service, player, last } = await world('tol');
    const m = player(1, 30);
    const potion = being(m).give('barrab hemolymph concentrate', 1)!;
    service<{ drink(by: Being, thing: Thing): void }>('eodonian-potions').drink(being(m), potion);
    assert.deepEqual(last(m, 'barrab hemolymph concentrate'), {
      icon: 0x492,
      added: true,
      seconds: 1200,
      title: 1156724,
      secondary: 1156738,
      args: '100\t10\t10\t5',
    });
    being(m).slay();
    assert.ok(m.dead);
    assert.deepEqual(last(m, 'barrab hemolymph concentrate'), gone('barrab hemolymph concentrate'));
    void s;
  });
});

describe("none of High Seas' before it", () => {
  test("Mondain's Legacy: the Bushido moves, Talon Strike, Hit Lower and Healing show nothing", async () => {
    const { s, being, service, player, samurai, swing, take } = await world('ml');
    const a = samurai(1, 30, { [BUSHIDO]: 100, [SWORDS]: 100, [TACTICS]: 100, [PARRYING]: 100 });
    const b = player(2, 31);
    s.cast(a, LIGHTNING_STRIKE);
    swing(a, b);
    s.cast(a, HONORABLE_EXECUTION);
    swing(a, b);
    s.clock.advance(8000);
    s.cast(a, MOMENTUM_STRIKE);
    take(a, CONFIDENCE);
    take(a, COUNTER_ATTACK);

    const n = player(3, 32, { [NINJITSU]: 100, [FENCING]: 100, [TACTICS]: 100 });
    const held = being(n).give(TEKAGI, 1)!;
    s.world.items.move(s.world.items.get(held.serial)!, {
      kind: 'equipped',
      parent: n.serial,
      layer: 2,
    });
    const specials = service<Specials>('weapon-abilities');
    specials.choose(being(n), TALON_STRIKE);
    withLuck(0.99, () => {
      specials.beforeSwing(being(n), being(b));
      specials.landed(being(n), being(b), being(n).weapon, 5);
    });
    const sword = s.world.items.create(KATANA, { kind: 'equipped', parent: b.serial, layer: 1 });
    s.world.items.setData(sword, {
      props: { properties: { hitLowerAttack: 100, hitLowerDefend: 100 } },
    });
    withLuck(0, () =>
      service<Rules>('combat-rules').landed(being(b), being(a), being(b).weapon, 5),
    );

    const healer = player(4, 33, { [HEALING]: 100, [ANATOMY]: 100 });
    b.hits = 100;
    const bandages = being(healer).give(BANDAGE, 5)!;
    assert.ok(
      withLuck(0, () => service<Bandaging>('bandaging').begin(being(healer), bandages, being(b))),
    );

    const hs = new Set<number>(
      Object.values(BUFF_ICONS)
        .filter((info) => 'since' in info && info.since === 'hs')
        .map((info) => info.icon),
    );
    for (const m of [a, b, n, healer]) {
      const told = s.packets(m, 0xdf).map(read);
      assert.deepEqual(
        told.filter((t) => hs.has(t.icon)),
        [],
        `${m.name}: ${JSON.stringify(told)}`,
      );
    }
  });
});
