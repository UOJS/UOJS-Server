import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, StrikeOptions } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, EVAL, RESIST, POISONING, INSCRIPTION] = [
  'Magery',
  'Evaluating Intelligence',
  'Resisting Spells',
  'Poisoning',
  'Inscription',
].map(skill) as [number, number, number, number, number];
const PLATE_CHEST = 0x1415;

interface Rules {
  castSeconds(caster: Being, circle: number): number;
  disturbed(who: Being, circle: number): boolean;
  afterDisturbSeconds(progress: number): number;
  delaySeconds(): number;
  strike(
    caster: Being,
    target: Being,
    base: number,
    options: StrikeOptions,
    resisted: () => boolean,
  ): { amount: number; kinds?: object };
  statChange(
    curse: boolean,
    caster: Being,
    target: Being,
    stat: 'str' | 'dex' | 'int',
  ): { offset: number; seconds: number };
  poisonLevel(caster: Being, target: Being): number;
  drain(
    caster: Being,
    target: Being,
    toCaster: boolean,
    resistChance: number,
    resisted: () => boolean,
  ): void;
  cureFactor(level: number, arch: boolean): number;
}

/** A world in Age of Shadows, with plate that has that era's resistances. */
async function aos() {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    armor: new Map([...s.world.content.armor, [PLATE_CHEST, 40]]),
    resists: new Map([[PLATE_CHEST, { physical: 5, fire: 3, cold: 2, poison: 3, energy: 2 }]]),
  };
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const rules = s.world.services.get('magic-rules') as unknown as Rules;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const mage = (serial: number, x: number, extra: Record<number, number> = {}): Mobile =>
    s.person(serial, `M${serial}`, x, 30, { [MAGERY]: 100, [EVAL]: 100, ...extra });
  /** Casts and aims as a quick hand would, however long the era's casting takes. */
  const cast = (caster: Mobile, spell: number, at?: Mobile | { x: number; y: number }): void => {
    s.clock.advance(2000);
    caster.mana = caster.manaMax;
    s.magic.cast(caster, spell);
    for (let waited = 0; waited < 4000 && !(at && caster.targetRequest); waited += 50)
      s.clock.advance(50);
    if (at && caster.targetRequest) s.pick(caster, at);
  };
  return { s, rules, being, mage, cast };
}

describe('magic by the rules of Age of Shadows', () => {
  test('a second to cast the first circle and a quarter more for each after; Protection slows it, and no blow breaks it', async () => {
    const { rules, being, mage } = await aos();
    const m = being(mage(1, 30));
    assert.deepEqual(
      [rules.castSeconds(m, 1), rules.castSeconds(m, 8)].map((n) => Math.round(n * 100) / 100),
      [0.9, 2.65],
    );
    assert.deepEqual(
      [rules.disturbed(m, 1), rules.afterDisturbSeconds(0.5), rules.delaySeconds()],
      [true, 0, 1],
    );
    m.setResistMod('protection', { physical: -15 });
    assert.deepEqual(
      [Math.round(rules.castSeconds(m, 1) * 100) / 100, rules.disturbed(m, 4)],
      [1.4, false],
    );
  });

  test("a spell's damage is raised by Evaluating Intelligence, intelligence and Inscription, then reduced by the kind of harm it is", async () => {
    const { s, rules, being, mage, cast } = await aos();
    const caster = mage(1, 30);
    // At a hundred Evaluating Intelligence and a hundred intelligence: 120 per cent, then 110.
    assert.equal(
      rules.strike(being(caster), being(caster), 11, { kinds: { fire: 100 } }, () => false).amount,
      14,
    );
    caster.skills[INSCRIPTION] = 1000;
    assert.equal(rules.strike(being(caster), being(caster), 11, {}, () => false).amount, 15);
    assert.equal(
      rules.strike(being(caster), being(caster), 30, { scaled: false }, () => false).amount,
      30,
    );
    caster.skills[INSCRIPTION] = 0;

    // A Magic Arrow in the game: 11 to 14 fire, at the least of it; a second late; plate's three fire resistance takes it to 13.
    const target = s.person(2, 'T', 33, 30);
    s.world.items.create(PLATE_CHEST, { kind: 'equipped', parent: target.serial, layer: 13 });
    const before = target.hits;
    withLuck(0, () => {
      cast(caster, 5, target);
      s.clock.advance(500);
      assert.equal(target.hits, before, 'it lands a second late');
      s.clock.advance(600);
    });
    assert.equal(before - target.hits, 13);
  });

  test("blessings and curses are a share of the target's own stats, for a second and a fifth for each point of Evaluating Intelligence", async () => {
    const { s, rules, being, mage } = await aos();
    const caster = being(mage(1, 30));
    const target = s.person(2, 'T', 31, 30, { [RESIST]: 50 });
    // Eleven per cent of 60 strength to bless; eighteen less five to curse. The share is what the icon shows, from Mondain's Legacy on.
    assert.deepEqual(rules.statChange(false, caster, being(target), 'str'), {
      offset: 7,
      seconds: 121,
      percent: 11,
    });
    assert.deepEqual(rules.statChange(true, caster, being(target), 'str').offset, 8);
  });

  test('poison by Magery and Poisoning halved together, and only from two paces; Mana Drain gives back what it took', async () => {
    const { s, rules, being, mage } = await aos();
    const caster = mage(1, 30, { [POISONING]: 100 });
    const near = s.person(2, 'N', 32, 30);
    const far = s.person(3, 'F', 34, 30);
    assert.deepEqual(
      [rules.poisonLevel(being(caster), being(near)), rules.poisonLevel(being(caster), being(far))],
      [3, 0],
    );
    near.mana = near.manaMax;
    rules.drain(being(caster), being(near), false, 0, () => false);
    assert.equal(near.mana, 0, 'forty and a hundred more is more than there was');
    near.mana = 50;
    rules.drain(being(caster), being(near), false, 0, () => false);
    assert.equal(near.mana, 50, 'none from someone already drained');
    s.clock.advance(5100);
    assert.equal(near.mana, near.manaMax);
    assert.deepEqual(
      [rules.cureFactor(1, false), rules.cureFactor(4, false), rules.cureFactor(4, true)],
      [3300, 3100, 1750],
    );
  });

  test('the wards are on until cast again, changing resistances; Magic Reflection turns nothing back', async () => {
    const { being, mage, cast } = await aos();
    const caster = mage(1, 30, { [INSCRIPTION]: 100 });
    cast(caster, 7);
    assert.deepEqual(being(caster).resists, {
      physical: 20,
      fire: -5,
      cold: -5,
      poison: -5,
      energy: -5,
    });
    cast(caster, 7);
    assert.deepEqual(being(caster).resists, {
      physical: 0,
      fire: 0,
      cold: 0,
      poison: 0,
      energy: 0,
    });
    cast(caster, 15);
    assert.deepEqual(
      [being(caster).resists.physical, being(caster).skill('Resisting Spells')],
      [-10, -30],
    );
    cast(caster, 36);
    assert.deepEqual(being(caster).resists, {
      physical: -30,
      fire: 10,
      cold: 10,
      poison: 10,
      energy: 10,
    });
    assert.equal(being(caster).wards.magicReflect, 0);
  });

  test('Paralyze holds for a tenth of what Evaluating Intelligence wins, and two seconds more; three times as long for a creature', async () => {
    const { s, being, mage, cast } = await aos();
    const caster = mage(1, 30);
    const target = s.person(2, 'T', 32, 30, { [RESIST]: 50 });
    cast(caster, 38, target);
    assert.ok(being(target).paralyzed);
    s.clock.advance(6900);
    assert.ok(being(target).paralyzed, 'held for seven seconds');
    s.clock.advance(300);
    assert.equal(being(target).paralyzed, false);
  });

  test('poison bites harder and longer, and as poison, which poison resistance reduces', async () => {
    const { s, being } = await aos();
    const p = s.person(1, 'P', 30, 30);
    p.hitsMax = p.hits = 100;
    s.world.items.create(PLATE_CHEST, { kind: 'equipped', parent: p.serial, layer: 13 });
    assert.equal(being(p).poison(0), true);
    s.clock.advance(3050);
    // One and seven and a half per cent of a hundred is eight; three per cent of that is resisted, which leaves seven.
    assert.equal(p.hits, 93);
  });

  test('a fire field burns as fire and spares whoever laid it, for a quarter of fifteen and a fifth of Magery in tenths', async () => {
    const { s, being, mage, cast } = await aos();
    const caster = mage(1, 30);
    cast(caster, 28, { x: 30, y: 33 });
    const piece = s.world.items.at(0, 30, 33).find((item) => item.data?.field?.kind === 'fire');
    assert.ok(piece, 'a field was laid');
    const victim = s.person(2, 'V', 31, 33);
    // A criminal: a player's field passes over the innocent.
    being(victim).setCriminal(true);
    const before = victim.hits;
    s.world.relocate(victim, { x: 30, y: 33, z: 0 });
    s.clock.advance(1100);
    assert.ok(victim.hits < before, 'it burns');
    const self = being(caster);
    s.world.relocate(caster, { x: 30, y: 33, z: 0 });
    const mine = caster.hits;
    s.clock.advance(2100);
    assert.equal(self.hits, mine, 'it spares its maker');
  });
});
