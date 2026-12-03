import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/** Fortune's Fire Casino on Trammel in High Seas, placed and its people standing. */
async function casino() {
  const s = scene();
  const trammel = DEFAULT_MAPS.find((one) => one.id === 1)!;
  s.world.maps.set(1, { ...trammel, tiles: undefined });
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const fc = s.world.services.get('fire-casino') as unknown as { place(): number };
  assert.ok(fc.place() > 0);
  s.clock.advance(10_000);
  const hero = s.person(1, 'Hero', 4050, 3320);
  s.world.relocate(hero, { map: 1, x: 4050, y: 3320, z: 0 });
  const girl = [...s.world.mobiles.values()].find(
    (m) => m.npc && s.scripts.being(m).kind?.replace(/\W/g, '') === 'casinowaitress',
  )!;
  assert.ok(girl, 'a drinks girl');
  const ask = (m: Mobile): void => {
    s.world.relocate(m, { map: 1, x: girl.x + 1, y: girl.y, z: girl.z });
    s.scripts.usedBeing(m, girl);
  };
  const grogs = (m: Mobile): Thing[] =>
    (s.scripts.being(m).pack?.contents() ?? []).filter((t) => t.kind === 'fortunes fire grog');
  return { s, hero, ask, grogs };
}

describe("Fortune's Fire Casino: the drinks girls", () => {
  test('leaving the game and coming back does not give two more drinks before the hour is out', async () => {
    const { s, hero, ask, grogs } = await casino();
    ask(hero);
    ask(hero);
    ask(hero);
    assert.equal(grogs(hero).length, 2, 'two, and no more');
    s.world.events.emit('player.leave', { serial: hero.serial, name: hero.name });
    s.clock.advance(60_000);
    ask(hero);
    assert.equal(grogs(hero).length, 2, 'still two after leaving and coming back');
    s.clock.advance(3_600_000);
    ask(hero);
    assert.equal(grogs(hero).length, 3, 'an hour on, more');
  });
});
