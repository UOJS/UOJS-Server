import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene } from './support/scene.ts';

/**
 * A kind of thing a script writes out whole (game/features/store-items/items.ts) resists as its
 * kind says, as its armour rating is its kind's: the Virtue Shield's 8 of each, on its wearer and in
 * what it reads, though its graphic is no plain catalogue kind's.
 */
test('the Virtue Shield resists 8 of each, as its kind says: on its wearer and in what it reads', async () => {
  const s = scene();
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const hero = s.person(1, 'Hero', 30, 30);
  const who = s.scripts.being(hero);
  const before = { ...who.resists };
  const shield = who.give('virtue shield', 1)!;
  assert.ok(shield, 'made');
  assert.deepEqual(shield.arms?.resists, { physical: 8, fire: 8, cold: 8, poison: 8, energy: 8 });
  assert.ok(who.putOn(shield, 2), 'held in the off hand');
  for (const kind of ['physical', 'fire', 'cold', 'poison', 'energy'] as const)
    assert.equal(who.resists[kind] - before[kind], 8, kind);
});
