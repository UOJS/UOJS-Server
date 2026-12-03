import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { EraKey } from '../src/world/eras.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * The stuck menu on Ter Mur: from Stygian Abyss its own towns, the Royal
 * City and the Holy City, on Ter Mur; but in the Valley of Eodon (Time of
 * Legends) Britannia's, on Trammel.
 */

const TER_MUR = 5;
const STUCK = 0x5000 + 0x4803;

async function world(era: EraKey) {
  const s = scene();
  for (const map of [
    { id: 0, name: 'Felucca', width: 7168, height: 4096 },
    {
      id: 1,
      name: 'Trammel',
      width: 7168,
      height: 4096,
      trammelRules: true,
      since: 'uor' as const,
    },
    { id: TER_MUR, name: 'Ter Mur', width: 1280, height: 4096, since: 'sa' as const },
  ])
    s.world.maps.set(map.id, { ...map, fileIndex: map.id, tiles: undefined });
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const gm = s.person(2, 'GM', 30, 30);
  gm.accessLevel = 1;
  /** "[stuck" on someone, the town chosen by its button: taken at once. */
  const stuck = (who: Mobile, button: number): number[] => {
    s.scripts.command(gm, '[stuck');
    s.pick(gm, who);
    const sent = s.packets(gm, 0xb0).at(-1)!;
    const towns = [...readGump(sent).layout.matchAll(/xmfhtmlgump \d+ \d+ \d+ \d+ (\d+)/g)].map(
      (m) => Number(m[1]),
    );
    const [serial, open] = [...gm.gumps.entries()].find(([, g]) => g.typeId === STUCK)!;
    answerGump(gm, serial, open.typeId, { button, switches: [], text: new Map() });
    return towns;
  };
  return { s, stuck };
}

describe('the stuck menu on Ter Mur', () => {
  test('from Stygian Abyss, Ter Mur’s towns, and one is taken to them on Ter Mur', async () => {
    const { s, stuck } = await world('sa');
    const pat = s.person(1, 'Pat', 30, 30);
    s.world.relocate(pat, { map: TER_MUR, x: 900, y: 3000, z: 0 });
    const towns = stuck(pat, 1);
    assert.ok(towns.includes(1112571) && towns.includes(1112572), `${towns}`);
    assert.ok(!towns.includes(1011028), 'not Britain');
    assert.equal(pat.map, TER_MUR, 'still on Ter Mur');
    assert.ok(
      Math.abs(pat.x - 770) < 90 && Math.abs(pat.y - 3450) < 50,
      `the Royal City, not ${pat.x}, ${pat.y}`,
    );
  });

  test('in the Valley of Eodon, from Time of Legends, Britannia’s towns, on Trammel', async () => {
    const { s, stuck } = await world('tol');
    const pat = s.person(1, 'Pat', 30, 30);
    s.world.relocate(pat, { map: TER_MUR, x: 500, y: 1800, z: 0 });
    const towns = stuck(pat, 1);
    assert.ok(towns.includes(1011028), 'Britain');
    assert.equal(pat.map, 1, 'Trammel');
    // Outside the valley, Ter Mur's own still.
    s.world.relocate(pat, { map: TER_MUR, x: 900, y: 3800, z: 0 });
    assert.ok(stuck(pat, 2).includes(1112572));
    assert.equal(pat.map, TER_MUR);
  });
});
