import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scene, withLuck } from './support/scene.ts';
import { TRACK } from '../scripts/game/features/heritage-items/_data.ts';

/** Sutek's dirty gear (Stygian Abyss): polished into a gear of Dawn's Music Box. */

async function sa() {
  const s = scene();
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const pat = s.person(1, 'Pat', 40, 40);
  return { s, pat, being: s.scripts.being(pat) };
}

const gearsOf = (being: ReturnType<Awaited<ReturnType<typeof sa>>['s']['scripts']['being']>) =>
  being.pack!.contents().filter((one) => one.madeAs === 'dawns music gear');

for (const [roll, rarity] of [
  [0.01, 'rare'],
  [0.3, 'common'],
  [0.7, 'uncommon'],
] as const) {
  test(`a dirty gear polished on a roll of ${roll} gives a ${rarity} song`, async () => {
    const { s, pat, being } = await sa();
    const dirty = being.give('suteks dirty gear')!;
    assert.equal(dirty.data['cliloc'], 1115722);
    withLuck(roll, () => s.scripts.use(pat, s.world.items.get(dirty.serial)!));
    assert.equal(s.clilocs(pat).at(-1), 1115723, 'You have polished the dirty gear...');
    assert.equal(dirty.exists, false);
    const [gear] = gearsOf(being);
    assert.ok(gear);
    assert.equal(TRACK.get(Number(gear.data['track']))?.[2], rarity);
  });
}

test('the dirty gear is not of the eras before Stygian Abyss', async () => {
  const s = scene();
  s.world.setEra('ml', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.equal(s.scripts.being(s.person(1, 'Pat', 40, 40)).give('suteks dirty gear'), undefined);
});
