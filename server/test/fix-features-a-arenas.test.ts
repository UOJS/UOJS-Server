import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import { answerGump } from '../src/world/interaction.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { arenaNamed } from '../scripts/game/features/arenas/_data.ts';
import type { ArenasStatus } from '../scripts/game/features/arenas/index.ts';
import { scene } from './support/scene.ts';
import { recordWindows } from './support/window-goldens.ts';

recordWindows('fix-features-a-arenas');

/** The arena's rankings, ten to a page: the top, the viewer's own page, and the pages turned. */

const MENU = 0x51a0;
const HAVEN = arenaNamed('haven')!;

describe("an arena's rankings", () => {
  test('TOP RANKING shows the leaders, MY RANKING the page one is on, and the arrows turn the pages', async () => {
    const s = scene();
    for (const id of [0, 1]) s.world.maps.set(id, { ...DEFAULT_MAPS[id]!, tiles: undefined });
    s.world.setEra('hs', { by: 'a test', backup: null });
    await s.scripts.load(null);
    s.clock.advance(2_000);
    const api = s.world.services.get('arenas') as unknown as {
      status(): ArenasStatus;
      staff(action: { act: string }): unknown;
    };
    api.staff({ act: 'raise' });
    const status = (): ArenasStatus => api.status();
    // Twenty-five ranked: the one looking is twenty-third.
    const team: Record<string, number> = {};
    for (let i = 0; i < 25; i++) {
      const one = s.person(100 + i, `Fighter${i + 1}`, 10, 10);
      team[String(one.serial)] = 20000 - i * 10;
    }
    const me = s.person(1, 'Me', 10, 10);
    team[String(me.serial)] = 20000 - 22 * 10 - 5;
    s.world.setScriptData('arenas', 'rankings:haven', { team, survival: {} });
    s.world.relocate(me, { map: 1, x: HAVEN.stone.x - 2, y: HAVEN.stone.y, z: 0 });
    s.world.arrived?.(me);
    const stone = status().arenas.find((a) => a.key === 'haven')!.stone!;
    s.scripts.use(me, s.world.items.get(stone)!);
    const press = (m: Mobile, button: number): void => {
      const open = [...m.gumps].find(([, g]) => g.typeId === MENU);
      assert.ok(open, 'a menu is open');
      answerGump(m, open[0], MENU, { button, switches: [], text: new Map() });
    };
    press(me, 5); // Rankings: the first page, the leaders
    press(me, 4); // the next page
    press(me, 4); // the last page, where the one looking is
    press(me, 1); // TOP RANKING: back to the leaders
    press(me, 2); // MY RANKING: the page they are on
    press(me, 5); // back a page
    assert.ok([...me.gumps.values()].some((g) => g.typeId === MENU));
  });
});
