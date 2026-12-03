import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { scene } from './support/scene.ts';

const MALAS = {
  id: 3,
  name: 'Malas',
  fileIndex: 3,
  width: 2560,
  height: 2048,
  trammelRules: true,
  since: 'aos',
} as const;

/** Doom's scripts loaded on Malas in Age of Shadows, its creatures stood in for by skeletons. */
async function malas() {
  const s = scene();
  s.world.maps.set(3, { ...MALAS, tiles: undefined });
  s.world.setEra('aos', { by: 'a test', backup: null });
  const kinds = ['demonknight', 'wandererofthevoid'];
  s.world.content = {
    ...s.world.content,
    creatures: {
      ...s.world.content.creatures,
      ...Object.fromEntries(kinds.map((kind) => [kind, s.world.content.creatures['skeleton']!])),
    },
  };
  await s.scripts.load(null);
  return { s };
}

describe('Doom: the Dark Father', () => {
  test('two Dark Fathers striking each other trade one turned blow each, not blows without end', async () => {
    const { s } = await malas();
    const a = s.npcs.spawn('demonknight', { map: 3, x: 300, y: 350, z: -1 }, 0)!;
    const b = s.npcs.spawn('demonknight', { map: 3, x: 301, y: 350, z: -1 }, 0)!;
    const one = s.scripts.being(a);
    const two = s.scripts.being(b);
    // Each as hardy as a Dark Father is: without a guard their blows would run on far past any stack.
    for (const knight of [a, b]) {
      knight.hitsMax = 30000;
      knight.hits = 30000;
    }
    const [hitsA, hitsB] = [a.hits, b.hits];
    one.damage(5, two);
    // a struck for 5; a turns 8-20 on b; b turns 8-20 back on a; a, already turning a blow, turns no more.
    const lostA = hitsA - a.hits;
    const lostB = hitsB - b.hits;
    assert.ok(lostA >= 5 + 8 && lostA <= 5 + 20, `a lost ${lostA}`);
    assert.ok(lostB >= 8 && lostB <= 20, `b lost ${lostB}`);
  });

  test('a Dark Father turns a blow back on whoever struck it', async () => {
    const { s } = await malas();
    const knight = s.npcs.spawn('demonknight', { map: 3, x: 300, y: 350, z: -1 }, 0)!;
    const hero = s.person(1, 'Hero', 30, 30);
    s.world.relocate(hero, { map: 3, x: 301, y: 350, z: -1 });
    hero.hitsMax = 100;
    hero.hits = 100;
    s.scripts.being(knight).damage(5, s.scripts.being(hero));
    assert.ok(hero.hits <= 92 && hero.hits >= 80, `hero has ${hero.hits}`);
  });
});

describe('Doom: the lamp room', () => {
  test('its gas poisons nobody in the first minute, and it takes whoever is left on the 71st breath', async () => {
    const { s } = await malas();
    const doom = s.world.services.get('doom') as unknown as { generate(): number };
    assert.ok(doom.generate() > 0);
    const built = s.world.scriptData.get('doom')?.get('built') as { levers: number[] };
    const circle = [
      [324, 64],
      [316, 65],
      [324, 58],
      [332, 64],
      [323, 72],
    ] as const;
    const five = circle.map(([x, y], i) => {
      const who = s.person(i + 1, `P${i}`, 30, 30);
      who.hitsMax = 100000;
      who.hits = 100000;
      s.world.relocate(who, { map: 3, x, y, z: -1 });
      return who;
    });
    const centre = five[0]!;
    const levers = built.levers.map((serial) => s.world.items.get(serial)!);
    const puller = s.person(9, 'Puller', 30, 30);
    const pull = (order: readonly number[]): void => {
      for (const i of order) {
        const place = levers[i]!.place as { x: number; y: number };
        s.world.relocate(puller, { map: 3, x: place.x + 1, y: place.y + 1, z: -1 });
        s.scripts.use(puller, levers[i]!);
      }
    };
    // Every order of the four levers, until the right one sends the centre player in.
    const orders: number[][] = [];
    const permute = (done: number[], rest: number[]): void => {
      if (rest.length === 0) orders.push(done);
      for (const n of rest)
        permute(
          [...done, n],
          rest.filter((m) => m !== n),
        );
    };
    permute([], [0, 1, 2, 3]);
    for (const order of orders) {
      for (const who of [...five, puller]) {
        who.hitsMax = 100000;
        who.hits = 100000;
      }
      pull(order);
      if (centre.x === 467 && centre.y === 96) break;
      s.clock.advance(2100);
    }
    assert.deepEqual([centre.x, centre.y], [467, 96], 'sent to the lamp room');
    let breaths = 0;
    let poisonedEarly = false;
    while (!centre.dead && breaths < 80) {
      centre.hits = 100000;
      s.clock.advance(5000);
      breaths++;
      if (breaths <= 11 && s.scripts.being(centre).poisonLevel !== undefined) poisonedEarly = true;
    }
    assert.ok(!poisonedEarly, 'no poison in the first minute');
    assert.ok(centre.dead, 'the room takes them');
    assert.ok(
      breaths >= 70 && breaths <= 71,
      `on the 71st breath (after ${breaths} steps of five seconds)`,
    );
  });
});

describe('Doom: the exit gate', () => {
  test("asks in the game's warning window, on a step or a use; OKAY takes them out, CANCEL keeps them", async () => {
    const { s } = await malas();
    const doom = s.world.services.get('doom') as unknown as { generate(): number };
    assert.ok(doom.generate() > 0);
    const gate = s.world.items.at(3, 433, 326).find((item) => item.data?.kind === 'doom exit gate');
    assert.ok(gate, 'the exit gate');
    const who = s.person(1, 'Leaver', 30, 30);
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    const press = (button: number): void => {
      const [serial, open] = [...who.gumps.entries()].at(-1)!;
      s.answer(who, serial, open.typeId, button);
    };
    s.world.relocate(who, { map: 3, x: 433, y: 327, z: 4 });
    s.scripts.use(who, gate);
    assert.equal(who.gumps.size, 1, 'asked');
    press(0);
    await settle();
    assert.deepEqual([who.x, who.y], [433, 327], 'CANCEL: still in Doom');
    s.world.relocate(who, { map: 3, x: 433, y: 326, z: 4 });
    s.world.arrived?.(who);
    assert.equal(who.gumps.size, 1, 'asked on a step');
    press(1);
    await settle();
    assert.deepEqual([who.map, who.x, who.y], [3, 2350, 1270], 'OKAY: out of Doom');
  });
});
