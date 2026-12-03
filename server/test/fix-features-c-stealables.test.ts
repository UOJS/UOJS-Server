import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HouseSystem } from '../src/world/houses.ts';
import { MultiData } from '../src/world/multis.ts';
import { INCENSE } from '../scripts/game/features/stealable-artifacts/_doom.ts';
import { scene } from './support/scene.ts';
import type { Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { kindOf } from '../scripts/game/features/stealable-artifacts/_data.ts';
import type { StealableArtifacts } from '../scripts/game/features/stealable-artifacts/index.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/** The incense burner lit locked down in a house, by those the house lets at it. */
test('an incense burner locked down in a house is lit by its owner, not by a stranger', async () => {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('tol', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  const owner = s.person(1, 'Owner', 40, 46);
  const placer = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(placer.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  const burner = s.scripts.being(owner).give('incense burner', 1)!;
  const item = s.world.items.get(burner.serial)!;
  s.world.items.move(item, { kind: 'world', map: 0, x: 41, y: 40, z: 0 });
  s.scripts.heard(owner, 'I wish to lock this down');
  s.pick(owner, item);
  assert.equal(s.clilocs(owner).at(-1), 501721, 'Locked down!');
  assert.equal(burner.fixed, true);
  const stranger = s.person(2, 'Stranger', 41, 41);
  s.scripts.use(stranger, item);
  assert.ok((INCENSE.unlit as readonly number[]).includes(burner.graphic), 'not lit by a stranger');
  s.scripts.use(owner, item);
  assert.ok((INCENSE.lit as readonly number[]).includes(burner.graphic), 'lit by its owner');
});

/** Taken away and placed again, a stolen artifact still comes back at its own time. */
test('a stolen artifact keeps its time to come back when its place is taken away and placed again', async () => {
  const s = scene();
  s.world.maps.set(1, {
    ...s.world.map(0),
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
    tiles: undefined,
  });
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const steal = s.world.services.get('stealable-artifacts') as unknown as StealableArtifacts;
  const things = (): Thing[] => [...s.world.items.all()].map((one) => s.scripts.thing(one));
  steal.place('ararat');
  const anchor = things().find((one) => one.kind === kindOf('SternAnchorOfBmvArarat'))!;
  const thief = s.person(1, 'Thief', 30, 30, { [SKILL_NAMES.indexOf('Stealing')]: 100 });
  s.world.relocate(thief, { map: 1, x: 6304, y: 1664, z: 11 });
  assert.equal(steal.stolen(anchor, s.scripts.being(thief)), true);
  const ararat = () => steal.status().find((one) => one.key === 'ararat')!;
  const total = ararat().total;
  assert.equal(steal.remove('ararat'), total - 1);
  assert.equal(steal.place('ararat'), total - 1, 'all but the stolen anchor');
  const item = ararat().items.find((one) => one.kind === kindOf('SternAnchorOfBmvArarat'))!;
  assert.equal(item.standing, false);
  assert.ok(item.backInHours! >= 153, 'still days away');
});
