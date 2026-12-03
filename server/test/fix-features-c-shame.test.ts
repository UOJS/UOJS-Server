import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene } from './support/scene.ts';

/** The Whetstone of Enervation's parts are found in a bag within the pack too. */
test('the three parts form the whetstone though two lie in a pouch in the pack', async () => {
  const s = scene();
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const m = s.person(1, 'P', 10, 10);
  const being = s.scripts.being(m);
  const grit = being.give('quartz grit', 1)!;
  const pouch = being.give('backpack', 1)!;
  assert.ok(pouch.isContainer);
  pouch.add('corrosive ash', 1);
  pouch.add('cursed oilstone', 1);
  s.scripts.use(m, s.world.items.get(grit.serial)!);
  assert.ok(s.clilocs(m).includes(1151812), 'formed');
  assert.ok(being.pack!.contents().some((one) => one.kind === 'whetstone of enervation'));
  assert.equal(pouch.contents().length, 0, 'the parts used');
});

test("the spawns' flame and wind elementals may leave a crystal, as their lesser kin do", async () => {
  const { CRYSTAL_DROPS } = await import('../scripts/game/features/shame/_data.ts');
  assert.deepEqual(CRYSTAL_DROPS['flameelemental'], CRYSTAL_DROPS['lesserflameelemental']);
  assert.deepEqual(CRYSTAL_DROPS['windelemental'], CRYSTAL_DROPS['lesserwindelemental']);
});
