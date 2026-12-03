import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { DecorationList } from '../src/world/content.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { system, type Being } from '../src/scripting/index.ts';
import { scene } from './support/scene.ts';

/**
 * The keyword and skill teleporters of the world's decoration take nobody
 * carrying a city trade order, as the world's other teleporters do not. A
 * trade order here is the test's own: a "city-trades" that says who carries one.
 */

const list = (
  type: string,
  spots: DecorationList['spots'],
  params: Record<string, string>,
): DecorationList => ({
  file: 'Britannia/test.cfg',
  maps: [1, 0],
  type,
  graphic: 0x1bc3,
  spots,
  params,
});

async function decorated() {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    decoration: {
      lists: [
        list('KeywordTeleporter', [[10, 30, 0]], {
          Substring: 'cross',
          Range: '3',
          PointDest: '(50, 50, 0)',
        }),
        list('SkillTeleporter', [[20, 40, 0]], {
          Skill: 'Magery',
          RequiredFixedPoint: '715',
          MessageNumber: '503382',
          PointDest: '(60, 60, 0)',
        }),
      ],
      books: {},
      classes: {},
    },
  };
  const traders = new Set<number>();
  s.scripts.builtin(
    system('city-trades', ({ provide }) => {
      provide('city-trades', { carrying: (who: Being) => traders.has(who.serial) });
    }),
  );
  await s.scripts.load(null);
  (s.world.services.get('decoration') as unknown as { generate(): unknown }).generate();
  const step = (who: Mobile, x: number, y: number): void => {
    s.world.relocate(who, { x, y, z: 0, map: who.map });
    s.scripts.stepped(who);
  };
  return { s, traders, step };
}

describe('teleporters and trade orders', () => {
  test('a keyword teleporter does not take one carrying a trade order; it takes them once they carry none', async () => {
    const { s, traders } = await decorated();
    const trader = s.person(1, 'Trader', 12, 30);
    traders.add(trader.serial);
    s.say(trader, 'I would cross');
    s.clock.advance(2000);
    assert.deepEqual([trader.x, trader.y], [12, 30], 'refused');
    traders.delete(trader.serial);
    s.say(trader, 'I would cross');
    s.clock.advance(2000);
    assert.deepEqual([trader.x, trader.y], [50, 50], 'taken');
  });

  test("Wind's skill teleporter does not take a mage carrying a trade order", async () => {
    const { s, traders, step } = await decorated();
    const mage = s.person(1, 'Mage', 19, 40, { 25: 80 });
    traders.add(mage.serial);
    step(mage, 20, 40);
    s.clock.advance(2000);
    assert.deepEqual([mage.x, mage.y], [20, 40], 'refused');
    step(mage, 19, 40);
    traders.delete(mage.serial);
    step(mage, 20, 40);
    s.clock.advance(2000);
    assert.deepEqual([mage.x, mage.y], [60, 60], 'taken');
  });
});
