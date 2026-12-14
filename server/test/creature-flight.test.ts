import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, CreatureScript } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Which creatures run from a fight once badly hurt: most that fight or cast,
 * below a fifth of their health and by chance; animals below a tenth, always;
 * and a few never, nor a paragon, nor one with a master.
 */

type Era = 't2a' | 'aos' | 'ej';

async function world(era: Era = 'aos') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  for (const kind of await bestiary())
    if (['orc', 'lich', 'greywolf'].includes(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const fighter = being(s.person(1, 'Fighter', 30, 30));
  /** One of a kind beside the fighter and fighting them, at a share of its health. */
  const foe = (kind: string, share: number): Creature => {
    const made = s.npcs.spawn(kind, { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(made, `a ${kind} is made`);
    const c = being(made) as Creature;
    c.setHits(Math.max(1, Math.floor(c.hitsMax * share)));
    c.attack(fighter);
    return c;
  };
  return { s, being, fighter, foe };
}

describe('creatures that run from a fight', () => {
  for (const era of ['t2a', 'aos', 'ej'] as const)
    test(`an orc badly hurt runs, and comes back above half its health (${era})`, async () => {
      const { s, fighter, foe } = await world(era);
      const orc = foe('orc', 0.1);
      // The dice at the lowest: it runs at its first thought.
      withLuck(0, () => s.clock.advance(1500));
      assert.equal(orc.data['running'], true, 'it runs');
      assert.ok(orc.distanceTo(fighter) > 1, 'and is away');
      orc.setHits(orc.hitsMax);
      orc.attack(fighter);
      withLuck(0.99, () => s.clock.advance(6000));
      assert.equal(orc.data['running'], undefined, 'mended, it stops running');
      assert.equal(orc.distanceTo(fighter), 1, 'and is back in the fight');
    });

  test('one not so badly hurt, a paragon and one with a master stand their ground', async () => {
    const { s, fighter, foe } = await world();
    const hardly = foe('orc', 0.3);
    const paragon = foe('orc', 0.1);
    paragon.data['paragon'] = true;
    const pet = foe('orc', 0.1);
    pet.setMaster(fighter);
    withLuck(0, () => s.clock.advance(1500));
    for (const [who, c] of Object.entries({ hardly, paragon, pet }))
      assert.equal(c.data['running'], undefined, who);
  });

  test('a mage runs and casts nothing as it runs, until it has health and mana again', async () => {
    const { s, fighter, foe } = await world();
    const lich = foe('lich', 0.1);
    lich.data['running'] = true;
    let cast = false;
    for (let i = 0; i < 12; i++) {
      s.clock.advance(250);
      cast ||= lich.casting;
    }
    assert.equal(cast, false, 'it casts nothing');
    assert.ok(lich.distanceTo(fighter) > 1, 'it runs');
    // Whole again but spent, it runs on; with mana, it turns.
    lich.setHits(lich.hitsMax);
    lich.setMana(5);
    lich.attack(fighter);
    s.clock.advance(400);
    assert.equal(lich.data['running'], true, 'spent, it runs on');
    lich.setMana(lich.manaMax);
    lich.attack(fighter);
    // Out of its fight it may have stood idle, for five seconds at most.
    s.clock.advance(6000);
    assert.equal(lich.data['running'], undefined, 'and turns with its mana back');
  });

  test('a mage tamed as it ran casts again', async () => {
    const { s, fighter, foe } = await world();
    const lich = foe('lich', 1);
    lich.setMaster(fighter);
    const enemy = s.scripts.being(s.person(2, 'Enemy', 33, 30));
    let cast = false;
    for (let i = 0; i < 60 && !cast; i++) {
      // As it was when taken: the pets' side of the game never clears it.
      lich.data['running'] = true;
      lich.attack(enemy);
      s.clock.advance(250);
      cast = lich.casting;
    }
    assert.ok(cast, 'it casts');
  });

  test('an animal runs at a tenth of its health, and not at a seventh', async () => {
    const { s, fighter, foe } = await world();
    const wolf = foe('greywolf', 0.15);
    // The dice at the highest: the fighter's blows miss, so it is hurt no more than it is here.
    withLuck(0.99, () => s.clock.advance(1500));
    assert.equal(wolf.distanceTo(fighter), 1, 'it fights on');
    wolf.setHits(Math.floor(wolf.hitsMax * 0.1));
    withLuck(0.99, () => s.clock.advance(1500));
    assert.ok(wolf.distanceTo(fighter) > 1, 'it runs');
  });

  test('who runs, by kind', async () => {
    const kinds = new Map(
      (await bestiary()).flatMap((kind) =>
        'script' in kind ? [[kind.key, kind.script as CreatureScript] as const] : [],
      ),
    );
    const runs = (key: string): unknown => {
      const kind = kinds.get(key);
      assert.ok(kind, key);
      return kind.fleesByChance ? 'by chance' : kind.flees;
    };
    for (const key of ['orc', 'orcscout', 'lich', 'ettin', 'dragon', 'seaserpent', 'harrower'])
      assert.equal(runs(key), 'by chance', key);
    for (const key of ['horse', 'rabbit', 'greywolf', 'bird']) assert.equal(runs(key), 0.1, key);
    for (const key of ['demonknight', 'impaler', 'shadowknight', 'stygiandragon', 'dreadhorn'])
      assert.equal(runs(key), undefined, key);
  });
});
