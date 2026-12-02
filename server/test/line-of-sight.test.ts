import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { CombatSystem } from './support/engines.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { Mobile } from '../src/world/mobile.ts';
import { NpcSystem } from './support/engines.ts';
import { playable } from './support/playable.ts';
import { World } from '../src/world/world.ts';
import { DOOR_CLOSED, TEST_MAPS, testTerrain } from './support/terrain.ts';

const PACK = 0x0e75,
  BOW = 0x13b2,
  ARROW = 0x0f3f,
  GOLD = 0x0eed;
const EYE = 14;

/**
 * The test map has a wall twenty high along x = 20 from y = 30 to y = 38, and
 * a block of ground raised to twenty at (30..31, 10..11).
 */
function terrainWorld(): World {
  const world = new World(TEST_MAPS);
  const terrain = testTerrain();
  world.tileData = terrain.data;
  world.map(0).tiles = terrain.tiles;
  return world;
}

function person(world: World, serial: number, x: number, y: number, z = 0): Mobile {
  const record = {
    serial,
    name: `P${serial}`,
    female: false,
    body: 400,
    hue: 0,
    map: 0,
    x,
    y,
    z,
    direction: 0,
    str: 50,
    dex: 50,
    int: 10,
    skills: { 31: 1000 },
  };
  world.addCharacter(record);
  const mobile = new Mobile(record);
  mobile.client = { version: undefined, send: () => undefined };
  world.add(mobile);
  world.items.create(PACK, { kind: 'equipped', parent: serial, layer: 21 });
  return mobile;
}

describe('line of sight on the test map', () => {
  const world = terrainWorld();
  const clear = (from: [number, number, number], to: [number, number, number]): boolean => {
    const a = { x: from[0], y: from[1], z: from[2] };
    const b = { x: to[0], y: to[1], z: to[2] };
    const there = world.lineOfSight(0, a, b);
    assert.equal(world.lineOfSight(0, b, a), there, 'seen one way and not the other');
    return there;
  };

  test('open ground is clear, a wall is not, and the line goes round its end or over its top', () => {
    assert.equal(clear([10, 40, EYE], [17, 45, EYE]), true);
    assert.equal(clear([18, 34, EYE], [22, 34, EYE]), false);
    assert.equal(clear([15, 32, EYE], [25, 36, EYE]), false, 'slantwise through the wall');
    assert.equal(clear([19, 29, EYE], [21, 31, EYE]), false, 'across its corner');
    assert.equal(clear([18, 28, EYE], [22, 28, EYE]), true, 'past its end');
    assert.equal(clear([18, 34, 40], [22, 34, 40]), true, 'over its top');
    // From high enough, something close behind it can still be looked down on... but not from the ground.
    assert.equal(clear([18, 34, EYE], [25, 34, EYE]), false);
  });

  test('the wall itself can be looked at, and nothing is seen from too far', () => {
    assert.equal(world.lineOfSight(0, { x: 18, y: 34, z: EYE }, { x: 20, y: 34, z: 10 }), true);
    assert.equal(world.lineOfSight(0, { x: 5, y: 50, z: EYE }, { x: 30, y: 50, z: EYE }), false);
    assert.equal(world.lineOfSight(0, { x: 5, y: 50, z: EYE }, { x: 24, y: 50, z: EYE }), true);
  });

  test('rising ground hides what is behind it, and standing on it hides nothing', () => {
    assert.equal(clear([27, 10, EYE], [34, 10, EYE]), false);
    assert.equal(clear([27, 14, EYE], [34, 14, EYE]), true);
    assert.equal(clear([30, 10, 20 + EYE], [31, 11, 20 + EYE]), true);
  });

  test('without the client’s map nothing is ever in the way', () => {
    const bare = new World(TEST_MAPS);
    assert.equal(bare.lineOfSight(0, { x: 18, y: 34, z: EYE }, { x: 22, y: 34, z: EYE }), true);
  });
});

describe('what a mobile can see and reach', () => {
  test('people and things behind a wall are out of sight, except to staff and to whoever carries them', () => {
    const world = terrainWorld();
    const watcher = person(world, 1, 18, 34);
    const beyond = person(world, 2, 22, 34);
    const beside = person(world, 3, 18, 36);
    assert.equal(world.sees(watcher, beyond), false);
    assert.equal(world.sees(watcher, beside), true);
    assert.equal(world.sees(watcher, watcher), true);

    const pack = world.items.equippedOn(beyond.serial, 21);
    assert.ok(pack);
    const theirs = world.items.create(
      GOLD,
      { kind: 'container', parent: pack.serial, x: 1, y: 1 },
      10,
    );
    assert.equal(world.sees(watcher, theirs), false, 'what someone unseen carries');
    assert.equal(world.sees(beyond, theirs), true, 'what one carries oneself');
    const lying = world.items.create(GOLD, { kind: 'world', map: 0, x: 21, y: 34, z: 0 }, 10);
    assert.equal(world.sees(watcher, lying), false);
    assert.equal(world.sees(beyond, lying), true);

    watcher.accessLevel = 4;
    assert.equal(
      world.sees(watcher, beyond) && world.sees(watcher, lying),
      true,
      'staff see through walls',
    );
  });

  test('a closed door is a wall and an open one is not', () => {
    const world = terrainWorld();
    const watcher = person(world, 1, 23, 50);
    const beyond = person(world, 2, 27, 50);
    assert.equal(world.sees(watcher, beyond), true);
    const door = world.items.create(DOOR_CLOSED, { kind: 'world', map: 0, x: 25, y: 50, z: 0 });
    assert.equal(world.sees(watcher, beyond), false);
    assert.equal(world.sees(watcher, door), true, 'the door itself');
    world.items.setItemId(door, DOOR_CLOSED + 1);
    assert.equal(world.sees(watcher, beyond), true);
  });

  test('nothing is picked up or put down through a wall', () => {
    const world = terrainWorld();
    const thief = person(world, 1, 19, 34);
    const coins = world.items.create(GOLD, { kind: 'world', map: 0, x: 21, y: 34, z: 0 }, 10);
    // Within arm's length, but the wall is between: "out of sight", not "too far".
    assert.equal(lift(world, thief, coins.serial, 10), 2);
    const near = world.items.create(GOLD, { kind: 'world', map: 0, x: 19, y: 35, z: 0 }, 5);
    assert.equal(lift(world, thief, near.serial, 5), undefined);
    drop(world, thief, near.serial, 21, 34, 0, 0xffffffff);
    assert.deepEqual(
      near.place,
      { kind: 'world', map: 0, x: 19, y: 35, z: 0 },
      'it went back where it was',
    );
    assert.equal(lift(world, thief, near.serial, 5), undefined);
    drop(world, thief, near.serial, 18, 35, 0, 0xffffffff);
    assert.deepEqual(near.place, { kind: 'world', map: 0, x: 18, y: 35, z: 0 });
  });

  test('an archer holds their shot while a wall is in the way, and looses when it is not', () => {
    const world = terrainWorld();
    const clock = new ManualClock();
    const loop = new GameLoop(clock, 50, (error) => {
      throw error;
    });
    const npcs = new NpcSystem(world, loop);
    const combat = new CombatSystem(world, loop, npcs);
    playable(world, loop, npcs, combat);
    loop.start();
    clock.advance(5000);
    const archer = person(world, 1, 17, 34);
    const target = person(world, 2, 23, 34);
    world.items.create(BOW, { kind: 'equipped', parent: archer.serial, layer: 2 });
    const pack = world.items.equippedOn(archer.serial, 21);
    assert.ok(pack);
    const arrows = world.items.create(
      ARROW,
      { kind: 'container', parent: pack.serial, x: 1, y: 1 },
      5,
    );

    assert.equal(combat.attack(archer, target), true);
    clock.advance(3000);
    assert.equal(arrows.amount, 5, 'shot through the wall');
    assert.equal(archer.combatant, target, 'the fight was dropped');
    // The target steps out past the end of the wall.
    world.relocate(target, { x: 23, y: 27, z: 0 });
    world.relocate(archer, { x: 17, y: 27, z: 0 });
    clock.advance(300);
    assert.equal(arrows.amount, 4);
  });
});
