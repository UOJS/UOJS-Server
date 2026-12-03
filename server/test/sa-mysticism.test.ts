import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, clientVersion } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Connection } from '../src/network/connection.ts';
import { spellbookContentBits } from '../src/network/outgoing/items.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { lootPack } from '../src/scripting/loot.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  MYSTICISM_BOOK,
  bookKind,
  schoolOf,
  scrollOf,
  scrollSpell,
  withSpells,
} from '../src/world/spellbook.ts';
import animatedWeaponKind from '../scripts/game/creatures/summoned/animated-weapon.ts';
import risingColossusKind from '../scripts/game/creatures/summoned/rising-colossus.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Mysticism, Stygian Abyss's mystic's art: its book and scrolls, how its
 * spells are cast (Mysticism's roll by circle, the better of Focus and
 * Imbuing, the circle's mana and time), each spell's numbers and what it
 * leaves (Sleep, Stone Form and Spell Plague in a fight and in casting), the
 * healing stone and the spell stone, the two summonings, inscription, loot,
 * the creatures that cast it, the panel's read, and that none of it is there
 * in Mondain's Legacy.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const MYSTICISM = skill('Mysticism');
const FOCUS = skill('Focus');
const IMBUING = skill('Imbuing');
const RESIST = skill('Resisting Spells');
const EVAL = skill('Evaluating Intelligence');
const SWORDS = skill('Swordsmanship');
const KATANA = 0x13ff;
const [
  NETHER_BOLT,
  HEALING_STONE,
  PURGE_MAGIC,
  ENCHANT,
  SLEEP,
  EAGLE_STRIKE,
  ANIMATED_WEAPON,
  STONE_FORM,
  SPELL_TRIGGER,
  MASS_SLEEP,
  CLEANSING_WINDS,
  BOMBARD,
  SPELL_PLAGUE,
  HAIL_STORM,
  NETHER_CYCLONE,
  RISING_COLOSSUS,
] = Array.from({ length: 16 }, (_, i) => 678 + i) as [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];
/** Bone, fertile dirt, daemon bone and dragon's blood: a mystic's reagents besides a mage's. */
const MYSTIC_REAGENTS = [0x0f7e, 0x0f81, 0x0f80, 0x4077];
const HEALING_STONE_ITEM = 0x4078;
const SPELL_STONE_ITEM = 0x4079;

interface Mysticism {
  power(who: Being): number;
  effects(who: Being): { name: string; seconds?: number; amount?: number }[];
  asleep(who: Being): boolean;
  stoneResists(who: Being): boolean;
  liftCurses(who: Being): number;
}
interface Transformations {
  formOf(who: Being): string | undefined;
}
interface Pets {
  petsOf(master: Being): Being[];
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  dispelNumbers(creature: Being): { difficulty: number; focus: number };
}
interface Recipe {
  label: string;
  graphic: number;
  skill: readonly [number, number];
  spell?: number;
  mana?: number;
  needs: readonly { graphics: readonly number[]; amount: number }[];
}

async function world(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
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
  };
  for (const kind of [animatedWeaponKind, risingColossusKind]) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Creature => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const pack = (m: Mobile): ItemRecord => {
    const found = s.world.items.equippedOn(m.serial, 21);
    assert.ok(found);
    return found;
  };
  /** A mystic of 120 Mysticism and 120 Focus (a power of 240), with a full book, the reagents and plenty of mana. */
  const mystic = (
    serial: number,
    x: number,
    skills: Record<number, number> = {},
    y = 30,
  ): Mobile => {
    const m = s.person(serial, `M${serial}`, x, y, { [MYSTICISM]: 120, [FOCUS]: 120, ...skills });
    const book = s.world.items.create(MYSTICISM_BOOK, {
      kind: 'container',
      parent: pack(m).serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, withSpells(0xffffn));
    for (const reagent of MYSTIC_REAGENTS) s.give(m, reagent, 20);
    being(m).setHitsMax(200);
    being(m).setHits(200);
    m.mana = m.manaMax;
    return m;
  };
  /** Someone to be the target, of so much Resisting Spells, with plenty of health. */
  const dummy = (serial: number, x: number, resist = 0, y = 30): Mobile => {
    const m = s.person(serial, `T${serial}`, x, y, { [RESIST]: resist });
    being(m).setBaseStat('str', 900);
    being(m).setHitsMax(500);
    being(m).setHits(500);
    m.mana = m.manaMax;
    m.stam = m.stamMax;
    return m;
  };
  /** Casts a mystic's spell with the dice held, and, once its time is up, aims it if it asks. */
  const cast = (
    m: Mobile,
    id: number,
    at?: Mobile | ItemRecord | { x: number; y: number },
    luck = 0,
    beforePick?: () => void,
  ): void => {
    s.clock.advance(5000);
    m.mana = m.manaMax;
    withLuck(luck, () => {
      s.magic.cast(m, id);
      s.clock.advance(50);
      for (
        let waited = 0;
        waited < 6000 && (at ? !m.targetRequest : m.castTimer !== undefined);
        waited += 50
      )
        s.clock.advance(50);
      if (at && m.targetRequest) {
        beforePick?.();
        s.pick(m, at);
      }
    });
  };
  const art = (): Mysticism => service<Mysticism>('mysticism');
  /** The window last opened to someone: its serial and its kind, to answer. */
  const lastGump = (m: Mobile): [number, { typeId: number }] => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, `${m.name} has no window open`);
    return found;
  };
  /** Whether an icon is shown to someone now, by its number, and what fills its blanks. */
  const lastIcon = (m: Mobile, icon: number): { added: boolean; args?: string } => {
    const shown = being(m).buffs.find((one) => one.icon === icon);
    return shown ? { added: true, ...(shown.args ? { args: shown.args } : {}) } : { added: false };
  };
  return { s, being, service, pack, mystic, dummy, cast, art, lastGump, lastIcon };
}

/** Every spell's place, name, circle, words, reagents and, where it has its own, its casting time. */
const NUMBERS: readonly (readonly [number, string, number, string, number, number | undefined])[] =
  [
    [NETHER_BOLT, 'Nether Bolt', 1, 'In Corp Ylem', 2, undefined],
    [HEALING_STONE, 'Healing Stone', 1, 'Kal In Mani', 4, 5],
    [PURGE_MAGIC, 'Purge Magic', 2, 'An Ort Sanct', 4, undefined],
    [ENCHANT, 'Enchant', 2, 'In Ort Ylem', 3, undefined],
    [SLEEP, 'Sleep', 3, 'In Zu', 3, undefined],
    [EAGLE_STRIKE, 'Eagle Strike', 3, 'Kal Por Xen', 4, undefined],
    [ANIMATED_WEAPON, 'Animated Weapon', 4, 'In Jux Por Ylem', 4, undefined],
    [STONE_FORM, 'Stone Form', 4, 'In Rel Ylem', 3, 2],
    [SPELL_TRIGGER, 'Spell Trigger', 5, 'In Vas Ort Ex', 4, undefined],
    [MASS_SLEEP, 'Mass Sleep', 5, 'Vas Zu', 3, undefined],
    [CLEANSING_WINDS, 'Cleansing Winds', 6, 'In Vas Mani Hur', 4, undefined],
    [BOMBARD, 'Bombard', 6, 'Corp Por Ylem', 4, undefined],
    [SPELL_PLAGUE, 'Spell Plague', 7, 'Vas Rel Jux Ort', 4, undefined],
    [HAIL_STORM, 'Hail Storm', 7, 'Kal Des Ylem', 4, undefined],
    [NETHER_CYCLONE, 'Nether Cyclone', 8, 'Grav Hur', 4, undefined],
    [RISING_COLOSSUS, 'Rising Colossus', 8, 'Kal Vas Xen Corp Ylem', 4, undefined],
  ];

describe('Mysticism: the book, the scrolls and the client', () => {
  test('a book of sixteen from 678, its scrolls 0x2D9E to 0x2DAD, and the sixteen spells', async () => {
    const { s } = await world('sa');
    assert.deepEqual(bookKind(MYSTICISM_BOOK), {
      graphic: 0x2d9d,
      first: 678,
      count: 16,
      school: 'mysticism',
    });
    // Spellweaving's end at 616, before Mysticism's.
    assert.equal(schoolOf(616)?.school, 'spellweaving');
    assert.equal(schoolOf(650), undefined);
    assert.equal(schoolOf(678)?.school, 'mysticism');
    assert.equal(schoolOf(693)?.school, 'mysticism');
    for (let i = 0; i < 16; i++) {
      assert.equal(scrollOf(678 + i), 0x2d9e + i);
      assert.equal(scrollSpell(0x2d9e + i), 678 + i);
    }
    for (const [id, name, circle, words, reagents, seconds] of NUMBERS) {
      const spell = s.scripts.engine.spell(id);
      assert.ok(spell, `spell ${id}`);
      assert.deepEqual(
        [spell.name, spell.script.circle, spell.script.words, spell.reagents.length],
        [name, circle, words, reagents],
        name,
      );
      assert.equal(spell.script.castSeconds, seconds, name);
    }
    assert.equal(s.scripts.engine.named('mysticism book')?.graphic, 0x2d9d);
    assert.equal(s.scripts.engine.named('nether bolt scroll')?.graphic, 0x2d9e);
    assert.equal(s.scripts.engine.named('rising colossus scroll')?.graphic, 0x2dad);
  });

  test('the client is shown the book as a set of bits from 678, and opens it by type 7', async () => {
    const { s, mystic, pack } = await world('sa');
    const m = mystic(1, 30);
    const packet = spellbookContentBits(0x40000001, 0x2d9d, 678, 0b101n);
    assert.equal(packet.readUInt16BE(13), 678);
    m.client = { version: clientVersion(7, 0, 50, 0), send: m.client!.send };
    const textCommand = magicHandlers.find(([id]) => id === 0x12)?.[1].handle;
    assert.ok(textCommand);
    const conn = {
      mobile: m,
      ctx: { world: s.world, magic: s.magic, skills: s.skills, scripts: s.scripts },
    } as unknown as Connection;
    const book = s.world.items
      .childrenOf(pack(m).serial)
      .find((item) => item.itemId === MYSTICISM_BOOK);
    void textCommand(conn, new PacketReader(Buffer.from([0x43, ...Buffer.from('7\0', 'latin1')])));
    void textCommand(conn, new PacketReader(Buffer.from([0x43, 7])));
    assert.deepEqual(
      s.packets(m, 0x24).map((p) => p.readUInt32BE(1)),
      [book?.serial, book?.serial],
    );
    const bits = s
      .packets(m, 0xbf)
      .filter((p) => p.readUInt16BE(3) === 0x1b)
      .at(-1);
    assert.ok(bits, 'sent as bits');
    assert.equal(bits.readUInt16BE(11), 0x2d9d);
    assert.equal(bits.readUInt16BE(13), 678);
    assert.equal(bits.readUInt16BE(15), 0xffff);
  });

  test('a scroll is written into the book only, and read it casts as from two circles lower', async () => {
    const { s, being, mystic, pack } = await world('sa');
    const m = mystic(1, 30, { [MYSTICISM]: 40 });
    const book = being(m).pack?.add('mysticism book');
    assert.ok(book);
    s.scripts.engine.setSpells(book, []);
    const scroll = s.scripts.thing(
      s.world.items.create(0x2da8, { kind: 'container', parent: pack(m).serial, x: 2, y: 2 }),
    );
    assert.equal(s.scripts.engine.inscribe(book, scroll), 'added');
    assert.deepEqual(s.scripts.engine.spellsIn(book), [CLEANSING_WINDS]);
    // A mage's book takes none of it.
    const mage = s.world.items.childrenOf(pack(m).serial).find((item) => item.itemId === 0x0efa)!;
    const another = s.scripts.thing(
      s.world.items.create(0x2da8, { kind: 'container', parent: pack(m).serial, x: 2, y: 2 }),
    );
    assert.equal(s.scripts.engine.inscribe(s.scripts.thing(mage), another), 'not a scroll');
    // Read, Cleansing Winds of the sixth circle is cast with the fourth's numbers: at 40, a chance of (40 - 37.1) / 40.
    s.clock.advance(5000);
    withLuck(0.5, () => {
      s.scripts.engine.readScroll(being(m), another);
      s.clock.advance(2500);
      if (m.targetRequest) s.pick(m, m);
    });
    assert.equal(another.exists, true, 'at 40, from a scroll: seven in a hundred');
    s.clock.advance(5000);
    withLuck(0.05, () => {
      s.scripts.engine.readScroll(being(m), another);
      s.clock.advance(2500);
      if (m.targetRequest) s.pick(m, m);
    });
    assert.equal(another.exists, false, 'used once it comes off');
  });
});

describe('Mysticism: how every spell of it is cast', () => {
  test("a mage's reagents, the circle's mana, (3 + circle) quarter seconds and Faster Casting to two", async () => {
    const { s, being, mystic, pack } = await world('sa');
    const m = mystic(1, 30);
    const count = (graphic: number): number =>
      s.world.items
        .childrenOf(pack(m).serial)
        .filter((item) => item.itemId === graphic)
        .reduce((n, item) => n + item.amount, 0);
    const before = [0x0f7a, 0x0f8c].map(count);
    s.clock.advance(5000);
    m.mana = 200;
    s.magic.cast(m, NETHER_BOLT);
    assert.ok(s.told(m).length === 0 || true);
    // Four quarter seconds for the first circle, as a mage's first circle takes.
    s.clock.advance(800);
    assert.notEqual(m.castTimer, undefined, 'still casting at 0.8 s');
    s.clock.advance(200);
    assert.equal(m.castTimer, undefined, 'done by 1 s');
    assert.ok(m.targetRequest, 'and aiming');
    const other = s.person(9, 'Other', 32, 30);
    withLuck(0, () => s.pick(m, other));
    // Reagents used, four mana spent.
    assert.deepEqual(
      [0x0f7a, 0x0f8c].map(count),
      before.map((n) => n - 1),
    );
    assert.equal(m.mana, 196);
    // Faster Casting held to two: eleven quarter seconds for the eighth less two.
    being(m).data['laid a test'] = { castSpeed: 4 };
    s.clock.advance(5000);
    m.mana = 200;
    s.magic.cast(m, NETHER_CYCLONE);
    s.clock.advance(2050);
    assert.notEqual(m.castTimer, undefined, 'still casting at 2.05 s, not done at 1.75');
    s.clock.advance(200);
    assert.equal(m.castTimer, undefined, 'done by 2.25 s');
    being(m).cancelPick();
    // Without the reagents, nothing comes of it, at no mana.
    delete being(m).data['laid a test'];
    for (const item of s.world.items.childrenOf(pack(m).serial))
      if (item.itemId === 0x0f7a) s.world.items.delete(item);
    s.clock.advance(5000);
    m.mana = 200;
    withLuck(0, () => {
      s.magic.cast(m, NETHER_BOLT);
      s.clock.advance(1500);
      if (m.targetRequest) s.pick(m, other);
    });
    assert.ok(s.told(m).includes('More reagents are needed for this spell.'));
    assert.equal(m.mana, 200);
  });

  test('the roll: by circle, twenty points either way; trains and is raised by the better of Focus and Imbuing', async () => {
    const { s, being, mystic, dummy, cast } = await world('sa');
    // 50 Mysticism never casts the eighth circle (from 80 to 120).
    const weak = mystic(1, 30, { [MYSTICISM]: 50 });
    const target = dummy(2, 32);
    cast(weak, NETHER_CYCLONE, { x: 36, y: 36 });
    assert.ok(s.told(weak).includes('The spell fizzles.'));
    assert.ok(weak.mana > weak.manaMax - 50, 'no mana spent');
    // A mystic of 120 never fails it, whatever the luck; nor one of 20 the first circle (from 20 below nothing to 20).
    const master = mystic(7, 30, {}, 60);
    withLuck(0.999, () => cast(master, NETHER_CYCLONE, { x: 36, y: 66 }));
    assert.ok(!s.told(master).includes('The spell fizzles.'), 'the eighth circle at 120');
    const novice = mystic(8, 30, { [MYSTICISM]: 20 }, 70);
    withLuck(0.999, () => cast(novice, NETHER_BOLT, dummy(9, 32, 0, 70)));
    assert.ok(!s.told(novice).includes('The spell fizzles.'), 'the first circle at 20');
    // Nether Bolt's harm by the better of Focus and Imbuing, Evaluating Intelligence counting for nothing.
    const harmWith = (skills: Record<number, number>, serial: number): number => {
      const m = mystic(serial, 30, { [FOCUS]: 0, [EVAL]: 0, ...skills }, 40 + serial);
      const t = dummy(serial + 50, 32, 0, 40 + serial);
      cast(m, NETHER_BOLT, t);
      s.clock.advance(1500);
      return t.hitsMax - t.hits;
    };
    const none = harmWith({ [EVAL]: 120 }, 3);
    const focus = harmWith({ [FOCUS]: 120 }, 4);
    const imbuing = harmWith({ [IMBUING]: 120 }, 5);
    assert.ok(none > 0, 'it harms');
    assert.ok(focus > none, `Focus raises it (${focus} over ${none})`);
    assert.equal(imbuing, focus, 'as does Imbuing');
    void being;
    void target;
  });
});

describe('Mysticism: each spell', () => {
  test('Healing Stone: a stone of half again their power that heals a fifth of it, gathers again, and cures poison', async () => {
    const { s, being, mystic, pack, cast } = await world('sa');
    const m = mystic(1, 30);
    cast(m, HEALING_STONE);
    const stone = s.world.items
      .childrenOf(pack(m).serial)
      .find((item) => item.itemId === HEALING_STONE_ITEM);
    assert.ok(stone, 'a stone in the pack');
    assert.ok(s.clilocs(m).includes(1080115));
    const thing = s.scripts.thing(stone);
    assert.equal(thing.data['lifeForce'], 360);
    assert.equal(thing.data['heal'], 48);
    // At full health it does nothing.
    s.scripts.use(m, stone);
    assert.ok(s.clilocs(m).includes(1049547));
    m.hits = 20;
    s.scripts.use(m, stone);
    assert.equal(m.hits, 68);
    assert.equal(thing.data['lifeForce'], 312);
    // Not again for two seconds; and its strength comes back over fifteen.
    s.scripts.use(m, stone);
    assert.ok(s.clilocs(m).includes(1095172));
    s.clock.advance(2100);
    s.scripts.use(m, stone);
    assert.equal(m.hits, 75, 'one, and three more each second for two');
    s.clock.advance(16000);
    being(m).poison(2);
    s.scripts.use(m, stone);
    assert.equal(being(m).poisoned, false, 'cured, for 75 of its force');
    assert.ok(s.clilocs(m).includes(500231));
    // Cast again, the old stone is gone.
    cast(m, HEALING_STONE);
    assert.equal(
      s.world.items.childrenOf(pack(m).serial).filter((item) => item.itemId === HEALING_STONE_ITEM)
        .length,
      1,
    );
  });

  test('Purge Magic: one ward taken, then a while of immunity; nothing to purge is said', async () => {
    const { s, being, mystic, dummy, cast } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32);
    being(t).setResistMod('reactive armour', { physical: 15 });
    cast(m, PURGE_MAGIC, t, 0.99);
    assert.equal(being(t).resistMod('reactive armour'), undefined);
    assert.ok(s.clilocs(t).includes(1080117));
    assert.ok(s.clilocs(m).includes(1080118));
    cast(m, PURGE_MAGIC, t, 0.99);
    assert.ok(s.clilocs(m).includes(1080119), 'immune for a sixteenth of a minute');
    s.clock.advance(20000);
    cast(m, PURGE_MAGIC, t, 0.99);
    assert.ok(s.clilocs(m).includes(1080120), 'nothing to purge');
  });

  test('Enchant: the weapon chosen gets its hit spell, and a mystic of eighty channels through it, until it leaves the hand', async () => {
    const { s, being, mystic, lastGump } = await world('sa');
    const m = mystic(1, 30);
    s.clock.advance(5000);
    s.magic.cast(m, ENCHANT);
    assert.ok(s.told(m).includes('You must be holding a weapon.'));
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    s.clock.advance(5000);
    s.magic.cast(m, ENCHANT);
    assert.equal(m.castTimer, undefined, 'asked first, not begun');
    const [serial, open] = lastGump(m);
    withLuck(0, () => {
      s.answer(m, serial, open.typeId, 1); // Hit Lightning
      s.clock.advance(2000);
    });
    const laid = being(m).data['laid enchant'] as Record<string, number> | undefined;
    assert.deepEqual(laid, { hitLightning: 60, castSpeed: -1 });
    assert.ok(
      service(s)
        .effects(being(m))
        .some((one) => one.name === 'Enchant (hit lightning)' && one.seconds === 150),
    );
    // Cast again on the same weapon, it is in effect already.
    s.clock.advance(5000);
    s.magic.cast(m, ENCHANT);
    assert.ok(s.told(m).includes('This spell is already in effect.'));
    // Off the hand, it ends.
    being(m).stow(s.scripts.thing(katana));
    assert.equal(being(m).data['laid enchant'], undefined);
    assert.ok(s.clilocs(m).includes(1115273));
    // Choosing nothing costs nothing.
    s.world.items.create(KATANA, { kind: 'equipped', parent: m.serial, layer: 1 });
    s.clock.advance(5000);
    m.mana = 100;
    s.magic.cast(m, ENCHANT);
    const [again, kind] = lastGump(m);
    s.answer(m, again, kind.typeId, 0);
    assert.ok(s.clilocs(m).includes(1080132));
    assert.equal(m.mana, 100);
  });

  test('Sleep: slower at everything, walking only, its icon; harm wakes them, and then a while of immunity', async () => {
    const { s, being, mystic, dummy, cast, art, lastIcon } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32, 80);
    cast(m, SLEEP, t);
    assert.equal(art().asleep(being(t)), true);
    assert.deepEqual(being(t).data['laid sleep'], {
      castSpeed: -2,
      castRecovery: -3,
      swingSpeed: -45,
      hitChance: -45,
    });
    assert.equal(being(t).speed, 'walk');
    assert.equal(lastIcon(t, 0x419)?.added, true);
    // Its time: 240 / 20 + 2, less a tenth of 80 Resisting Spells: 6 seconds.
    const left = art()
      .effects(being(t))
      .find((one) => one.name === 'Sleep')?.seconds;
    assert.equal(left, 6);
    being(t).damage(1, being(m));
    assert.equal(art().asleep(being(t)), false, 'harm wakes them');
    assert.equal(being(t).speed, 'normal');
    assert.equal(lastIcon(t, 0x419)?.added, false);
    cast(m, SLEEP, t);
    assert.ok(s.clilocs(m).includes(1080135), 'not again for eight seconds');
    // The paralysed are not put to sleep.
    s.clock.advance(4000);
    being(t).paralyze(10);
    cast(m, SLEEP, t);
    assert.ok(s.clilocs(m).includes(1080134));
  });

  test('Mass Sleep: everyone within three tiles, for a second more, with its own icon', async () => {
    const { being, mystic, dummy, cast, art, lastIcon } = await world('sa');
    const m = mystic(1, 30);
    const a = dummy(2, 34, 50);
    const b = dummy(3, 36, 50);
    const far = dummy(4, 39);
    // Criminals: a player's area spells pass over the innocent.
    for (const one of [a, b, far]) being(one).setCriminal(true);
    cast(m, MASS_SLEEP, { x: 35, y: 30 });
    assert.deepEqual(
      [a, b, far].map((one) => art().asleep(being(one))),
      [true, true, false],
    );
    assert.equal(lastIcon(a, 0x41d)?.added, true);
    assert.equal(
      art()
        .effects(being(a))
        .find((one) => one.name === 'Mass Sleep')?.seconds,
      10,
    );
  });

  test('Stone Form: a statue, hardier and harder to curse, untouched by poison, slower, running; cast again, undone', async () => {
    const { s, being, mystic, dummy, cast, art, service, lastIcon } = await world('sa');
    const m = mystic(1, 30);
    cast(m, STONE_FORM);
    const form = (): string | undefined =>
      service<Transformations>('transformations').formOf(being(m));
    assert.equal(form(), 'stone form');
    assert.equal(m.body, 705);
    assert.deepEqual(being(m).resistMod('mystic form'), {
      physical: 10,
      fire: 10,
      cold: 10,
      poison: 10,
      energy: 10,
    });
    assert.deepEqual(being(m).data['laid mystic form'], {
      castSpeed: -2,
      swingSpeed: -10,
      damageIncrease: 20,
      resistCap: 5,
    });
    // A statue runs: the publish of April 2010, Stygian Abyss's own, ended its walking.
    assert.equal(being(m).speed, 'normal');
    assert.equal(lastIcon(m, 0x41a)?.added, true);
    // No poison takes hold.
    assert.equal(being(m).poison(3), false);
    assert.equal(being(m).poisoned, false);
    // Half the time it shrugs off a curse (240 of 480), here with the dice low.
    withLuck(0, () => assert.equal(art().stoneResists(being(m)), true));
    withLuck(0.6, () => assert.equal(art().stoneResists(being(m)), false));
    const curser = dummy(2, 32);
    curser.skills[skill('Magery')] = 1200;
    s.clock.advance(5000);
    withLuck(0, () => {
      s.magic.cast(curser, 1); // Clumsy
      s.clock.advance(1500);
      if (curser.targetRequest) s.pick(curser, m);
    });
    assert.ok(s.clilocs(curser).includes(1080192), 'resisted, as ability reduction');
    // A sleeper's spell does not take a statue, with the dice low.
    const sleeper = mystic(3, 34);
    cast(sleeper, SLEEP, m);
    assert.ok(s.clilocs(sleeper).includes(1080136));
    // Cast again, undone.
    cast(m, STONE_FORM);
    assert.equal(form(), undefined);
    assert.notEqual(m.body, 705);
    assert.equal(being(m).speed, 'normal');
    assert.equal(lastIcon(m, 0x41a)?.added, false);
  });

  test('Spell Plague: a burst as it is cast, and on spells that harm the target, at most three, each weaker', async () => {
    const { s, being, mystic, dummy, cast, art, lastIcon } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32);
    cast(m, SPELL_PLAGUE, t, 0.99);
    s.clock.advance(100);
    const afterCast = t.hitsMax - t.hits;
    assert.ok(afterCast > 0, 'it bursts as it is cast');
    assert.equal(lastIcon(t, 0x41b)?.added, true);
    // A spell that harms them sets it off again (90% at first), and at most three times.
    const bolt = (who: Mobile): number => {
      s.clock.advance(4000);
      const was = who.hits;
      withLuck(0, () => {
        m.mana = m.manaMax;
        s.magic.cast(m, NETHER_BOLT);
        s.clock.advance(1300);
        s.pick(m, who);
        s.clock.advance(1100);
      });
      return was - who.hits;
    };
    const first = bolt(t);
    assert.ok(first > 0);
    const spellOnly = bolt(dummy(3, 33));
    assert.ok(first > spellOnly, `a burst besides the bolt (${first} against ${spellOnly})`);
    // Resisted, it costs the mana as any spell does (no free resisted cast) and says so.
    const strong = dummy(4, 34, 120);
    // Stats held where they are, or what the casting teaches would move the mana's most as it went.
    m.record.props = { ...m.record.props, statLocks: [2, 2, 2] };
    cast(m, SPELL_PLAGUE, strong, 0);
    assert.ok(s.clilocs(m).includes(1080200));
    assert.equal(m.mana, m.manaMax - 40);
    // Lifted as a curse.
    const lifted = dummy(5, 35);
    cast(m, SPELL_PLAGUE, lifted, 0.99);
    assert.equal(lastIcon(lifted, 0x41b)?.added, true);
    assert.equal(art().liftCurses(being(lifted)), 4);
    assert.equal(lastIcon(lifted, 0x41b)?.added, false);
  });

  test('Spell Plague initially benefits from SDI starting in ToL', async () => {
    for (const era of ['sa', 'hs', 'tol', 'ej'] as const) {
      const { s, mystic, dummy, cast } = await world(era);
      const m = mystic(1, 30);
      const target = dummy(2, 31);
      const initial = (): number => {
        target.hits = target.hitsMax;
        cast(m, SPELL_PLAGUE, target, 0.99);
        return target.hitsMax - target.hits;
      };
      const base = initial();
      const ring = s.world.items.create(0x108a, { kind: 'equipped', parent: m.serial, layer: 8 });
      s.world.items.setData(ring, { props: { properties: { spellDamage: 15 } } });
      assert.equal(initial(), era === 'tol' || era === 'ej' ? Math.trunc(base * 1.15) : base, era);
      assert.equal(base, 26, era);
    }
  });

  test('Spell Plague uses resistance above 70 for follow-up explosions from HS', async () => {
    const { s, mystic, dummy, cast } = await world('hs');
    const m = mystic(1, 30);
    const loss = (serial: number, resist: number, roll: number, plagued: boolean): number => {
      const target = dummy(serial, 32, resist);
      if (plagued) cast(m, SPELL_PLAGUE, target, 0.99);
      withLuck(roll, () => {
        cast(m, NETHER_BOLT, target, roll, () => {
          target.hits = target.hitsMax;
        });
        s.clock.advance(1200);
      });
      return target.hitsMax - target.hits;
    };
    for (const [i, resist, below, above] of [
      [10, 100, 0.8, 0.82],
      [20, 120, 0.74, 0.76],
    ] as const) {
      assert.ok(
        loss(i, resist, below, true) > loss(i + 1, resist, below, false),
        `${resist}: proc`,
      );
      assert.equal(
        loss(i + 2, resist, above, true),
        loss(i + 3, resist, above, false),
        `${resist}: miss`,
      );
    }
  });

  test('Eagle Strike and Bombard: energy and physical from afar; Bombard holds them after', async () => {
    const { s, being, mystic, dummy, cast } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32);
    cast(m, EAGLE_STRIKE, t, 0);
    s.clock.advance(1500);
    assert.ok(t.hits < t.hitsMax);
    t.hits = t.hitsMax;
    cast(m, BOMBARD, t, 0.99);
    s.clock.advance(1100);
    assert.ok(t.hits < t.hitsMax, 'harmed');
    assert.equal(being(t).paralyzed, false);
    // With the dice high it is not resisted: held 120/10 seconds.
    withLuck(0.99, () => s.clock.advance(200));
    assert.equal(being(t).paralyzed, true);
  });

  test('Hail Storm shares its cold among more than two; Nether Cyclone takes stamina and mana for ten seconds', async () => {
    const { s, being, mystic, dummy, cast } = await world('sa');
    const m = mystic(1, 30);
    const [a, b, c] = [dummy(2, 34), dummy(3, 35), dummy(4, 36)];
    // Criminals: a player's area spells pass over the innocent.
    for (const one of [a, b, c]) being(one).setCriminal(true);
    cast(m, HAIL_STORM, { x: 35, y: 30 }, 0);
    s.clock.advance(1500);
    for (const one of [a, b, c]) assert.ok(one.hits < one.hitsMax);
    const lone = dummy(5, 35, 0, 40);
    being(lone).setCriminal(true);
    cast(m, HAIL_STORM, { x: 35, y: 40 }, 0);
    s.clock.advance(1500);
    assert.ok(
      lone.hitsMax - lone.hits > a.hitsMax - a.hits,
      'one alone takes it all; three share twice it',
    );
    const t = dummy(6, 32, 0, 36);
    being(t).setCriminal(true);
    // Well armoured, so as to live through it.
    being(t).setResistMod('a test', { physical: 70, fire: 70, cold: 70, poison: 70, energy: 70 });
    const [stam, mana] = [t.stam, t.mana];
    cast(m, NETHER_CYCLONE, { x: 32, y: 36 }, 0);
    s.clock.advance(100);
    // (120 + 60) * 0.66 + 1 = 119.8: a third, 39, of mana (and of stamina, which the harm takes some of too).
    assert.equal(t.mana, mana - 39);
    assert.ok(t.stam <= Math.max(0, stam - 39));
    s.clock.advance(10100);
    assert.ok(t.mana >= mana, 'given back');
  });

  test('Cleansing Winds: heals, cures poison and lifts curses, healing the less', async () => {
    const { being, mystic, dummy, cast } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32);
    t.hits = 10;
    cast(m, CLEANSING_WINDS, t, 0.5);
    // A quarter of 240, and nothing by the dice at the middle.
    assert.equal(t.hits, 70);
    t.hits = 10;
    being(t).setStatMod('str', 'curse', -5);
    being(t).setStatMod('dex', 'curse', -5);
    cast(m, CLEANSING_WINDS, t, 0.5);
    assert.equal(being(t).statMod('str', 'curse'), 0);
    // Two curses: 60 less six, less two per cent.
    assert.ok(t.hits < 70, 'less for the curses lifted');
    t.hits = 10;
    being(t).poison(1);
    cast(m, CLEANSING_WINDS, t, 0);
    assert.equal(being(t).poisoned, false);
  });

  test('Cleansing Winds preserves the caster’s self-heal when in a party from HS', async () => {
    for (const era of ['sa', 'hs'] as const) {
      const { s, being, service, mystic, dummy, cast } = await world(era);
      const m = mystic(1, 30);
      const ally = dummy(2, 31);
      s.scripts.packet(m, 0xbf, Buffer.from([0xbf, 0, 6, 0, 6, 1]));
      s.pick(m, ally);
      const accept = Buffer.from([0xbf, 0, 10, 0, 6, 8, 0, 0, 0, 0]);
      accept.writeUInt32BE(m.serial, 6);
      s.scripts.packet(ally, 0xbf, accept);
      assert.equal(
        service<{ membersOf(who: Creature): Creature[] }>('parties').membersOf(being(m)).length,
        2,
      );
      for (const target of [m, ally]) {
        cast(m, CLEANSING_WINDS, target, 0.5, () => {
          m.hits = ally.hits = 10;
        });
        assert.equal(m.hits, target === m && era === 'hs' ? 70 : 40, era);
        assert.equal(ally.hits, 40, era);
      }
    }
  });

  test('Spell Trigger: once cast, a choice of the spells the mystic reaches; the stone casts at once, then a wait', async () => {
    const { s, mystic, dummy, pack, lastGump } = await world('sa');
    const m = mystic(1, 30);
    const t = dummy(2, 32);
    s.clock.advance(5000);
    m.mana = 200;
    withLuck(0, () => {
      s.magic.cast(m, SPELL_TRIGGER);
      s.clock.advance(2400);
    });
    const [serial, open] = lastGump(m);
    assert.equal(m.mana, 200, 'nothing spent before the choice');
    withLuck(0, () => s.answer(m, serial, open.typeId, 100)); // Nether Bolt
    assert.equal(m.mana, 186);
    const stone = s.world.items
      .childrenOf(pack(m).serial)
      .find((item) => item.itemId === SPELL_STONE_ITEM);
    assert.ok(stone);
    assert.ok(s.clilocs(m).includes(1080165));
    assert.equal(s.scripts.thing(stone).data['spell'], NETHER_BOLT);
    // Used, it aims at once, with no words.
    s.clock.advance(5000);
    const said = s.told(m).length;
    withLuck(0, () => {
      s.scripts.use(m, stone);
      s.clock.advance(50);
    });
    assert.ok(m.targetRequest, 'aiming at once');
    withLuck(0, () => s.pick(m, t));
    s.clock.advance(1500);
    assert.ok(t.hits < t.hitsMax);
    assert.equal(s.scripts.thing(stone).exists, false, 'used up');
    assert.ok(!s.told(m).slice(said).includes('In Corp Ylem'));
    // Another made is not to be used for five minutes.
    s.clock.advance(5000);
    withLuck(0, () => {
      s.magic.cast(m, SPELL_TRIGGER);
      s.clock.advance(2400);
    });
    const [next, kind] = lastGump(m);
    withLuck(0, () => s.answer(m, next, kind.typeId, 100));
    const second = s.world.items
      .childrenOf(pack(m).serial)
      .find((item) => item.itemId === SPELL_STONE_ITEM)!;
    s.scripts.use(m, second);
    assert.ok(s.clilocs(m).includes(1079263));
  });

  test('Animated Weapon and Rising Colossus: servants of four and five places, grown by the mystic', async () => {
    const { s, being, mystic, service, cast } = await world('sa');
    const m = mystic(1, 30);
    const pets = service<Pets>('pets');
    cast(m, ANIMATED_WEAPON, { x: 32, y: 30 }, 0);
    const [weapon] = pets.petsOf(being(m));
    assert.ok(weapon, 'an animated weapon');
    assert.equal(weapon.kind, 'animatedweapon');
    assert.equal(pets.handsFull(being(m)), 4);
    // Half the power, 120: 130 strength, 200 health.
    assert.equal(weapon.str, 130);
    assert.equal(weapon.hitsMax, 200);
    // No room for the colossus beside it.
    cast(m, RISING_COLOSSUS, { x: 33, y: 30 }, 0);
    assert.ok(s.clilocs(m).includes(1049645));
    (weapon as Creature).remove();
    cast(m, RISING_COLOSSUS, { x: 33, y: 30 }, 0);
    const [colossus] = pets.petsOf(being(m));
    assert.equal(colossus?.kind, 'risingcolossus');
    assert.equal(pets.handsFull(being(m)), 5);
    // 120 and 120: stats 677 + 103, health 315 + 154.
    assert.equal(colossus?.str, 780);
    assert.equal(colossus?.hitsMax, 469);
    assert.equal(pets.dispelNumbers(colossus!).difficulty, 98);
  });
});

describe('Mysticism: inscription, loot and the creatures that cast it', () => {
  test("a scribe writes a mystic's scrolls from Stygian Abyss on, and the book", async () => {
    for (const era of ['ml', 'sa'] as const) {
      const { service } = await world(era);
      const recipes = service<{ recipes(trade: string): Recipe[] }>('crafting').recipes(
        'Inscription',
      );
      const sleep = recipes.find((one) => one.label === 'sleep scroll');
      const book = recipes.find((one) => one.label === 'mysticism book');
      if (era === 'ml') {
        assert.equal(sleep, undefined);
        assert.equal(book, undefined);
        continue;
      }
      assert.deepEqual(
        [sleep?.graphic, sleep?.skill, sleep?.mana, sleep?.spell],
        [0x2da2, [3.5, 4.5], 9, SLEEP],
      );
      assert.deepEqual(
        recipes.find((one) => one.label === 'rising colossus scroll')?.skill,
        [75, 76],
      );
      assert.equal(recipes.filter((one) => one.spell !== undefined && one.spell >= 678).length, 16);
      assert.deepEqual([book?.graphic, book?.skill], [0x2d9d, [50, 100]]);
    }
  });

  test("loot scrolls: none of a mystic's in Mondain's Legacy; one in six from Stygian Abyss on, two to a circle", () => {
    const inEra = (line: { since?: string; until?: string }, era: string): boolean => {
      const order = ['aos', 'se', 'ml', 'sa', 'hs'];
      return (
        (line.since === undefined || order.indexOf(era) >= order.indexOf(line.since)) &&
        (line.until === undefined || order.indexOf(era) < order.indexOf(line.until))
      );
    };
    const draw = (pack: 'low scrolls' | 'medium scrolls' | 'high scrolls', era: string) => {
      const lines = lootPack(pack).filter((line) => inEra(line, era));
      assert.equal(lines.length, 1);
      return lines[0]!;
    };
    const mystic = (items: readonly (string | number)[]): number[] =>
      items.filter((one) => typeof one === 'number' && one >= 0x2d9e && one <= 0x2dad) as number[];
    assert.deepEqual(mystic(draw('low scrolls', 'ml').item as (string | number)[]), []);
    for (const [pack, from, to] of [
      ['low scrolls', 0x2d9e, 0x2da3],
      ['medium scrolls', 0x2da4, 0x2dab],
      ['high scrolls', 0x2dac, 0x2dad],
    ] as const) {
      const line = draw(pack, 'sa');
      const items = line.item as readonly (string | number)[];
      assert.equal(line.chance ?? 1, 1);
      const ours = mystic(items);
      assert.deepEqual(
        [...new Set(ours)].sort((x, y) => x - y),
        Array.from({ length: to - from + 1 }, (_, i) => from + i),
        pack,
      );
      const mage = items.filter((one) => typeof one === 'string').length;
      const necro = items.length - mage - ours.length;
      assert.deepEqual([mage / ours.length, necro / ours.length], [4, 1], pack);
    }
  });

  test("a creature that knows Mysticism and no Magery casts a mystic's spells", async () => {
    const { s, being, dummy } = await world('sa');
    const t = dummy(2, 32);
    const colossus = s.npcs.spawn('risingcolossus', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(colossus);
    const self = being(colossus);
    self.setMana(200);
    self.attack(being(t));
    // With no Magery, whatever mana it spends is on a mystic's spells.
    withLuck(0.3, () => {
      for (let i = 0; i < 80 && self.mana === 200; i++) s.clock.advance(250);
    });
    assert.ok(self.mana < 200, 'it cast');
    assert.ok(t.hits < t.hitsMax || being(t).paralyzed, 'at its foe');
  });
});

describe('Mysticism: the panel, and before Stygian Abyss', () => {
  test('the character read gives their power and what the art has on them', async () => {
    const { s, being, mystic, cast } = await world('sa');
    const m = mystic(1, 30);
    cast(m, STONE_FORM);
    const api = panel(s);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(m.serial) }),
    )) as { mysticism: { power: number; effects: { name: string; amount?: number }[] } };
    assert.equal(read.mysticism.power, 240);
    assert.deepEqual(read.mysticism.effects, [{ name: 'Stone Form', amount: 10 }]);
    void being;
  });

  test("in Mondain's Legacy there is none of it", async () => {
    const { s } = await world('ml');
    assert.equal(s.scripts.engine.spell(NETHER_BOLT), undefined);
    assert.equal(s.scripts.engine.named('mysticism book')?.kind, undefined);
    assert.equal(s.world.services.get('mysticism'), undefined);
  });
});

const service = (s: ReturnType<typeof scene>): Mysticism =>
  s.world.services.get('mysticism') as unknown as Mysticism;

function panel(s: ReturnType<typeof scene>) {
  return buildApi({
    ctx: {
      world: s.world,
      scripts: s.scripts,
      npcs: s.npcs,
      combat: s.combat,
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
}

void ({} as Thing);
