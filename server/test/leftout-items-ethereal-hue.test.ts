import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Thing, TooltipLine } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { scene } from './support/scene.ts';

/**
 * High Seas: an ethereal mount's tooltip says its hue, "Mount Hue: Normal" (1153298) for a solid
 * one and "Mount Hue: Transparent" (1078520) for a see-through one (1113818); before, no line.
 */

const MOUNT_HUE = 1113818;

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = s.scripts.being(s.person(1, 'Rider', 30, 30));
  const tooltip = (one: Thing): TooltipLine[] =>
    (s.world.services.get('tooltips') as unknown as { item(t: Thing): TooltipLine[] }).item(one);
  const hueLine = (one: Thing) => tooltip(one).find((line) => line.cliloc === MOUNT_HUE);
  return { being, hueLine };
}

test('High Seas: the ethereal says Mount Hue Transparent, or Normal once solid; the polar bear too', async () => {
  const { being, hueLine } = await world('hs');
  const horse = being.give('ethereal horse')!;
  assert.deepEqual(hueLine(horse), { cliloc: MOUNT_HUE, args: '#1078520' }, 'Transparent');
  horse.set('solid', true);
  assert.deepEqual(hueLine(horse), { cliloc: MOUNT_HUE, args: '#1153298' }, 'Normal');
  const bear = being.give('rideable polar bear')!;
  assert.deepEqual(hueLine(bear), { cliloc: MOUNT_HUE, args: '#1153298' }, 'the bear is solid');
});

test('Stygian Abyss: no Mount Hue line', async () => {
  const { being, hueLine } = await world('sa');
  assert.equal(hueLine(being.give('ethereal horse')!), undefined);
  assert.equal(hueLine(being.give('rideable polar bear')!), undefined);
});
