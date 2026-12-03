import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { mlQuest, mlQuester, slay } from '../scripts/game/quests/_ml-quests.ts';
import { mlWorld } from './support/ml-quests.ts';

/**
 * A slay objective's own word for each kill that still counts (A Tangled Web's
 * "Blood from the creature goes into Jaacar's barrel.", 1095037): told after the
 * count while more are wanted, and not for the last kill nor any after it.
 */

mlQuest({
  key: 'fill the barrel',
  title: 'Fill the Barrel',
  description: 'Blood for the barrel.',
  objectives: [slay('gnaws', 2, 'gnaw', { killMessage: 1095037 })],
  rewards: [{ item: 0x0eed, amount: 10, name: 'ten gold' }],
});
mlQuester('barrelgiver', { quests: ['fill the barrel'] });

describe("Mondain's Legacy's quests: a slay objective's word for each kill", () => {
  test('told after the count while more are wanted; not on the last kill or after it', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.start(hero, 'fill the barrel');
    const since = (from: number): number[] => w.s.clilocs(hero).slice(from);

    let from = w.s.clilocs(hero).length;
    w.kill(w.creature('gnaw', 122, 122), hero);
    const first = since(from);
    assert.ok(first.includes(1075051), 'You have killed a quest creature. ~1_val~ more left.');
    assert.ok(first.includes(1095037), 'Blood from the creature goes into the barrel.');
    assert.ok(
      first.indexOf(1075051) < first.indexOf(1095037),
      'after the count, as the game says it',
    );

    from = w.s.clilocs(hero).length;
    w.kill(w.creature('gnaw', 122, 122), hero);
    const last = since(from);
    assert.ok(
      last.includes(1075050),
      'You have killed all the required quest creatures of this type.',
    );
    assert.ok(!last.includes(1095037), 'the barrel is full: no word of blood');

    from = w.s.clilocs(hero).length;
    w.kill(w.creature('gnaw', 122, 122), hero);
    assert.ok(!since(from).includes(1095037), 'nor for a kill after it is full');
  });

  test('a quest without one says only the count', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    w.start(hero, 'gnaw hunt');
    w.kill(w.creature('gnaw', 122, 122), hero);
    assert.ok(w.s.clilocs(hero).includes(1075051));
    assert.ok(!w.s.clilocs(hero).includes(1095037));
  });
});
