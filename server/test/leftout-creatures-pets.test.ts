import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { Pets } from '../scripts/game/creatures/pets.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * The 4 December left-out audit's pets: Publish 97's rare hues of the snow leopard, white wyrm and
 * frost spider (as the nightmare's and giant toad's), and the dragon turtle hatchling's skills
 * cut on its first taming.
 */

const TAMING = SKILL_NAMES.indexOf('Animal Taming');
const LORE = SKILL_NAMES.indexOf('Animal Lore');
const KINDS = new Set(['snowleopard', 'whitewyrm', 'frostspider', 'dragonturtlehatchling']);

async function world(era: EraKey = 'tol') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  for (const kind of await bestiary())
    if (KINDS.has(kind.key.replaceAll(' ', ''))) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const make = (kind: string, x: number, y = 30): Creature => {
    const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, kind);
    return made;
  };
  return { s, make };
}

describe('Publish 97: rare hues of the snow leopard, white wyrm and frost spider', () => {
  test('one time in twenty a snow leopard or a white wyrm, one in five a frost spider', async () => {
    const { make } = await world();
    assert.equal(withLuck(0, () => make('snowleopard', 30)).hue, 1150);
    assert.equal(withLuck(0.04, () => make('whitewyrm', 31)).hue, 1150);
    assert.equal(withLuck(0.19, () => make('frostspider', 32)).hue, 1154);
    // A frost spider of 0.6 is past one in five, a snow leopard of 0.05 past one in twenty: their own hues.
    const plainSpider = withLuck(0.6, () => make('frostspider', 33));
    assert.ok(plainSpider.hue !== 1154 && plainSpider.hue !== 2729, `${plainSpider.hue}`);
    const plainLeopard = withLuck(0.05, () => make('snowleopard', 34));
    assert.ok(plainLeopard.hue !== 1150 && plainLeopard.hue !== 1154, `${plainLeopard.hue}`);
  });

  test('kept over a restart', async () => {
    const { s, make } = await world();
    const spider = withLuck(0, () => make('frostspider', 30));
    assert.equal(spider.hue, 1154);
    const after = s.restart();
    await after.scripts.load(null);
    const back = after.scripts.engine.creatures().find((one) => one.serial === spider.serial);
    assert.equal(back?.hue, 1154);
  });

  test('none before Time of Legends', async () => {
    const { make } = await world('sa');
    const leopard = withLuck(0, () => make('snowleopard', 30));
    assert.ok(leopard.hue !== 1150 && leopard.hue !== 1154, `${leopard.hue}`);
    const spider = withLuck(0, () => make('frostspider', 31));
    assert.ok(spider.hue !== 1154 && spider.hue !== 2729, `${spider.hue}`);
  });
});

describe("the dragon turtle hatchling's first taming", () => {
  async function tamed() {
    const { s, make } = await world();
    const m = s.person(1, 'Tamer', 30, 30, { [TAMING]: 120, [LORE]: 120 });
    const tame = (pet: Creature) => {
      s.clock.advance(11_000);
      withLuck(0, () => s.skills.use(m, TAMING));
      withLuck(0.99, () => s.pick(m, s.world.mobiles.get(pet.serial)!));
      withLuck(0, () => {
        for (let i = 0; i < 6; i++) s.clock.advance(3100);
      });
      assert.equal(pet.masterSerial, m.serial, s.told(m).join(' | '));
    };
    return { s, m, make, tame };
  }

  test('it keeps 45 in a hundred of what the taming left it of each skill', async () => {
    const { s, make, tame } = await tamed();
    const hatchling = make('dragonturtlehatchling', 31);
    const before = {
      wrestling: hatchling.skill('Wrestling'),
      magery: hatchling.skill('Magery'),
    };
    tame(hatchling);
    // Nine tenths for any first taming, then 45 in a hundred of that.
    const expect = (points: number) => Math.trunc(Math.trunc(points * 9) * 0.45) / 10;
    assert.equal(hatchling.skill('Wrestling'), expect(before.wrestling));
    assert.equal(hatchling.skill('Magery'), expect(before.magery));
    assert.ok(hatchling.skill('Wrestling') < 60, `${hatchling.skill('Wrestling')}`);

    // Tamed again by another: only the nine tenths every later taming costs.
    const pets = s.world.services.get('pets') as unknown as Pets;
    const wrestling = hatchling.skill('Wrestling');
    pets.release(hatchling, 'released');
    s.clock.advance(11_000);
    // A released creature wanders: the second tamer stands beside it wherever it went.
    const loose = s.world.mobiles.get(hatchling.serial)!;
    const other = s.person(2, 'Other', loose.x + 1, loose.y, { [TAMING]: 120, [LORE]: 120 });
    withLuck(0, () => s.skills.use(other, TAMING));
    withLuck(0.99, () => s.pick(other, s.world.mobiles.get(hatchling.serial)!));
    withLuck(0, () => {
      for (let i = 0; i < 6; i++) s.clock.advance(3100);
    });
    assert.equal(hatchling.masterSerial, other.serial, s.told(other).join(' | '));
    assert.equal(hatchling.skill('Wrestling'), Math.trunc(wrestling * 9) / 10);
  });
});
