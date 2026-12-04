import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Creature } from '../src/scripting/index.ts';
import { DEFAULT_MAPS } from '../src/world/definitions.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The 4 December left-out audit: Corgul's facet scrolls of transcendence (High Seas, Publish 68,
 * "SOT's specific to the facet"): each of his soulbound slain gives its slayer one time in two
 * hundred a scroll of transcendence, a tenth to half a point on Trammel, six tenths to one on Felucca.
 */

const ISLAND = { x: 6337, y: 1156 };

async function island(map: number) {
  const s = scene();
  for (const one of DEFAULT_MAPS) s.world.maps.set(one.id, { ...one, tiles: undefined });
  for (const kind of await bestiary())
    if (kind.key.startsWith('soulbound')) s.scripts.builtin(kind);
  s.world.setEra('hs', { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const make = (x: number): Creature => {
    const made = s.scripts.engine.makeCreature(
      'soulboundpiratecaptain',
      { map, x: ISLAND.x + x, y: ISLAND.y, z: 0 },
      0,
    );
    assert.ok(made, 'a soulbound pirate captain');
    return made;
  };
  /** Corgul raised on the facet's altar, with these as his soulbound. */
  const raise = (helpers: Creature[]): void => {
    s.world.setScriptData('sea-bosses', `altar:${map}`, {
      thing: 0,
      map,
      pin: { x: 1000, y: 1000 },
      until: s.scripts.engine.wallClock() + 3600,
      boss: 999_999,
      helpers: helpers.map((one) => one.serial),
    });
  };
  const hero = s.person(1, 'Hero', 10, 10);
  s.world.relocate(hero, { map, x: ISLAND.x, y: ISLAND.y + 1, z: 0 });
  const scrolls = (m: Mobile) =>
    [...s.world.items.all()].filter(
      (item) =>
        item.data?.kind === 'scroll of transcendence' &&
        s.scripts.thing(item).holder?.serial === m.serial,
    );
  const kill = (victim: Creature, luck: number): void =>
    withLuck(luck, () => s.combat.kill(s.world.mobiles.get(victim.serial)!, hero));
  return { s, make, raise, hero, scrolls, kill };
}

describe("Corgul's soulbound and their scrolls of transcendence", () => {
  test('on Felucca, six tenths to a whole point; one time in two hundred', async () => {
    const { s, make, raise, hero, scrolls, kill } = await island(0);
    const [lucky, unlucky] = [make(1), make(2)];
    raise([lucky, unlucky]);
    kill(unlucky, 0.005);
    assert.equal(scrolls(hero).length, 0, 'past one in two hundred: none');
    kill(lucky, 0);
    const [scroll] = scrolls(hero);
    assert.ok(scroll, 'a scroll of transcendence');
    assert.equal(s.scripts.thing(scroll).data['value'], 0.6);
    assert.ok(typeof s.scripts.thing(scroll).data['skill'] === 'string');
    assert.ok(s.clilocs(hero).includes(1094936), 'You have received a Scroll of Transcendence!');
    const told = s.events.find((e) => e.type === 'sea-bosses.scroll');
    assert.equal(told?.data['facet'], 'Felucca');
    assert.equal(told?.data['value'], 0.6);
  });

  test('on Trammel, a tenth to half a point', async () => {
    const { s, make, raise, hero, scrolls, kill } = await island(1);
    const one = make(1);
    raise([one]);
    kill(one, 0);
    const [scroll] = scrolls(hero);
    assert.ok(scroll);
    assert.equal(s.scripts.thing(scroll).data['value'], 0.1);
  });

  test('none from one his altar did not raise', async () => {
    const { make, raise, hero, scrolls, kill } = await island(0);
    const raised = make(1);
    const stray = make(2);
    raise([raised]);
    kill(stray, 0);
    assert.equal(scrolls(hero).length, 0);
  });
});
