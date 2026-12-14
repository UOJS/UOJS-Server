import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { chaseMs, type Chaser } from '../scripts/game/creatures/_chase.ts';
import { creatureSettings, withCreatureSettings } from '../src/scripting/creature-settings.ts';
import type { Being, Creature } from '../src/scripting/index.ts';
import { chasePaceOf } from '../src/world/creatures.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * How fast a wild creature comes after someone: from Age of Shadows by its
 * dexterity, before it by its kind, and seldom faster than a player walks
 * (a step in 400 milliseconds).
 */

const one = (kind: string, more: Partial<Chaser> = {}): Chaser => ({
  kind,
  dex: 90,
  hits: 100,
  hitsMax: 100,
  stam: 90,
  stamMax: 90,
  ...more,
});

describe('the pace of a chase', () => {
  test('from Age of Shadows it goes by dexterity, between 0.8 and 0.4 seconds a step', () => {
    assert.equal(chaseMs(one('orc', { dex: 150 }), true), 400);
    assert.equal(chaseMs(one('orc', { dex: 600 }), true), 400, 'no quicker than that');
    assert.equal(chaseMs(one('orc', { dex: 75 }), true), 600);
    assert.equal(chaseMs(one('orc', { dex: 25 }), true), 733);
    assert.equal(chaseMs(one('orc', { dex: 1 }), true), 733, 'nor slower, for the clumsy');
  });

  test('and the wearier it is the slower; its wounds do not count', () => {
    const orc = { dex: 150, stamMax: 100 };
    assert.equal(chaseMs(one('orc', { ...orc, stam: 50 }), true), 600);
    assert.equal(chaseMs(one('orc', { ...orc, stam: 0 }), true), 800);
    assert.equal(chaseMs(one('orc', { ...orc, stam: 100, hits: 1 }), true), 400);
    assert.equal(chaseMs(one('orc', { dex: 150, stam: 0, stamMax: 0 }), true), 400);
  });

  test('a paragon is quicker, once and not twice for it; a few bosses have a pace of their own', () => {
    assert.equal(chaseMs(one('orc', { dex: 150, paragon: true, quicker: 1.2 }), true), 200);
    assert.equal(chaseMs(one('orc', { dex: 75, paragon: true, quicker: 1.2 }), true), 400);
    assert.equal(chaseMs(one('orc', { dex: 75, paragon: true, quicker: 2.4 }), true), 200);
    assert.equal(chaseMs(one('semidar', { dex: 25 }), true), 300);
    assert.equal(chaseMs(one('vorpalbunny'), true), 200);
    assert.equal(chaseMs(one('constructor', { dex: 150 }), true), 400, 'whatever its name');
    assert.equal(chaseMs(one('neira', { dex: 150, quicker: 1.25 }), true), 320, 'one made quicker');
  });

  test('before it, by its kind and how badly it is hurt', () => {
    assert.equal(chaseMs(one('zombie'), false), 700);
    assert.equal(chaseMs(one('orc'), false), 550);
    assert.equal(chaseMs(one('lich'), false), 400);
    assert.equal(chaseMs(one('reaper'), false), 400, 'one in none of the lists');
    assert.equal(chaseMs(one('silverserpent'), false), 275);
    assert.equal(chaseMs(one('orc', { hits: 50 }), false), 950);
    assert.equal(chaseMs(one('orc', { stam: 0, dex: 1 }), false), 550);
  });

  test('what its kind says outright is always its pace', () => {
    for (const aos of [true, false])
      assert.equal(chaseMs(one('orc', { chaseSeconds: 0.25, hits: 1, stam: 1 }), aos), 250);
  });
});

async function world(era: 'lbr' | 'aos' | 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  for (const kind of await bestiary())
    if (['orc', 'greywolf', 'zombie', 'vorpalbunny'].includes(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const made = (kind: string, x: number, y: number): Creature => {
    const mobile = s.npcs.spawn(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(mobile, `a ${kind} is made`);
    return being(mobile) as Creature;
  };
  return { s, being, made };
}

describe('a creature after someone', () => {
  for (const era of ['lbr', 'aos', 'ej'] as const)
    test(`an orc falls behind one who walks away (${era})`, async () => {
      const { s, being, made } = await world(era);
      const walker = s.person(1, 'Walker', 25, 30);
      const orc = made('orc', 24, 30);
      orc.attack(being(walker));
      // It has its first thought by then, whenever that falls.
      withLuck(0.99, () => s.clock.advance(1600));
      let ahead = 0;
      withLuck(0.99, () => {
        for (let i = 0; i < 12; i++) {
          assert.ok(being(walker).step(2), 'the way is clear');
          s.clock.advance(400);
          ahead = orc.distanceTo(being(walker));
        }
      });
      assert.ok(orc.fighting?.is(being(walker)), 'it is after them still');
      assert.ok(ahead >= 3 && ahead <= 7, `it is ${ahead} tiles behind after twelve steps`);
    });

  test('it thinks as often however slowly it goes', async () => {
    const { s, being, made } = await world('aos');
    const prey = being(s.person(1, 'Prey', 30, 30));
    const thoughts = async (seconds: number): Promise<number> => {
      const orc = made('orc', 31, 30);
      orc.data['stepSeconds'] = seconds;
      orc.attack(prey);
      let n = 0;
      const real = Math.random;
      // Each thought asks once whether it makes its idle sound, first of all its rolls.
      Math.random = () => (n++, 0.99);
      try {
        s.clock.advance(6000);
      } finally {
        Math.random = real;
      }
      s.npcs.remove(s.world.mobiles.get(orc.serial)!);
      return n;
    };
    const [quick, slow] = [await thoughts(0.24), await thoughts(2.4)];
    assert.ok(slow > quick * 0.8, `${slow} rolls going slowly, ${quick} going quickly`);
  });

  test('its steps keep its own pace, whatever the server’s ticks and its thoughts', async () => {
    const { s, being, made } = await world('aos');
    const prey = being(s.person(1, 'Prey', 30, 30));
    for (const [seconds, least, most] of [
      [0.35, 16, 18],
      [0.2, 29, 31],
      [0.6, 9, 11],
    ] as const) {
      const orc = made('orc', 34, 30);
      orc.data['stepSeconds'] = seconds;
      orc.attack(prey);
      withLuck(0.99, () => s.clock.advance(1600));
      let steps = 0;
      withLuck(0.99, () => {
        for (let t = 0; t < 6000; t += 50) {
          // Always put back out of reach, it is always on its way.
          if (orc.distanceTo(prey) <= 2) orc.moveTo({ map: 0, x: 38, y: 30, z: 0 });
          const { x, y } = orc;
          s.clock.advance(50);
          if (orc.x !== x || orc.y !== y) steps++;
        }
      });
      assert.ok(steps >= least && steps <= most, `${steps} steps in 6 seconds at ${seconds}`);
      s.npcs.remove(s.world.mobiles.get(orc.serial)!);
    }
  });

  test('one whose foe hides between two thoughts takes no more steps after them', async () => {
    const { s, being, made } = await world('aos');
    const walker = s.person(1, 'Walker', 30, 30);
    const orc = made('orc', 40, 30);
    orc.data['stepSeconds'] = 0.1;
    orc.attack(being(walker));
    const start = orc.x;
    for (let t = 0; t < 2000 && orc.x === start; t += 50) withLuck(0.99, () => s.clock.advance(50));
    assert.ok(orc.x < start, 'it is on its way');
    being(walker).hide();
    const { x, y } = orc;
    withLuck(0.99, () => s.clock.advance(200));
    assert.deepEqual([orc.x, orc.y], [x, y]);
  });

  test('a vorpal bunny runs at its pace, and no quicker for its own script', async () => {
    const { s, being, made } = await world('aos');
    const hunter = being(s.person(1, 'Hunter', 20, 30));
    const bunny = made('vorpalbunny', 22, 30);
    bunny.attack(hunter);
    const start = bunny.x;
    for (let t = 0; t < 2000 && bunny.x === start; t += 50)
      withLuck(0.99, () => s.clock.advance(50));
    const from = bunny.x;
    withLuck(0.99, () => s.clock.advance(1000));
    const went = bunny.x - from;
    assert.ok(went >= 4 && went <= 6, `it ran ${went} tiles in a second`);
  });

  test('a pet told to attack goes at a pet’s pace, as it did', async () => {
    const { s, being, made } = await world('aos');
    const master = being(s.person(1, 'Master', 30, 30));
    const wolf = made('greywolf', 30, 31);
    const far = made('zombie', 45, 31);
    const pets = s.world.services.get('pets') as unknown as {
      adopt(pet: Being, master: Being): void;
      order(pet: Being, what: string, at?: Being): void;
    };
    pets.adopt(wolf, master);
    pets.order(wolf, 'attack', far);
    // Its first thought falls when it will: it is timed from its first step.
    const start = wolf.x;
    for (let t = 0; t < 2000 && wolf.x === start; t += 50) s.clock.advance(50);
    const from = wolf.x;
    withLuck(0.99, () => s.clock.advance(2400));
    assert.ok(wolf.x - from >= 6, `it went ${wolf.x - from} tiles in 2.4 seconds`);
  });
});

describe('the setting for it', () => {
  const orc = {
    name: 'an orc',
    bodies: [17],
    hits: [10, 20],
    stepMs: 400,
    notoriety: 6,
    damage: [1, 2],
    swingMs: 2000,
    wrestling: 50,
    aggroRange: 10,
  } as const;

  test('left alone it says nothing; changed it is the pace; nothing again takes it off', () => {
    const offered = creatureSettings(orc);
    assert.equal(offered['chaseSeconds']?.default, 0);
    assert.equal(withCreatureSettings(orc, offered, { chaseSeconds: 0 }).chaseMs, undefined);
    assert.equal(withCreatureSettings(orc, offered, { chaseSeconds: 0.3 }).chaseMs, 300);
    assert.equal(withCreatureSettings(orc, offered, { chaseSeconds: 0.01 }).chaseMs, 100);
    assert.equal(chasePaceOf(0.01), 100, 'the same for a script');
    assert.equal(chasePaceOf(0), undefined);
    assert.equal(chasePaceOf(Infinity), undefined, 'no pace at all');
    const quick = { ...orc, chaseMs: 250 };
    const own = creatureSettings(quick);
    assert.equal(own['chaseSeconds']?.default, 0.25);
    assert.equal(withCreatureSettings(quick, own, { chaseSeconds: 0 }).chaseMs, undefined);
  });
});
