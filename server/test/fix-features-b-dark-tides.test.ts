import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { questHelpers } from './support/quests.ts';
import { scene } from './support/scene.ts';

/** Age of Shadows with Malas open, and a necromancer on Dark Tides. */
async function darkTides() {
  const s = scene();
  s.world.maps.set(3, {
    id: 3,
    name: 'Malas',
    fileIndex: 3,
    width: 2560,
    height: 2048,
    trammelRules: true,
    since: 'aos',
    tiles: undefined,
  });
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(100);
  const necro = s.person(1, 'Necro', 30, 30, { 49: 100, 32: 100 });
  const q = questHelpers(s);
  q.being(necro).save('profession', 4);
  q.being(necro).save('quest', {
    key: 'dark tides',
    data: {},
    objectives: [{ key: 'find maabus tomb', progress: 0, done: false, read: true, data: {} }],
    conversations: [],
  });
  const go = (m: Mobile, map: number, x: number, y: number, z: number): void => {
    s.world.relocate(m, { map, x, y, z });
    s.world.arrived?.(m);
  };
  /** Plays the horn and waits for its gate; the gate's item. */
  const playHorn = (m: Mobile) => {
    const horn = q.being(m).give('dark tides horn', 1)!;
    s.scripts.use(m, s.world.items.get(horn.serial)!);
    s.clock.advance(5100);
    const gate = s.world.items.at(m.map, m.x, m.y).find((item) => item.itemId === 0x0f6c);
    assert.ok(gate, 'the Sanctuary Gate opens');
    return gate;
  };
  return { s, q, necro, go, playHorn };
}

describe("Dark Tides: the Horn of Retreat keeps a moongate's rules", () => {
  test('nobody leaves the jail by it', async () => {
    const { s, necro, go, playHorn } = await darkTides();
    go(necro, 0, 5275, 1163, 0);
    const gate = playHorn(necro);
    s.scripts.use(necro, gate);
    assert.ok(s.clilocs(necro).includes(1114345), 'a better jailbreak plan');
    assert.deepEqual([necro.map, necro.x, necro.y], [0, 5275, 1163], 'still in jail');
    assert.ok(s.world.items.get(gate.serial), 'the gate stays until it closes');
  });

  test('outside the jail it carries whoever played it to the tower', async () => {
    const { s, necro, go, playHorn } = await darkTides();
    go(necro, 0, 1000, 1000, 0);
    const gate = playHorn(necro);
    s.scripts.use(necro, gate);
    assert.deepEqual([necro.map, necro.x, necro.y], [3, 2103, 1319], "to Mardoth's tower");
  });

  test('nobody steps through it mid-spell', async () => {
    const { s, q, necro, go, playHorn } = await darkTides();
    go(necro, 0, 1000, 1000, 0);
    const gate = playHorn(necro);
    const being = q.being(necro);
    Object.defineProperty(being, 'casting', { get: () => true, configurable: true });
    s.scripts.use(necro, gate);
    assert.ok(s.clilocs(necro).includes(1049616), 'too busy');
    assert.equal(necro.map, 0);
  });
});
