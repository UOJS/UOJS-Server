import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Thing } from '../src/scripting/index.ts';
import type { MapDefinition } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { ARMIES, shrineOf } from '../scripts/game/features/jolly-roger/_data.ts';
import type { JollyRoger } from '../scripts/game/features/jolly-roger/index.ts';
import { bestiary } from './support/game.ts';
import { scene } from './support/scene.ts';

const MAPS: readonly MapDefinition[] = [
  { id: 0, name: 'Felucca', fileIndex: 0, width: 7168, height: 4096 },
  { id: 1, name: 'Trammel', fileIndex: 1, width: 7168, height: 4096 },
];
const HENCHMEN = new Set(ARMIES.flatMap((one) => one.henchmen));
const BEASTS = (await bestiary()).filter((kind) => HENCHMEN.has(kind.key));

async function world() {
  const s = scene(MAPS);
  for (const kind of BEASTS) s.scripts.builtin(kind);
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  s.clock.advance(1100);
  const jr = (): JollyRoger => s.world.services.get('jolly-roger') as unknown as JollyRoger;
  const shrine = shrineOf('valor')!;
  const p = s.person(1, 'Layer', 10, 10);
  s.world.relocate(p, { map: 0, x: shrine.floor[0], y: shrine.floor[1], z: 0 });
  const lay = (m: Mobile): Thing => {
    const being = s.scripts.being(m);
    const fragment = being.pack!.add('mysterious fragment', 1, { apart: true })!;
    fragment.setHue(shrine.hue);
    fragment.place({ map: 0, x: shrine.floor[0] + 1, y: shrine.floor[1] + 1, z: 0 });
    s.world.itemDropped?.(m, s.world.items.get(fragment.serial)!);
    return fragment;
  };
  const valor = () =>
    jr()
      .status()
      .shrines.find((one) => one.map === 0 && one.shrine === 'valor')!;
  const masters = (w = s): number =>
    [...w.world.mobiles.values()].filter((m) => m.npc?.kind === 'shrinemaster' && !m.dead).length;
  return { s, jr, p, lay, valor, masters };
}

describe('Jolly Roger: while an army is on its way', () => {
  test('a fragment laid in the wait is refused, not used up for nothing', async () => {
    const { s, p, lay, valor, masters } = await world();
    for (let i = 0; i < 8; i++) lay(p);
    s.clock.advance(6000);
    assert.equal(masters(), 0, 'not yet come');
    const late = lay(p);
    assert.equal(valor().fragments, 0, 'it does not count');
    s.clock.advance(6000);
    assert.ok(masters() > 0, 'the army came');
    assert.ok(late.exists, 'the late fragment still lies there, not sunk');
  });

  test('taken away in the wait, the army does not come, then or after a restart', async () => {
    const { s, jr, p, lay, masters } = await world();
    for (let i = 0; i < 8; i++) lay(p);
    s.clock.advance(6000);
    jr().remove();
    s.clock.advance(6000);
    assert.equal(masters(), 0, 'called off');
    const again = s.restart();
    for (const kind of BEASTS) again.scripts.builtin(kind);
    await again.scripts.load(null);
    again.clock.advance(1100);
    assert.equal(masters(again), 0, 'no army from long-ago fragments');
  });

  test('switched off in the wait, it is not on its way when switched on again after a restart', async () => {
    const { s, p, lay, masters } = await world();
    for (let i = 0; i < 8; i++) lay(p);
    s.clock.advance(6000);
    s.scripts.setSetting('system:jolly-roger', 'running', 'off');
    s.clock.advance(6000);
    assert.equal(masters(), 0);
    s.scripts.setSetting('system:jolly-roger', 'running', 'on');
    const again = s.restart();
    for (const kind of BEASTS) again.scripts.builtin(kind);
    await again.scripts.load(null);
    again.clock.advance(1100);
    assert.equal(masters(again), 0, 'no army from long-ago fragments');
  });
});
