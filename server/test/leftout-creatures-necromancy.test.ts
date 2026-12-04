import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { castsSpells, type Being, type Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The 4 December left-out audit: creatures that cast necromancy as the game's necromages do
 * (castsSpells' necromancer's turn): the maddening horror (Stygian Abyss), and those the reference
 * gives Necromancy with a necromage's ways that had none here: Night Terror and the Devourer of
 * Souls (Stygian Abyss), Anshu, the lady of the snow (Samurai Empire on: Publish 36 speaks of her
 * Necro spells) and the shadow knight (from Time of Legends, Publish 96's Doom update).
 */

const KINDS = new Set([
  'maddeninghorror',
  'nightterror',
  'devourerrenowned',
  'themasterinstructor',
  'ladyofthesnow',
  'shadowknight',
]);
const NECRO_SPELLS = new Set([
  'Pain Spike',
  'Poison Strike',
  'Wither',
  'Strangle',
  'Curse Weapon',
  'Corpse Skin',
  'Evil Omen',
  'Blood Oath',
  'Mind Rot',
  'Animate Dead',
]);

async function world(era: EraKey) {
  const s = scene();
  for (const kind of await bestiary()) if (KINDS.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const foe = s.scripts.being(s.person(1, 'Foe', 31, 30));
  const make = (kind: string): Creature => {
    const made = s.scripts.engine.makeCreature(kind, { map: 0, x: 30, y: 30, z: 0 }, 0);
    assert.ok(made, kind);
    made.setMana(made.manaMax);
    return made;
  };
  /** The spell it would cast at its foe now, by the roll given, without casting it. */
  const spellOf = (self: Creature, roll: number): string | undefined => {
    let cast: string | undefined;
    const spy = new Proxy(self, {
      get(target, key) {
        if (key === 'cast')
          return (spell: string) => {
            cast ??= spell;
            return true;
          };
        if (key === 'ready') return () => true;
        const value = Reflect.get(target, key, target) as unknown;
        return typeof value === 'function' ? value.bind(target) : value;
      },
    });
    withLuck(roll, () => castsSpells().think!(spy, foe as Being));
    return cast;
  };
  return { s, make, spellOf };
}

describe('creatures that cast necromancy as necromages', () => {
  test('the maddening horror: half the time a necromancer (a ward, harm by its mana), else a mage', async () => {
    const { make, spellOf } = await world('sa');
    const horror = make('maddeninghorror');
    assert.equal(horror.skill('Necromancy'), 120);
    // Its necromancer's turn: one time in six a ward (Curse Weapon, no body near to raise) ...
    assert.equal(spellOf(horror, 0), 'Curse Weapon');
    // ... four in six harm, chosen by its mana: the second of four is Poison Strike.
    assert.equal(spellOf(horror, 0.4), 'Poison Strike');
    // Its mage's turn.
    const mage = spellOf(horror, 0.9);
    assert.ok(mage && !NECRO_SPELLS.has(mage), `${mage}`);
  });

  test('Night Terror, the Devourer of Souls and Anshu know Necromancy and cast it', async () => {
    const { make, spellOf } = await world('tol');
    for (const [kind, points] of [
      ['nightterror', 120],
      ['devourerrenowned', 95.1],
      ['themasterinstructor', 120],
    ] as const) {
      const one = make(kind);
      assert.equal(one.skill('Necromancy'), points, kind);
      assert.equal(one.skill('Spirit Speak'), points, kind);
      assert.equal(spellOf(one, 0.4), 'Poison Strike', kind);
    }
  });

  test('the lady of the snow, from Samurai Empire', async () => {
    const { make, spellOf } = await world('se');
    const lady = make('ladyofthesnow');
    assert.equal(lady.skill('Necromancy'), 100);
    assert.equal(spellOf(lady, 0.4), 'Poison Strike');
  });

  test('the shadow knight: a mage alone before Time of Legends', async () => {
    const { make, spellOf } = await world('sa');
    const knight = make('shadowknight');
    assert.equal(knight.skill('Necromancy'), 0);
    const spell = spellOf(knight, 0.4);
    assert.ok(!spell || !NECRO_SPELLS.has(spell), `${spell}`);
  });

  test('the shadow knight: a necromage from Time of Legends, and still over a restart', async () => {
    const { s, make, spellOf } = await world('tol');
    const knight = make('shadowknight');
    assert.equal(knight.skill('Necromancy'), 110);
    assert.equal(knight.skill('Spirit Speak'), 110);
    assert.equal(spellOf(knight, 0.4), 'Poison Strike');
    const after = s.restart();
    await after.scripts.load(null);
    const back = after.scripts.engine.creatures().find((one) => one.serial === knight.serial);
    assert.equal(back?.skill('Necromancy'), 110);
  });
});
