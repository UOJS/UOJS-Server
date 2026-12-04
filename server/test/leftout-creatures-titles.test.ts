import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { Titles } from '../scripts/game/social/titles.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

/**
 * The 4 December left-out audit: the Valley of Eodon's champion titles (Time of Legends,
 * Publish 90), Explorer, Huntsman and Msafiri of the Valley, earned on the Dragon Turtle's spawn.
 */

const TER_MUR = 5;

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of await bestiary()) if (kind.key === 'myrmidexdrone') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const titles = (): Titles => s.world.services.get('titles') as unknown as Titles;
  return { s, being, titles };
}

describe("the Valley of Eodon's champion titles", () => {
  test('Explorer above 300 points, Huntsman above 600, Msafiri above 800', async () => {
    const { s, being, titles } = await world();
    const m = s.person(1, 'Hunter', 30, 30);
    titles().setChampion(being(m), 'valley', 301);
    assert.deepEqual(titles().championTitles(being(m)), [
      { type: 'valley', title: ': Explorer of the Valley' },
    ]);
    titles().setChampion(being(m), 'valley', 601);
    assert.equal(titles().championTitles(being(m))[0]?.title, ': Huntsman of the Valley');
    titles().setChampion(being(m), 'valley', 801);
    assert.equal(titles().championTitles(being(m))[0]?.title, ': Msafiri of the Valley');
  });

  test("a creature of the Valley's spawn slain counts toward them", async () => {
    const { s, being, titles } = await world();
    const spawns = s.world.services.get('champion-spawns') as unknown as { generate(): number };
    spawns.generate();
    const state = s.world.scriptData.get('champion-spawns')?.get('spawn:valley') as object;
    assert.ok(state, 'the Valley spawn is there');
    s.world.setScriptData('champion-spawns', 'spawn:valley', {
      ...state,
      active: true,
      level: 0,
      kills: 0,
      out: [],
    });
    const hero = s.person(1, 'Hunter', 10, 10);
    s.world.relocate(hero, { map: TER_MUR, x: 451, y: 1696, z: 65 });
    const drone = s.scripts.engine.makeCreature(
      'myrmidexdrone',
      { map: TER_MUR, x: 452, y: 1696, z: 65 },
      0,
    )!;
    titles().setChampion(being(hero), 'valley', 300);
    drone.data['championSpawn'] = 'valley';
    drone.data['championRank'] = 2;
    s.combat.kill(s.world.mobiles.get(drone.serial)!, hero);
    const kept = being(hero).saved['championTitles'] as { points?: Record<string, number> };
    assert.equal(kept?.points?.['valley'], 303, 'its rank and one');
    assert.deepEqual(titles().championTitles(being(hero)), [
      { type: 'valley', title: ': Explorer of the Valley' },
    ]);
    assert.ok(
      s.events.some(
        (e) => e.type === 'titles.champion' && String(e.data['title']).includes('Valley'),
      ),
    );
  });

  test('an unknown spawn is still refused, and the Valley is among those named', async () => {
    const { s, being, titles } = await world();
    const m = s.person(1, 'Hunter', 30, 30);
    const refused = titles().setChampion(being(m), 'nowhere', 1);
    assert.match(refused ?? '', /valley/);
  });
});
