import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, system, type Being, type StrikeOptions } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { NECROMANCER_SPELLBOOK, RUNE, scrollSpell } from '../src/world/spellbook.ts';
import { scene, withLuck } from './support/scene.ts';

/** Magery and Necromancy from Samurai Empire on, with Age of Shadows beside them where they differ. */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, EVAL, NECROMANCY, SPIRIT_SPEAK] = [
  'Magery',
  'Evaluating Intelligence',
  'Necromancy',
  'Spirit Speak',
].map(skill) as [number, number, number, number];
const NECRO_REAGENTS = [0x0f78, 0x0f7d, 0x0f8a, 0x0f8e, 0x0f8f];
const [HEAL, PARALYZE, BLADE_SPIRITS, GATE, POLYMORPH] = [4, 38, 33, 52, 56];
const [POISON_STRIKE, EXORCISM] = [110, 117];

interface MagicRules {
  strike(
    caster: Being,
    target: Being,
    base: number,
    options: StrikeOptions,
    resisted: () => boolean,
  ): { amount: number };
}
interface Pets {
  slotsOf(creature: Being): number;
  summon(caster: Being, kind: string, seconds: number, options?: { wild?: boolean }): Being;
}

async function world(era: EraKey, halveSpells = false) {
  const s = scene();
  // A shard's rule that halves every spell's harm, as Feint and Block take their share of it.
  if (halveSpells)
    s.scripts.builtin(
      system('test-halving', ({ adjust }) =>
        adjust('spellDamage', (_caster, _target, damage) => damage / 2),
      ),
    );
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(
    creature('orc', {
      name: 'an orc',
      bodies: [17],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const rules = s.world.services.get('magic-rules') as unknown as MagicRules;
  /** A master necromancer with a full book and reagents. */
  const necromancer = (serial: number, x: number): Mobile => {
    const m = s.person(serial, `N${serial}`, x, 30, { [NECROMANCY]: 100, [SPIRIT_SPEAK]: 100 });
    const pack = s.world.items.equippedOn(m.serial, 21)!;
    const book = s.world.items.create(NECROMANCER_SPELLBOOK, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(book, { spells: '1ffff' });
    for (const reagent of NECRO_REAGENTS)
      s.world.items.create(reagent, { kind: 'container', parent: pack.serial, x: 2, y: 2 }, 10);
    m.mana = m.manaMax = 100;
    return m;
  };
  /** Something someone holds in hand, as the client's layer one. */
  const hold = (mobile: Mobile, graphic: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer: 1 });
  return { s, being, rules, necromancer, hold };
}

describe('Magery and Necromancy from Samurai Empire on', () => {
  test('Heal mends half as much again on another, not on oneself; as it was in Age of Shadows', async () => {
    for (const [era, other] of [
      ['aos', 9],
      ['se', 13],
    ] as const) {
      const { s } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
      const friend = s.person(2, 'Friend', 31, 30);
      friend.hits = 10;
      mage.hits = 10;
      // A twelfth of a hundred Magery, and one for the dice.
      withLuck(0, () => s.cast(mage, HEAL, friend));
      assert.equal(friend.hits, 10 + other, `${era}: on another`);
      s.clock.advance(2000);
      withLuck(0, () => s.cast(mage, HEAL, mage));
      assert.equal(mage.hits, 10 + 9, `${era}: on oneself`);
    }
  });

  test('Paralyze loses its two seconds more from Samurai Empire on', async () => {
    for (const [era, held] of [
      ['aos', true],
      ['se', false],
    ] as const) {
      const { s } = await world(era);
      const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100, [EVAL]: 100 });
      const foe = s.person(2, 'Foe', 31, 30);
      withLuck(0, () => s.cast(mage, PARALYZE, foe));
      assert.equal(foe.paralyzed, true, era);
      // Ten seconds by Evaluating Intelligence; twelve in Age of Shadows.
      s.clock.advance(11_000);
      assert.equal(foe.paralyzed, held, `${era}: still held after eleven seconds`);
    }
  });

  test('Faster Casting shortens a necromancer’s spell from Samurai Empire on, not before', async () => {
    for (const [era, ready] of [
      ['aos', false],
      ['se', true],
    ] as const) {
      const { s, being, necromancer } = await world(era);
      const necro = necromancer(1, 30);
      s.person(2, 'Foe', 31, 30);
      being(necro).data['laid test'] = { castSpeed: 2 };
      s.clock.advance(2000);
      s.magic.cast(necro, POISON_STRIKE);
      // A second and a half, less half a second for two steps.
      s.clock.advance(1100);
      assert.equal(necro.targetRequest !== undefined, ready, era);
    }
  });

  test('Spell Damage Increase counts for fifteen at most between players, and a spellbook slayer has its say', async () => {
    const { s, being, rules, hold } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30, { [EVAL]: 100 });
    const player = s.person(2, 'Player', 31, 30);
    const orc = s.npcs.spawn('orc', { map: 0, x: 32, y: 30, z: 0 }, 0)!;
    being(mage).data['laid test'] = { spellDamage: 50 };
    const strike = (target: Mobile): number =>
      rules.strike(being(mage), being(target), 20, {}, () => false).amount;
    // Twenty, scaled by 120% for Evaluating Intelligence, then by 100 + 10 (intelligence) + SDI.
    assert.equal(strike(player), Math.trunc((((2000 * 120) / 100) * 125) / 100 / 100));
    assert.equal(strike(orc), Math.trunc((((2000 * 120) / 100) * 160) / 100 / 100));
    // A spellbook in hand that slays orcs: three times as hard on one.
    const book = hold(mage, 0x0efa);
    s.world.items.setData(book, { ...book.data, props: { slayer: 'orc slaying' } });
    assert.equal(strike(orc), Math.trunc((((((2000 * 120) / 100) * 160) / 100) * 3) / 100));

    // In Age of Shadows neither.
    const aos = await world('aos');
    const mage2 = aos.s.person(1, 'Mage', 30, 30, { [EVAL]: 100 });
    const player2 = aos.s.person(2, 'Player', 31, 30);
    aos.being(mage2).data['laid test'] = { spellDamage: 50 };
    assert.equal(
      aos.rules.strike(aos.being(mage2), aos.being(player2), 20, {}, () => false).amount,
      Math.trunc((((2000 * 120) / 100) * 160) / 100 / 100),
    );
  });

  test('summons: blade spirits and a vortex take two hands, blade spirits twice the life and three times the casting', async () => {
    const { s, being } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const pets = s.world.services.get('pets') as unknown as Pets;
    const spirits = pets.summon(being(mage), 'blade spirits', 60, { wild: true });
    const vortex = pets.summon(being(mage), 'energy vortex', 60, { wild: true });
    assert.equal(pets.slotsOf(spirits), 2);
    assert.equal(pets.slotsOf(vortex), 2);
    assert.equal(spirits.hitsMax, 160);
    // Blade Spirits: two seconds as any fifth-circle spell, three times over, less the tenth it begins early by.
    // Cast far from the spirits, which go for whoever is nearest.
    const caster = s.person(3, 'Caster', 90, 90, { [MAGERY]: 100 });
    s.clock.advance(2000);
    s.magic.cast(caster, BLADE_SPIRITS);
    s.clock.advance(5000);
    assert.equal(caster.targetRequest, undefined, 'still casting after five seconds');
    s.clock.advance(1000);
    assert.ok(caster.targetRequest, 'ready after six');

    const aos = await world('aos');
    const pets2 = aos.s.world.services.get('pets') as unknown as Pets;
    const mage2 = aos.s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const old = pets2.summon(aos.being(mage2), 'blade spirits', 60, { wild: true });
    assert.deepEqual([pets2.slotsOf(old), old.hitsMax], [1, 80]);
    // Before SE, as ServUO has them: a vortex of 70 hits and one hand, a daemon of five.
    const oldVortex = pets2.summon(aos.being(mage2), 'energy vortex', 60, { wild: true });
    assert.deepEqual([pets2.slotsOf(oldVortex), oldVortex.hitsMax], [1, 70]);
    assert.equal(pets2.slotsOf(pets2.summon(aos.being(mage2), 'summoned daemon', 60)), 5);
    assert.equal(pets.slotsOf(pets.summon(being(mage), 'summoned daemon', 60)), 4);
    assert.equal(vortex.hitsMax, 140);
    // Blade Spirits five times its circle's two seconds in AOS, less the tenth it begins early by.
    const aosCaster = aos.s.person(3, 'Caster', 90, 90, { [MAGERY]: 100 });
    aos.s.clock.advance(2000);
    aos.s.magic.cast(aosCaster, BLADE_SPIRITS);
    aos.s.clock.advance(9500);
    assert.equal(aosCaster.targetRequest, undefined, 'still casting after nine and a half seconds');
    aos.s.clock.advance(1000);
    assert.ok(aosCaster.targetRequest, 'ready after ten and a half');
  });

  test('more than six summoned spirits and vortices together: the rest are sent back', async () => {
    const { s, being } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30);
    const pets = s.world.services.get('pets') as unknown as Pets;
    const made = Array.from({ length: 8 }, () =>
      pets.summon(being(mage), 'blade spirits', 600, { wild: true }),
    );
    s.clock.advance(3000);
    assert.equal(made.filter((one) => !one.gone).length, 6);
  });

  test('a gate is not opened where one stands already', async () => {
    const { s } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    const rune = s.give(mage, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'Field' });
    withLuck(0, () => s.cast(mage, GATE, rune));
    s.clock.advance(1500);
    const second = withLuck(0, () => s.cast(mage, GATE, rune));
    assert.ok(second.includes('There is already a gate there.'), second.join(' | '));
  });

  test("Polymorph's window is the new one, a picture for each shape", async () => {
    const { s } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30, { [MAGERY]: 100 });
    s.clock.advance(2000);
    s.magic.cast(mage, POLYMORPH);
    const window = [...s.packets(mage, 0xb0), ...s.packets(mage, 0xdd)].at(-1);
    assert.ok(window, 'a window');
    const [serial, open] = [...mage.gumps.entries()].at(-1)!;
    assert.ok(open);
    // The first shape's button: a chicken.
    s.answer(mage, serial, open.typeId, 2);
    withLuck(0, () => s.clock.advance(3000));
    assert.equal(mage.body, 0xd0, 'a chicken');
  });

  test('Exorcism: a necromancer of grandmaster Spirit Speak at a champion spawn sends ghosts to a shrine, for no karma', async () => {
    const { s, being, necromancer } = await world('se');
    assert.equal(scrollSpell(0x2270), EXORCISM);
    const spawns = s.world.services.get('champion-spawns') as unknown as { generate(): number };
    assert.ok(spawns.generate() > 0);
    // The Fire dungeon's spawn, on Felucca.
    const necro = necromancer(1, 5814);
    s.world.relocate(necro, { map: 0, x: 5816, y: 1350, z: 0 });
    const ghost = s.person(2, 'Ghost', 5818, 1352);
    s.combat.kill(ghost, necro);
    for (const corpse of s.scripts.engine.corpses()) corpse.remove();
    const fame = s.world.services.get('fame') as unknown as { karmaOf(who: Being): number };
    const karma = fame.karmaOf(being(necro));
    s.clock.advance(2000);
    necro.mana = necro.manaMax;
    s.magic.cast(necro, EXORCISM);
    withLuck(0, () => s.clock.advance(2500));
    assert.deepEqual([ghost.map, ghost.x, ghost.y], [0, 4220, 563], 'the nearest shrine');
    assert.equal(fame.karmaOf(being(necro)), karma, 'no karma lost');

    // Away from a spawn it will not be begun.
    s.world.relocate(necro, { map: 0, x: 100, y: 100, z: 0 });
    s.clock.advance(2000);
    s.magic.cast(necro, EXORCISM);
    assert.ok(s.told(necro).includes('You are not in a valid exorcism region.'));
  });

  test('Recall from a runebook needs no Magery from Samurai Empire on', async () => {
    const { s, being } = await world('se');
    const mage = s.person(1, 'Mage', 30, 30);
    const rune = s.give(mage, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'Field' });
    const book = s.give(mage, 0x22c5);
    const magic = s.world.services.get('magic') as unknown as {
      cast(caster: Being, id: number, scroll?: unknown, options?: object): void;
    };
    s.world.items.setData(book, { props: { charges: 3 } });
    s.clock.advance(2000);
    // As a runebook casts: from its charges, aimed at the rune.
    magic.cast(being(mage), 32, undefined, {
      charged: s.scripts.thing(book),
      at: { thing: s.scripts.thing(rune) },
    });
    withLuck(0.99, () => s.clock.advance(3000));
    assert.deepEqual([mage.x, mage.y], [20, 20], 'recalled with no Magery at all');
  });
  test('Wither and Poison Strike are a spell’s harm, which Feint and Block lessen; Pain Spike is not', async () => {
    const { s, being, necromancer } = await world('se', true);
    const necro = necromancer(1, 30);
    const foe = s.person(2, 'Foe', 31, 30);
    // A criminal: Wither passes over the innocent.
    being(foe).setCriminal(true);
    const whole = foe.hits;
    // Thirty, by Spirit Speak (300 + 1000) / 1000: 39; halved, 19.
    withLuck(0, () => s.cast(necro, 115));
    assert.equal(whole - foe.hits, 19);
    s.clock.advance(2000);
    const before = foe.hits;
    // Pain Spike goes through everything: (100 - 0) / 10 + 18 = 28, unhalved (less a point mended while it is cast); halved it would be 14.
    withLuck(0, () => s.cast(necro, 109, foe));
    assert.ok(before - foe.hits >= 27, String(before - foe.hits));
  });
});
