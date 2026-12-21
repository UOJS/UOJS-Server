import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { clientVersion } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import { addBuff, removeBuff } from '../src/network/outgoing/buffs.ts';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { moveMobile } from '../src/world/presence.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_NINJITSU } from '../src/world/spellbook.ts';
import { BUFF_ICONS } from '../scripts/game/combat/_buff-icons.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Mondain's Legacy's buff and debuff icons (0xDF): the packet byte for byte,
 * what shows each school's icons and takes them away, that time and death
 * take them (but what outlasts death), that coming back into the game sends
 * them again, and that nothing is sent before Mondain's Legacy or to a
 * client older than 5.0.2b.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const MAGERY = skill('Magery'),
  EVAL = skill('Evaluating Intelligence'),
  NECRO = skill('Necromancy'),
  SPIRIT = skill('Spirit Speak'),
  CHIVALRY = skill('Chivalry'),
  SW = skill('Spellweaving'),
  NINJITSU = skill('Ninjitsu'),
  SWORDS = skill('Swordsmanship'),
  TACTICS = skill('Tactics'),
  WRESTLING = skill('Wrestling'),
  MACE = skill('Mace Fighting'),
  HIDING = skill('Hiding'),
  STEALTH = skill('Stealth'),
  MEDITATION = skill('Meditation');
const BLESS = 17,
  CURSE = 27,
  REACTIVE_ARMOR = 7,
  DEATH_STRIKE = 502,
  ANIMAL_FORM = 503;
const KATANA = 0x13ff,
  WAR_MACE = 0x1407;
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

interface Services {
  necromancy: {
    evilOmen(c: Being, t: Being): boolean;
    bloodOath(c: Being, t: Being): string | undefined;
    corpseSkin(c: Being, t: Being): void;
    mindRot(c: Being, t: Being): string | undefined;
    painSpike(c: Being, t: Being): void;
    strangle(c: Being, t: Being): void;
    liftCurses(t: Being): void;
  };
  chivalry: {
    divineFury(c: Being): void;
    enemyOfOne(c: Being): void;
    blowBonus(a: Being, t: Being): number;
  };
  spellweaving: {
    giftOfRenewal(c: Being, t: Being, focus: number): void;
    attuneWeapon(c: Being, focus: number): void;
    etherealVoyage(c: Being, focus: number): void;
    giftOfLife(c: Being, t: Being, focus: number): void;
    arcaneEmpowerment(c: Being): void;
  };
  'weapon-abilities': { choose(who: Being, index: number): void };
  combat: { attack(a: Being, t: Being): boolean; stop(who: Being): void };
  honor: { targetHit(t: Being, a: Being): void };
  virtues: unknown;
}

async function world(era: EraKey = 'ml') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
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
      [
        WAR_MACE,
        {
          skill: MACE,
          damage: [8, 33],
          speed: 30,
          aos: { damage: [15, 17], speed: 33, abilities: ['CrushingBlow', 'MortalStrike'] },
        },
      ],
    ]),
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <K extends keyof Services>(name: K): Services[K] =>
    s.world.services.get(name) as unknown as Services[K];
  /** Someone in the game on a client that draws the icons, with plenty of mana. */
  const player = (serial: number, x: number, skills: Record<number, number> = {}): Mobile => {
    const m = s.person(serial, `P${serial}`, x, 30, skills);
    m.client = { version: NEW_CLIENT, send: m.client!.send };
    m.mana = m.manaMax = 200;
    m.dex = 100;
    m.hits = m.hitsMax = 500;
    return m;
  };
  /** Every 0xDF their client has been sent, as read. */
  const told = (m: Mobile): Told[] => s.packets(m, 0xdf).map(read);
  /** What their client was last told of an icon, if anything. */
  const last = (m: Mobile, icon: number): Told | undefined =>
    told(m)
      .filter((t) => t.icon === icon)
      .at(-1);
  /** The icons they are shown now, by number. */
  const shown = (m: Mobile): number[] =>
    being(m)
      .buffs.map((b) => b.icon)
      .sort((a, b) => a - b);
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      s.clock.advance(5000);
      service('combat').attack(being(a), being(b));
      s.clock.advance(60);
      service('combat').stop(being(a));
      service('combat').stop(being(b));
    });
  return { s, being, service, player, told, last, shown, swing };
}

const icon = (kind: keyof typeof BUFF_ICONS): number => BUFF_ICONS[kind].icon;

/** The icons of High Seas' Publishes 71 and 80, the city trade deal's, and Time of Legends' Eodonian potions and weapon properties. */
const LATER_ICONS = [
  0x427, 0x428, 0x42d, 0x431, 0x432, 0x436, 0x438, 0x43a, 0x43b, 0x43d, 0x43e, 0x43f, 0x440, 0x441,
  0x442, 0x443, 0x444, 0x445, 0x446, 0x447, 0x448, 0x449, 0x44c, 0x44d, 0x450, 0x451, 0x453, 0x454,
  0x455, 0x456, 0x457, 0x45a, 0x45b, 0x45c, 0x45f, 0x460, 0x464, 0x466, 0x492, 0x493, 0x494, 0x495,
  0x496, 0x497, 0x498, 0x499, 0x49a, 0x49d,
];

describe('buff icons: the packet', () => {
  test('an icon added, without and with what fills its blanks, and taken away, byte for byte', () => {
    assert.deepEqual(
      [...addBuff(0x01020304, 0x418, 1075847, 1075848, 121)],
      [
        0xdf, 0x00, 0x2e, 0x01, 0x02, 0x03, 0x04, 0x04, 0x18, 0x00, 0x01, 0, 0, 0, 0, 0x04, 0x18,
        0x00, 0x01, 0, 0, 0, 0, 0x00, 0x79, 0, 0, 0, 0x00, 0x10, 0x6a, 0x87, 0x00, 0x10, 0x6a, 0x88,
        0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
      ],
    );
    assert.deepEqual(
      [...addBuff(0x01020304, 0x40e, 1017383, 1075633, 33, '9\t3')],
      [
        0xdf, 0x00, 0x3a, 0x01, 0x02, 0x03, 0x04, 0x04, 0x0e, 0x00, 0x01, 0, 0, 0, 0, 0x04, 0x0e,
        0x00, 0x01, 0, 0, 0, 0, 0x00, 0x21, 0, 0, 0, 0x00, 0x0f, 0x86, 0x27, 0x00, 0x10, 0x69, 0xb1,
        0, 0, 0, 0, 0x00, 0x01, 0, 0,
        // "\t9\t3" and its end, little-endian.
        0x09, 0x00, 0x39, 0x00, 0x09, 0x00, 0x33, 0x00, 0x00, 0x00, 0x00, 0x01, 0, 0,
      ],
    );
    assert.deepEqual(
      [...removeBuff(0x01020304, 0x418)],
      [0xdf, 0x00, 0x0f, 0x01, 0x02, 0x03, 0x04, 0x04, 0x18, 0x00, 0x00, 0, 0, 0, 0],
    );
    // Time past what the packet holds is held at its most; none is none.
    assert.equal(addBuff(1, 0x3e9, 1, 2, 70_000).readUInt16BE(23), 0xffff);
    assert.equal(addBuff(1, 0x3e9, 1, 2, -5).readUInt16BE(23), 0);
  });

  test("Mondain's Legacy's icons are 0x3E9 to 0x418, Stygian Abyss's 0x419 to 0x41E and orange petals' 0x44A and its bard masteries' 0x41F to 0x424, High Seas' fish pie 0x426 and its weapon moves' six, and Time of Legends' Humility and Spirituality 0x467 to 0x469 and the Dragon Turtle's bubbles 0x48D, and its skill masteries' 0x46A to 0x491, and Endless Journey's Caddellite Infused 0x4A2, and High Seas' Publish 71 and 80 icons and the later ones after them", () => {
    const numbers: number[] = Object.values(BUFF_ICONS).map((b) => b.icon);
    assert.equal(numbers.length, 160);
    assert.equal(new Set(numbers).size, 160);
    assert.equal(numbers.filter((n) => n >= 0x3e9 && n <= 0x418).length, 46);
    assert.deepEqual(
      numbers.filter((n) => n > 0x418).sort((a, b) => a - b),
      [
        0x419,
        0x41a,
        0x41b,
        0x41c,
        0x41d,
        0x41e,
        0x41f,
        0x420,
        0x421,
        0x422,
        0x423,
        0x424,
        0x426,
        // Dual Wield, Block, Force Arrow, Feint, Psychic Attack and pierced armour.
        0x429,
        0x42a,
        // The bard's Despair and Tribulation (Publish 71).
        0x42c,
        0x433,
        0x434,
        0x437,
        0x439,
        // Stygian Abyss's orange petals.
        0x44a,
        0x461,
        // Frenzied Whirlwind's Slowed.
        0x462,
        0x467,
        0x468,
        0x469,
        // The masteries': all from 0x46A to 0x491 but Ethereal Burst's (0x478) and two not of masteries (0x48B, 0x48D the turtle's).
        ...Array.from({ length: 0x491 - 0x46a + 1 }, (_, i) => 0x46a + i).filter(
          (n) => n !== 0x478 && n !== 0x48b,
        ),
        0x4a2,
        // The Mystical Polymorph Totem's.
        0x4a4,
        // High Seas' Publish 71 and 80, and the trade deal's and Time of Legends' after them.
        ...LATER_ICONS,
      ].sort((a, b) => a - b),
    );
    assert.ok(!numbers.includes(0x3eb) && !numbers.includes(0x3ec));
  });
});

describe('buff icons: when they are sent', () => {
  test("nothing before Mondain's Legacy, even to a client that draws them", async () => {
    const { s, player, told, shown } = await world('se');
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    s.cast(m, BLESS, m);
    assert.ok(m.statMods.str.buff > 0, 'blessed');
    assert.deepEqual(told(m), []);
    assert.deepEqual(shown(m), []);
  });

  test('a client older than 5.0.2b is not sent them, but they are kept', async () => {
    const { s, player, told, shown } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    m.client = { version: clientVersion(5, 0, 2, 1), send: m.client!.send };
    s.cast(m, BLESS, m);
    assert.deepEqual(told(m), []);
    assert.deepEqual(shown(m), [icon('bless')]);
    // 5.0.2b itself draws them.
    const n = player(2, 32, { [MAGERY]: 100, [EVAL]: 100 });
    n.client = { version: clientVersion(5, 0, 2, 2), send: n.client!.send };
    s.cast(n, BLESS, n);
    assert.equal(told(n).at(-1)?.icon, icon('bless'));
  });

  test('an icon that counts down is taken away when its time is up', async () => {
    const { s, being, player, last, shown } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    s.cast(m, BLESS, m);
    // Six seconds for every ten points of Evaluating Intelligence, and one; 1 + 10 per cent of each stat.
    assert.deepEqual(last(m, icon('bless')), {
      icon: icon('bless'),
      added: true,
      seconds: 121,
      title: 1075847,
      secondary: 1075848,
      args: '11\t11\t11',
    });
    assert.equal(being(m).buffs[0]?.seconds, 121);
    s.clock.advance(60_000);
    assert.deepEqual(shown(m), [icon('bless')]);
    assert.equal(being(m).buffs[0]?.seconds, 61);
    s.clock.advance(61_500);
    assert.deepEqual(shown(m), []);
    assert.deepEqual(last(m, icon('bless')), { icon: icon('bless'), added: false });
  });

  test('death takes them away, but not what outlasts it', async () => {
    const { s, being, service, player, shown, last } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100, [SW]: 120 });
    s.cast(m, BLESS, m);
    s.clock.advance(3000);
    s.cast(m, REACTIVE_ARMOR);
    service('spellweaving').giftOfLife(being(m), being(m), 0);
    assert.deepEqual(shown(m), [icon('gift of life'), icon('reactive armor'), icon('bless')]);
    being(m).slay();
    assert.ok(m.dead);
    assert.deepEqual(last(m, icon('bless')), { icon: icon('bless'), added: false });
    assert.deepEqual(shown(m), [icon('gift of life'), icon('reactive armor')]);
  });

  test('coming back into the game sends them again, with the time left; not while still coming in', async () => {
    const { s, being, player, told, last } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    s.cast(m, BLESS, m);
    s.clock.advance(20_000);
    const before = told(m).length;
    // Shown the world: what is shown meanwhile waits for it.
    m.entering = true;
    s.world.events.emit('player.enter', { serial: m.serial, name: m.name });
    being(m).hideBuff(0x3e9);
    assert.equal(told(m).length, before);
    m.entering = false;
    s.clock.advance(100);
    const again = told(m).slice(before);
    assert.deepEqual(
      again.map((t) => [t.icon, t.added]),
      [[icon('bless'), true]],
    );
    assert.ok((last(m, icon('bless'))?.seconds ?? 0) <= 101);
    assert.ok((last(m, icon('bless'))?.seconds ?? 0) >= 100);
  });

  test('GET /api/character lists them, by name and with the seconds left', async () => {
    const { s, player } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    s.cast(m, BLESS, m);
    const api = buildApi({
      ctx: {
        world: s.world,
        scripts: s.scripts,
        npcs: s.npcs,
        combat: s.combat,
        loop: s.loop,
        accounts: { all: () => [], get: () => undefined },
        sessions: new Map(),
      } as never,
      store: undefined as never,
      settings: undefined as never,
      metrics: undefined as never,
      audit: undefined as never,
      access: undefined as never,
      webhooks: undefined as never,
      startedAt: Date.now(),
      endSessionsOf: () => undefined,
      shutdown: undefined,
    });
    const answer = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(m.serial) }),
    )) as { buffs: unknown[] };
    assert.deepEqual(answer.buffs, [
      {
        icon: icon('bless'),
        name: 'bless',
        title: 1075847,
        secondary: 1075848,
        args: ['11', '11', '11'],
        seconds: 121,
      },
    ]);
  });
});

describe('buff icons: each school', () => {
  test('magery: a curse on another, its share, and Remove Curse lifting it; the wards on until cast again', async () => {
    const { s, being, player, last, shown } = await world();
    const m = player(1, 30, { [MAGERY]: 100, [EVAL]: 100 });
    const t = player(2, 31);
    s.cast(m, CURSE, t);
    // 8 + 10 per cent of each stat, less a hundredth of Resisting Spells: what each stat lost, as a share.
    const cursed = last(t, icon('curse'));
    assert.deepEqual(
      [cursed?.added, cursed?.seconds, cursed?.title, cursed?.secondary],
      [true, 121, 1075835, 1075836],
    );
    const share = Number(cursed?.args?.split('\t')[0]);
    assert.ok(share > 0 && share <= 18, String(share));
    assert.equal(cursed?.args, `${share}\t${share}\t${share}`);
    assert.equal(being(t).statMod('str', 'curse'), -Math.ceil((60 * share) / 100));
    (
      s.world.services.get('afflictions') as unknown as { liftCurses(w: Being): boolean }
    ).liftCurses(being(t));
    assert.deepEqual(shown(t), []);
    // Reactive Armor: no count, what it does to each resistance (15 and a twentieth of Inscription physical), and gone when cast again.
    s.clock.advance(3000);
    s.cast(m, REACTIVE_ARMOR);
    const physical = 15 + Math.trunc(being(m).skill('Inscription') / 20);
    assert.deepEqual(last(m, icon('reactive armor')), {
      icon: icon('reactive armor'),
      added: true,
      seconds: 0,
      title: 1075812,
      secondary: 1075813,
      args: `${physical}\t5\t5\t5\t5`,
    });
    s.clock.advance(3000);
    s.cast(m, REACTIVE_ARMOR);
    assert.deepEqual(last(m, icon('reactive armor')), {
      icon: icon('reactive armor'),
      added: false,
    });
    // Paralysed, counting down to free.
    being(t).paralyze(4);
    assert.equal(last(t, icon('paralyze'))?.seconds, 4);
    s.clock.advance(4100);
    assert.deepEqual(last(t, icon('paralyze')), { icon: icon('paralyze'), added: false });
    // Poisoned: how hard it bites and how often; cured, it goes.
    being(t).poison(2);
    const poisoned = last(t, icon('poison'));
    assert.equal(poisoned?.title, 1017383);
    assert.equal(poisoned?.args, `${Math.min(20, Math.max(12, 1 + Math.floor(t.hits * 0.15)))}\t4`);
    assert.equal(poisoned?.seconds, 46);
    being(t).cure();
    assert.deepEqual(last(t, icon('poison')), { icon: icon('poison'), added: false });
  });

  test('necromancy: Evil Omen spent, Blood Oath on both, Corpse Skin, Mind Rot, Pain Spike and Strangle', async () => {
    const { being, service, player, last, shown } = await world();
    const necro = service('necromancy');
    const c = player(1, 30, { [NECRO]: 100, [SPIRIT]: 100 });
    const t = player(2, 31);
    assert.equal(necro.evilOmen(being(c), being(t)), true);
    assert.equal(last(t, icon('evil omen'))?.seconds, 10);
    being(t).poison(0);
    assert.deepEqual(
      last(t, icon('evil omen')),
      { icon: icon('evil omen'), added: false },
      'spent',
    );
    being(t).cure();

    assert.equal(necro.bloodOath(being(c), being(t)), undefined);
    assert.deepEqual(
      [last(c, icon('blood oath caster'))?.args, last(t, icon('blood oath curse'))?.args],
      ['P2', 'P1'],
    );
    // (100 Spirit Speak - 20 Resisting Spells) / 8 + 8.
    assert.equal(last(c, icon('blood oath caster'))?.seconds, 18);

    necro.corpseSkin(being(c), being(t));
    assert.equal(last(t, icon('corpse skin'))?.seconds, 72);
    necro.mindRot(being(c), being(t));
    assert.equal(last(t, icon('mind rot'))?.seconds, 36);
    withLuck(0, () => necro.painSpike(being(c), being(t)));
    assert.deepEqual(
      [last(t, icon('pain spike'))?.seconds, last(t, icon('pain spike'))?.args],
      [10, '26'],
    );
    necro.strangle(being(c), being(t));
    // Ten squeezes at 100 Spirit Speak, the last of them at 5 + 5 + 5 + 4 + 4 + 3 + 3 + 2 + 2 + 1 seconds, of 8 to 33.
    assert.deepEqual(
      [last(t, icon('strangle'))?.seconds, last(t, icon('strangle'))?.args],
      [34, '8\t33'],
    );
    necro.liftCurses(being(t));
    for (const kind of ['corpse skin', 'mind rot', 'strangle'] as const)
      assert.ok(!shown(t).includes(icon(kind)), kind);
  });

  test('chivalry: Divine Fury, and Enemy of One naming its enemy at the first blow', async () => {
    const { s, being, service, player, last } = await world();
    const chiv = service('chivalry');
    const c = player(1, 30, { [CHIVALRY]: 100 });
    chiv.divineFury(being(c));
    assert.deepEqual(
      [last(c, icon('divine fury'))?.title, last(c, icon('divine fury'))?.secondary],
      [1060589, 1075634],
    );
    chiv.enemyOfOne(being(c));
    const waiting = last(c, icon('enemy of one'));
    assert.deepEqual([waiting?.secondary, waiting?.args], [1075902, '50\t100']);
    const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(orc);
    chiv.blowBonus(being(c), s.scripts.being(orc));
    const named = last(c, icon('enemy of one'));
    assert.deepEqual([named?.secondary, named?.args], [1075654, '64\torc\t.\t100']);
  });

  test('spellweaving: Gift of Renewal, Attune Weapon, Ethereal Voyage, Gift of Life and Arcane Empowerment', async () => {
    const { s, being, service, player, last } = await world();
    const sw = service('spellweaving');
    const c = player(1, 30, { [SW]: 120 });
    being(c).save('spellweaving', true);
    sw.giftOfRenewal(being(c), being(c), 0);
    assert.deepEqual(
      [last(c, icon('gift of renewal'))?.seconds, last(c, icon('gift of renewal'))?.args],
      [30, '10'],
    );
    sw.attuneWeapon(being(c), 0);
    assert.deepEqual(
      [last(c, icon('attune weapon'))?.seconds, last(c, icon('attune weapon'))?.args],
      [60, '51'],
    );
    sw.etherealVoyage(being(c), 0);
    assert.equal(last(c, icon('ethereal voyage'))?.seconds, 17);
    s.clock.advance(17_100);
    assert.deepEqual(last(c, icon('ethereal voyage')), {
      icon: icon('ethereal voyage'),
      added: false,
    });
    sw.giftOfLife(being(c), being(c), 0);
    assert.equal(last(c, icon('gift of life'))?.seconds, 600);
    sw.arcaneEmpowerment(being(c));
    assert.deepEqual(
      [last(c, icon('arcane empowerment'))?.seconds, last(c, icon('arcane empowerment'))?.args],
      [20, '10\t10'],
    );
  });

  test('ninjitsu: Death Strike on the one struck, and Animal Form saying what they are', async () => {
    const { s, player, last, swing } = await world();
    const a = player(1, 30, { [NINJITSU]: 100, [SWORDS]: 100, [TACTICS]: 100 });
    s.give(a, BOOK_OF_NINJITSU);
    s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    const b = player(2, 31);
    s.cast(a, DEATH_STRIKE);
    swing(a, b);
    assert.deepEqual(
      [last(b, icon('death strike'))?.seconds, last(b, icon('death strike'))?.args],
      [5, '0'],
    );
    for (let step = 1; step <= 5; step++) moveMobile(s.world, b, { x: 31, y: 30 + step, z: 0 }, 4);
    assert.deepEqual(last(b, icon('death strike')), { icon: icon('death strike'), added: false });

    const n = player(3, 40, { [NINJITSU]: 100 });
    s.give(n, BOOK_OF_NINJITSU);
    withLuck(0, () => {
      s.clock.advance(3000);
      s.magic.cast(n, ANIMAL_FORM);
      s.clock.advance(1000);
    });
    const [serial, open] = [...n.gumps.entries()].at(-1)!;
    withLuck(0, () => s.answer(n, serial, open.typeId, 2)); // the kirin
    assert.deepEqual(
      [last(n, icon('animal form'))?.title, last(n, icon('animal form'))?.args],
      [1060612, 'a\tkirin'],
    );
  });

  test('skills: hiding, Stealth titled so, and Meditation, each gone when it ends', async () => {
    const { s, being, player, last } = await world();
    const m = player(1, 30, { [HIDING]: 100, [STEALTH]: 100, [MEDITATION]: 100 });
    s.clock.advance(11_000);
    withLuck(0, () => s.skills.use(m, HIDING));
    assert.ok(m.hidden);
    assert.deepEqual(last(m, icon('hiding')), {
      icon: icon('hiding'),
      added: true,
      seconds: 0,
      title: 1075655,
      secondary: 1075656,
    });
    s.clock.advance(11_000);
    withLuck(0, () => s.skills.use(m, STEALTH));
    assert.deepEqual(
      [last(m, icon('hiding'))?.title, last(m, icon('hiding'))?.secondary],
      [1044107, 1075655],
    );
    being(m).reveal();
    assert.deepEqual(last(m, icon('hiding')), { icon: icon('hiding'), added: false });

    m.mana = 190;
    s.clock.advance(11_000);
    withLuck(0, () => s.skills.use(m, MEDITATION));
    assert.ok(m.meditating);
    assert.equal(last(m, icon('active meditation'))?.added, true);
    being(m).disrupt();
    assert.deepEqual(last(m, icon('active meditation')), {
      icon: icon('active meditation'),
      added: false,
    });
  });

  test('weapon moves: Mortal Strike, Disarm and the dismount, and Paralyzing Blow', async () => {
    const { s, being, service, player, last, swing } = await world();
    const specials = service('weapon-abilities');
    const a = player(1, 30, { [MACE]: 100, [TACTICS]: 100 });
    s.world.items.create(WAR_MACE, { kind: 'equipped', parent: a.serial, layer: 2 });
    const b = player(2, 31);
    specials.choose(being(a), 9); // Mortal Strike
    swing(a, b);
    assert.equal(last(b, icon('mortal strike'))?.seconds, 6);
    s.clock.advance(6100);
    assert.deepEqual(last(b, icon('mortal strike')), { icon: icon('mortal strike'), added: false });

    const c = player(3, 32, { [WRESTLING]: 100, [TACTICS]: 100 });
    // A spellbook in hand, which Disarm takes from Mondain's Legacy on, and which parries nothing.
    s.world.items.create(0xefa, { kind: 'equipped', parent: b.serial, layer: 1 });
    specials.choose(being(c), 5); // Disarm
    swing(c, b);
    assert.equal(last(b, icon('no rearm'))?.seconds, 5);
    specials.choose(being(c), 11); // Paralyzing Blow
    swing(c, b);
    assert.equal(last(b, icon('paralyze'))?.seconds, 3);
    // Knocked off a mount, no riding for ten seconds; the one who did it neither.
    (
      s.world.services.get('mounts') as unknown as { recover(who: Being, seconds: number): void }
    ).recover(being(c), 10);
    assert.equal(last(c, icon('dismount prevention'))?.seconds, 10);
  });

  test('potions: agility and strength, by what they give, for two minutes', async () => {
    const { s, being, player, last } = await world();
    const m = player(1, 30);
    const potion = being(m).give('agility potion');
    assert.ok(potion);
    s.clock.advance(600);
    s.scripts.use(m, s.world.items.get(potion.serial)!);
    assert.deepEqual(
      [last(m, icon('agility'))?.seconds, last(m, icon('agility'))?.args],
      [120, '10'],
    );
    const strong = being(m).give('greater strength potion');
    assert.ok(strong);
    s.clock.advance(600);
    s.scripts.use(m, s.world.items.get(strong.serial)!);
    assert.deepEqual(
      [last(m, icon('strength'))?.seconds, last(m, icon('strength'))?.args],
      [120, '20'],
    );
  });

  test('Honor: Honored and Achieve Perfection go to the one honouring', async () => {
    const { s, being, service, player, last } = await world();
    const m = player(1, 30, { [skill('Bushido')]: 100 });
    const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(orc);
    // Honouring is chosen from the virtue window, with a cursor.
    const virtues = service('honor');
    s.world.virtueRequest?.(m, m.serial, 107, []);
    s.pick(m, orc);
    assert.equal(last(m, icon('honored'))?.title, 1075649);
    assert.equal(last(m, icon('honored'))?.args, orc.name);
    for (let i = 0; i < 10; i++) virtues.targetHit(s.scripts.being(orc), being(m));
    assert.deepEqual(
      [last(m, icon('achieve perfection'))?.seconds, last(m, icon('achieve perfection'))?.args],
      [5, `100\t${orc.name}`],
    );
    assert.equal(s.packets(orc, 0xdf).length, 0);
  });
});
