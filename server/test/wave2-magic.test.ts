import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { EraKey } from '../src/world/eras.ts';
import { RUNE } from '../src/world/spellbook.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  reflectsMensSpells,
  reflectsSpells,
  takesSpellHarm,
} from '../scripts/game/magic/_spell-wards.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Magic's later rules: a creature's own say in the spells cast at it, Magic
 * Reflection's pool, a creature's spell that never fails, the Remove Trap
 * spell's one kind of trap, a book of runes open before its reader, and a
 * few spells' targets.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const MAGERY = skill('Magery');
const SPELL = {
  magicArrow: 5,
  curse: 27,
  magicTrap: 13,
  removeTrap: 14,
  telekinesis: 21,
  fireball: 18,
  magicReflection: 36,
  invisibility: 44,
};
const CHEST = 0x0e42,
  DICE = 0x0fa7,
  RUNEBOOK = 0x22c5;

async function world(era?: EraKey) {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  s.scripts.builtin(
    creature('test mirror', {
      name: 'a mirror',
      bodies: [51],
      hits: [500, 500],
      damage: [1, 1],
      abilities: [reflectsSpells()],
    }),
  );
  s.scripts.builtin(
    creature('test siren', {
      name: 'a siren',
      bodies: [51],
      hits: [500, 500],
      damage: [1, 1],
      abilities: [reflectsMensSpells()],
    }),
  );
  s.scripts.builtin(
    creature('test dummy', {
      name: 'a dummy',
      bodies: [51],
      hits: [500, 500],
      damage: [1, 1],
      skills: { Magery: 10 },
    }),
  );
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const mage = (serial: number, x: number, y = 30, more: Record<number, number> = {}): Mobile =>
    s.person(serial, `Mage${serial}`, x, y, { [MAGERY]: 100, ...more });
  const spawn = (kind: string, x: number, y = 30): Mobile => {
    const made = s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `no ${kind} was made`);
    return made;
  };
  return { s, being, service, mage, spawn };
}

describe('magic: what a creature says of the spells cast at it', () => {
  test('one that reflects spells turns each back on its caster, however many', async () => {
    const { s, mage, spawn } = await world();
    const caster = mage(1, 30);
    const mirror = spawn('testmirror', 32);
    for (let i = 0; i < 3; i++) {
      const before = caster.hits;
      withLuck(0, () => s.cast(caster, SPELL.fireball, mirror));
      s.clock.advance(3000);
      assert.ok(before - caster.hits >= 5, `the caster is burnt (${i})`);
      caster.hits = caster.hitsMax;
    }
    assert.equal(mirror.hits, mirror.hitsMax, 'the mirror is untouched');
  });

  test("one that reflects men's spells lets a woman's land", async () => {
    const { s, mage, spawn } = await world();
    const [man, woman] = [mage(1, 30), mage(2, 30, 32)];
    woman.female = true;
    woman.body = 401;
    const siren = spawn('testsiren', 32, 31);
    withLuck(0, () => s.cast(man, SPELL.fireball, siren));
    s.clock.advance(3000);
    assert.ok(man.hitsMax - man.hits >= 5, 'his is turned back');
    assert.equal(siren.hits, siren.hitsMax);
    withLuck(0, () => s.cast(woman, SPELL.fireball, siren));
    s.clock.advance(3000);
    assert.ok(siren.hits < siren.hitsMax, 'hers lands');
  });

  test("a creature may take a share of a spell's harm for a while", async () => {
    const { s, being, mage, spawn } = await world();
    // Each fireball at a fresh creature, cast by a fresh mage, well apart from the others.
    const harmOf = (row: number, share: number | undefined, undo = false): number => {
      const caster = mage(row, 30, 10 + row * 12);
      const dummy = spawn('testdummy', 32, 10 + row * 12);
      takesSpellHarm(being(dummy), share);
      if (undo) takesSpellHarm(being(dummy), undefined);
      // The harm is rolled as the fireball lands, after the cast: held to one luck throughout.
      withLuck(0.5, () => {
        s.cast(caster, SPELL.fireball, dummy);
        s.clock.advance(3000);
      });
      return dummy.hitsMax - dummy.hits;
    };
    const whole = harmOf(1, undefined);
    assert.ok(whole >= 10, `a fireball does ${whole}`);
    const half = harmOf(2, 0.5);
    assert.ok(Math.abs(half - whole / 2) <= 1, `half of ${whole} is ${half}`);
    assert.equal(harmOf(3, 0.5, true), whole, 'and all of it again');
  });

  test("a creature's spell never fails for want of skill", async () => {
    const { s, being, mage, spawn } = await world();
    const target = mage(1, 30);
    const dummy = spawn('testdummy', 32);
    // The worst of luck, and a tenth of the Magery a fireball wants.
    withLuck(0.999, () => {
      being(dummy).cast('Fireball', { at: being(target) });
      s.clock.advance(6000);
    });
    assert.ok(target.hits < target.hitsMax, 'it came off');
  });
});

describe("magic: Magic Reflection's pool, from Time of Legends", () => {
  test('it turns spells back while the pool holds, a spell too great for it lands, and it is not tapped for half a minute after', async () => {
    const { s, being, mage } = await world('tol');
    const warded = mage(1, 30, 30, {
      [skill('Inscription')]: 100,
      [skill('Resisting Spells')]: 20,
    });
    const caster = mage(2, 32);
    withLuck(0, () => s.cast(warded, SPELL.magicReflection));
    // A twentieth of Magery and of Inscription, twice over for twenty Resisting Spells: twenty. Physical resistance down twenty less five, the others up ten.
    assert.deepEqual(being(warded).resistMod('magic reflection'), {
      physical: -15,
      fire: 10,
      cold: 10,
      poison: 10,
      energy: 10,
    });
    assert.deepEqual(being(warded).data['laid magic reflection'], { physicalResistCap: -5 });
    // A Magic Arrow takes ten: turned back, and the second spends the pool.
    withLuck(0, () => s.cast(caster, SPELL.magicArrow, warded));
    s.clock.advance(3000);
    assert.ok(s.clilocs(warded).includes(1149980), 'You reflect the incoming spell.');
    assert.ok(!s.clilocs(warded).includes(1150066), 'half the pool is left');
    assert.ok(caster.hits < caster.hitsMax, 'the caster takes it');
    assert.equal(warded.hits, warded.hitsMax);
    withLuck(0, () => s.cast(caster, SPELL.magicArrow, warded));
    s.clock.advance(3000);
    assert.ok(s.clilocs(warded).includes(1150066), 'the pool is depleted');
    assert.equal(warded.hits, warded.hitsMax);
    // The next lands.
    withLuck(0, () => s.cast(caster, SPELL.magicArrow, warded));
    s.clock.advance(3000);
    assert.ok(s.clilocs(warded).includes(1149981), 'not great enough to reflect');
    assert.ok(warded.hits < warded.hitsMax, 'it lands');
    // Cast again too soon, it stays as it is and says how long.
    s.clock.advance(5000);
    withLuck(0, () => s.cast(warded, SPELL.magicReflection));
    assert.ok(s.clilocs(warded).includes(1150073), 'You must wait');
    assert.ok(being(warded).resistMod('magic reflection'), 'still up');
    // After half a minute, casting it again fills the pool.
    s.clock.advance(31_000);
    withLuck(0, () => s.cast(warded, SPELL.magicReflection));
    assert.ok(s.clilocs(warded).includes(1150072), 'replenished');
    // And again, with the pool full, lets the ward go.
    s.clock.advance(31_000);
    withLuck(0, () => s.cast(warded, SPELL.magicReflection));
    assert.equal(being(warded).resistMod('magic reflection'), undefined);
    assert.equal(being(warded).data['laid magic reflection'], undefined);
  });

  test('before Time of Legends it turns nothing back', async () => {
    const { s, being, mage } = await world('aos');
    const [warded, caster] = [mage(1, 30), mage(2, 32)];
    withLuck(0, () => s.cast(warded, SPELL.magicReflection));
    assert.equal(being(warded).resistMod('magic reflection')?.physical, -25);
    withLuck(0, () => s.cast(caster, SPELL.magicArrow, warded));
    s.clock.advance(3000);
    assert.ok(warded.hits < warded.hitsMax, 'it lands');
    assert.equal(caster.hits, caster.hitsMax);
  });
});

describe('magic: spells and their targets', () => {
  test("the Remove Trap spell lifts a Magic Trap's trap, and fizzles on any other", async () => {
    const { s, service, mage } = await world();
    const caster = mage(1, 30);
    const locks = service<{
      trap(chest: unknown, harm: number): void;
      isTrapped(chest: unknown): boolean;
    }>('locks');
    const [ours, theirs] = [31, 29].map((x) =>
      s.world.items.create(CHEST, { kind: 'world', map: 0, x, y: 30, z: 0 }),
    ) as [ItemRecord, ItemRecord];
    withLuck(0, () => assert.deepEqual(s.cast(caster, SPELL.magicTrap, ours), []));
    locks.trap(s.scripts.thing(theirs), 20);
    withLuck(0, () => assert.deepEqual(s.cast(caster, SPELL.removeTrap, ours), []));
    assert.equal(locks.isTrapped(s.scripts.thing(ours)), false, "the spell's own trap is gone");
    withLuck(0, () =>
      assert.deepEqual(s.cast(caster, SPELL.removeTrap, theirs), ['The spell fizzles.']),
    );
    assert.equal(locks.isTrapped(s.scripts.thing(theirs)), true, 'another is not');
  });

  test('Invisibility hides a creature, and Telekinesis rolls dice from afar', async () => {
    const { s, mage, spawn } = await world();
    const caster = mage(1, 30);
    const pet = spawn('testdummy', 32);
    withLuck(0, () => assert.deepEqual(s.cast(caster, SPELL.invisibility, pet), []));
    assert.equal(pet.hidden, true);
    const dice = s.world.items.create(DICE, { kind: 'world', map: 0, x: 33, y: 31, z: 0 });
    withLuck(0, () => s.cast(caster, SPELL.telekinesis, dice));
    // Who shook the cup, each die and what they come to, said over the dice (0xCC).
    assert.equal(s.packets(caster, 0xcc).length, 4);
  });

  test('a book of runes takes no rune while its reader has it open', async () => {
    const { s, mage } = await world();
    const reader = mage(1, 30);
    const book = s.give(reader, RUNEBOOK);
    const rune = s.give(reader, RUNE);
    s.world.items.setData(rune, { mark: { map: 0, x: 20, y: 20, z: 0 }, name: 'the Field' });
    const onto = (): void => {
      lift(s.world, reader, rune.serial, 1);
      drop(s.world, reader, reader.holding?.item.serial ?? 0, 0, 0, 0, book.serial);
    };
    s.scripts.use(reader, book);
    onto();
    assert.ok(s.clilocs(reader).includes(1005571), 'not while viewing the contents');
    assert.ok(s.world.items.get(rune.serial), 'the rune is kept');
    // Closed, it takes it.
    const [serial, open] = [...reader.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    s.answer(reader, serial, open.typeId, 0);
    onto();
    assert.equal(s.world.items.childrenOf(book.serial).length, 1);
  });

  test('from ToL, Corpse Skin and Curse use the strongest penalty to each resistance cap', async () => {
    for (const era of ['aos', 'hs', 'tol', 'ej'] as const) {
      const { s, being, service, mage } = await world(era);
      const caster = mage(1, 30, 30, {
        [skill('Necromancy')]: 100,
        [skill('Spirit Speak')]: 100,
      });
      const target = mage(2, 32);
      const who = being(target);
      const art = service<{ corpseSkin(caster: Being, target: Being): void }>('necromancy');
      const combat = service<{
        harm(
          target: Being,
          amount: number,
          kinds: Partial<Record<'fire' | 'poison' | 'cold', number>>,
        ): void;
        setHits(target: Being, hits: number): void;
      }>('combat');
      who.setBaseStat('str', 400);
      who.setResistMod('test armor', { fire: 90, poison: 90, cold: 90 });
      const loss = (kind: 'fire' | 'poison' | 'cold'): number => {
        const before = who.hitsMax;
        combat.setHits(who, before);
        combat.harm(who, 100, { [kind]: 100 });
        return before - who.hits;
      };
      assert.equal(loss('fire'), 30, era);
      withLuck(0, () => art.corpseSkin(being(caster), who));
      assert.equal(who.resistMod('corpse skin')?.fire, -15, era);
      const later = era === 'tol' || era === 'ej';
      // Publish 96 scales the cap penalty on a 120 skill average: twelve at 100 and 100 (a cap of 58).
      assert.equal(loss('fire'), later ? 42 : 30, era);
      withLuck(0, () => s.cast(caster, SPELL.curse, target));
      assert.equal(loss('fire'), later ? 42 : 40, era);
      assert.equal(loss('poison'), later ? 42 : 40, era);
      assert.equal(loss('cold'), 40, era);
      s.clock.advance(120_000);
      assert.equal(who.data['laid corpse skin'], undefined, era);
      assert.equal(loss('fire'), 30, era);
    }
  });
});
