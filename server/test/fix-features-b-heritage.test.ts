import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Mobile } from '../src/world/mobile.ts';
import { mlWorld } from './support/ml-quests.ts';

type World = Awaited<ReturnType<typeof mlWorld>>;

function giverOf(w: World, kind: string, x: number, y: number): Mobile {
  const made = w.s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
  assert.ok(made, `no giver "${kind}"`);
  return w.s.world.mobiles.get(made.serial)!;
}

const remember = (w: World, hero: Mobile, keys: readonly string[]): void =>
  w
    .being(hero)
    .save(
      'mlQuestsDone',
      Object.fromEntries(keys.map((key) => [key, { until: 0, forever: true }])),
    );

describe("Heritage: Darius and Nedrick say all of the client's lines for them", () => {
  test('Darius tells the rest of his lessons and the choice to do none; with some done, the heading before what is left', async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Hero', 120, 120);
    const darius = giverOf(w, 'darius', 121, 120);
    w.talk(hero, darius);
    w.s.clock.advance(71_000);
    const said = w.s.clilocs(hero);
    for (const line of [1073998, 1073999, 1074000, 1074001, 1074398, 1074399, 1074400])
      assert.ok(said.includes(line), `intro line ${line}`);
    remember(w, hero, ['the joys of life', 'defending the herd']);
    w.talk(hero, darius);
    w.s.clock.advance(15_000);
    const now = w.s.clilocs(hero);
    const at = now.lastIndexOf(1074002);
    assert.ok(at >= 0, 'not all the lessons learned');
    assert.equal(now[at + 1], 1074003, 'You yet must perform these services:');
    assert.ok(now.slice(at + 2).includes(1072783), 'a lesson left');
  });

  test("Nedrick's heading and his own words to one who has done every deed", async () => {
    const w = await mlWorld();
    const hero = w.s.person(1, 'Elf', 120, 120);
    w.being(hero).setRace('elf');
    const nedrick = giverOf(w, 'nedrick', 121, 120);
    remember(w, hero, ['ingenuity']);
    w.talk(hero, nedrick);
    w.s.clock.advance(10_000);
    const some = w.s.clilocs(hero);
    const at = some.lastIndexOf(1074412);
    assert.ok(at >= 0, 'a good start');
    assert.equal(some[at + 1], 1074413, 'You must yet perform these deeds:');
    remember(w, hero, ['ingenuity', 'heave ho', 'responsibility', 'all season adventurer']);
    w.s.clock.advance(5_000);
    w.talk(hero, nedrick);
    w.s.clock.advance(11_000);
    const all = w.s.clilocs(hero);
    assert.ok(all.includes(1074410), 'his own words');
    assert.ok(!all.includes(1074004), "not the elves' story");
  });
});
