import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The enchanted apple, each era's rules: Mondain's Legacy two minutes between (Publish 46) and
 * the Blood Oath lifted (Publish 53); High Seas thirty seconds and a chance to fail by the curses
 * on (Publish 71); Time of Legends never failing, thirty to forty-five seconds by their weight
 * (Publish 92).
 */

const APPLE = 0x2fd8;

type Afflictions = {
  curse(
    who: Being,
    stats: readonly ('str' | 'dex' | 'int')[],
    by: number,
    seconds: number,
  ): boolean;
};
type Necromancy = {
  evilOmen(caster: Being, target: Being): boolean;
  bloodOath(caster: Being, target: Being): string | undefined;
  curses(target: Being): number;
};

async function world(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const pat = s.person(1, 'Pat', 40, 40);
  const being = s.scripts.being(pat);
  const afflictions = s.world.services.get('afflictions') as unknown as Afflictions;
  const eat = (): number | undefined => {
    const apple = s.give(pat, APPLE);
    s.scripts.use(pat, apple);
    return s.clilocs(pat).at(-1);
  };
  return { s, pat, being, afflictions, eat };
}

test("an apple is no thing before Mondain's Legacy; from it one made by its look is an enchanted apple", async () => {
  const se = await world('se');
  se.eat();
  assert.equal(se.s.clilocs(se.pat).includes(1074846), false);
  const ml = await world('ml');
  const apple = ml.being.give('enchanted apple')!;
  assert.deepEqual([apple.graphic, apple.hue], [APPLE, 0x488]);
});

test("Mondain's Legacy: the curses lifted, and two minutes before another", async () => {
  const { s, being, afflictions, eat } = await world('ml');
  const necromancy = s.world.services.get('necromancy') as unknown as Necromancy;
  afflictions.curse(being, ['str'], 10, 120);
  assert.notEqual(being.statMod('str', 'curse'), 0);
  // A Blood Oath too (Publish 53).
  assert.equal(necromancy.bloodOath(s.scripts.being(s.person(2, 'Nec', 41, 40)), being), undefined);
  assert.equal(necromancy.curses(being), 1);
  assert.equal(
    eat(),
    1074846,
    'A tasty bite of the enchanted apple lifts all curses from your soul.',
  );
  assert.equal(being.statMod('str', 'curse'), 0);
  assert.equal(necromancy.curses(being), 0, 'the Blood Oath broken');
  s.clock.advance(119_000);
  assert.equal(eat(), 1070772, 'You must wait a few seconds before you can use that item.');
  s.clock.advance(2_000);
  assert.equal(eat(), 1074846);
});

test('High Seas: thirty seconds between, and with three curses on a low roll fails without the wait', async () => {
  const { s, being, afflictions, eat } = await world('hs');
  const necro = s.scripts.being(s.person(2, 'Nec', 41, 40));
  afflictions.curse(being, ['str'], 10, 120);
  afflictions.curse(being, ['dex'], 10, 120);
  (s.world.services.get('necromancy') as unknown as Necromancy).evilOmen(necro, being);
  const apples = s.world.services.get('enchanted-apple') as unknown as {
    curses(who: Being): number;
  };
  assert.equal(apples.curses(being), 3);
  assert.equal(
    withLuck(0, () => eat()),
    1150174,
    'The apple was not strong enough to purify you.',
  );
  assert.notEqual(being.statMod('str', 'curse'), 0, 'nothing lifted');
  // No wait after a failure: at once another, on a high roll, lifts them.
  assert.equal(
    withLuck(0.99, () => eat()),
    1074846,
  );
  assert.equal(apples.curses(being), 0);
  s.clock.advance(29_000);
  assert.equal(eat(), 1151180, 'You must wait a while before eating another enchanted apple.');
  s.clock.advance(2_000);
  assert.equal(eat(), 1074846);
});

test('Time of Legends: never fails, and the wait grows with the weight of the curses lifted', async () => {
  const { s, being, afflictions, eat } = await world('tol');
  // A Curse on all three weighs four: thirty-four seconds.
  afflictions.curse(being, ['str', 'dex', 'int'], 10, 120);
  assert.equal(
    withLuck(0, () => eat()),
    1074846,
  );
  assert.equal(being.statMod('str', 'curse'), 0);
  s.clock.advance(33_000);
  assert.equal(eat(), 1151180);
  s.clock.advance(2_000);
  assert.equal(eat(), 1074846, 'nothing on: thirty seconds');
  s.clock.advance(29_000);
  assert.equal(eat(), 1151180);
  s.clock.advance(2_000);
  assert.equal(eat(), 1074846);
});
