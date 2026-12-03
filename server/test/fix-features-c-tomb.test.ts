import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { TombOfKings } from '../scripts/game/features/tomb-of-kings/index.ts';
import { scene, withLuck } from './support/scene.ts';

/** The Serpent's Breath of the Tomb of Kings: each flame burns on its own, the energy crackles, a sign by each flame. */

const TER_MUR = 5;
const at = (x: number, y: number, z = 0) => ({ map: TER_MUR, x, y, z });

async function tomb() {
  const maps = [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ];
  const s = scene(maps.map((map) => ({ ...map, fileIndex: map.id })));
  for (const map of maps) s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra('sa', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const tok = s.world.services.get('tomb-of-kings') as unknown as TombOfKings;
  assert.ok(tok.generate() > 0);
  const person = (serial: number, spot: { map: number; x: number; y: number; z: number }) => {
    const m = s.person(serial, `P${serial}`, 10, 10);
    s.world.relocate(m, spot);
    return m;
  };
  return { s, person };
}

test("one beside three flames of the Serpent's Breath is burnt three times every five seconds", async () => {
  const { s, person } = await tomb();
  const corner = person(1, at(32, 208));
  const middle = person(2, at(35, 208));
  const before = [s.scripts.being(corner).hits, s.scripts.being(middle).hits];
  withLuck(0, () => s.clock.advance(5100));
  const lost = [
    before[0]! - s.scripts.being(corner).hits,
    before[1]! - s.scripts.being(middle).hits,
  ];
  // The corner is beside one flame (33, 207); the middle beside three (34 to 36, 207).
  assert.ok(lost[0]! > 0);
  assert.equal(lost[1], 3 * lost[0]!);
});

test('the energy wall crackles while the Flame of Order burns; the two signs stand each by its flame', async () => {
  const { s, person } = await tomb();
  const near = person(1, at(35, 210));
  const crackles = () =>
    s.packets(near, 0x54).filter((p) => [0x1dc, 0x210, 0x2f4].includes(p.readUInt16BE(2))).length;
  withLuck(0, () => s.clock.advance(5100));
  assert.ok(crackles() > 0, 'it crackles');
  s.say(person(2, at(29, 212, 3)), 'ord');
  const quiet = crackles();
  withLuck(0, () => s.clock.advance(5100));
  assert.equal(crackles(), quiet, 'out, it is silent');
  const signs = [...s.world.items.all()]
    .map((one) => s.scripts.thing(one))
    .filter((one: Thing) => one.graphic === 3025)
    .map((one) => [one.name, one.spot?.x, one.spot?.y]);
  assert.deepEqual(signs.sort(), [
    ["Chaos Shall Quell The Serpent's Wrath", 43, 208],
    ["Order Shall Steal The Serpent's Strength", 28, 208],
  ]);
});
