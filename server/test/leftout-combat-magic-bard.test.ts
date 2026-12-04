import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Masteries } from '../scripts/game/skills/_masteries.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The bard's own icons of the songs they sing on a foe, Tribulation (0x433)
 * and Despair (0x42C), from High Seas' Publish 71 ("Icon on player using
 * it"): shown while the song lasts, taken away as it ends, and not before
 * High Seas, where only the foe has an icon.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [DISCORD, MUSIC] = ['Discordance', 'Musicianship'].map(skill) as [number, number];
const [TRIBULATION, DESPAIR] = [705, 706];
const LAP_HARP = 0x0eb2;
const [DESPAIR_CASTER, TRIBULATION_CASTER, DESPAIR_TARGET] = [0x42c, 0x433, 0x424];

async function world(era: EraKey) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const art = (): Masteries => s.world.services.get('masteries') as unknown as Masteries;
  const bard = (): Mobile => {
    const m = s.person(1, 'Bard', 30, 30, { [DISCORD]: 100, [MUSIC]: 100 });
    const harp = being(m).give(LAP_HARP)!;
    being(m).data['instrument'] = harp.serial;
    being(m).give('book of masteries');
    being(m).setBaseStat('int', 200);
    m.mana = m.manaMax;
    art().learn(being(m), 'Discordance');
    return m;
  };
  const foe = (): Mobile => {
    const m = s.person(2, 'Foe', 32, 30);
    being(m).setHitsMax(500);
    being(m).setHits(500);
    return m;
  };
  const cast = (m: Mobile, id: number, at: Mobile): void => {
    s.clock.advance(3000);
    withLuck(0, () => {
      s.magic.cast(m, id);
      for (let waited = 0; waited < 4000 && !m.targetRequest; waited += 50) s.clock.advance(50);
      if (m.targetRequest) s.pick(m, at);
    });
  };
  const icon = (m: Mobile, number: number) => being(m).buffs.find((one) => one.icon === number);
  return { s, being, art, bard, foe, cast, icon };
}

describe("the bard's icons of the foe's songs, from High Seas' Publish 71", () => {
  test('Despair: the bard has its icon, with the numbers the foe has, until it ends', async () => {
    const { s, being, art, bard, foe, cast, icon } = await world('hs');
    const m = bard();
    const f = foe();
    cast(m, DESPAIR, f);
    const mine = icon(m, DESPAIR_CASTER);
    const theirs = icon(f, DESPAIR_TARGET);
    assert.ok(mine && theirs);
    assert.deepEqual([mine.title, mine.secondary], [1115741, 1115743]);
    assert.equal(mine.args, theirs.args);
    s.clock.advance(60_000);
    assert.equal(art().active(being(m)).length, 0, 'its rounds done');
    assert.equal(icon(m, DESPAIR_CASTER), undefined);
  });

  test("Tribulation: the bard's icon names the foe, the harm of a burst and its chance", async () => {
    const { being, art, bard, foe, cast, icon } = await world('hs');
    const m = bard();
    const f = foe();
    cast(m, TRIBULATION, f);
    const mine = icon(m, TRIBULATION_CASTER);
    assert.ok(mine);
    assert.deepEqual([mine.title, mine.secondary], [1115740, 1151388]);
    assert.ok(mine.args?.startsWith('Foe\t'), mine.args);
    // Another Discordance song halts it, and its icon goes.
    cast(m, DESPAIR, f);
    assert.equal(icon(m, TRIBULATION_CASTER), undefined);
    assert.ok(icon(m, DESPAIR_CASTER));
    assert.equal(art().active(being(m)).length, 1);
  });

  test('in Stygian Abyss only the foe has an icon', async () => {
    const { bard, foe, cast, icon } = await world('sa');
    const m = bard();
    const f = foe();
    cast(m, DESPAIR, f);
    assert.ok(icon(f, DESPAIR_TARGET));
    assert.equal(icon(m, DESPAIR_CASTER), undefined);
  });
});
