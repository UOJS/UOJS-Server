import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, test } from 'node:test';
import { ManualClock } from '@uojs/protocol';
import { createLogger } from '../src/log.ts';
import { loadContent } from '../src/world/content.ts';
import { eatsFood, preysOn, scalesOf, soundOf, SCALE_HUES } from '../src/world/creatures.ts';
import { clientGone } from '../src/world/departure.ts';
import { GameLoop } from '../src/world/game-loop.ts';
import { askPrompt, askTarget } from '../src/world/interaction.ts';
import { drop, equip, lift, takeOff } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import { directionOffset, tilesApart } from '../src/world/mobile.ts';
import { checkMovement, standableZ, type Gait } from '../src/world/movement.ts';
import { SkillLock, checkSkill } from '../src/world/skills.ts';
import { followersOf } from '../src/world/status.ts';
import { carriedWeight } from '../src/world/weight.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

type Scene = ReturnType<typeof scene>;

const GOLD = 0x0eed,
  DAGGER = 0x0f52,
  ROBE = 0x1f03,
  TACTICS = 27;

async function game(): Promise<Scene> {
  const s = scene();
  await s.scripts.load(null);
  return s;
}

/** The direction (0 to 7) that leads so far along each axis. */
const facing = (dx: number, dy: number): number => {
  for (let direction = 0; direction < 8; direction++) {
    const [x, y] = directionOffset(direction);
    if (x === dx && y === dy) return direction;
  }
  throw new Error('no such direction');
};

describe('how creatures move', () => {
  const terrain = testTerrain();
  const at = (x: number, y: number) => ({ x, y, z: 0 });
  const east = facing(1, 0);
  const swimmer: Gait = { swims: true };
  const ofTheSea: Gait = { swims: true, waterOnly: true };

  test('water is closed to those on foot, open to a swimmer, and all there is for what lives in it', () => {
    // The water is one tile, at (20, 10).
    assert.equal(checkMovement(terrain, at(19, 10), east), undefined, 'on foot');
    assert.equal(checkMovement(terrain, at(19, 10), east, swimmer), 0, 'a swimmer goes in');
    assert.equal(checkMovement(terrain, at(20, 10), east, swimmer), 0, 'and comes out again');
    assert.equal(checkMovement(terrain, at(20, 10), east, ofTheSea), undefined, 'no dry land');
    assert.equal(checkMovement(terrain, at(18, 10), east, ofTheSea), undefined, 'nor along it');
    // The old way of saying "flying" is still understood.
    assert.equal(checkMovement(terrain, at(19, 10), east, true), undefined);
  });

  test('where each could be put', () => {
    assert.equal(standableZ(terrain, 20, 10), undefined, 'nobody stands on water');
    assert.equal(standableZ(terrain, 20, 10, swimmer), 0);
    assert.equal(standableZ(terrain, 20, 10, ofTheSea), 0);
    assert.equal(standableZ(terrain, 10, 10, swimmer), 0, 'a swimmer walks too');
    assert.equal(standableZ(terrain, 10, 10, ofTheSea), undefined, 'a sea creature does not');
  });

  test('a creature takes a diagonal with one side clear; a player needs both', () => {
    // From (12, 11) to (11, 10): the wall at (12, 10) is on one side, open ground on the other.
    const northWest = facing(-1, -1);
    assert.equal(checkMovement(terrain, at(12, 11), northWest), undefined);
    assert.equal(checkMovement(terrain, at(12, 11), northWest, { cutsCorners: true }), 0);
    // Onto the wall itself, nobody.
    assert.equal(
      checkMovement(terrain, at(11, 11), facing(1, -1), { cutsCorners: true }),
      undefined,
    );
  });

  test("the world reads a creature's gait from its kind, and a player's as on foot", async () => {
    const s = await game();
    const player = s.person(1, 'P', 30, 30);
    assert.deepEqual(s.world.gaitOf(player), {});
    const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(horse?.npc);
    assert.deepEqual(s.world.gaitOf(horse), { cutsCorners: true });
    horse.npc.definition = { ...horse.npc.definition, waterOnly: true };
    assert.deepEqual(s.world.gaitOf(horse), { swims: true, waterOnly: true, cutsCorners: true });
    assert.deepEqual(s.world.gaitOf({ x: 1, y: 1, z: 0 }), {}, 'a bare spot');
  });
});

describe('what a creature kind says of itself', () => {
  test('its five sounds: in a row from the first, or each its own', () => {
    assert.equal(soundOf({ sound: 0x16a }, 'idle'), 0x16a);
    assert.equal(soundOf({ sound: 0x16a }, 'death'), 0x16e);
    assert.equal(soundOf({}, 'hurt'), undefined);
    // A crane's are not in a row.
    const crane = {
      sound: 0x4d7,
      sounds: { idle: 0x4d8, anger: 0x4d9, hurt: 0x4da, death: 0x4d6 },
    };
    assert.deepEqual(
      (['idle', 'anger', 'attack', 'hurt', 'death'] as const).map((which) => soundOf(crane, which)),
      [0x4d8, 0x4d9, 0x4d9, 0x4da, 0x4d6],
    );
    // One it does not make at all, and a kind with only some of the five.
    assert.equal(soundOf({ sound: 100, sounds: { idle: 0 } }, 'idle'), undefined);
    assert.equal(soundOf({ sounds: { anger: 0x15, attack: 0x28 } }, 'attack'), 0x28);
    assert.equal(soundOf({ sounds: { anger: 0x15, attack: 0x28 } }, 'death'), undefined);
  });

  test('what it eats, and whom it goes for', () => {
    assert.equal(eatsFood({}, 'meat'), true, 'anything, where the kind does not say');
    const horse = { eats: ['fruits and vegetables', 'grains and hay'] as const };
    assert.equal(eatsFood(horse, 'grains and hay'), true);
    assert.equal(eatsFood(horse, 'meat'), false);
    assert.deepEqual(
      [-1, 0, 1].map((karma) => preysOn({}, karma)),
      [true, true, true],
    );
    assert.deepEqual(
      [-1, 0, 1].map((karma) => preysOn({ goesFor: 'evil' }, karma)),
      [true, false, false],
    );
    assert.deepEqual(
      [-1, 0, 1].map((karma) => preysOn({ goesFor: 'good' }, karma)),
      [false, false, true],
    );
  });

  test("a dragon's scales: one colour, its body's, one of several, or all", () => {
    assert.deepEqual(scalesOf({}, 12), []);
    assert.deepEqual(scalesOf({ carves: { scales: { amount: 2, colour: 'black' } } }, 61), [
      { colour: 'black', hue: 0x455, amount: 2 },
    ]);
    const dragon = {
      carves: { scales: { amount: 7, colour: 'red', byBody: { 12: 'yellow' } } },
    } as const;
    assert.equal(scalesOf(dragon, 12)[0]?.colour, 'yellow');
    assert.equal(scalesOf(dragon, 59)[0]?.colour, 'red');
    const wyrm = {
      carves: { scales: { amount: 12, colour: ['red', 'yellow', 'black', 'green'] } },
    } as const;
    assert.deepEqual(
      [0, 0.3, 0.6, 0.99].map((roll) => scalesOf(wyrm, 46, () => roll)[0]?.colour),
      ['red', 'yellow', 'black', 'green'],
    );
    const all = scalesOf({ carves: { scales: { amount: 20, colour: 'all' } } }, 1);
    assert.deepEqual(
      all.map((one) => [one.colour, one.hue, one.amount]),
      Object.entries(SCALE_HUES).map(([colour, hue]) => [colour, hue, 20]),
    );
  });

  test('read from the data, one that goes for the good is hostile and one that goes for the evil is not', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'uojs-content-'));
    const kind = (fightMode: string) => ({
      bodyIds: [50],
      hits: [10, 10],
      damage: [1, 2],
      fightMode,
      rangePerception: 12,
    });
    await writeFile(
      join(dir, 'creatures.json'),
      JSON.stringify({
        VoidThing: kind('Good'),
        Pixie: kind('Evil'),
        Wolf: kind('Closest'),
        Sheep: kind('Aggressor'),
      }),
    );
    const { creatures } = loadContent(dir, createLogger('silent'));
    const told = (name: string) => {
      const one = creatures[name];
      return [one?.notoriety, one?.aggroRange, one?.goesFor];
    };
    assert.deepEqual(told('voidthing'), [6, 10, 'good']);
    assert.deepEqual(told('pixie'), [3, 10, 'evil']);
    assert.deepEqual(told('wolf'), [6, 10, undefined]);
    assert.deepEqual(told('sheep'), [3, 0, undefined]);
  });
});

describe('skills at their cap', () => {
  test('a passed gain roll is told as the skill exercised, with or without a gain', async () => {
    const s = await game();
    const told: [number, number][] = [];
    s.world.skillExercised = (who, skill) => void told.push([who.serial, skill]);
    const master = s.person(1, 'Master', 30, 30, { [TACTICS]: 100 });
    withLuck(0, () => checkSkill(s.world, master, TACTICS, 0.5));
    assert.equal(master.skills[TACTICS], 1000, 'nowhere to rise to');
    assert.deepEqual(told, [[1, TACTICS]]);
    assert.equal(s.events.filter((event) => event.type === 'skill.gain').length, 0);
    // The roll must still come off.
    withLuck(0.99, () => checkSkill(s.world, master, TACTICS, 0.5));
    assert.equal(told.length, 1);
    // Not while the skill is held where it is.
    master.skillLocks[TACTICS] = SkillLock.locked;
    withLuck(0, () => checkSkill(s.world, master, TACTICS, 0.5));
    assert.equal(told.length, 1);
    // One learning is told too, after the gain.
    const novice = s.person(2, 'Novice', 31, 30, { [TACTICS]: 50 });
    s.world.skillExercised = (who) => void told.push([who.serial, who.skills[TACTICS] ?? 0]);
    withLuck(0, () => checkSkill(s.world, novice, TACTICS, 0.5));
    assert.deepEqual(told.at(-1), [2, 501]);
    // Nor from what is no challenge.
    checkSkill(s.world, master, TACTICS, 1);
    assert.equal(told.length, 2);
  });
});

describe('timers', () => {
  test('a delay that is no number counts as none, and holds back nothing behind it', () => {
    const clock = new ManualClock();
    const loop = new GameLoop(clock, 50);
    loop.start();
    const fired: string[] = [];
    loop.after(Number.NaN, () => fired.push('no number'));
    loop.after(undefined as unknown as number, () => fired.push('nothing'));
    loop.after(-5, () => fired.push('before now'));
    loop.after(100, () => fired.push('later'));
    clock.advance(50);
    assert.deepEqual(fired, ['no number', 'nothing', 'before now']);
    clock.advance(100);
    assert.deepEqual(fired, ['no number', 'nothing', 'before now', 'later']);
  });
});

describe('a player whose connection closes', () => {
  const departing = (s: Scene) => ({
    world: s.world,
    loop: s.loop,
    combat: s.combat,
    magic: s.magic,
    afflictions: { clear: () => undefined } as never,
  });

  test('a cursor and a prompt left open are cancelled, and one that asks again is asking nobody', async () => {
    const s = await game();
    const player = s.person(1, 'Player', 10, 10);
    const told: string[] = [];
    askTarget(
      player,
      {},
      () => told.push('picked'),
      () => {
        told.push('cursor cancelled');
        // Asking again, as a script that will not take no for an answer does.
        askTarget(player, {}, () => told.push('picked again'));
      },
    );
    askPrompt(
      player,
      () => told.push('typed'),
      () => {
        told.push('prompt cancelled');
        throw new Error('a cancel that fails');
      },
    );
    clientGone(departing(s), player, 'acct');
    assert.deepEqual(told, ['cursor cancelled', 'prompt cancelled']);
    assert.equal(player.targetRequest, undefined);
    assert.equal(player.promptRequest, undefined);
  });
});

describe('the status bar', () => {
  test('followers are what the keeper of pets says, and nothing where nobody keeps them', async () => {
    const s = await game();
    const master = s.person(1, 'Master', 30, 30, { 35: 120, 2: 120 });
    assert.deepEqual(followersOf(s.world, master), { followers: 0, followersMax: 5 });
    const mare = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 });
    assert.ok(mare);
    s.pets().adopt(s.scripts.being(mare) as never, s.scripts.being(master));
    assert.deepEqual(followersOf(s.world, master), { followers: 2, followersMax: 5 });
    s.world.services.delete('pets');
    assert.deepEqual(followersOf(s.world, master), {});
  });
});

describe('what is carried', () => {
  test("what lies in one's own trade box still weighs on one, until the trade is done", async () => {
    const s = await game();
    const alys = s.person(1, 'Alys', 30, 30);
    const benet = s.person(2, 'Benet', 31, 30);
    const coins = s.give(alys, GOLD, 5000);
    const before = { alys: carriedWeight(s.world, alys), benet: carriedWeight(s.world, benet) };
    lift(s.world, alys, coins.serial, 5000);
    drop(s.world, alys, coins.serial, 0, 0, 0, benet.serial);
    const box = s.world.items.childrenOf(alys.serial).find((item) => item.trade !== undefined);
    assert.ok(box, 'a trade is open');
    assert.equal(coins.place.kind === 'container' && coins.place.parent, box.serial);
    assert.equal(carriedWeight(s.world, alys), before.alys, 'still hers to carry');
    assert.equal(carriedWeight(s.world, benet), before.benet);
    // Done: it is his, and both are told what they now carry.
    const statusBefore = s.packets(benet, 0x11).length;
    const theirs = s.world.items.childrenOf(benet.serial).find((item) => item.trade !== undefined);
    assert.ok(theirs);
    s.world.trades.accept(alys, box.serial, true);
    s.world.trades.accept(benet, theirs.serial, true);
    assert.equal(carriedWeight(s.world, alys), before.alys - 100);
    assert.equal(carriedWeight(s.world, benet), before.benet + 100);
    assert.ok(s.packets(benet, 0x11).length > statusBefore, 'his status bar is sent again');
  });
});

describe('how far apart', () => {
  test('two places on different maps are no walkable distance apart', () => {
    assert.equal(tilesApart({ x: 10, y: 10, map: 0 }, { x: 13, y: 12, map: 0 }), 3);
    assert.equal(tilesApart({ x: 10, y: 10, map: 0 }, { x: 10, y: 10, map: 1 }), Infinity);
    assert.equal(tilesApart({ x: 10, y: 10, map: 1 }, { x: 10, y: 15 }), 5, 'a bare spot');
  });
});

describe('what is worn', () => {
  test('taken off by the server, as onto a corpse, its kind is told; moved while not worn, nobody is', async () => {
    const s = await game();
    const p = s.person(1, 'P', 30, 30);
    const pack = s.world.items.equippedOn(p.serial, 21)!;
    const dagger = s.world.items.create(DAGGER, { kind: 'equipped', parent: p.serial, layer: 1 });
    const told: string[] = [];
    s.world.itemUnequipped = (who, item) => void told.push(`${who.name} off ${item.serial}`);
    takeOff(s.world, dagger, { kind: 'equipped', parent: p.serial, layer: 2 });
    assert.deepEqual(told, [], 'from one hand to the other it is still worn');
    takeOff(s.world, dagger, { kind: 'container', parent: pack.serial, x: 1, y: 1 });
    assert.deepEqual(told, [`P off ${dagger.serial}`]);
    assert.equal(dagger.place.kind === 'container' && dagger.place.parent, pack.serial);
    takeOff(s.world, dagger, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    assert.equal(told.length, 1);
    assert.equal(dagger.place.kind, 'world');
  });
});

describe('piles and armour', () => {
  test('whoever keeps a pile by its serial is told when part of it is taken', async () => {
    const s = await game();
    const p = s.person(1, 'P', 30, 30);
    const pile = s.give(p, GOLD, 10);
    const told: [number, number, number, number][] = [];
    s.world.itemSplit = (by, taken, rest) =>
      void told.push([by.serial, taken.serial, taken.amount, rest.amount]);
    assert.equal(lift(s.world, p, pile.serial, 4), undefined);
    assert.equal(told.length, 1);
    assert.deepEqual(told[0], [1, pile.serial, 4, 6]);
    drop(s.world, p, pile.serial, 0, 0, 0, p.serial);
    // Taken whole, nothing is split.
    lift(s.world, p, pile.serial, 4);
    assert.equal(told.length, 1);
  });

  test('things put down on one spot lie one above another, as high as can be reached', async () => {
    const s = await game();
    const data = testTerrain().data;
    s.world.tileData = data;
    const lying = (z: number, graphic = GOLD): ItemRecord =>
      s.world.items.create(graphic, { kind: 'world', map: 0, x: 40, y: 40, z });
    assert.equal(s.world.pileHeight(0, 40, 40, 0, 17), 0, 'a bare tile');
    // A robe has no height of its own in this data; a stair step is four high and something to lie on.
    lying(0, ROBE);
    assert.equal(s.world.pileHeight(0, 40, 40, 0, 17), 0);
    lying(0, 0x200);
    assert.equal(s.world.pileHeight(0, 40, 40, 0, 17), 0, 'what is stood on is not counted twice');
    // Tall things: an open door's graphic, twenty high and not in the way, reaches past seventeen.
    lying(0, 0x6a6);
    assert.equal(s.world.pileHeight(0, 40, 40, 0, 17), null, 'no more fits');
    assert.equal(s.world.pileHeight(0, 40, 40, 0, 40), 20, 'for one who reaches higher, above it');
    assert.equal(s.world.pileHeight(0, 41, 40, 0, 17), 0, 'the next tile is its own');
  });

  test('armour that asks more strength than its wearer has is not put on', async () => {
    const s = await game();
    const p = s.person(1, 'P', 30, 30);
    const robe = s.give(p, ROBE);
    s.world.tileData = testTerrain().data;
    s.world.kindArmourStrength = (item) => (item === robe ? 80 : undefined);
    assert.equal(s.world.armourStrengthOf(robe), 80);
    assert.equal(s.world.armourStrengthOf(s.give(p, DAGGER)), undefined);
    lift(s.world, p, robe.serial, 1);
    equip(s.world, p, robe.serial, 22, p.serial);
    assert.equal(robe.place.kind, 'container', 'sixty strength is not eighty');
    assert.equal(s.clilocs(p).at(-1), 500213);
    p.str = 80;
    lift(s.world, p, robe.serial, 1);
    equip(s.world, p, robe.serial, 22, p.serial);
    assert.equal(robe.place.kind, 'equipped');
    assert.equal(lift(s.world, p, robe.serial, 1), undefined);
    drop(s.world, p, robe.serial, 0, 0, 0, p.serial);
    // From Age of Shadows on, Lower Requirements takes its share off.
    s.world.setEra('aos', { by: 'test', backup: null });
    s.world.items.setData(robe, { props: { properties: { lowerRequirements: 50 } } });
    assert.equal(s.world.armourStrengthOf(robe), 40);
  });
});
