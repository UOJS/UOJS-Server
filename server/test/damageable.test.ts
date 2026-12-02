import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Damageable } from '../scripts/game/combat/damageable.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Things that may be struck as a creature is (game/combat/damageable.ts):
 * the client's attack on an item, handed by the server to the scripts; the
 * swings on the weapon's time within its reach; the thing's own system's
 * say in each blow; nothing for a thing no system made so.
 */

async function world() {
  const s = scene();
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const damageable = s.world.services.get('damageable') as unknown as Damageable;
  return { s, damageable };
}

describe('damageable things', () => {
  test("the client's attack on a thing made to be struck: swing after swing, to nothing", async () => {
    const { s, damageable } = await world();
    const m = s.person(1, 'Hero', 20, 20);
    const record = s.world.items.create(0x0fae, { kind: 'world', map: 0, x: 21, y: 20, z: 0 });
    const thing = s.scripts.thing(record);
    damageable.make(thing, { hits: 12, owner: 'nobody at all' });
    assert.equal(s.combat.attackThing(m, record), true, 'struck at');
    assert.equal(s.scripts.being(m).warMode, true, 'in war mode');
    withLuck(0.5, () => {
      for (let i = 0; i < 200 && (damageable.hitsOf(thing)?.hits ?? 0) > 0; i++)
        s.clock.advance(250);
    });
    assert.equal(damageable.hitsOf(thing)?.hits, 0, 'struck to nothing');
    assert.equal(damageable.attacking(s.scripts.being(m)), undefined, 'and let be');
  });

  test('nothing for a thing no system made so, nor from out of reach', async () => {
    const { s, damageable } = await world();
    const m = s.person(1, 'Hero', 20, 20);
    const plain = s.world.items.create(0x0fae, { kind: 'world', map: 0, x: 21, y: 20, z: 0 });
    assert.equal(s.combat.attackThing(m, plain), false);
    const far = s.world.items.create(0x0fae, { kind: 'world', map: 0, x: 26, y: 20, z: 0 });
    const thing = s.scripts.thing(far);
    damageable.make(thing, { hits: 12, owner: 'nobody at all' });
    assert.equal(s.combat.attackThing(m, far), true);
    withLuck(0.5, () => s.clock.advance(5_000));
    assert.equal(damageable.hitsOf(thing)?.hits, 12, 'out of a blade’s reach');
  });

  test("a thing's own system says what each blow does", async () => {
    const { s, damageable } = await world();
    const m = s.person(1, 'Hero', 20, 20);
    const record = s.world.items.create(0x0fae, { kind: 'world', map: 0, x: 21, y: 20, z: 0 });
    const thing = s.scripts.thing(record);
    // No service of that name: the whole blow is taken.
    damageable.make(thing, { hits: 100, owner: 'nobody at all' });
    assert.equal(damageable.strike(thing, s.scripts.being(m), 30), 30);
    assert.equal(damageable.hitsOf(thing)?.hits, 70);
  });
});
