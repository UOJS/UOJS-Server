import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * The guards of a guarded town: a murderer is told once, as they come into
 * town, that the guards may be called on them (not every fifteen seconds while
 * they stay), and a town's shopkeepers will not trade with a murderer.
 */

const NOW_CALLED = 502275; // Guards can now be called on you!
const NO_LONGER = 502276; // Guards can no longer be called on you.
const SCUM = 501522; // I shall not treat with scum like thee!

const town = async () => {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Lawful', guarded: true, rects: [[0, 0, 30, 30]] },
      { name: 'Lawless', guarded: false, rects: [[40, 40, 20, 20]] },
    ],
  };
  await s.scripts.load(null);
  const tick = (seconds: number): void => {
    for (let i = 0; i < seconds * 4; i++) s.clock.advance(250);
  };
  const vendor = (x: number, y: number): Mobile => {
    const made = s.scripts.engine.makeCreature('provisioner', { map: 0, x, y, z: 0 }, 0);
    assert.ok(made?.shop, 'a provisioner who keeps a shop');
    return s.world.mobiles.get(made.serial)!;
  };
  return { s, tick, vendor };
};

describe('a murderer in a guarded town', () => {
  test('is told once as they come in, and once their while has passed; not again while they stay', async () => {
    const { s, tick } = await town();
    const killer = s.person(1, 'Killer', 10, 10);
    killer.kills = 5;
    tick(60);
    assert.deepEqual(
      s.clilocs(killer).filter((n) => n === NOW_CALLED || n === NO_LONGER),
      [NOW_CALLED, NO_LONGER],
      'told once each in a minute in town',
    );
    // Still callable for as long as they stay.
    const citizen = s.person(2, 'Citizen', 14, 10);
    // Out of town and in again: told afresh.
    s.world.relocate(killer, { map: 0, x: 45, y: 45, z: 0 });
    tick(2);
    s.world.relocate(killer, { map: 0, x: 10, y: 10, z: 0 });
    tick(2);
    assert.equal(
      s.clilocs(killer).filter((n) => n === NOW_CALLED).length,
      2,
      'told again on coming back',
    );
    tick(60);
    s.say(citizen, 'guards');
    assert.equal(killer.dead, true, 'a guard still comes for them when called');
  });

  test('logging out and in again in town is coming in again', async () => {
    const { s, tick } = await town();
    const killer = s.person(1, 'Killer', 10, 10);
    killer.kills = 5;
    tick(2);
    s.world.remove(killer);
    s.world.events.emit('player.leave', { serial: killer.serial, name: killer.name });
    tick(2);
    const back = s.enter(killer.serial);
    back.kills = 5;
    tick(2);
    assert.deepEqual(
      s.clilocs(back).filter((n) => n === NOW_CALLED),
      [NOW_CALLED],
    );
  });
});

describe('shopkeepers and murderers', () => {
  test('a shopkeeper in a guarded town, or one dealing with a murderer who stands in one, will not trade', async () => {
    const { s, vendor } = await town();
    // Far enough from the shopkeepers that none of them cries out at them.
    const killer = s.person(1, 'Killer', 2, 2);
    killer.kills = 5;
    const honest = s.person(2, 'Honest', 3, 2);
    const inTown = vendor(25, 25);
    const outside = vendor(50, 50);
    const forbidden = (what: 'buy' | 'sell', who: Mobile, shop: Mobile) =>
      s.world.forbidden?.(what, who, shop);
    assert.equal(forbidden('buy', killer, inTown), `#${SCUM}`);
    assert.equal(forbidden('sell', killer, inTown), `#${SCUM}`);
    assert.equal(forbidden('buy', honest, inTown), undefined, 'the innocent are served');
    // A murderer standing in town is refused by a shopkeeper outside it.
    assert.equal(forbidden('buy', killer, outside), `#${SCUM}`);
    // Both out of guarded ground: served.
    s.world.relocate(killer, { map: 0, x: 51, y: 50, z: 0 });
    assert.equal(forbidden('buy', killer, outside), undefined);
    assert.equal(forbidden('sell', killer, outside), undefined);
    // Staff are always served.
    killer.accessLevel = 2;
    s.world.relocate(killer, { map: 0, x: 2, y: 2, z: 0 });
    assert.equal(forbidden('buy', killer, inTown), undefined);
    // And the service says the same.
    const guards = s.world.services.get('guards') as unknown as {
      vendorAccess(who: Being, vendor?: Being): boolean;
    };
    killer.accessLevel = 0;
    assert.equal(guards.vendorAccess(s.scripts.being(killer)), false);
    assert.equal(guards.vendorAccess(s.scripts.being(honest)), true);
  });

  test('asked to buy or sell, the shopkeeper says so and shows nothing', async () => {
    const { s, vendor } = await town();
    vendor(29, 10);
    // Just outside the town, beside a shopkeeper inside it.
    const killer = s.person(1, 'Killer', 31, 10);
    killer.kills = 5;
    s.say(killer, 'vendor buy');
    assert.ok(s.clilocs(killer).includes(SCUM), 'buy: I shall not treat with scum like thee!');
    assert.equal(s.packets(killer, 0x74).length, 0, 'no wares shown');
    const before = s.clilocs(killer).filter((n) => n === SCUM).length;
    s.say(killer, 'vendor sell');
    assert.equal(s.clilocs(killer).filter((n) => n === SCUM).length, before + 1, 'sell: the same');
  });

  test("a faction's own shopkeeper trades with anyone", async () => {
    const { s } = await town();
    const killer = s.person(1, 'Killer', 2, 2);
    killer.kills = 5;
    const made = s.scripts.engine.makeCreature(
      'factionreagentvendor',
      { map: 0, x: 25, y: 25, z: 0 },
      0,
    );
    assert.ok(made);
    assert.equal(s.world.forbidden?.('buy', killer, s.world.mobiles.get(made.serial)!), undefined);
  });
});
