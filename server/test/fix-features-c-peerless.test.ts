import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';
import { HouseSystem } from '../src/world/houses.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { MultiData } from '../src/world/multis.ts';
import { buildMultiFiles, testTerrain } from './support/terrain.ts';

/** From Time of Legends a peerless master gives a mastery primer to one with a right to its loot. */

async function slay(era: EraKey) {
  const s = scene();
  s.world.maps.set(0, { ...s.world.map(0), width: 7168, height: 4096, tiles: undefined });
  for (const kind of await bestiary()) if (kind.key === 'dreadhorn') s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const m = s.person(1, 'Hunter', 100, 100);
  const being: Being = s.scripts.being(m);
  const boss = s.scripts.engine.makeCreature('dreadhorn', { map: 0, x: 101, y: 100, z: 0 }, 0)!;
  s.scripts.engine.reportHarm(being, boss);
  boss.damage(Math.floor(boss.hitsMax / 2), being);
  s.combat.kill(s.world.mobiles.get(boss.serial)!, m);
  s.clock.advance(100);
  const primers = [...s.world.items.all()].filter((item) => item.data?.kind === 'mastery primer');
  return { s, m, primers };
}

test('Time of Legends: the Dread Horn slain gives its hunter a mastery primer, and says so', async () => {
  const { s, m, primers } = await slay('tol');
  assert.equal(primers.length, 1);
  assert.ok(s.clilocs(m).includes(1156209), 'You have received a mastery primer!');
});

test('before Time of Legends, no primer', async () => {
  const { primers } = await slay('sa');
  assert.equal(primers.length, 0);
});

// ---- the parrot perch ------------------------------------------------------------------------

async function home() {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  const { index, data } = buildMultiFiles();
  s.world.multis = MultiData.parse(index, data);
  s.world.setEra('ml', { by: 'a test', backup: null });
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((one) => /parrot|peerless/i.test(String(one.where))),
    [],
  );
  const owner = s.person(1, 'Owner', 40, 46);
  const deed = s.scripts.being(owner).give('stone-and-plaster house deed', 1)!;
  s.scripts.use(owner, s.world.items.get(deed.serial)!);
  s.pick(owner, { x: 40, y: 44 });
  s.world.relocate(owner, { map: 0, x: 40, y: 40, z: 0 });
  const being = s.scripts.being(owner);
  const perches = () =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.data['parrotPerch'] === true && one.exists);
  const parrots = () =>
    s.scripts.engine.creatures().filter((one) => one.kind === 'perchedparrot' && !one.dead);
  return { s, owner, being, perches, parrots };
}

test('a parrot perch placed in a house; a pet parrot sits on it, and goes into its deed when it is taken down', async () => {
  const h = await home();
  const deed = h.being.give('parrot perch', 1)!;
  h.s.scripts.use(h.owner, h.s.world.items.get(deed.serial)!);
  h.s.pick(h.owner, { x: 40, y: 39 });
  assert.equal(h.perches().length, 1, 'placed');
  const perch = h.perches()[0]!;
  // Aimed at something else.
  const parrot = h.being.give('pet parrot', 1)!;
  const hue = parrot.hue;
  h.s.scripts.use(h.owner, h.s.world.items.get(parrot.serial)!);
  assert.ok(h.s.clilocs(h.owner).includes(1072612));
  h.s.pick(h.owner, h.s.world.items.get(deed.serial) ?? { x: 41, y: 41 });
  assert.ok(h.s.clilocs(h.owner).includes(1072614), 'no perch');
  // At the perch.
  h.s.scripts.use(h.owner, h.s.world.items.get(parrot.serial)!);
  h.s.pick(h.owner, h.s.world.items.get(perch.serial)!);
  assert.equal(h.parrots().length, 1, 'it sits');
  assert.equal(parrot.exists, false);
  const sat = h.parrots()[0]!;
  assert.equal(sat.hue, hue);
  assert.equal(sat.z, (perch.spot?.z ?? 0) + 12);
  // A second parrot: the perch has one.
  const second = h.being.give('pet parrot', 1)!;
  h.s.scripts.use(h.owner, h.s.world.items.get(second.serial)!);
  h.s.pick(h.owner, h.s.world.items.get(perch.serial)!);
  assert.ok(h.s.clilocs(h.owner).includes(1072616));
  // A wafer given makes it talk.
  const wafer = h.being.give('parrot wafer', 1)!;
  lift(h.s.world, h.owner, wafer.serial, 1);
  drop(h.s.world, h.owner, wafer.serial, 0, 0, 0, sat.serial);
  assert.equal(wafer.exists, false, 'eaten');
  // Taken down by the owner: its deed, with the parrot in it.
  const fit = h.s.world.services.get('addons') as unknown as {
    chop(by: unknown, piece: unknown): boolean;
  };
  assert.equal(fit.chop(h.being, perch), true);
  assert.equal(h.perches().length, 0);
  assert.equal(h.parrots().length, 0, 'the parrot goes with it');
  const back = h.being.pack!.contents().find((one) => one.kind === 'parrot perch')!;
  assert.ok(back, 'the deed');
  assert.equal((back.data['parrot'] as { hue: number }).hue, hue);
  // Placed again, the parrot is on it.
  h.s.scripts.use(h.owner, h.s.world.items.get(back.serial)!);
  h.s.pick(h.owner, { x: 40, y: 39 });
  assert.equal(h.parrots().length, 1, 'back on its perch');
});

test('a perched parrot is kept through a restart, still on its perch', async () => {
  const h = await home();
  const deed = h.being.give('parrot perch', 1)!;
  h.s.scripts.use(h.owner, h.s.world.items.get(deed.serial)!);
  h.s.pick(h.owner, { x: 40, y: 39 });
  const perch = h.perches()[0]!;
  const parrot = h.being.give('pet parrot', 1)!;
  h.s.scripts.use(h.owner, h.s.world.items.get(parrot.serial)!);
  h.s.pick(h.owner, h.s.world.items.get(perch.serial)!);
  const serial = h.parrots()[0]!.serial;
  const s = h.s.restart();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  s.scripts.attach({ houses: new HouseSystem(s.world, s.loop) });
  await s.scripts.load(null);
  assert.equal(s.world.mobiles.get(serial)?.npc?.kind, 'perchedparrot', 'kept');
  const kept = s.scripts.thing(s.world.items.get(perch.serial)!);
  assert.equal(kept.data['parrot'], serial);
});
