import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Decoration, DecorationList } from '../src/world/content.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { EraKey } from '../src/world/eras.ts';
import {
  COMMONS_PEOPLE,
  COMMONS_REGION,
  DECORATION_GONE,
  inCommons,
  type CommonsStatus,
} from '../scripts/game/features/britain-commons/_data.ts';
import { scene } from './support/scene.ts';

/**
 * Britain Commons (EJ part 3, Publish 99): its region on Trammel inside
 * Britain's, its banker and stable master kept where they stand, the
 * decoration of before its hall was built over taken away on Trammel and
 * kept on Felucca, and its status and staff actions.
 */

interface Commons {
  decorationGone(file: string, map: number, x: number, y: number): boolean;
  place(): number;
  remove(): number;
  status(): CommonsStatus;
  staff(action: string): string | { error: string };
}
interface Decorate {
  generate(): { placed: number };
}

const CLASSES: Decoration['classes'] = { Static: { chain: ['Static', 'Item'] } };
const britain = (spots: DecorationList['spots']): DecorationList => ({
  file: 'Britannia/britain.cfg',
  maps: [1, 0],
  type: 'Static',
  graphic: 0x0a30,
  spots,
});

async function world(era: EraKey = 'ej', lists: DecorationList[] = []) {
  const s = scene(DEFAULT_MAPS.filter((map) => map.id === 0 || map.id === 1));
  s.world.content = {
    ...s.world.content,
    decoration: { lists, books: {}, classes: CLASSES },
  };
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const commons = s.world.services.get('britain-commons') as unknown as Commons | undefined;
  const deco = s.world.services.get('decoration') as unknown as Decorate;
  return { s, commons, deco };
}

describe('Britain Commons', () => {
  test('its bounds are Trammel’s alone: the square, the hall, the forge’s yard and the stable’s terrace', () => {
    assert.ok(inCommons({ map: 1, x: 1471, y: 1708 }), 'the bank of uo.com’s map');
    assert.ok(inCommons({ map: 1, x: 1474, y: 1694 }), 'the forge');
    assert.ok(inCommons({ map: 1, x: 1480, y: 1714 }), 'the statue');
    assert.ok(inCommons({ map: 1, x: 1497, y: 1701 }), 'the stable’s hitching post');
    assert.ok(!inCommons({ map: 0, x: 1471, y: 1708 }), 'Felucca keeps its buildings');
    assert.ok(!inCommons({ map: 1, x: 1427, y: 1685 }), 'the First Bank is not the Commons');
    assert.ok(!inCommons({ map: 1, x: 1497, y: 1690 }), 'nor is the pub');
  });

  test('a region inside Britain from Endless Journey, on Trammel: being.in("Britain Commons")', async () => {
    const { s, commons } = await world();
    assert.ok(commons, 'the system runs in the era');
    const m = s.person(1, 'Pat', 1475, 1710);
    const pat = s.scripts.being(m);
    s.world.relocate(m, { map: 1, x: 1475, y: 1710, z: 0 });
    assert.ok(pat.in(COMMONS_REGION));
    s.world.relocate(m, { map: 0, x: 1475, y: 1710, z: 0 });
    assert.ok(!pat.in(COMMONS_REGION), 'not on Felucca');
    s.world.relocate(m, { map: 1, x: 1430, y: 1690, z: 0 });
    assert.ok(!pat.in(COMMONS_REGION), 'not by the First Bank');
  });

  test('not before the era: no system, no region, nothing gone', async () => {
    const { s, commons } = await world('tol');
    assert.equal(commons, undefined);
    const m = s.person(1, 'Pat', 1475, 1710);
    const pat = s.scripts.being(m);
    s.world.relocate(m, { map: 1, x: 1475, y: 1710, z: 0 });
    assert.ok(!pat.in(COMMONS_REGION));
  });

  test('its banker and stable master stand where they are put, facing as they should, and do not walk', async () => {
    const { s, commons } = await world();
    s.clock.advance(1100);
    assert.equal(commons!.status().placed, true, 'placed at once in the era');
    assert.equal(commons!.place(), 0, 'not twice');
    s.clock.advance(61_000);
    const status = commons!.status();
    assert.equal(status.era, true);
    for (const person of COMMONS_PEOPLE) {
      const one = status.people.find((p) => p.key === person.key)!;
      assert.equal(one.standing, true, `${person.key} stands`);
      const mob = s.world.mobiles.get(one.serial!)!;
      assert.equal(mob.map, 1);
      assert.deepEqual([mob.x, mob.y], [person.x, person.y]);
      assert.equal(mob.direction & 7, person.facing);
      const who = s.scripts.being(mob);
      assert.equal(who.data['cantWalk'], true);
    }
    const banker = s.scripts.being(
      s.world.mobiles.get(status.people.find((p) => p.key === 'banker')!.serial!)!,
    );
    assert.ok(banker.banker, 'the banker keeps the bank');
    s.clock.advance(120_000);
    const after = commons!.status().people;
    for (const person of COMMONS_PEOPLE) {
      const mob = s.world.mobiles.get(after.find((p) => p.key === person.key)!.serial!)!;
      assert.deepEqual([mob.x, mob.y], [person.x, person.y], `${person.key} has not moved`);
    }

    assert.match(String(commons!.staff('remove')), /Took away/);
    assert.equal(commons!.status().placed, false);
    assert.ok(commons!.status().people.every((p) => !p.standing));
    assert.match(String(commons!.staff('place')), /Placed the Commons’ people: 2/);
    assert.deepEqual(commons!.staff('dance'), { error: 'There is no "dance": place or remove.' });
  });

  test('taken away by staff, its people stay away over a restart until staff place them again', async () => {
    const { s, commons } = await world();
    s.clock.advance(1100);
    assert.equal(commons!.status().placed, true);
    commons!.staff('remove');
    assert.equal(commons!.status().removed, true);
    const again = s.restart();
    await again.scripts.load(null);
    again.clock.advance(61_000);
    const after = again.world.services.get('britain-commons') as unknown as Commons;
    assert.equal(after.status().placed, false, 'not placed again of itself');
    assert.ok(after.status().people.every((p) => !p.standing));
    assert.match(String(after.staff('place')), /Placed/);
    assert.equal(after.status().removed, false);
    assert.equal(after.status().placed, true);
  });

  test('the decoration its hall was built over is gone on Trammel and kept on Felucca, and taken away on coming to the era', async () => {
    const gone = DECORATION_GONE.map(({ x, y }) => [x, y, 0] as [number, number, number]);
    const kept: [number, number, number] = [1466, 1691, 0];
    const lists = [britain([...gone, kept])];
    const before = await world('tol', lists);
    before.deco.generate();
    const at = (map: number, x: number, y: number) => before.s.world.items.at(map, x, y);
    for (const [x, y] of gone) {
      assert.equal(at(1, x, y).length, 1, 'stood on Trammel before');
      assert.equal(at(0, x, y).length, 1);
    }
    before.s.world.setEra('ej', { by: 'a test', backup: null });
    await before.s.scripts.load(null);
    const deco = before.s.world.services.get('decoration') as unknown as Decorate;
    deco.generate();
    for (const [x, y] of gone) {
      assert.equal(at(1, x, y).length, 0, `${x},${y} gone from Trammel`);
      assert.equal(at(0, x, y).length, 1, `${x},${y} kept on Felucca`);
    }
    assert.equal(at(1, kept[0], kept[1]).length, 1, 'what the Commons did not build over stays');

    const fresh = await world('ej', lists);
    fresh.deco.generate();
    for (const [x, y] of gone) {
      assert.equal(fresh.s.world.items.at(1, x, y).length, 0, 'never placed on Trammel');
      assert.equal(fresh.s.world.items.at(0, x, y).length, 1);
    }
    assert.equal(fresh.commons!.decorationGone('Britannia/britain.cfg', 1, 1460, 1705), true);
    assert.equal(fresh.commons!.decorationGone('Britannia/britain.cfg', 0, 1460, 1705), false);
    assert.equal(fresh.commons!.decorationGone('Britannia/other.cfg', 1, 1460, 1705), false);
    assert.equal(fresh.commons!.status().decorationGone, DECORATION_GONE.length);
  });
});
