import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { runicWood } from '../scripts/game/quests/reward-bags.ts';
import { scene } from './support/scene.ts';

/**
 * Townsfolk and rewards: the guard of Order gives no second shield to one
 * whose shield is in a bag in their pack; the satchels' runic tools as rare
 * as the game makes them.
 */

describe('the guards of Order and Chaos', () => {
  test('one whose shield is in a bag in their pack is not given another', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const guilds = s.world.services.get('guilds') as unknown as Record<string, unknown>;
    guilds['guildOf'] = () => ({ id: 'rose', name: 'Rose', abbreviation: 'R' });
    guilds['details'] = () => ({ leader: 0, members: [], type: 'order', atWar: false });
    const guard = s.scripts.engine.makeCreature('orderguard', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
    assert.ok(guard);
    const knight = s.person(1, 'Knight', 30, 30);
    const being = s.scripts.being(knight);
    const shields = (): number =>
      [...s.world.items.all()].filter(
        (item) =>
          s.scripts.thing(item).graphic === 0x1bc4 && s.scripts.thing(item).isWithin(being.pack!),
      ).length;
    s.say(knight, 'order shield');
    assert.equal(shields(), 1, 'given one');
    // Put away in a bag in the pack: still theirs, and no other is given.
    const bag = being.give('bag', 1)!;
    const shield = [...s.world.items.all()].find(
      (item) =>
        s.scripts.thing(item).graphic === 0x1bc4 && s.scripts.thing(item).isWithin(being.pack!),
    )!;
    assert.ok(s.scripts.thing(shield).putIn(bag));
    assert.equal(s.scripts.thing(shield).container?.serial, bag.serial, 'in the bag');
    s.say(knight, 'order shield');
    assert.equal(shields(), 1, 'not another');
  });
});

describe('the satchels’ runic tools', () => {
  test('from High Seas: heartwood, yew, ash and oak at a hundredth, a twentieth, a quarter and a half of a percent', () => {
    const wood = (roll: number, highSeas: boolean, pick = 0) =>
      runicWood(roll, highSeas, pick)?.[0];
    assert.equal(wood(0.00005, true), 'heartwood');
    assert.equal(wood(0.0003, true), 'yew');
    assert.equal(wood(0.002, true), 'ash');
    assert.equal(wood(0.004, true), 'oak');
    assert.equal(wood(0.006, true), undefined, 'past half a percent, none');
    // Before High Seas, one in a hundred, of any wood.
    assert.equal(wood(0.009, false, 0.99), 'heartwood');
    assert.equal(wood(0.011, false), undefined);
  });
});

describe('the era moved forward', () => {
  test('a saved evil healer takes the later title, and a town crier stands still from Endless Journey', async () => {
    const s = scene();
    s.world.setEra('uor', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const healer = s.scripts.engine.makeCreature(
      'evilwanderinghealer',
      { map: 0, x: 40, y: 40, z: 0 },
      0,
    )!;
    const crier = s.scripts.engine.makeCreature('towncrier', { map: 0, x: 42, y: 40, z: 0 }, 0)!;
    const watcher = s.person(1, 'Watcher', 41, 41);
    assert.match(healer.name, / the evil wandering healer$/);
    assert.notEqual(crier.data['cantWalk'], true, 'walks before Endless Journey');
    // Moved on as the shard runs, its scripts read again (as the server does): they take it up as they think.
    s.world.setEra('ej', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(5_000);
    const again = (serial: number) =>
      s.scripts.engine.creatures().find((one) => one.serial === serial)!;
    assert.match(again(healer.serial).name, / the Priest Of Mondain$/);
    assert.equal(again(crier.serial).data['cantWalk'], true, 'stands still');
    assert.ok(watcher);
  });
});
