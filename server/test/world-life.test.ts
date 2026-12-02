import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { canSee } from '../src/world/hiding.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene, withLuck } from './support/scene.ts';

/** The world's light and the player's own, as their client was last told (0x4F and 0x4E). */
const light = (
  s: ReturnType<typeof scene>,
  who: Mobile,
): [number | undefined, number | undefined] => [
  s.packets(who, 0x4f).at(-1)?.[1],
  s.packets(who, 0x4e).at(-1)?.[5],
];
/** A world as big as Britannia, for places far out on it. */
const britannia = (s: ReturnType<typeof scene>): void =>
  void s.world.maps.set(0, {
    id: 0,
    name: 'Felucca',
    fileIndex: 0,
    width: 7168,
    height: 4096,
    tiles: undefined,
  });

describe('day and night', () => {
  test("the light follows the game's hours as ServUO's does: night until four, light by six, dark again from ten", async () => {
    const s = scene();
    await s.scripts.load(null);
    const { cycleLevel } = s.world.services.get('light-cycle') as unknown as {
      cycleLevel(hours: number, minutes: number): number;
    };
    assert.equal(cycleLevel(0, 0), 12);
    assert.equal(cycleLevel(3, 59), 12);
    assert.equal(cycleLevel(5, 0), 6, 'halfway to day');
    assert.equal(cycleLevel(6, 0), 0);
    assert.equal(cycleLevel(21, 59), 0);
    assert.equal(cycleLevel(23, 0), 6, 'halfway to night');
  });

  test('a dungeon is dark at every hour; night sight lights it for whoever has it; staff may hold the light', async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      regions: [
        { name: 'Deep', map: 0, kind: 'dungeon', guarded: false, rects: [[40, 40, 10, 10]] },
      ],
    };
    await s.scripts.load(null);
    const gm = s.person(2, 'Staff', 5, 5);
    gm.accessLevel = 2;
    s.scripts.command(gm, '[globallight 3');
    const who = s.person(1, 'Delver', 30, 30);
    s.scripts.being(who).checkLight(true);
    assert.deepEqual(light(s, who), [3, 0], 'held where staff hold it');
    s.world.relocate(who, { x: 45, y: 45, z: 0, map: 0 });
    s.scripts.stepped(who);
    assert.deepEqual(light(s, who), [26, 0], 'dark below');
    const before = s.packets(who, 0x4f).length;
    s.clock.advance(5_100);
    assert.equal(s.packets(who, 0x4f).length, before, 'not told again what has not changed');
    s.scripts.being(who).setLight(20);
    assert.deepEqual(light(s, who), [26, 20], 'a spell');
    s.scripts.being(who).setLight(0);
    s.scripts.being(who).setNightSightWorn(true);
    assert.deepEqual(light(s, who), [26, 21], 'a thing worn, as ServUO lights it');
    s.scripts.command(gm, '[globallight');
    s.world.relocate(who, { x: 30, y: 30, z: 0, map: 0 });
    s.scripts.stepped(who);
    assert.ok((light(s, who)[0] ?? 99) <= 12, 'out again, the hour has it');
  });
});

describe('weather', () => {
  test('Ice Island snows on whoever is there, thicker each half minute', async () => {
    const s = scene();
    britannia(s);
    await s.scripts.load(null);
    const who = s.person(1, 'Explorer', 4000, 300);
    withLuck(0.5, () => s.clock.advance(31_000));
    assert.deepEqual(
      [...(s.packets(who, 0x65).at(-1) ?? [])],
      [0x65, 0xfe, 0, 0xf1],
      'it begins, at fifteen below',
    );
    withLuck(0.5, () => s.clock.advance(30_000));
    assert.deepEqual([...(s.packets(who, 0x65).at(-1) ?? [])], [0x65, 2, 5, 0xf1], 'snow, thicker');
    const far = s.person(2, 'Elsewhere', 6000, 3000);
    withLuck(0.5, () => s.clock.advance(30_000));
    assert.equal(s.packets(far, 0x65).length, 0, 'the dungeons lie outside every weather');
  });
});

describe('the jail', () => {
  test('jailed, a player cannot cast, fight, use skills or gain, cannot get out, and is let go to where they were', async () => {
    const s = scene();
    britannia(s);
    await s.scripts.load(null);
    const jail = s.world.services.get('jail') as unknown as {
      jail(who: unknown, by: string): string | undefined;
      release(serial: number, by: string): string | undefined;
      inJail(at: unknown): boolean;
    };
    const who = s.person(1, 'Rogue', 30, 30);
    const other = s.person(2, 'Cellmate', 31, 30);
    assert.equal(jail.jail(s.scripts.being(who), 'a test'), undefined);
    assert.deepEqual([who.x, who.y], [5275, 1163]);
    assert.ok(jail.inJail(s.scripts.being(who)));
    assert.equal(s.world.forbidden?.('cast', who, 'Recall'), 'You cannot cast spells here.');
    assert.equal(
      s.world.forbidden?.('skill', who, 'Hiding'),
      'You may not use that skill in this area.',
    );
    s.world.relocate(other, { x: 5276, y: 1163, z: 0, map: 0 });
    assert.equal(s.world.forbidden?.('harm', who, other), 'You may not do that in this area.');
    assert.equal(s.world.adjusted?.('skillGain', who, 'Hiding', 0.5), 0, 'nothing learned');
    assert.equal(light(s, who)[0], 9, 'the jail is dim');
    // However they get out, they are put back.
    s.world.relocate(who, { x: 1000, y: 1000, z: 0, map: 0 });
    s.scripts.stepped(who);
    assert.deepEqual([who.x, who.y], [5275, 1163]);
    assert.equal(jail.release(who.serial, 'a test'), undefined);
    assert.deepEqual([who.x, who.y], [30, 30], 'back where they were taken from');
    assert.equal(s.world.forbidden?.('cast', who, 'Recall'), undefined);
  });

  test('staff jail with [jail and let go with [jail release', async () => {
    const s = scene();
    britannia(s);
    await s.scripts.load(null);
    const gm = s.person(1, 'Warden', 5, 5);
    gm.accessLevel = 2;
    const who = s.person(2, 'Rogue', 30, 30);
    s.scripts.command(gm, '[jail Rogue');
    assert.equal(who.x, 5275);
    assert.ok(s.events.some((e) => e.type === 'jail.jailed' && e.data['name'] === 'Rogue'));
    s.scripts.command(gm, '[jail release rogue');
    assert.equal(who.x, 30);
  });
});

describe('ghosts', () => {
  test('the living do not see a ghost; it shows itself for five seconds when it speaks, or in war mode', async () => {
    const s = scene();
    await s.scripts.load(null);
    const ghost = s.person(1, 'Ghost', 30, 30);
    const living = s.person(2, 'Living', 31, 30);
    const dead = s.person(3, 'Also Dead', 30, 31);
    const gm = s.person(4, 'Staff', 29, 30);
    gm.accessLevel = 2;
    s.combat.kill(dead, dead);
    s.combat.kill(ghost, ghost);
    assert.equal(canSee(living, ghost, s.world), false, 'unseen by the living');
    assert.equal(canSee(dead, ghost, s.world), true, 'seen by the dead');
    assert.equal(canSee(gm, ghost, s.world), true, 'and by staff');
    assert.ok(
      s.packets(living, 0x1d).some((p) => p.readUInt32BE(1) === ghost.serial),
      'it fades from the living',
    );

    const shown = s.packets(living, 0x78).length;
    s.world.speaking?.(ghost);
    s.say(ghost, 'boo');
    assert.equal(canSee(living, ghost, s.world), true, 'speaking, it shows itself');
    assert.equal(ghost.warMode, true);
    assert.ok(s.packets(living, 0x78).length > shown);
    s.clock.advance(5_100);
    assert.equal(canSee(living, ghost, s.world), false, 'and fades again');
    assert.equal(ghost.warMode, false);

    s.scripts.being(ghost).setWarMode(true);
    assert.equal(canSee(living, ghost, s.world), true, 'in war mode it is seen');
    s.world.speaking?.(ghost);
    s.say(ghost, 'boo');
    s.clock.advance(5_100);
    assert.equal(ghost.warMode, true, 'war mode of its own is left as it is');

    // Raised, the dead one sees ghosts no more.
    s.scripts.being(ghost).setWarMode(false);
    s.scripts.engine.resurrect(s.scripts.being(dead));
    assert.equal(canSee(dead, ghost, s.world), false);
    assert.ok(s.packets(dead, 0x1d).some((p) => p.readUInt32BE(1) === ghost.serial));
  });
});
