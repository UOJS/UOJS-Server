import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

const CORPSE = 0x2006;
const bare = (key: string): string => key.replaceAll(' ', '');

async function world(kinds: readonly string[], era: EraKey = 'ej') {
  const s = scene();
  const wanted = new Set(kinds.map(bare));
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const hero = s.person(1, 'Hero', 30, 30);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const spawn = (kind: string, x = 34, y = 30): Creature => {
    const made = s.npcs.spawn(bare(kind), { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `${kind} is made`);
    return being(made) as Creature;
  };
  /** Kills a creature and gives back what its body holds, by kind (or by graphic, for the plain). */
  const kill = (creature: Creature): { kinds: string[]; graphics: number[] } => {
    const { x, y } = creature;
    creature.slay(being(hero));
    const corpse = s.world.items.inRange(0, x, y, 0).find((item) => item.itemId === CORPSE);
    assert.ok(corpse, 'it leaves a body');
    const held = s.world.items.childrenOf(corpse.serial);
    return {
      kinds: held.map((item) => String(item.data?.kind ?? '')),
      graphics: held.map((item) => item.itemId),
    };
  };
  return {
    s,
    hero,
    being,
    spawn,
    kill,
    make: (kind: string): Thing | undefined => being(hero).give(kind),
  };
}

describe('the animals, mounts, summoned and named creatures', () => {
  test('what the named creatures are said to leave are things the game has', async () => {
    const { make } = await world([]);
    for (const kind of [
      'slith eye',
      'toxic venom sac',
      'silver serpent venom',
      'kirin brains',
      'unicorn ribs',
      'abscess tail',
      'coils fang',
      'grobus fur',
      'paladin gloves',
      'disintegrating thesis notes',
      'pet parrot',
      'resolves bridle',
      'salivas feather',
      'thrashers tail',
      'blight',
      'scourge',
      'taint',
      'putrefaction',
      'corruption',
      'muculent',
      'mallet and chisel',
      'light yarn',
    ])
      assert.ok(make(kind), kind);
  });

  test("the bodies of Mondain's Legacy's named creatures hold what its quests ask for", async () => {
    const { spawn, kill, make } = await world([
      'abscess',
      'coil',
      'grobu',
      'thrasher',
      'saliva',
      'red death',
    ]);
    const drops = [
      ['abscess', 'abscess tail'],
      ['coil', 'coils fang'],
      ['grobu', 'grobus fur'],
      ['thrasher', 'thrashers tail'],
      ['saliva', 'salivas feather'],
      ['red death', 'resolves bridle'],
    ] as const;
    drops.forEach(([kind, drop], i) => {
      const held = kill(spawn(kind, 34, 20 + i * 4));
      assert.ok(
        held.kinds.includes(drop) || held.graphics.includes(make(drop)!.graphic),
        `${kind} leaves ${drop}`,
      );
    });
  });

  test('Meraktus leaves the resources of the peerless and a mallet and chisel', async () => {
    const { spawn, kill, make } = await world(['meraktus', 'tormented minotaur']);
    const { graphics } = kill(spawn('meraktus'));
    assert.ok(graphics.includes(make('mallet and chisel')!.graphic));
    const resources = ['blight', 'scourge', 'taint', 'putrefaction', 'corruption', 'muculent'];
    assert.ok(resources.some((kind) => graphics.includes(make(kind)!.graphic)));
  });

  test('cats and dogs are of an animal’s colour, snakes of a snake’s, and a fire steed carries ash and rubies', async () => {
    const { spawn, kill } = await world([
      'cat',
      'dog',
      'snake',
      'giant serpent',
      'fire steed',
      'injured wolf',
    ]);
    for (const kind of ['cat', 'dog', 'injured wolf']) {
      const { hue } = spawn(kind);
      assert.ok(hue >= 2301 && hue <= 2318, `${kind}: ${hue}`);
    }
    for (const kind of ['snake', 'giant serpent']) {
      const { hue } = spawn(kind);
      assert.ok(hue >= 2001 && hue <= 2018, `${kind}: ${hue}`);
    }
    const { graphics } = kill(spawn('fire steed'));
    assert.ok(graphics.includes(0x0f8c), 'sulfurous ash');
    assert.ok(graphics.includes(0x0f13), 'rubies');
  });

  test('a giant serpent’s and a death adder’s blows carry poison; a blade spirit and an energy vortex are proof against it', async () => {
    const { spawn } = await world([
      'giant serpent',
      'death adder',
      'blade spirits',
      'energy vortex',
      'summoned daemon',
      'summoned air elemental',
    ]);
    assert.equal(spawn('giant serpent').natural?.poisonLevel, 3);
    assert.equal(spawn('death adder').natural?.poisonLevel, 3);
    assert.equal(spawn('blade spirits').natural?.poisonImmune, 4);
    assert.equal(spawn('energy vortex').natural?.poisonImmune, 4);
    assert.equal(spawn('summoned daemon').natural?.poisonImmune, 1);
    assert.equal(spawn('summoned air elemental').natural?.sound, 655);
  });

  test('taming a cu sidhe, a reptalon or one of the Valley of Eodon’s great beasts costs it half its stats', async () => {
    const kinds = [
      'cu sidhe',
      'reptalon',
      'blood fox',
      'lion',
      'ossein ram',
      'sabertoothed tiger',
      'triceratops',
    ];
    const { spawn } = await world(kinds);
    for (const kind of kinds) assert.equal(spawn(kind).natural?.statLossAfterTame, true, kind);
  });

  test('a leather wolf is of Stygian Abyss, and howls for its fellows as it fights', async () => {
    const before = await world(['leather wolf', 'leather wolf fellow'], 'ml');
    assert.equal(before.s.npcs.spawn('leatherwolf', { map: 0, x: 34, y: 30, z: 0 }, 0), undefined);
    const { s, hero, being, spawn } = await world(['leather wolf', 'leather wolf fellow']);
    const wolf = spawn('leather wolf', 32, 30);
    wolf.attack(being(hero));
    s.clock.advance(3_000);
    const fellows = [...s.world.mobiles.values()].filter(
      (mobile) => mobile.npc?.kind === 'leatherwolffellow',
    );
    assert.equal(fellows.length, 3);
    assert.ok(s.clilocs(hero).includes(1113132), 'The leather wolf howls for help');
  });

  test('Rikktor’s blows shake the ground under those about him', async () => {
    const { s, hero, being, spawn } = await world(['rikktor']);
    const rikktor = spawn('rikktor', 31, 30);
    const bystander = s.person(2, 'Bystander', 35, 32);
    being(bystander).setHits(100);
    const random = Math.random;
    Math.random = () => 0;
    try {
      rikktor.attack(being(hero));
      s.clock.advance(10_000);
    } finally {
      Math.random = random;
    }
    assert.ok(bystander.hits < 100 || bystander.dead, 'one eight tiles off is shaken');
  });
});
