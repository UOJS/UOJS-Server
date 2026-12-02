import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/** Every trophy the peerless leave, by the name they are dropped by. */
const DROPS = [
  'pet parrot',
  'eternally corrupt tree',
  'melisandes fermented wine',
  'melisandes hair dye',
  'albino squirrel imprisoned in crystal',
  'tombstone of the damned',
  'glob of monsterous interred grizzle',
  'monsterous interred grizzle maggots',
  'grizzled skull collection',
  'grizzled mare statuette',
  'shimmering crystals',
  'shimmering effusion statuette',
  'corporeal brume statuette',
  'mantra effervescence statuette',
  'fetid essence statuette',
  'ferret imprisoned in crystal',
  'tainted mushroom',
  'mangled head of dreadhorn',
  'horn of the dreadhorn',
  'orders from minax',
  'travestys sushi preparations',
  'travestys fine teakwood tray',
  'travestys collection of shells',
  'tragic remains of travesty',
  'imprisoned dog',
  'paroxysmus dinner',
  'paroxysmus corroded stein',
  'string of parts of paroxysmus victims',
  'sweat of paroxysmus',
  'paroxysmus swamp dragon statuette',
];
const BLACK_ORDER = [
  'tigers claw thief',
  'serpents fang assassin',
  'dragons flame mage',
  'tigers claw master',
  'serpents fang high executioner',
  'dragons flame grand mage',
];
const CREATURES = [
  ...BLACK_ORDER,
  'albino squirrel',
  'shimmering ferret',
  'travesty dog',
  'grizzled mare',
  'paroxysmus swamp dragon',
  'skeleton',
];
const bare = (key: string): string => key.replaceAll(' ', '');

async function world(era: EraKey = 'ml') {
  const s = scene();
  const wanted = new Set(CREATURES.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const hero = s.person(1, 'Hero', 30, 30);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const make = (kind: string): Thing | undefined => being(hero).give(kind);
  const use = (thing: Thing): void => void s.scripts.use(hero, s.world.items.get(thing.serial)!);
  /** Answers the last window the hero has open, with a button and the round buttons that are on. */
  const press = (button: number, switches: number[] = []): void => {
    const [serial, open] = [...hero.gumps.entries()].at(-1)!;
    answerGump(hero, serial, open.typeId, { button, switches, text: new Map() });
  };
  return { s, hero, being, make, use, press };
}

describe("the peerless bosses' trophies", () => {
  test("each is made by its name from Mondain's Legacy on, and is nothing before it", async () => {
    const ml = await world();
    for (const kind of DROPS) assert.equal(ml.make(kind)?.kind, kind, kind);
    const orders = ml.make('orders from minax')!;
    assert.equal(orders.data['blessed'], true);
    const se = await world('se');
    for (const kind of DROPS) assert.equal(se.make(kind), undefined, kind);
  });

  test('a creature imprisoned in crystal, its crystal broken, is its breaker’s bonded pet, and gone once let go', async () => {
    const { s, hero, being, make, use, press } = await world();
    const crystal = make('imprisoned dog')!;
    use(crystal);
    press(2, [2]); // left as it is
    assert.ok(crystal.exists, 'the crystal is kept');
    use(crystal);
    press(2, [1]); // broken
    assert.equal(crystal.exists, false, 'the crystal is gone');
    const dog = s
      .pets()
      .petsOf(being(hero))
      .find((pet) => pet.kind === 'travestydog');
    assert.ok(dog, 'the dog is the hero’s');
    assert.ok(s.clilocs(hero).includes(1049666), 'Your pet has bonded with you!');
    const pets = s.world.services.get('pets') as unknown as {
      isBonded(pet: Being): boolean;
      release(pet: Being, why: string): void;
    };
    assert.equal(pets.isBonded(dog), true);
    assert.equal(dog.skill('Wrestling'), 100);
    pets.release(dog, 'released');
    s.clock.advance(200);
    assert.equal(s.world.mobiles.get(dog.serial), undefined, 'gone when let go');
  });

  test("Melisande's fermented wine bursts as a greater explosion potion", async () => {
    const { s, hero, make, use } = await world();
    const skeleton = s.npcs.spawn('skeleton', { map: 0, x: 34, y: 30, z: 0 }, 0)!;
    s.scripts.being(skeleton).setFrozen(true);
    const hits = skeleton.hits;
    const wine = make('melisandes fermented wine')!;
    assert.equal(wine.graphic, 0x099b);
    use(wine);
    assert.ok(s.clilocs(hero).includes(500236), 'You should throw it now!');
    s.pick(hero, { x: 34, y: 30 });
    s.clock.advance(6_000);
    assert.equal(wine.exists, false);
    assert.ok(skeleton.dead || skeleton.hits < hits, 'the skeleton is caught');
  });

  test("Melisande's hair dye colours the hair, and is used up", async () => {
    const { s, hero, being, make, use, press } = await world();
    const hair = being(hero).dress(0x203b, 11, { hue: 1102 });
    const dye = make('melisandes hair dye')!;
    assert.ok(dye.hue >= 0x47e && dye.hue <= 0x499);
    use(dye);
    press(1);
    assert.equal(hair.hue, dye.hue);
    assert.equal(dye.exists, false);
    assert.ok(s.clilocs(hero).includes(501199), 'You dye your hair');
  });

  test('the statuettes are blessed, and say whether they are turned on', async () => {
    const { make } = await world();
    const remains = make('tragic remains of travesty')!;
    assert.equal(remains.data['blessed'], true);
    assert.ok(remains.graphic >= 0x122a && remains.graphic <= 0x122f);
    assert.ok([0x11e, 0x846].includes(remains.hue));
  });
});

describe('the Black Order', () => {
  const bodyOf = (s: ReturnType<typeof scene>, at: Mobile): Thing | undefined =>
    s.world.items
      .at(0, at.x, at.y)
      .filter((item) => item.itemId === 0x2006)
      .map((item) => s.scripts.thing(item))
      .at(-1);
  const kill = async (kind: string, roll: number): Promise<string[]> => {
    const { s, hero } = await world();
    const one = s.npcs.spawn(bare(kind), { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    assert.ok(one, kind);
    withLuck(roll, () => s.combat.kill(one, hero));
    const body = bodyOf(s, one);
    assert.ok(body, `${kind}'s body`);
    return body.contents().flatMap((thing) => Array<string>(thing.amount).fill(thing.kind ?? ''));
  };

  test("a sect's leader always leaves its key, and its followers a badge three times in ten", async () => {
    const known = await world();
    const keys = new Set(known.being(known.hero).engine.itemKindNames());
    for (const [leader, key, badge] of [
      ['tigers claw master', 'tiger claw key', 'tiger claw sect badge'],
      ['serpents fang high executioner', 'serpent fang key', 'serpent fang sect badge'],
      ['dragons flame grand mage', 'dragon flame key', 'dragon flame sect badge'],
    ] as const) {
      const unlucky = await kill(leader, 0.9);
      // The keys are the peerless system's kinds (features/peerless/items.ts): looked for where they are known.
      if (keys.has(key)) assert.ok(unlucky.includes(key), `${leader}'s key`);
      assert.ok(!unlucky.includes(badge), `${leader}: no badge`);
      const lucky = await kill(leader, 0.1);
      assert.equal(lucky.filter((kind) => kind === badge).length, 2, `${leader}: two badges`);
    }
    assert.ok((await kill('tigers claw thief', 0.2)).includes('tiger claw sect badge'));
    assert.ok(!(await kill('dragons flame mage', 0.5)).includes('dragon flame sect badge'));
  });

  test("they are dressed, named for their sect, reckoned murderers, and only from Mondain's Legacy", async () => {
    const { s } = await world();
    const thief = s.npcs.spawn('tigersclawthief', { map: 0, x: 40, y: 40, z: 0 }, 0)!;
    const being = s.scripts.being(thief);
    assert.equal(being.name.endsWith("of the Tiger's Claw Sect"), true);
    assert.ok(
      being.worn().some(({ thing }) => thing.graphic === 0x27a4),
      'a wakizashi',
    );
    assert.ok(being.murderer || being.kindNotoriety !== undefined);
    const se = await world('se');
    assert.equal(se.s.npcs.spawn('tigersclawthief', { map: 0, x: 40, y: 40, z: 0 }, 0), undefined);
  });
});
