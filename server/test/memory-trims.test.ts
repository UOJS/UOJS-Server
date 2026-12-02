import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { Mobile, type CharacterRecord } from '../src/world/mobile.ts';
import { listsKept, sendRevisions } from '../src/world/tooltips.ts';
import { World } from '../src/world/world.ts';
import { TEST_MAPS } from './support/terrain.ts';

const record = (serial: number): CharacterRecord => ({
  serial,
  name: `One ${serial}`,
  female: false,
  body: 400,
  hue: 0,
  map: 0,
  x: 10,
  y: 10,
  z: 0,
  direction: 0,
  str: 100,
  dex: 10,
  int: 10,
});

describe('what the server keeps no more of than it needs', () => {
  test('a mobile makes its lists when they are first asked for, and keeps the ones it made', () => {
    const mobile = new Mobile(record(1));
    const held = mobile as unknown as Record<string, unknown>;
    for (const name of [
      'gumps',
      'skillMods',
      'resistMods',
      'aggressors',
      'aggressed',
      'buffs',
      'skillLocks',
    ])
      assert.equal(held[`${name}Held`], undefined, `${name} was made before it was asked for`);
    assert.equal(mobile.gumps.size, 0);
    assert.equal(mobile.gumps, mobile.gumps);
    mobile.aggressors.set(7, {} as never);
    assert.equal(mobile.aggressors.size, 1);
    assert.equal(mobile.skillLocks.length, mobile.skills.length);
    mobile.skillLocks[3] = 2;
    assert.equal(mobile.skillLocks[3], 2);
    assert.equal(held['buffsHeld'], undefined);
  });

  test("an item's tooltip is forgotten when the item is deleted", () => {
    const world = new World(TEST_MAPS);
    world.setEra('aos', { by: 'a test', backup: null });
    const viewer = new Mobile(record(1));
    viewer.client = { version: undefined, send: () => undefined };
    const gold = world.items.create(0x0eed, { kind: 'world', map: 0, x: 5, y: 5, z: 0 }, 20);
    const pack = world.items.create(0x0e75, { kind: 'world', map: 0, x: 6, y: 5, z: 0 });
    const inside = world.items.create(0x0eed, {
      kind: 'container',
      parent: pack.serial,
      x: 1,
      y: 1,
    });
    sendRevisions(world, viewer, [gold.serial, pack.serial, inside.serial]);
    assert.equal(listsKept(world), 3);
    world.items.delete(gold);
    assert.equal(listsKept(world), 2);
    // A container takes what is in it with it, and both lists go.
    world.items.delete(pack);
    assert.equal(listsKept(world), 0);
  });
});
