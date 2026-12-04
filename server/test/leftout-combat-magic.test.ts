import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { BOOK_OF_BUSHIDO } from '../src/world/spellbook.ts';
import {
  DAMAGE_EATER_WEIGHT,
  propertyCount,
  totalWeight,
  type Holding,
} from '../scripts/game/crafting/_imbuing.ts';
import type { ImbuingService } from '../scripts/game/crafting/imbuing.ts';
import { CHAMPION_LOOT } from '../scripts/game/features/champion-spawns/_artifacts.ts';
import { BUFF_ICONS } from '../scripts/game/combat/_buff-icons.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * What the left-out audit of 4 December found for combat and magic: Magic
 * Reflection's pool from High Seas' Publish 69, Damage Eater in Imbuing from
 * Publish 75, Increased Karma Loss on a Necromancy spell's karma alone
 * (Publish 36) and on the Cast-Off Zombie Skin (Publish 60), the four spells
 * that restart the swing (Publish 92), Force of Nature's stun on every
 * twelfth blow (Publish 81), and Frenzied Whirlwind's Slowed icon.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, INSCRIPTION, RESIST, NECROMANCY, SPIRIT, BUSHIDO, MACE, TACTICS] = [
  'Magery',
  'Inscription',
  'Resisting Spells',
  'Necromancy',
  'Spirit Speak',
  'Bushido',
  'Mace Fighting',
  'Tactics',
].map(skill) as [number, number, number, number, number, number, number, number];
const MAGIC_ARROW = 5,
  MAGIC_REFLECTION = 36,
  PAIN_SPIKE = 109,
  CONFIDENCE = 402,
  COUNTER_ATTACK = 404;
const NECRO_BOOK = 0x2253;
const NECRO_REAGENTS = [0x0f78, 0x0f7d, 0x0f8a, 0x0f8e, 0x0f8f];
const GOLD_RING = 0x108a;
/** A weapon of the test's own: Frenzied Whirlwind its primary, Force of Nature its secondary. */
const STAFF = 0x13f8;
const FRENZIED_WHIRLWIND = 15,
  FORCE_OF_NATURE = 29;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // After the scripts are loaded, which set the era's catalogue of weapons.
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        STAFF,
        {
          skill: MACE,
          damage: [10, 20],
          speed: 33,
          aos: {
            damage: [15, 18],
            speed: 33,
            abilities: ['FrenziedWhirlwind', 'ForceOfNature'],
          },
        },
      ],
    ]),
  };
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const pack = (m: Mobile) => s.world.items.equippedOn(m.serial, 21);
  return { s, being, service, pack };
}

describe("Magic Reflection's pool, from High Seas' Publish 69", () => {
  test('in High Seas it turns a spell back from the pool, and lowers the most physical resistance', async () => {
    const { s, being } = await world('hs');
    const warded = s.person(1, 'Warded', 30, 30, {
      [MAGERY]: 100,
      [INSCRIPTION]: 100,
      [RESIST]: 20,
    });
    const caster = s.person(2, 'Caster', 32, 30, { [MAGERY]: 100 });
    withLuck(0, () => s.cast(warded, MAGIC_REFLECTION));
    assert.equal(being(warded).resistMod('magic reflection')?.physical, -15);
    assert.deepEqual(being(warded).data['laid magic reflection'], { physicalResistCap: -5 });
    withLuck(0, () => s.cast(caster, MAGIC_ARROW, warded));
    s.clock.advance(3000);
    assert.ok(s.clilocs(warded).includes(1149980), 'You reflect the incoming spell.');
    assert.equal(warded.hits, warded.hitsMax);
    assert.ok(caster.hits < caster.hitsMax, 'turned back on its caster');
  });

  test('in Stygian Abyss it turns nothing back, as from Age of Shadows', async () => {
    const { s, being } = await world('sa');
    const warded = s.person(1, 'Warded', 30, 30, {
      [MAGERY]: 100,
      [INSCRIPTION]: 100,
      [RESIST]: 20,
    });
    const caster = s.person(2, 'Caster', 32, 30, { [MAGERY]: 100 });
    withLuck(0, () => s.cast(warded, MAGIC_REFLECTION));
    assert.equal(being(warded).resistMod('magic reflection')?.physical, -20);
    assert.equal(being(warded).data['laid magic reflection'], undefined);
    withLuck(0, () => s.cast(caster, MAGIC_ARROW, warded));
    s.clock.advance(3000);
    assert.ok(warded.hits < warded.hitsMax, 'it lands');
    assert.equal(caster.hits, caster.hitsMax);
  });
});

describe("Damage Eater in Imbuing, from High Seas' Publish 75", () => {
  const holding = (eater: number, uncounted?: string[]): Holding => ({
    sort: 'jewel',
    properties: { eaterDamage: eater },
    resists: {},
    skills: {},
    slayer: undefined,
    ...(uncounted ? { uncounted } : {}),
  });

  test('it weighs 90 with a most of 6, and a 9 over the most weighs 135', () => {
    assert.deepEqual(DAMAGE_EATER_WEIGHT, [90, 6]);
    assert.equal(totalWeight(holding(6)), 90);
    assert.equal(totalWeight(holding(9)), 135);
    assert.equal(propertyCount(holding(6)), 1);
  });

  test('uncounted, it neither weighs nor counts among the five', () => {
    assert.equal(totalWeight(holding(6, ['eaterDamage'])), 0);
    assert.equal(propertyCount(holding(6, ['eaterDamage'])), 0);
  });

  for (const [era, weight] of [
    ['sa', 0],
    ['hs', 90],
    ['ej', 90],
  ] as const)
    test(`a ring of 6 Damage Eater weighs ${weight} in ${era}`, async () => {
      const { s, service } = await world(era);
      const m = s.person(1, 'P', 30, 30);
      const ring: Thing = s.scripts.thing(s.give(m, GOLD_RING));
      ring.set('properties', { eaterDamage: 6 });
      assert.equal(service<ImbuingService>('imbuing').weightOf(ring), weight);
    });
});

describe('Increased Karma Loss, on the karma a Necromancy spell costs (Publish 36)', () => {
  async function necromancer(era: EraKey, worn: number) {
    const w = await world(era);
    const { s, being, pack } = w;
    const n = s.person(1, 'N', 30, 30, { [NECROMANCY]: 100, [SPIRIT]: 100 });
    const book = s.world.items.create(NECRO_BOOK, {
      kind: 'container',
      parent: pack(n)?.serial ?? 0,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, { spells: 'ffff' });
    for (const reagent of NECRO_REAGENTS)
      s.world.items.create(
        reagent,
        { kind: 'container', parent: pack(n)?.serial ?? 0, x: 2, y: 2 },
        10,
      );
    n.mana = n.manaMax = 100;
    if (worn > 0) {
      const ring = s.scripts.thing(s.give(n, GOLD_RING));
      ring.set('properties', { increasedKarmaLoss: worn });
      assert.ok(being(n).putOn(ring, 8));
    }
    being(n).save('karma', 0);
    return { ...w, n };
  }
  const fameOf = (s: Awaited<ReturnType<typeof world>>['s']) =>
    s.world.services.get('fame') as unknown as {
      karmaOf(who: Being): number;
      awardKarma(who: Being, offset: number, tell?: boolean): void;
    };

  test("from Mondain's Legacy a Pain Spike costs 5% more karma; another loss costs no more", async () => {
    const { s, being, n } = await necromancer('ml', 5);
    const target = s.person(2, 'T', 31, 30);
    withLuck(0.99, () => s.cast(n, PAIN_SPIKE, target));
    // Ninety, and a twentieth more: 94.
    assert.equal(fameOf(s).karmaOf(being(n)), -94);
    being(n).save('karma', 0);
    fameOf(s).awardKarma(being(n), -100, false);
    assert.equal(fameOf(s).karmaOf(being(n)), -100);
  });

  test("without it, or before Mondain's Legacy, a Pain Spike costs ninety", async () => {
    for (const [era, worn] of [
      ['ml', 0],
      ['se', 5],
    ] as const) {
      const { s, being, n } = await necromancer(era, worn);
      const target = s.person(2, 'T', 31, 30);
      withLuck(0.99, () => s.cast(n, PAIN_SPIKE, target));
      assert.equal(fameOf(s).karmaOf(being(n)), -90, `${era} ${worn}`);
    }
  });

  test('the Cast-Off Zombie Skin has 5% Increased Karma Loss (Publish 60)', () => {
    const skin = CHAMPION_LOOT['primeval lich']?.unique?.find(
      (one) => one.key === 'cast off zombie skin',
    );
    assert.equal(skin?.properties?.['increasedKarmaLoss'], 5);
  });
});

describe("the spells that restart the swing, from Time of Legends' Publish 92", () => {
  async function samurai(era: EraKey) {
    const w = await world(era);
    const { s, pack, service } = w;
    const m = s.person(1, 'S', 30, 30, { [BUSHIDO]: 100 });
    s.world.items.create(BOOK_OF_BUSHIDO, {
      kind: 'container',
      parent: pack(m)?.serial ?? 0,
      x: 1,
      y: 1,
    });
    m.mana = m.manaMax = 100;
    const fight = service<{ resetSwing(who: Being): void }>('combat');
    const reset: number[] = [];
    const own = fight.resetSwing;
    fight.resetSwing = (who: Being) => {
      reset.push(who.serial);
      own(who);
    };
    return { ...w, m, reset };
  }

  test('Confidence restarts it in Time of Legends; Counter Attack does not', async () => {
    const { s, m, reset } = await samurai('tol');
    s.cast(m, CONFIDENCE);
    s.clock.advance(1000);
    assert.deepEqual(reset, [m.serial]);
    s.clock.advance(3000);
    s.cast(m, COUNTER_ATTACK);
    s.clock.advance(1000);
    assert.deepEqual(reset, [m.serial]);
  });

  test('before Time of Legends Confidence does not', async () => {
    const { s, m, reset } = await samurai('hs');
    s.cast(m, CONFIDENCE);
    s.clock.advance(1000);
    assert.deepEqual(reset, []);
  });

  test('a restarted swing waits a whole blow before the next', async () => {
    const { s, service } = await world('tol');
    const a = s.person(1, 'A', 30, 30, { [MACE]: 100, [TACTICS]: 100 });
    const b = s.person(2, 'B', 31, 30);
    b.hits = b.hitsMax = 500;
    const fight = service<{
      attack(a: Being, t: Being): boolean;
      resetSwing(who: Being): void;
    }>('combat');
    withLuck(0, () => {
      fight.attack(s.scripts.being(a), s.scripts.being(b));
      // The first blow, at once.
      s.clock.advance(100);
      const hits = b.hits;
      assert.ok(hits < 500, 'the first blow');
      // A blow is under two seconds unarmed at this dexterity; restart it each half second, and none comes.
      for (let i = 0; i < 12; i++) {
        s.clock.advance(500);
        fight.resetSwing(s.scripts.being(a));
      }
      assert.equal(b.hits, hits, 'no blow while it keeps restarting');
      s.clock.advance(5000);
      assert.ok(b.hits < hits, 'left alone, it swings again');
    });
  });
});

describe("Force of Nature's stun, from High Seas' Publish 81", () => {
  async function fighters(era: EraKey) {
    const w = await world(era);
    const { s, being, service } = w;
    const a = s.person(1, 'A', 30, 30, { [MACE]: 90, [TACTICS]: 90 });
    s.world.items.create(STAFF, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.mana = a.manaMax = 200;
    const b = s.person(2, 'B', 31, 30);
    b.hits = b.hitsMax = 5000;
    const specials = service<{
      choose(who: Being, index: number): void;
      landed(attacker: Being, target: Being, weapon: unknown, dealt: number): boolean;
      handsChanged?(who: Being): void;
    }>('weapon-abilities');
    const blow = (): void => void specials.landed(being(a), being(b), being(a).weapon, 1);
    return { ...w, a, b, specials, blow };
  }

  test('the twelfth blow, the first being the one that laid it, stuns for two seconds', async () => {
    const { s, being, a, b, specials, blow } = await fighters('hs');
    specials.choose(being(a), FORCE_OF_NATURE);
    blow();
    assert.ok(s.clilocs(a).includes(1074374), 'the force of nature');
    for (let i = 2; i <= 11; i++) blow();
    assert.equal(being(b).paralyzed, false);
    blow();
    assert.equal(being(b).paralyzed, true);
    assert.ok(s.clilocs(a).includes(1004013), 'You successfully stun your opponent!');
    assert.ok(s.clilocs(b).includes(1004014), 'You have been stunned!');
    s.clock.advance(2100);
    assert.equal(being(b).paralyzed, false, 'two seconds');
  });

  test('a target of 90 Resisting Spells is stunned one second; taking up a weapon begins the count again', async () => {
    const { s, being, a, b, specials, blow } = await fighters('hs');
    being(b).setSkill('Resisting Spells', 90);
    specials.choose(being(a), FORCE_OF_NATURE);
    blow();
    for (let i = 2; i <= 6; i++) blow();
    specials.handsChanged?.(being(a));
    for (let i = 1; i <= 11; i++) blow();
    assert.equal(being(b).paralyzed, false, 'the count began again');
    blow();
    assert.equal(being(b).paralyzed, true);
    s.clock.advance(1100);
    assert.equal(being(b).paralyzed, false, 'one second');
  });

  test("in Mondain's Legacy there is no stun, and it costs forty", async () => {
    const { being, a, b, specials, blow } = await fighters('ml');
    specials.choose(being(a), FORCE_OF_NATURE);
    blow();
    // Forty before High Seas, five less for two hundred in the fighting skills.
    assert.equal(a.mana, 200 - 35);
    for (let i = 2; i <= 24; i++) blow();
    assert.equal(being(b).paralyzed, false);
  });
});

describe("Frenzied Whirlwind's Slowed icon, from High Seas", () => {
  for (const [era, seconds] of [
    ['hs', 4],
    ['tol', 2],
  ] as const)
    test(`in ${era} the player slowed is shown it for the slow's time`, async () => {
      const { s, being, service } = await world(era);
      const a = s.person(1, 'A', 30, 30, { [MACE]: 120, [TACTICS]: 120, [BUSHIDO]: 120 });
      s.world.items.create(STAFF, { kind: 'equipped', parent: a.serial, layer: 2 });
      a.mana = a.manaMax = 200;
      const b = s.person(2, 'B', 31, 30);
      b.hits = b.hitsMax = 5000;
      // A criminal, whom a whirlwind does not pass over.
      being(b).setCriminal(true);
      const specials = service<{
        choose(who: Being, index: number): void;
        landed(attacker: Being, target: Being, weapon: unknown, dealt: number): boolean;
      }>('weapon-abilities');
      specials.choose(being(a), FRENZIED_WHIRLWIND);
      withLuck(0, () => specials.landed(being(a), being(b), being(a).weapon, 1));
      const shown = being(b).buffs.find((one) => one.icon === BUFF_ICONS.slowed.icon);
      assert.ok(shown, 'Slowed');
      assert.deepEqual([shown.title, shown.secondary, shown.seconds], [1153804, 1152144, seconds]);
    });

  test("in Mondain's Legacy the player is slowed with no icon", async () => {
    const { s, being, service } = await world('ml');
    const a = s.person(1, 'A', 30, 30, { [MACE]: 120, [TACTICS]: 120, [BUSHIDO]: 120 });
    s.world.items.create(STAFF, { kind: 'equipped', parent: a.serial, layer: 2 });
    a.mana = a.manaMax = 200;
    const b = s.person(2, 'B', 31, 30);
    being(b).setCriminal(true);
    const specials = service<{
      choose(who: Being, index: number): void;
      landed(attacker: Being, target: Being, weapon: unknown, dealt: number): boolean;
    }>('weapon-abilities');
    specials.choose(being(a), FRENZIED_WHIRLWIND);
    withLuck(0, () => specials.landed(being(a), being(b), being(a).weapon, 1));
    // It came off: thirty before High Seas, ten less for three hundred in the fighting skills.
    assert.equal(a.mana, 200 - 20);
    assert.equal(
      being(b).buffs.some((one) => one.icon === BUFF_ICONS.slowed.icon),
      false,
    );
  });
});
