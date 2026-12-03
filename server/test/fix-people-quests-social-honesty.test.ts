import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Honesty: a lost item given back to its owner. One who gains is told so;
 * a Knight of Honesty, who can gain no more, is told only that.
 */

interface Honesty {
  spawnAt(spot: { map: number; x: number; y: number; z: number }): Thing | undefined;
}

async function country() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.content = {
    ...s.world.content,
    regions: [{ name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[0, 0, 20, 20]] }],
  } as typeof s.world.content;
  s.world.setEra('hs', { by: 'a test', backup: null });
  s.scripts.builtin(
    creature('honest grocer', {
      name: 'a grocer',
      bodies: [400],
      hits: [100, 100],
      damage: [1, 1],
      wrestling: 0,
      aggroRange: 0,
      invulnerable: true,
      sells: [{ item: 'dagger', price: 100, buys: 10 }],
    }),
  );
  await s.scripts.load(null);
  const honesty = s.world.services.get('honesty') as unknown as Honesty;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const hero = s.person(1, 'Hero', 30, 30);
  const grocer = s.npcs.spawn('honestgrocer', { map: 0, x: 10, y: 10, z: 0 }, 0)!;
  const setHonesty = (points: number): void =>
    being(hero).save('virtues', { ...(being(hero).saved['virtues'] as object), honesty: points });
  /** A lost item found by the hero and handed to its owner. */
  const giveBack = (): void => {
    const lost = honesty.spawnAt({ map: 0, x: 31, y: 30, z: 0 })!;
    s.world.relocate(hero, { map: 0, x: 30, y: 30, z: 0 });
    withLuck(0, () => {
      assert.equal(lift(s.world, hero, lost.serial, 1), undefined);
      s.world.itemHandled?.(hero, s.world.items.get(lost.serial)!, 'lift', undefined);
      drop(s.world, hero, lost.serial, 0, 0, 0, being(hero).pack!.serial);
    });
    s.world.relocate(hero, { map: 0, x: 11, y: 10, z: 0 });
    assert.equal(s.world.mobileReceives?.(hero, grocer, s.world.items.get(lost.serial)!), true);
  };
  return { s, hero, setHonesty, giveBack };
}

describe('Honesty: given back to its owner', () => {
  test('one who gains is told they gained', async () => {
    const { s, hero, giveBack } = await country();
    giveBack();
    assert.ok(s.told(hero).includes('You have gained in Honesty.'));
  });

  test('a Knight of Honesty is told only that no more can be gained', async () => {
    const { s, hero, setHonesty, giveBack } = await country();
    setHonesty(21000);
    giveBack();
    assert.ok(s.clilocs(hero).includes(1153771));
    assert.ok(!s.told(hero).includes('You have gained in Honesty.'), s.told(hero).join(' | '));
  });
});
