import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Titles } from '../scripts/game/social/titles.ts';
import { scene } from './support/scene.ts';

/**
 * Champion titles fade ninety points a day whether their holder keeps
 * killing or not: a kill does not put the day off.
 */

const DAY = 86_400_000;

describe('champion titles: fading', () => {
  test('a kill does not hold the day’s loss off; a spawn’s first points start the day', async () => {
    const s = scene();
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const titles = s.world.services.get('titles') as unknown as Titles;
    const m = s.person(1, 'Hunter', 30, 30);
    const being = s.scripts.being(m);
    titles.setChampion(being, 'arachnid', 500);
    being.save('championTitles', {
      ...(being.saved['championTitles'] as object),
      changed: { arachnid: Date.now() - DAY - 1000 },
    });
    titles.championKill(being, 'arachnid', 0);
    titles.championKill(being, 'abyss', 0);
    s.clock.advance(3_601_000);
    const kept = being.saved['championTitles'] as { points: Record<string, number> };
    assert.equal(kept.points['arachnid'], 500 + 1 - 90, 'lost a day’s ninety though killing');
    assert.equal(kept.points['abyss'], 1, 'a new spawn’s points start their own day');
  });
});
