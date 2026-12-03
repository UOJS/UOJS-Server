import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { readGump } from '@uojs/protocol';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * Young players: warned in the game's own window on coming into a dungeon,
 * told at login how many hours they have left, and told they are no longer
 * young when they grow up.
 */

async function haven() {
  const s = scene();
  s.world.maps.set(1, {
    id: 1,
    name: 'Trammel',
    fileIndex: 1,
    width: 7168,
    height: 4096,
    trammelRules: true,
    since: 'uor',
    tiles: undefined,
  });
  s.world.content = {
    ...s.world.content,
    regions: [
      { name: 'Shame', map: 1, kind: 'dungeon', guarded: false, rects: [[300, 100, 40, 40]] },
    ],
  };
  await s.scripts.load(null);
  const made = (serial: number, name: string, account: string, x = 30, y = 30): Mobile => {
    const who = s.person(serial, name, x, y);
    s.world.relocate(who, { x, y, z: 0, map: 1 });
    s.world.events.emit('character.created', { serial, name, account, profession: 0 });
    return who;
  };
  return { s, made };
}

const warnings = (s: ReturnType<typeof scene>, who: Mobile): number =>
  s.packets(who, 0xb0).filter((p) => readGump(p).layout.includes(' 1018030 ')).length;

describe('young players: the dungeon warning', () => {
  test('a young player coming into a dungeon is warned once, in the game’s own window; again only after leaving it', async () => {
    const { s, made } = await haven();
    const fresh = made(1, 'Fresh', 'newcomer');
    const elder = s.person(2, 'Elder', 30, 31);
    s.world.relocate(elder, { x: 30, y: 31, z: 0, map: 1 });
    const step = (who: Mobile, x: number, y: number): void => {
      s.world.relocate(who, { x, y, z: 0, map: 1 });
      s.scripts.moved(who);
    };
    step(fresh, 310, 110);
    assert.equal(warnings(s, fresh), 1, 'warned');
    const layout = readGump(s.packets(fresh, 0xb0).at(-1)!).layout;
    assert.ok(layout.includes('resizepic 0 0 2600 250 170'), layout);
    assert.ok(layout.includes('button 70 123 4005 4007'), layout);
    step(fresh, 311, 110);
    assert.equal(warnings(s, fresh), 1, 'not again while within');
    step(fresh, 30, 30);
    step(fresh, 310, 110);
    assert.equal(warnings(s, fresh), 2, 'again after leaving');
    step(elder, 310, 111);
    assert.equal(warnings(s, elder), 0, 'one not young is not warned');
  });
});

describe('young players: their hours, and growing up', () => {
  test('told at login how many hours they have left; grown up, told they are no longer young', async () => {
    const { s, made } = await haven();
    const fresh = made(1, 'Fresh', 'newcomer');
    s.world.events.emit('player.enter', { serial: fresh.serial, name: fresh.name, account: '' });
    // Told once they are in the world, just after the packets that bring them in.
    s.clock.advance(1000);
    assert.ok(
      s
        .told(fresh)
        .some((line) =>
          line.includes(
            'You will enjoy the benefits and relatively safe status of a young player for 40 more hours.',
          ),
        ),
      s.told(fresh).join(' | '),
    );
    const young = s.world.services.get('young') as unknown as {
      grownUp(who: unknown, cliloc?: number): void;
    };
    young.grownUp(s.scripts.being(fresh), 502085);
    assert.deepEqual(s.clilocs(fresh).slice(-2), [502085, 1019039]);
  });
});
