import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Creature, Thing } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { DOOR, SIMULATION, STATIONS } from '../scripts/game/features/kotl-city/_data.ts';
import type { KotlCity } from '../scripts/game/features/kotl-city/index.ts';
import { bestiary } from './support/game.ts';
import { scene, type Scene } from './support/scene.ts';

/** Kotl City stays taken away when staff take it, and a battle simulation carries on over a restart. */

const TER_MUR = 5;
const KINDS = new Set(['kotlautomaton', 'spectralkotlwarrior', 'spectralmyrmidexwarrior']);
const BEASTS = (await bestiary()).filter((kind) => KINDS.has(kind.key));

async function world(s: Scene = scene()) {
  for (const map of DEFAULT_MAPS) s.world.maps.set(map.id, { ...map, tiles: undefined });
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra('tol', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.scripts.setSetting('system:kotl-city', 'running', 'on');
  s.clock.advance(2000);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const kotl = (): KotlCity => s.world.services.get('kotl-city') as unknown as KotlCity;
  const thingsAt = (spot: { x: number; y: number }): Thing[] =>
    [...s.world.items.at(TER_MUR, spot.x, spot.y)].map((item) => s.scripts.thing(item));
  const warriors = (): Creature[] =>
    s.scripts.engine
      .creatures()
      .filter((one) => /spectral(kotl|myrmidex)warrior/.test(one.kind) && !one.dead);
  return { s, being, kotl, thingsAt, warriors };
}

test('taken away by staff, the city is not laid again by the clock until staff place it', async () => {
  const w = await world();
  assert.equal(w.kotl().status().placed, true);
  assert.equal(w.kotl().status().removed, false);
  assert.ok(w.kotl().remove() > 0);
  assert.equal(w.kotl().status().removed, true, 'the status says staff took it away');
  w.s.clock.advance(3 * 60_000);
  assert.equal(w.kotl().status().placed, false, 'still away after the clock has ticked');
  assert.equal(w.thingsAt(DOOR).length, 0);
  // Nor after a restart.
  const again = await world(w.s.restart());
  again.s.clock.advance(2 * 60_000);
  assert.equal(again.kotl().status().placed, false);
  assert.equal(again.kotl().status().removed, true, 'and says so after a restart');
  // Placed by staff, it is the clock's to keep again.
  assert.ok(again.kotl().place() > 0);
  assert.equal(again.kotl().status().placed, true);
  assert.equal(again.kotl().status().removed, false);
});

test('a simulation under way carries on over a restart: its level, its cores and its warriors', async () => {
  const w = await world();
  const p = w.s.person(1, 'P1', 10, 10);
  w.s.world.relocate(p, { map: TER_MUR, x: 545, y: 2300, z: 0 });
  const docksOf = (index: number): Thing[] =>
    w
      .thingsAt({ x: STATIONS[index]!.x + 1, y: STATIONS[index]!.y + 1 })
      .filter((one) => one.kind === 'power core dock');
  for (let i = 0; i < STATIONS.length; i++) {
    const core = w.being(p).give('stasis chamber power core', 1)!;
    assert.equal(w.kotl().dock(docksOf(i)[0]!, core, w.being(p)), true);
  }
  w.s.clock.advance(30_000);
  assert.equal(w.warriors().length, SIMULATION.spawnAt(0));
  const before = w.kotl().status().simulation;

  const after = await world(w.s.restart());
  const sim = () => after.kotl().status().simulation;
  assert.equal(sim().active, true, 'still under way');
  assert.equal(sim().level, before.level);
  assert.equal(after.kotl().status().stations.powered, STATIONS.length, 'the cores are kept');
  after.s.clock.advance(30_000);
  assert.equal(after.warriors().length, SIMULATION.spawnAt(0), 'its warriors raised again');
  assert.equal(sim().out, SIMULATION.spawnAt(0));
});
