import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/** What a peerless master calls to its side, and the master itself, are never born paragons. */

interface Helper {
  helper(
    boss: Being,
    kind: string,
    at: { map: number; x: number; y: number; z: number },
  ): Being | undefined;
}

async function world() {
  const s = scene();
  s.world.maps.set(2, {
    ...s.world.map(0),
    id: 2,
    fileIndex: 2,
    name: 'Ilshenar',
    width: 2304,
    height: 1600,
    tiles: undefined,
  } as never);
  const wanted = new Set(['enslavedsatyr', 'chiefparoxysmus', 'skeleton']);
  for (const kind of await bestiary()) if (wanted.has(kind.key)) s.scripts.builtin(kind);
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  return s;
}

test("on the paragons' map, with every roll a paragon, a peerless helper is not one, though a creature made plainly is", async () => {
  const s = await world();
  const engine = s.scripts.engine;
  const peerless = s.world.services.get('peerless') as unknown as Helper;
  const saPeerless = s.world.services.get('sa-peerless') as unknown as Helper;
  const real = Math.random;
  Math.random = () => 0;
  try {
    const plain = engine.makeCreature('skeleton', { map: 2, x: 100, y: 100, z: 0 }, 0)!;
    assert.equal(plain.data['paragon'], true, 'the rolls make one born plainly a paragon');
    const boss = engine.makeCreature('chiefparoxysmus', { map: 2, x: 110, y: 100, z: 0 }, 0)!;
    const one = peerless.helper(boss, 'enslavedsatyr', { map: 2, x: 112, y: 100, z: 0 })!;
    assert.ok(one, 'a helper');
    assert.notEqual(one.data['paragon'], true, "an ML master's helper");
    const two = saPeerless.helper(boss, 'skeleton', { map: 2, x: 113, y: 100, z: 0 })!;
    assert.ok(two, 'a helper');
    assert.notEqual(two.data['paragon'], true, "a Stygian Abyss master's helper");
    const after = engine.makeCreature('skeleton', { map: 2, x: 120, y: 100, z: 0 }, 0)!;
    assert.equal(after.data['paragon'], true, 'and paragons are born again after');
  } finally {
    Math.random = real;
  }
});
