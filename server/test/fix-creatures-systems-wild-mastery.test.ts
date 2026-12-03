import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { PetTraining } from '../scripts/game/creatures/pet-training.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';

/**
 * Time of Legends' wild lions, sabre-toothed tigers, triceratops and ossein rams fight with their
 * kind's mastery: given at their spawn, and given again when they are brought back over a restart.
 */

const MASTERY = 'fights with Fencing mastery';

async function world(era: EraKey): Promise<Scene> {
  const s = scene();
  for (const kind of await bestiary()) if (kind.key === 'lion') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return s;
}

async function restarted(s: Scene): Promise<Scene> {
  const again = s.restart();
  await again.scripts.load(null);
  assert.deepEqual(again.scripts.errors, []);
  return again;
}

const fightsWithMastery = (c: Creature): boolean => c.abilities.some((a) => a.name === MASTERY);

describe('a wild Time of Legends creature keeps its mastery over a restart', () => {
  test('from Time of Legends: a wild lion fights with Fencing mastery after a restart as before it', async () => {
    const s = await world('tol');
    const lion = s.scripts.engine.makeCreature('lion', { map: 0, x: 40, y: 40, z: 0 }, 0);
    assert.ok(lion);
    assert.ok(fightsWithMastery(lion), 'at its spawn');
    const moves = lion.data['weaponMoves'];

    const again = await restarted(s);
    const back = again.world.mobiles.get(lion.serial);
    assert.ok(back?.npc, 'the lion is back');
    const handle = again.scripts.being(back) as Creature;
    assert.ok(fightsWithMastery(handle), 'after the restart');
    assert.equal(handle.abilities.filter((a) => a.name === MASTERY).length, 1, 'given once');
    assert.deepEqual(handle.data['weaponMoves'], moves, 'its moves as they were');
  });

  test('a tamed lion is laid out from its training over a restart, its mastery once, not as a wild one', async () => {
    const s = await world('tol');
    s.clock.advance(100);
    const tamer = s.scripts.being(s.person(1, 'Tamer', 41, 40));
    const lion = s.scripts.engine.makeCreature('lion', { map: 0, x: 40, y: 40, z: 0 }, 0);
    assert.ok(lion);
    (s.world.services.get('pets') as unknown as Pets).adopt(lion, tamer);
    (s.world.services.get('pet-training') as unknown as PetTraining).tamed(lion, tamer);
    assert.ok(fightsWithMastery(lion));
    // Something in its pack keeps it in the world (not stabled) while its master is away.
    lion.dress(0x0e75, 0x15).add('gold', 10);

    const again = await restarted(s);
    again.clock.advance(100);
    const handle = again.scripts.being(again.world.mobiles.get(lion.serial)!) as Creature;
    assert.equal(handle.masterSerial, 1, "still the tamer's");
    assert.equal(handle.abilities.filter((a) => a.name === MASTERY).length, 1, 'its mastery, once');
  });
});
