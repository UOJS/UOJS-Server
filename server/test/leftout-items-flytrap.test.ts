import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import { drop, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { CleanupBritannia } from '../scripts/game/features/cleanup-britannia/index.ts';
import { scene } from './support/scene.ts';

/**
 * Publish 83 (September 2013): the 16th anniversary plant deed's enormous Venus flytrap "functions
 * just like a trash can ... and is tied to the Clean up points".
 */

const GOLD = 0x0eed;

async function world() {
  const s = scene();
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const traits = s.world.traits.bind(s.world);
  s.world.traits = (graphic: number) =>
    graphic === GOLD ? { layer: 0, container: false, stackable: true } : traits(graphic);
  s.clock.advance(1500);
  const cleanup = (): CleanupBritannia =>
    s.world.services.get('cleanup-britannia') as unknown as CleanupBritannia;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const put = (m: Mobile, item: ItemRecord | Thing, into: Thing): void => {
    assert.equal(lift(s.world, m, item.serial, item.amount), undefined);
    drop(s.world, m, item.serial, 0, 0, 0, into.serial);
  };
  const later = (ms: number): void => {
    const real = Date.now;
    const then = real() + ms;
    Date.now = () => then;
    try {
      s.clock.advance(6_000);
    } finally {
      Date.now = real;
    }
  };
  return { s, cleanup, being, put, later };
}

test('the flytrap, locked down, digests what is thrown in and counts it for Clean Up Britannia', async () => {
  const { s, cleanup, being, put, later } = await world();
  const m = s.person(1, 'Ann', 10, 10);
  const flytrap = being(m).drop('enormous venus flytrap')!;
  assert.ok(flytrap.isContainer, 'it holds things');
  assert.ok(cleanup().isBarrel(flytrap));

  // Not yet a house's: it eats nothing.
  const gold = s.give(m, GOLD, 1000);
  put(m, gold, flytrap);
  assert.equal(flytrap.contents().length, 0);
  assert.equal(s.clilocs(m).at(-1), 1061637, 'You are not allowed to access this.');

  // Locked down in a house (as the house's lock down marks it).
  flytrap.set('lockedDown', 1);
  put(m, s.world.items.get(gold.serial)!, flytrap);
  s.clock.advance(100);
  assert.equal(flytrap.contents().length, 1);
  assert.ok(s.clilocs(m).includes(1154485), 'The item will be digested in three minutes.');
  assert.equal(cleanup().pointsOf(being(m)), 0, 'nothing yet');
  later(181_000);
  assert.equal(flytrap.contents().length, 0, 'digested');
  assert.equal(cleanup().pointsOf(being(m)), 10);
});

test('the flytrap is no trash can before High Seas, and the plain trash barrel still says its own words', async () => {
  const { s, being, put } = await world();
  const m = s.person(1, 'Ann', 10, 10);
  const barrel = being(m).drop('cleanup trash barrel')!;
  put(m, s.give(m, GOLD, 100), barrel);
  s.clock.advance(100);
  assert.ok(s.clilocs(m).includes(1010442), 'The item will be deleted in three minutes');
  const sa = scene();
  sa.world.setEra('sa', { by: 'a test', backup: null });
  await sa.scripts.load(null);
  assert.equal(
    sa.scripts.being(sa.person(1, 'Ann', 10, 10)).give('enormous venus flytrap'),
    undefined,
  );
});
