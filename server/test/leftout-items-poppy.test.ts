import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene } from './support/scene.ts';
import { resourceOf } from '../scripts/game/features/plants/_data.ts';

/** Publish 57 (December 2008, Mondain's Legacy): the poppy patch's poppies dust identifies a seed. */

test("a poppy patch gives poppies dust from Mondain's Legacy, nothing before", () => {
  const upTo = (era: 'se' | 'ml') => (key: 'ml' | 'sa') => key === 'ml' && era === 'ml';
  assert.equal(resourceOf('poppy patch', 'plain', upTo('ml')), 'poppies dust');
  assert.equal(resourceOf('poppy patch', 'plain', upTo('se')), undefined);
});

test('poppies dust identifies a seed for a charge, refuses one known, and pours into another dust', async () => {
  const s = scene();
  s.world.setEra('ml', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const pat = s.person(1, 'Pat', 40, 40);
  const being = s.scripts.being(pat);
  const dust = being.give('poppies dust')!;
  assert.equal(dust.data['charges'], 8);
  assert.deepEqual(dust.ownTooltip, [{ cliloc: 1060741, args: '8' }]);
  const seed = being.give('seed')!;
  seed.set('plantType', 'poppy patch');
  seed.set('plantHue', 'plain');
  seed.set('showType', false);

  s.scripts.use(pat, s.world.items.get(dust.serial)!);
  assert.equal(s.clilocs(pat).at(-1), 500343, 'What do you wish to appraise and identify?');
  s.pick(pat, s.world.items.get(seed.serial)!);
  assert.equal(seed.data['showType'], true);
  assert.equal(seed.givenName, 'plain poppy patch seed');
  assert.equal(dust.data['charges'], 7);

  s.scripts.use(pat, s.world.items.get(dust.serial)!);
  s.pick(pat, s.world.items.get(seed.serial)!);
  assert.equal(s.clilocs(pat).at(-1), 1114369, 'This seed has already been identified.');
  assert.equal(dust.data['charges'], 7, 'no charge for a seed already known');

  const other = being.give('poppies dust')!;
  other.set('charges', 2);
  s.scripts.use(pat, s.world.items.get(other.serial)!);
  s.pick(pat, s.world.items.get(dust.serial)!);
  assert.equal(s.clilocs(pat).at(-1), 1158448, 'You combine the charges on the items.');
  assert.equal(other.exists, false);
  assert.equal(dust.data['charges'], 9);

  // Kept over a restart.
  const next = s.restart();
  assert.equal(next.world.items.get(dust.serial)?.data?.props?.['charges'], 9);
});

test("poppies dust is not of the eras before Mondain's Legacy", async () => {
  const s = scene();
  s.world.setEra('se', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const being = s.scripts.being(s.person(1, 'Pat', 40, 40));
  assert.equal(being.give('poppies dust'), undefined);
});
