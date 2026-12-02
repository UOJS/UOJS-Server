import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { PADS } from '../scripts/game/features/kotl-city/_data.ts';
import { inPits } from '../scripts/game/features/myrmidex-threat/_data.ts';
import type { MyrmidexThreat } from '../scripts/game/features/myrmidex-threat/index.ts';
import myrmidexThings from '../scripts/game/features/myrmidex-threat/index.ts';
import { MACAW_NESTS } from '../scripts/game/features/valley-of-eodon/_data.ts';
import eodonThings from '../scripts/game/features/valley-of-eodon/items.ts';
import valleyThings from '../scripts/game/features/valley-of-one/index.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The Valley of Eodon's features over a restart and for the dead: a macaw
 * nest's foil sheet comes back by the world's time, what burns out or melts in
 * seconds is never saved, and a ghost walks the ways out of the Myrmidex Pits
 * and Kotl City as the living do.
 */

const TER_MUR = 5;

interface Eodon {
  status(): { nests: { placed: number; bare: number } };
}
interface Nest {
  pieces: number[];
  foil?: number;
  back?: number;
}

async function world(era: EraKey = 'tol') {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: 1, name: 'Trammel', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) => /myrmidex|eodon|kotl|valley/i.test(String(e.where))),
    [],
  );
  // Kotl City is laid a second after the scripts are read.
  s.clock.advance(2000);
  const engine = s.scripts.engine;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const person = (
    serial: number,
    at: { map: number; x: number; y: number; z?: number },
  ): Mobile => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, { z: 0, ...at });
    return m;
  };
  const thingsOf = (kind: string): Thing[] =>
    [...s.world.items.all()].map((one) => s.scripts.thing(one)).filter((one) => one.kind === kind);
  return { s, engine, being, service, person, thingsOf };
}

describe('Time of Legends: the Valley of Eodon over a restart', () => {
  test("a macaw nest's foil sheet is back by the world's time, and one whose time is of before a restart comes back at once", async () => {
    const { s, service, person, being, engine } = await world();
    const eodon = service<Eodon>('eodon');
    const [x, y, z] = MACAW_NESTS[0]!;
    const key = `${x},${y}`;
    const climber = person(1, { map: TER_MUR, x: x + 1, y, z: z + 9 });
    const foil = engine.thingsNear(being(climber), 0).find((one) => one.kind === 'macaw nest foil');
    assert.ok(foil, 'the foil sheet');
    const before = Date.now();
    withLuck(0.1, () => engine.forbidden('lift', being(climber), foil));
    assert.equal(eodon.status().nests.bare, 1);
    const kept = (): Record<string, Nest> =>
      s.world.scriptData.get('eodon')?.get('nests') as Record<string, Nest>;
    const back = kept()[key]!.back!;
    assert.ok(
      back >= before + 60_000 - 5000 && back <= Date.now() + 91_000 + 5000,
      `in milliseconds of the world's time: ${back}`,
    );

    // As a shard that kept the game's own seconds would find it after a restart: long due.
    s.world.setScriptData('eodon', 'nests', {
      ...kept(),
      [key]: { ...kept()[key]!, back: 86_400 },
    });
    s.clock.advance(6000);
    assert.equal(eodon.status().nests.bare, 0, 'back at once');
    assert.ok(kept()[key]!.foil !== undefined, 'its sheet lies in it again');
  });

  test('the infernus fire, a myrmidex hill and the Tyrannosaurus Rex ice are never saved', () => {
    const passing = (kinds: readonly unknown[], name: RegExp): boolean[] =>
      (kinds as { made?: string; key?: string; script?: { passing?: boolean } }[])
        .filter((one) => one.made === 'item' && name.test(String(one.key)))
        .map((one) => one.script?.passing === true);
    assert.deepEqual(passing(eodonThings, /^infernus ?fire$/), [true]);
    assert.deepEqual(passing(myrmidexThings, /^myrmidex ?hill$/), [true]);
    assert.deepEqual(passing(valleyThings, /^tyrannosaurus ?ice( ?top)?$/), [true, true]);
  });
});

describe('Time of Legends: the ways of the Valley for the dead', () => {
  test('a ghost walks out of the Myrmidex Pits by the lift', async () => {
    const w = await world();
    const threat = w.service<MyrmidexThreat>('myrmidex-threat');
    const out = w
      .thingsOf('myrmidex way')
      .find((one) => one.spot && inPits({ map: TER_MUR, x: one.spot.x, y: one.spot.y }));
    const at = out?.spot;
    assert.ok(out && at, 'a way out of the pits');
    const m = w.person(1, { map: TER_MUR, x: at.x, y: at.y });
    w.s.combat.kill(m);
    assert.ok(w.being(m).dead, 'a ghost');
    threat.stepWay(out, w.being(m));
    assert.equal(inPits(m), false, `out of the pits: ${m.x},${m.y}`);
  });

  test("a ghost walks out of Kotl City by its gate's pad", async () => {
    const w = await world();
    const pad = PADS.find((one) => one.from.x === 542 && one.from.y === 2478)!;
    const m = w.person(1, { ...pad.from });
    w.s.combat.kill(m);
    assert.ok(w.being(m).dead, 'a ghost');
    w.s.world.arrived?.(m);
    assert.deepEqual(
      { x: m.x, y: m.y },
      { x: pad.to.x, y: pad.to.y },
      'up to the road, where Hal is',
    );
  });
});
