import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { PacketReader, clientVersion } from '@uojs/protocol';
import { buildApi } from '../src/admin/admin-api.ts';
import { magicHandlers } from '../src/network/handlers/magic.ts';
import type { Connection } from '../src/network/connection.ts';
import { spellbookContentBits } from '../src/network/outgoing/items.ts';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  SPELLBOOKS,
  SPELLWEAVING_BOOK,
  bookKind,
  scrollOf,
  scrollSpell,
  withSpells,
} from '../src/world/spellbook.ts';
import arcaneFey from '../scripts/game/creatures/summoned/arcane-fey.ts';
import arcaneFiend from '../scripts/game/creatures/summoned/arcane-fiend.ts';
import natureFury from '../scripts/game/creatures/summoned/nature-fury.ts';
import minotaurKind from '../scripts/game/creatures/monsters/humanoids/minotaur.ts';
import abscessKind from '../scripts/game/creatures/named/abscess.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Spellweaving, Mondain's Legacy's arcanist's art: its book and scrolls,
 * the rules every one of its spells is cast by, the arcane focus and Arcane
 * Circle, each spell's numbers (at 120 Spellweaving, without a focus and with
 * one of five), the forms it shares with Necromancy, and that none of it is
 * there in Samurai Empire.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const SW = skill('Spellweaving');
const NECROMANCY = skill('Necromancy');
const SPIRIT = skill('Spirit Speak');
const SWORDS = skill('Swordsmanship');
const TACTICS = skill('Tactics');
const KATANA = 0x13ff;
const FOCUS = 0x3155;
const [
  ARCANE_CIRCLE,
  GIFT_OF_RENEWAL,
  IMMOLATING_WEAPON,
  ATTUNE_WEAPON,
  THUNDERSTORM,
  NATURES_FURY,
  SUMMON_FEY,
  SUMMON_FIEND,
  REAPER_FORM,
  WILDFIRE,
  ESSENCE_OF_WIND,
  DRYAD_ALLURE,
  ETHEREAL_VOYAGE,
  WORD_OF_DEATH,
  GIFT_OF_LIFE,
  ARCANE_EMPOWERMENT,
] = Array.from({ length: 16 }, (_, i) => 601 + i) as [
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

interface Spellweaving {
  learned(who: Being): boolean;
  grant(who: Being | number, by?: string): boolean;
  revoke(who: Being | number, by?: string): boolean;
  focusOf(who: Being): number;
  woven(who: Being): { name: string; seconds?: number; amount?: number }[];
  healBonus(healer: Being, amount: number): number;
}
interface Transformations {
  formOf(who: Being): string | undefined;
}
interface Pets {
  petsOf(master: Being): Being[];
  handsFull(master: Being): number;
  slotsOf(creature: Being): number;
  dispelChance(caster: Being, creature: Being): number | undefined;
  dispelNumbers(creature: Being): { difficulty: number; focus: number };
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
  for (const kind of [arcaneFey, arcaneFiend, natureFury, minotaurKind, abscessKind])
    s.scripts.builtin(kind);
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
  /** Gives someone an arcane focus of a strength, good for a long while. */
  const focus = (m: Mobile, strength: number): ItemRecord => {
    const made = s.world.items.create(FOCUS, {
      kind: 'container',
      parent: pack(m).serial,
      x: 3,
      y: 3,
    });
    s.world.items.setData(made, { props: { strength, expires: Date.now() + 1e9 } });
    return made;
  };
  /** An arcanist of 120 Spellweaving who has learnt the art, with a full book and plenty of mana; with a focus if one is said. */
  const arcanist = (serial: number, x: number, strength = 0, y = 30): Mobile => {
    const m = s.person(serial, `A${serial}`, x, y, { [SW]: 120 });
    being(m).save('spellweaving', true);
    const book = s.world.items.create(SPELLWEAVING_BOOK, {
      kind: 'container',
      parent: pack(m).serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, withSpells(0xffffn));
    m.mana = m.manaMax = 200;
    if (strength > 0) focus(m, strength);
    return m;
  };
  /** Casts an arcanist's spell with the dice held low, and, once its time is up, aims it if it asks. */
  const weave = (m: Mobile, id: number, at?: Mobile | { x: number; y: number }, luck = 0) => {
    s.clock.advance(5000);
    m.mana = m.manaMax;
    withLuck(luck, () => {
      s.magic.cast(m, id);
      s.clock.advance(50);
      for (
        let waited = 0;
        waited < 4600 && (at ? !m.targetRequest : m.castTimer !== undefined);
        waited += 50
      )
        s.clock.advance(50);
      if (at && m.targetRequest) s.pick(m, at);
    });
  };
  const sw = (): Spellweaving => service<Spellweaving>('spellweaving');
  /** A minotaur, a humanoid, held where it stands so that it fights nobody. */
  const minotaur = (x: number, y: number): Mobile => {
    const made = s.npcs.spawn('minotaur', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made);
    being(made).setFrozen(true);
    return made;
  };
  return { s, being, service, pack, focus, arcanist, weave, sw, minotaur };
}

/** Every spell's book place, words, skill, mana and casting time. */
const NUMBERS: readonly (readonly [number, string, number, number, number])[] = [
  [ARCANE_CIRCLE, 'Myrshalee', 0, 24, 0.5],
  [GIFT_OF_RENEWAL, 'Olorisstra', 0, 24, 3],
  [IMMOLATING_WEAPON, 'Thalshara', 10, 32, 1],
  [ATTUNE_WEAPON, 'Haeldril', 0, 24, 1],
  [THUNDERSTORM, 'Erelonia', 10, 32, 1.5],
  [NATURES_FURY, 'Rauvvrae', 0, 24, 1.5],
  [SUMMON_FEY, 'Alalithra', 38, 10, 1.5],
  [SUMMON_FIEND, 'Nylisstra', 38, 10, 2],
  [REAPER_FORM, 'Tarisstree', 24, 34, 2.5],
  [WILDFIRE, 'Haelyn', 66, 50, 2.5],
  [ESSENCE_OF_WIND, 'Anathrae', 52, 40, 3],
  [DRYAD_ALLURE, 'Rathril', 52, 40, 3],
  [ETHEREAL_VOYAGE, 'Orlavdra', 24, 32, 3.5],
  [WORD_OF_DEATH, 'Nyraxle', 83, 50, 3.5],
  [GIFT_OF_LIFE, 'Illorae', 38, 70, 4],
  [ARCANE_EMPOWERMENT, 'Aslavdra', 24, 50, 3],
];

describe('Spellweaving: the book, the scrolls and the client', () => {
  test('a book of sixteen from 601, its scrolls 0x2D51 to 0x2D60, and the sixteen spells', async () => {
    const { s } = await world('ml');
    assert.deepEqual(bookKind(SPELLWEAVING_BOOK), {
      graphic: 0x2d50,
      first: 601,
      count: 16,
      school: 'spellweaving',
    });
    assert.ok(SPELLBOOKS.some((book) => book.school === 'spellweaving'));
    for (let i = 0; i < 16; i++) {
      assert.equal(scrollOf(601 + i), 0x2d51 + i);
      assert.equal(scrollSpell(0x2d51 + i), 601 + i);
    }
    for (const [id, words, least, mana, seconds] of NUMBERS) {
      const spell = s.scripts.engine.spell(id);
      assert.ok(spell, `spell ${id}`);
      assert.deepEqual(
        [spell.script.words, spell.script.skill, spell.script.mana, spell.script.castSeconds],
        [words, least, mana, seconds],
        spell.name,
      );
    }
    // The book is green.
    assert.deepEqual(s.scripts.engine.named('spellweaving book'), {
      graphic: 0x2d50,
      kind: 'spellweaving book',
      hue: 0x8a2,
    });
    assert.equal(s.scripts.engine.named('wildfire scroll')?.graphic, 0x2d5a);
  });

  test('the client is shown the book as a set of bits from 601, and opens it by type 6', async () => {
    const { s, arcanist, pack } = await world('ml');
    const a = arcanist(1, 30);
    const packet = spellbookContentBits(0x40000001, 0x2d50, 601, 0b101n);
    assert.equal(packet.readUInt16BE(3), 0x1b);
    assert.equal(packet.readUInt16BE(11), 0x2d50);
    assert.equal(packet.readUInt16BE(13), 601);
    assert.equal(packet[15], 0b101);
    // Opened by the client's macro: ServUO's 6 as text, ClassicUO's 6 as a byte.
    a.client = { version: clientVersion(7, 0, 50, 0), send: a.client!.send };
    const textCommand = magicHandlers.find(([id]) => id === 0x12)?.[1].handle;
    assert.ok(textCommand);
    const conn = {
      mobile: a,
      ctx: { world: s.world, magic: s.magic, skills: s.skills, scripts: s.scripts },
    } as unknown as Connection;
    const book = s.world.items
      .childrenOf(pack(a).serial)
      .find((item) => item.itemId === SPELLWEAVING_BOOK);
    void textCommand(conn, new PacketReader(Buffer.from([0x43, ...Buffer.from('6\0', 'latin1')])));
    void textCommand(conn, new PacketReader(Buffer.from([0x43, 6])));
    const opened = s.packets(a, 0x24).map((p) => p.readUInt32BE(1));
    assert.deepEqual(opened, [book?.serial, book?.serial]);
    const bits = s
      .packets(a, 0xbf)
      .filter((p) => p.readUInt16BE(3) === 0x1b)
      .at(-1);
    assert.ok(bits, 'sent as bits');
    assert.equal(bits.readUInt16BE(11), 0x2d50);
    assert.equal(bits.readUInt16BE(13), 601);
    assert.equal(bits.readUInt16BE(15), 0xffff);
  });

  test('a scroll is written into the book, and read it casts its spell, used up only if it comes off', async () => {
    const { s, being, arcanist, pack } = await world('ml');
    const a = arcanist(1, 30);
    const book = s.scripts.engine.named('spellweaving book');
    assert.ok(book);
    const thing = being(a).pack?.add('spellweaving book');
    assert.ok(thing);
    const scroll = s.world.items.create(0x2d54, {
      kind: 'container',
      parent: pack(a).serial,
      x: 2,
      y: 2,
    });
    assert.equal(s.scripts.engine.inscribe(thing, s.scripts.thing(scroll)), 'added');
    assert.deepEqual(s.scripts.engine.spellsIn(thing), [ATTUNE_WEAPON]);
    // Read: a failure keeps the scroll; a success uses it.
    const another = s.scripts.thing(
      s.world.items.create(0x2d60, { kind: 'container', parent: pack(a).serial, x: 2, y: 2 }),
    );
    a.skills[SW] = 0;
    s.clock.advance(5000);
    withLuck(0.99, () => {
      s.scripts.engine.readScroll(being(a), another);
      s.clock.advance(4500);
    });
    assert.ok(s.clilocs(a).includes(1063013), 'too little skill to begin');
    a.skills[SW] = 600;
    s.clock.advance(5000);
    withLuck(0.99, () => {
      s.scripts.engine.readScroll(being(a), another);
      s.clock.advance(4500);
    });
    assert.ok(another.exists, 'a failure keeps the scroll');
    a.skills[SW] = 1200;
    s.clock.advance(5000);
    withLuck(0, () => {
      s.scripts.engine.readScroll(being(a), another);
      s.clock.advance(4500);
    });
    assert.equal(another.exists, false, 'a success uses it');
  });
});

describe('Spellweaving: how every spell of it is cast', () => {
  test('only for one who has learnt it; the mana and the skill said first, in the client’s words', async () => {
    const { s, being, arcanist, sw } = await world('ml');
    const a = arcanist(1, 30);
    being(a).save('spellweaving', undefined);
    s.clock.advance(5000);
    s.magic.cast(a, THUNDERSTORM);
    assert.ok(s.clilocs(a).includes(1073220), 'not learnt');
    assert.equal(a.castTimer, undefined);
    assert.equal(sw().grant(being(a), 'a test'), true);
    assert.equal(sw().grant(being(a)), false, 'known already');
    assert.ok(s.events.some((e) => e.type === 'spellweaving.learned' && e.data['by'] === 'a test'));
    a.mana = 10;
    s.clock.advance(5000);
    s.magic.cast(a, THUNDERSTORM);
    const told = s.packets(a, 0xc1).at(-1);
    assert.equal(told?.readUInt32BE(14), 1060174);
    assert.match(told?.subarray(48).toString('utf16le') ?? '', /32/);
    a.mana = 200;
    a.skills[SW] = 50;
    s.clock.advance(5000);
    s.magic.cast(a, WORD_OF_DEATH);
    const skillTold = s.packets(a, 0xc1).at(-1);
    assert.equal(skillTold?.readUInt32BE(14), 1063013);
    assert.match(skillTold?.subarray(48).toString('utf16le') ?? '', /83\.0\t#1044114/);
    assert.equal(sw().revoke(being(a), 'a test'), true);
    assert.ok(s.events.some((e) => e.type === 'spellweaving.forgotten'));
    assert.equal(sw().learned(being(a)), false);
  });

  test('a creature needs nothing learnt; the roll runs from 12.5 below to 37.5 above; a fizzle is a sound and no wait', async () => {
    const { s, being, arcanist, weave } = await world('ml');
    const a = arcanist(1, 30);
    // Word of Death takes 83: at 70.5 nothing, at 120.5 always; between, by the band.
    a.skills[SW] = 1205;
    const foe = s.person(2, 'Foe', 32, 30);
    a.mana = 200;
    weave(a, WORD_OF_DEATH, foe, 0.99);
    assert.equal(a.mana, 200 - 50, 'mana spent on success');
    // At 90, from 70.5 to 120.5: a chance of 0.39, and a roll of a half fails, keeping the mana.
    a.skills[SW] = 900;
    weave(a, WORD_OF_DEATH, foe, 0.5);
    assert.equal(a.mana, a.manaMax, 'a fizzle costs no mana');
    assert.equal(s.packets(a, 0x54).at(-1)?.readUInt16BE(2), 0x1d6, 'the sound of it');
    assert.ok(being(a).spellReadyAt <= s.scripts.engine.now() + 0.01, 'and no wait');
  });

  test('casting times, Faster Casting to four steps, and a second and a half after', async () => {
    const { s, being, arcanist } = await world('ml');
    const a = arcanist(1, 30);
    const timeOf = (): number => {
      s.clock.advance(5000);
      a.mana = 200;
      const start = s.clock.now();
      withLuck(0, () => s.magic.cast(a, ARCANE_EMPOWERMENT));
      let waited = 0;
      while (a.castTimer !== undefined && waited < 6000) {
        s.clock.advance(50);
        waited += 50;
      }
      return s.clock.now() - start;
    };
    const plain = timeOf();
    assert.ok(plain >= 2850 && plain <= 3100, `three seconds: ${plain}`);
    // The wait after: a second and a half.
    assert.ok(
      Math.abs(being(a).spellReadyAt - (s.scripts.engine.now() + 1.5)) <= 0.1,
      `recovery: ${being(a).spellReadyAt - s.scripts.engine.now()}`,
    );
    being(a).data['laid test'] = { castSpeed: 6 };
    s.clock.advance(40_000);
    const quick = timeOf();
    assert.ok(quick >= 1850 && quick <= 2100, `four steps at most: ${quick}`);
  });

  test('broken by a blow, with its own sound; Horrific Beast and Animal Form allow none', async () => {
    const { s, being, arcanist, service } = await world('ml');
    const a = arcanist(1, 30);
    a.skills[NECROMANCY] = 1000;
    a.skills[SPIRIT] = 1000;
    s.clock.advance(5000);
    withLuck(0, () => s.magic.cast(a, WORD_OF_DEATH));
    s.clock.advance(500);
    service<{ damage(t: Being, n: number): void }>('combat').damage(being(a), 1);
    assert.equal(a.castTimer, undefined, 'broken');
    assert.equal(s.packets(a, 0x54).at(-1)?.readUInt16BE(2), 0x1d6);
    service<{ transform(c: Being, f: string): void }>('necromancy').transform(
      being(a),
      'horrific beast',
    );
    s.clock.advance(5000);
    s.magic.cast(a, THUNDERSTORM);
    assert.equal(a.castTimer, undefined, 'none in Horrific Beast');
  });
});

describe('Spellweaving: the arcane focus and Arcane Circle', () => {
  test('two arcanists on a pentagram weave a focus each; renewed, it is renewed; it fades and cannot be given away', async () => {
    const { s, being, arcanist, sw, weave } = await world('ml');
    const a = arcanist(1, 30);
    // Not on a circle.
    weave(a, ARCANE_CIRCLE);
    assert.equal(sw().focusOf(being(a)), 0);
    // A pentagram's centre where they stand; one arcanist alone is not enough.
    s.world.items.create(0x0fea, { kind: 'world', map: 0, x: 30, y: 30, z: 0 });
    weave(a, ARCANE_CIRCLE);
    assert.equal(sw().focusOf(being(a)), 0);
    const b = arcanist(2, 31);
    // A third beside them who has not learnt the art does not count.
    const c = s.person(3, 'C', 29, 30, { [SW]: 120 });
    weave(a, ARCANE_CIRCLE);
    assert.equal(sw().focusOf(being(a)), 2);
    assert.equal(sw().focusOf(being(b)), 2);
    assert.equal(sw().focusOf(being(c)), 0);
    assert.ok(s.clilocs(a).includes(1072740), 'a focus appears');
    const focus = being(b)
      .pack?.contents()
      .find((thing) => thing.graphic === FOCUS) as Thing;
    // Five hours and two: max(1, 120 / 24) + two arcanists.
    const seconds = (Number(focus.data['expires']) - Date.now()) / 1000;
    assert.ok(Math.abs(seconds - 7 * 3600) < 5, `${seconds}`);
    assert.equal(focus.data['blessed'], true);
    weave(a, ARCANE_CIRCLE);
    assert.ok(s.clilocs(b).includes(1072828), 'renewed');
    // Given to another: it is gone.
    const verdict = s.world.forbidden?.('put', b, {
      item: s.world.items.get(focus.serial),
      into: a,
    });
    assert.equal(verdict, 'Your arcane focus disappears.');
    s.clock.advance(100);
    assert.equal(focus.exists, false);
    // A's fades when its time is up.
    const mine = being(a)
      .pack?.contents()
      .find((thing) => thing.graphic === FOCUS) as Thing;
    mine.set('expires', Date.now() - 1);
    s.clock.advance(5100);
    assert.equal(mine.exists, false);
    assert.ok(s.clilocs(a).includes(1072515));
  });
});

describe('Spellweaving: each spell, at 120 Spellweaving, without a focus and with one of five', () => {
  for (const strength of [0, 5]) {
    test(`Gift of Renewal heals ${strength ? 15 : 10} every two seconds; one at a time, a minute's wait after (focus ${strength})`, async () => {
      const { s, arcanist, weave, sw, being } = await world('ml');
      const a = arcanist(1, 30, strength);
      const b = s.person(2, 'B', 31, 30);
      b.hits = 10;
      weave(a, GIFT_OF_RENEWAL, b);
      const after = b.hits;
      s.clock.advance(2000);
      assert.equal(b.hits - after, strength ? 15 : 10);
      assert.deepEqual(
        sw()
          .woven(being(b))
          .map((one) => one.name),
        ['Gift of Renewal'],
      );
      // Again on another: the caster must wait.
      const c = s.person(3, 'C', 31, 31);
      weave(a, GIFT_OF_RENEWAL, c);
      assert.ok(s.told(a).includes('You must wait before trying again.'));
      // Faded after 30 + 10 a step.
      s.clock.advance((30 + strength * 10) * 1000);
      assert.ok(s.clilocs(b).includes(1075071));
    });

    test(`Immolating Weapon: ${strength ? 15 : 10} fire a blow; Attune Weapon soaks ${strength ? 81 : 51} (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, sw, service } = await world('ml');
      const a = arcanist(1, 30, strength);
      // No weapon in hand, no Immolating Weapon.
      weave(a, IMMOLATING_WEAPON);
      assert.ok(
        s.clilocs(a).includes(1060179) ||
          s.told(a).includes('You must be wielding a weapon to use this ability!'),
      );
      s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
      weave(a, IMMOLATING_WEAPON);
      const fire = sw()
        .woven(being(a))
        .find((one) => one.name === 'Immolating Weapon');
      assert.equal(fire?.amount, strength ? 15 : 10);
      assert.ok(Math.abs((fire?.seconds ?? 0) - (strength ? 20 : 15)) <= 1, JSON.stringify(fire));
      // Each blow of that weapon burns, once.
      const burnt = s.person(5, 'Burnt', 31, 31);
      const before = burnt.hits;
      service<{ blowLanded(x: Being, y: Being, w: unknown): void }>('spellweaving').blowLanded(
        being(a),
        being(burnt),
        being(a).weapon,
      );
      assert.equal(before - burnt.hits, strength ? 15 : 10);
      weave(a, ATTUNE_WEAPON);
      const shield = sw()
        .woven(being(a))
        .find((one) => one.name === 'Attune Weapon');
      assert.equal(shield?.amount, strength ? 81 : 51);
      // A blow on them is soaked up, and they are told.
      const foe = s.person(2, 'Foe', 31, 30, { [SWORDS]: 100, [TACTICS]: 100 });
      s.world.items.create(KATANA, { kind: 'equipped', parent: foe.serial, layer: 1 });
      const hits = a.hits;
      const combat = s.world.services.get('combat') as unknown as {
        attack(x: Being, y: Being): boolean;
        stop(x: Being): void;
      };
      s.clock.advance(5000);
      // Dice a little above nothing, so that their weapon in hand does not parry.
      withLuck(0.3, () => {
        combat.attack(being(foe), being(a));
        s.clock.advance(60);
        combat.stop(being(foe));
        combat.stop(being(a));
      });
      assert.ok(s.clilocs(a).includes(1075127), 'told what was soaked up');
      assert.ok(a.hits >= hits - 1, 'nothing got through');
      // Not again while it is on.
      weave(a, ATTUNE_WEAPON);
      assert.ok(s.told(a).includes('This spell is already in effect.'));
    });

    test(`Curse Weapon returns only life actually lost after Attunement (focus ${strength})`, async () => {
      const { s, being, service, arcanist, weave } = await world('ml');
      const shielded = arcanist(1, 30, strength);
      const attacker = s.person(2, 'Attacker', 31, 30, { [SWORDS]: 100, [TACTICS]: 100 });
      const unshielded = s.person(3, 'Unshielded', 31, 31);
      const aboutToDie = s.person(4, 'Low health', 32, 31);
      s.world.items.create(KATANA, { kind: 'equipped', parent: attacker.serial, layer: 1 });
      weave(shielded, ATTUNE_WEAPON);
      service<{ curseWeapon(who: Being): void }>('necromancy').curseWeapon(being(attacker));
      const combat = service<{ swingAt(from: Being, target: Being, share: number): void }>(
        'combat',
      );
      const swing = (target: Mobile): [lost: number, healed: number] => {
        attacker.hits = 20;
        const before = target.hits;
        withLuck(0, () => combat.swingAt(being(attacker), being(target), 1));
        return [before - target.hits, attacker.hits - 20];
      };
      assert.deepEqual(swing(shielded), [0, 0]);
      const [lost, healed] = swing(unshielded);
      assert.ok(lost >= 2);
      assert.equal(healed, Math.trunc(lost / 2));
      aboutToDie.hits = 4;
      assert.deepEqual(swing(aboutToDie), [4, 2]);
    });

    test(`Thunderstorm: ${strength ? 20 : 15} energy within ${3 + strength} tiles (focus ${strength})`, async () => {
      const { s, being, arcanist, weave } = await world('ml');
      const a = arcanist(1, 30, strength);
      const near = s.person(2, 'Near', 30 + 3 + strength, 30);
      const far = s.person(3, 'Far', 30 + 4 + strength, 30);
      // Criminals: a player's area spells pass over the innocent.
      being(near).setCriminal(true);
      being(far).setCriminal(true);
      const [nearHits, farHits] = [near.hits, far.hits];
      weave(a, THUNDERSTORM);
      assert.equal(nearHits - near.hits, strength ? 20 : 15);
      assert.equal(far.hits, farHits);
    });

    test(`Essence of Wind: ${strength ? 20 : 15} cold within ${5 + strength}, and slower for ${strength ? 10 : 5} seconds (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, sw } = await world('ml');
      const a = arcanist(1, 30, strength);
      const near = s.person(2, 'Near', 30 + 5 + strength, 30);
      being(near).setCriminal(true);
      const hits = near.hits;
      weave(a, ESSENCE_OF_WIND);
      assert.equal(hits - near.hits, strength ? 20 : 15);
      assert.deepEqual(being(near).data['laid essence of wind'], {
        castSpeed: -(strength + 1),
        swingSpeed: -2 * (strength + 1),
      });
      const left = sw().woven(being(near))[0]?.seconds ?? 0;
      assert.ok(left <= (strength ? 10 : 5) && left >= (strength ? 9 : 4), `${left}`);
      s.clock.advance((strength ? 10 : 5) * 1000 + 100);
      assert.equal(being(near).data['laid essence of wind'], undefined);
    });

    test(`Wildfire: ${strength ? 20 : 15} fire a second for ${strength ? 10 : 5} seconds within ${5 + strength} (focus ${strength})`, async () => {
      const { s, being, arcanist, weave } = await world('ml');
      const a = arcanist(1, 30, strength);
      const one = s.person(2, 'One', 40, 30);
      being(one).setCriminal(true);
      /** The harm they have been shown, every blow of it. */
      const dealt = (): number[] => s.packets(one, 0x0b).map((p) => p.readUInt16BE(5));
      weave(a, WILDFIRE, { x: 40, y: 32 });
      s.clock.advance(1050);
      assert.deepEqual(dealt(), [strength ? 20 : 15], 'a second later');
      s.clock.advance(20_000);
      // Every second for its time (or until they are dead), and no more.
      const [each, seconds] = strength ? [20, 10] : [15, 5];
      assert.deepEqual(dealt(), Array(Math.min(seconds, Math.ceil(one.hitsMax / each))).fill(each));
    });

    test(`Summon Fey and Fiend: ${1 + strength > 1 ? 'more with a focus' : 'one'}, for ${5 + 2 * strength} minutes (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, service } = await world('ml');
      const a = arcanist(1, 30, strength);
      weave(a, SUMMON_FEY);
      const pets = service<Pets>('pets');
      const fey = pets.petsOf(being(a));
      assert.equal(fey.length, strength ? 5 : 1, 'as many as the hands allow');
      assert.equal(fey[0]?.kind, 'arcanefey');
      assert.equal(fey[0]?.hitsMax, 20);
      s.clock.advance((5 + 2 * strength) * 60_000 + 2000);
      assert.equal(pets.petsOf(being(a)).length, 0, 'gone when their time is up');
      weave(a, SUMMON_FIEND);
      assert.equal(pets.petsOf(being(a))[0]?.kind, 'arcanefiend');
    });

    test(`Nature's Fury: serves nobody, for ${strength ? 40 : 30} seconds, its sting growing (focus ${strength})`, async () => {
      const { s, arcanist, weave } = await world('ml');
      const a = arcanist(1, 30, strength);
      weave(a, NATURES_FURY, { x: 33, y: 30 });
      const fury = s.creatureNear(a, 5);
      assert.ok(fury, 'called up');
      const handle = s.scripts.being(fury);
      assert.equal(handle.kind, 'naturefury');
      assert.equal(handle.masterSerial, undefined);
      s.clock.advance(5050);
      assert.equal(handle.weapon.damage[0], 7, 'a point more after five seconds');
      s.clock.advance((strength ? 40 : 30) * 1000);
      assert.equal(handle.gone, true);
    });

    test(`Reaper Form: fire down 25, the rest up ${5 + strength}, quicker and stronger by ${10 + strength}, walking (focus ${strength})`, async () => {
      const { being, arcanist, weave, service } = await world('ml');
      const a = arcanist(1, 30, strength);
      weave(a, REAPER_FORM);
      assert.equal(a.body, 0x11d);
      const more = 5 + strength;
      assert.deepEqual(being(a).resistMod('arcane form'), {
        fire: -25,
        physical: more,
        cold: more,
        poison: more,
        energy: more,
      });
      assert.deepEqual(being(a).data['laid arcane form'], {
        swingSpeed: 10 + strength,
        spellDamage: 10 + strength,
      });
      assert.equal(being(a).speed, 'walk');
      // A necromancer's form takes its place, and back.
      a.skills[NECROMANCY] = 1000;
      service<{ transform(c: Being, f: string): void }>('necromancy').transform(
        being(a),
        'lich form',
      );
      assert.equal(service<Transformations>('transformations').formOf(being(a)), 'lich form');
      assert.equal(being(a).resistMod('arcane form'), undefined);
      assert.equal(being(a).speed, 'normal');
      weave(a, REAPER_FORM);
      assert.equal(service<Transformations>('transformations').formOf(being(a)), 'reaper form');
      assert.equal(being(a).resistMod('necromancer form'), undefined);
      // Cast again, undone.
      weave(a, REAPER_FORM);
      assert.equal(a.body, 400);
    });

    test(`Reaper Form runs from Stygian Abyss, whose publish of April 2010 ended its walking (focus ${strength})`, async () => {
      const { being, arcanist, weave } = await world('sa');
      const a = arcanist(1, 30, strength);
      weave(a, REAPER_FORM);
      assert.equal(a.body, 0x11d);
      assert.equal(being(a).speed, 'normal');
    });

    test(`Ethereal Voyage: ${strength ? 27 : 17} seconds, not in a fight, five minutes after (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, service, minotaur } = await world('ml');
      const a = arcanist(1, 30, strength);
      weave(a, ETHEREAL_VOYAGE);
      assert.equal(a.body, 0x302);
      assert.ok(s.clilocs(a).includes(1074770));
      // Not again while it lasts.
      weave(a, ETHEREAL_VOYAGE);
      assert.ok(s.told(a).includes('This spell is already in effect.'));
      // A creature does not set upon the voyager.
      assert.notEqual(
        s.scripts.engine.forbidden('harm', being(minotaur(40, 40)), being(a)),
        undefined,
      );
      const spent = 2 * 5000 + (strength ? 27 : 17) * 1000;
      s.clock.advance(spent);
      assert.equal(service<Transformations>('transformations').formOf(being(a)), undefined);
      assert.ok(s.clilocs(a).includes(1074771));
      weave(a, ETHEREAL_VOYAGE);
      assert.ok(s.told(a).includes('You must wait before casting that spell again.'));
    });

    test(`Word of Death: chaos by skill, or 300 on a creature below ${strength * 5}% (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, minotaur } = await world('ml');
      const a = arcanist(1, 30, strength);
      const foe = s.person(2, 'Foe', 32, 30);
      foe.hits = foe.hitsMax;
      const hits = foe.hits;
      weave(a, WORD_OF_DEATH, foe);
      // The least of 120 / 5 to 120 / 3.
      assert.equal(hits - foe.hits, 24);
      const beast = minotaur(33, 31);
      beast.hits = Math.floor(beast.hitsMax * 0.2);
      weave(a, WORD_OF_DEATH, beast);
      assert.equal(being(beast).dead || being(beast).gone || beast.hits <= 0, strength === 5);
    });

    test(`Arcane Empowerment: ${strength ? 35 : 10} bonus, spell damage up ${strength ? 40 : 10}, heals the more (focus ${strength})`, async () => {
      const { being, arcanist, weave, sw } = await world('ml');
      const a = arcanist(1, 30, strength);
      weave(a, ARCANE_EMPOWERMENT);
      const power = sw()
        .woven(being(a))
        .find((one) => one.name === 'Arcane Empowerment');
      assert.equal(power?.amount, strength ? 35 : 10);
      assert.ok(Math.abs((power?.seconds ?? 0) - (strength ? 30 : 20)) <= 1);
      assert.deepEqual(being(a).data['laid arcane empowerment'], {
        spellDamage: strength ? 40 : 10,
      });
      assert.equal(sw().healBonus(being(a), 100), strength ? 145 : 120);
    });

    test(`Gift of Life: ${10 + strength} minutes, and life offered again at ${50 + strength}% (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, sw } = await world('ml');
      const a = arcanist(1, 30, strength);
      const other = s.person(2, 'Other', 31, 30);
      weave(a, GIFT_OF_LIFE, other);
      assert.ok(s.told(a).includes('You may only cast this spell on yourself or a bonded pet.'));
      weave(a, GIFT_OF_LIFE, a);
      assert.ok(s.clilocs(a).includes(1074774));
      assert.equal(
        sw()
          .woven(being(a))
          .find((one) => one.name === 'Gift of Life')?.seconds,
        (10 + strength) * 60,
      );
      s.combat.kill(a, other);
      s.clock.advance(4100);
      assert.ok(s.clilocs(a).includes(1074776), 'spent once offered');
      const gump = s.packets(a, 0xdd).at(-1) ?? s.packets(a, 0xb0).at(-1);
      assert.ok(gump, 'offered life');
    });

    test(`Dryad Allure: a humanoid charmed (${strength ? '90' : '80'}%), three hands, no bond or stable (focus ${strength})`, async () => {
      const { s, being, arcanist, weave, service, minotaur: humanoid } = await world('ml');
      const a = arcanist(1, 30, strength);
      const minotaur = humanoid(32, 30);
      // A roll under the chance charms it.
      weave(a, DRYAD_ALLURE, minotaur, strength ? 0.89 : 0.79);
      const pets = service<Pets>('pets');
      assert.deepEqual(
        pets.petsOf(being(a)).map((one) => one.serial),
        [minotaur.serial],
      );
      assert.equal(pets.slotsOf(being(minotaur)), 3);
      assert.ok(s.clilocs(a).includes(1074377));
      // One already charmed.
      weave(a, DRYAD_ALLURE, minotaur);
      // Three hands full: there is no room for another (asked before whether it is charmed already).
      assert.ok(s.told(a).includes('You have too many followers to control that creature.'));
      // A beast is not to be charmed.
      const b = arcanist(3, 40, strength, 40);
      const other = humanoid(41, 40);
      weave(b, DRYAD_ALLURE, other, 0.95);
      assert.ok(s.clilocs(b).includes(1074378), 'enraged');
    });
  }
});

describe('Spellweaving: what else it touches', () => {
  test('power scrolls raise Spellweaving from Mondain’s Legacy on', async () => {
    const source = await import('node:fs/promises').then((fs) =>
      fs.readFile(
        new URL('../scripts/game/features/champion-spawns/index.ts', import.meta.url),
        'utf8',
      ),
    );
    assert.match(source, /ML_SCROLL_SKILLS = \['Spellweaving'\]/);
    assert.match(source, /engine\.era\.atLeast\('ml'\) \? ML_SCROLL_SKILLS : \[\]/);
  });

  test('a named creature of Mondain’s Legacy may carry arcanists’ scrolls, none of the summonings', async () => {
    const { s } = await world('ml');
    const killer = s.person(1, 'K', 30, 30);
    const abscess = s.npcs.spawn('abscess', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(abscess);
    withLuck(0, () => s.combat.kill(abscess, killer));
    const corpse = s.scripts.engine
      .thingsNear(s.scripts.being(killer), 3)
      .find((thing) => thing.graphic === 0x2006);
    const scrolls =
      corpse?.contents().filter((thing) => thing.graphic >= 0x2d51 && thing.graphic <= 0x2d60) ??
      [];
    assert.ok(scrolls.length >= 1, 'one at least');
    assert.ok(scrolls.every((one) => one.graphic !== 0x2d57 && one.graphic !== 0x2d58));
  });

  test('Arcane Empowerment makes a summoning hardier and harder to dispel', async () => {
    const { s, being, arcanist, weave, service } = await world('ml');
    const a = arcanist(1, 30, 5);
    weave(a, ARCANE_EMPOWERMENT);
    weave(a, SUMMON_FIEND);
    const pets = service<Pets>('pets');
    const fiend = pets.petsOf(being(a))[0];
    assert.ok(fiend);
    assert.equal(fiend.hitsMax, Math.floor(55 * 1.35));
    // Seventy, and fifty more for a focus of five; a grandmaster mage, sure of it before, has no chance now.
    assert.deepEqual(pets.dispelNumbers(fiend), { difficulty: 120, focus: 20 });
    const mage = being(s.person(2, 'Mage', 31, 30, { [skill('Magery')]: 100 }));
    assert.equal(pets.dispelChance(mage, fiend), 0);
  });
});

/** The panel's actions and reads, over a scene's world. */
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

describe('Spellweaving: the panel and the API', () => {
  test('staff teach it and take it away, online or not; the character read says it, with the focus and what is on them', async () => {
    const { s, being, arcanist, weave, sw } = await world('ml');
    const a = arcanist(1, 30, 3);
    being(a).save('spellweaving', undefined);
    const api = panel(s);
    const act = async (body: object): Promise<string> =>
      String(
        await api.actions['/api/characters/spellweaving']!.run(
          { serial: a.serial, ...body },
          'boss',
        ),
      );
    assert.match(await act({ learned: true }), /has learnt Spellweaving/);
    assert.equal(sw().learned(being(a)), true);
    assert.ok(s.events.some((e) => e.type === 'spellweaving.learned' && e.data['by'] === 'boss'));
    assert.match(await act({ learned: true }), /knows Spellweaving already/);
    await assert.rejects(act({}), /learned/);
    weave(a, ARCANE_EMPOWERMENT);
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: String(a.serial) }),
    )) as {
      spellweaving: { learned: boolean; focus: { strength: number }; effects: { name: string }[] };
    };
    assert.equal(read.spellweaving.learned, true);
    assert.equal(read.spellweaving.focus.strength, 3);
    assert.deepEqual(
      read.spellweaving.effects.map((one) => one.name),
      ['Arcane Empowerment'],
    );
    assert.match(await act({ learned: false }), /has forgotten Spellweaving/);
    assert.ok(s.events.some((e) => e.type === 'spellweaving.forgotten'));
    // Out of the game: kept with the character.
    s.world.addCharacter({
      serial: 77,
      name: 'Offline',
      female: false,
      body: 400,
      hue: 0,
      map: 0,
      x: 30,
      y: 30,
      z: 0,
      direction: 0,
      str: 50,
      dex: 50,
      int: 50,
    });
    await api.actions['/api/characters/spellweaving']!.run({ serial: 77, learned: true }, 'boss');
    assert.equal(s.world.characters.get(77)?.props?.['spellweaving'], true);
  });

  test("refused before Mondain's Legacy, and the read says nothing of it", async () => {
    const { s } = await world('se');
    const a = s.person(1, 'A', 30, 30);
    const api = panel(s);
    await assert.rejects(
      Promise.resolve().then(() =>
        api.actions['/api/characters/spellweaving']!.run(
          { serial: a.serial, learned: true },
          'boss',
        ),
      ),
      (error: { status?: number }) => error.status === 409,
    );
    const read = (await api.reads['/api/character']!(
      'boss' as never,
      new URLSearchParams({ serial: '1' }),
    )) as {
      spellweaving: unknown;
    };
    assert.equal(read.spellweaving, null);
  });
});

describe("Spellweaving is not there before Mondain's Legacy", () => {
  test('no spells, no system, no focus, no scrolls in Samurai Empire', async () => {
    const { s, arcanist } = await world('se');
    for (let id = 601; id <= 616; id++) assert.equal(s.scripts.engine.spell(id), undefined);
    assert.equal(s.world.services.get('spellweaving'), undefined);
    assert.equal(s.scripts.engine.named('arcane focus')?.kind, undefined);
    assert.equal(s.scripts.engine.named('spellweaving book')?.kind, undefined);
    const a = arcanist(1, 30);
    s.magic.cast(a, THUNDERSTORM);
    assert.ok(s.told(a).includes('That spell is not available yet.'));
    // The necromancer's forms are kept as they were.
    assert.ok(s.world.services.get('transformations'));
  });
});
