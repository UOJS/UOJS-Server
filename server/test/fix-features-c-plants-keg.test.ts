import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { setHeld } from '../scripts/game/items/potion-keg.ts';
import { testTerrain } from './support/terrain.ts';
import { scene } from './support/scene.ts';

/** A plant given a potion from a keg draws it the keg's own way: what is left, its name and weight. */

test('a greater heal poured from a keg leaves the keg one fewer, named and weighed by what is left; the last one empties it', async () => {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  await s.scripts.load(null);
  const plants = s.world.services.get('plants') as unknown as {
    stateOf(thing: unknown): { growth?: Record<string, unknown> } | undefined;
  };
  const who: Mobile = s.person(1, 'Gardener', 12, 12);
  const being = s.scripts.being(who);
  const press = (button: number): void => {
    const [serial, open] = [...who.gumps.entries()].at(-1)!;
    s.answer(who, serial, open.typeId, button);
  };
  const plant = being.give('plant')!;
  const base = plants.stateOf(plant)!;
  plant.set('plant', {
    status: 4,
    type: 'fern',
    hue: 'plain',
    showType: false,
    level: 'owner',
    growth: { ...base.growth, water: 2, hits: 18, healPotion: 0 },
  });
  const keg = being.give('potion keg')!;
  setHeld(keg, 'greater heal potion', 2);
  s.scripts.use(who, s.world.items.get(plant.serial)!);
  press(9); // the heal potion button
  assert.equal(s.clilocs(who).at(-1), 1053067, 'You pour the potion over the plant.');
  assert.equal(plants.stateOf(plant)?.growth?.['healPotion'], 1);
  assert.equal(keg.data['held'], 1);
  assert.equal(keg.name, 'a keg of greater heal potions');
  assert.equal(keg.data['weight'], 20);

  // The plant soaks up another; the keg's last goes, and it is an empty keg.
  press(9);
  assert.equal(plants.stateOf(plant)?.growth?.['healPotion'], 2);
  assert.equal(keg.data['held'], undefined);
  assert.equal(keg.data['potion'], undefined);
  assert.equal(keg.name, 'a specially lined keg for potions');
});
