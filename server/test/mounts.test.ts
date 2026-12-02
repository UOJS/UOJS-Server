import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import { lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { stepCost } from '../src/world/weight.ts';
import { stepMs } from '../src/network/handlers/movement.ts';
import { scene, withLuck } from './support/scene.ts';

const MOUNT = 25;
const HORSE_ITEMS = [0x3e9f, 0x3ea0, 0x3ea1, 0x3ea2];

interface Mounts {
  isMounted(who: Being): boolean;
  dismount(rider: Being, options?: { dazedSeconds?: number }): Being | undefined;
}

function riding() {
  const s = scene();
  const master = s.person(1, 'Rider', 30, 30);
  const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 });
  assert.ok(horse?.npc);
  s.scripts.being(horse).rename('Dobbin');
  s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
  const mounted = (who: Mobile) => s.world.items.equippedOn(who.serial, MOUNT);
  const dobbin = (): Mobile | undefined =>
    [...s.world.mobiles.values()].find((one) => one.npc && one.name === 'Dobbin');
  return {
    s,
    master,
    horse,
    mounted,
    dobbin,
    mounts: s.world.services.get('mounts') as unknown as Mounts,
  };
}

describe('riding', () => {
  test('a master gets on their horse by double-clicking it, and off by double-clicking themselves; it comes back as it was', () => {
    const { s, master, horse, mounted, dobbin } = riding();
    horse.hits = 20;
    assert.ok(s.scripts.usedBeing(master, horse));
    const item = mounted(master);
    assert.ok(
      item && HORSE_ITEMS.includes(item.itemId),
      'the item that stands for the horse is on the mount layer',
    );
    assert.equal(dobbin(), undefined, 'the horse is out of the world');
    // It still takes its place among its master's hands.
    assert.equal(s.pets().handsFull(s.scripts.being(master)), 1);
    // A mount is not a thing to be picked up.
    assert.notEqual(lift(s.world, master, item.serial, 1), undefined);
    assert.equal(mounted(master)?.serial, item.serial);

    s.world.relocate(master, { x: 40, y: 40, z: 0 });
    assert.ok(s.scripts.usedBeing(master, master));
    assert.equal(mounted(master), undefined);
    const back = dobbin();
    assert.ok(back);
    assert.deepEqual([back.x, back.y, back.hits, back.body], [40, 40, 20, horse.body]);
    assert.equal(s.scripts.being(back).masterSerial, master.serial);
    // Double-clicking oneself on foot is the paperdoll, as ever.
    assert.equal(s.scripts.usedBeing(master, master), false);
  });

  test("not someone else's, not from afar, not untamed, not twice, not in another shape", () => {
    const { s, master, horse, mounted, dobbin } = riding();
    const stranger = s.person(2, 'Stranger', 32, 30);
    s.scripts.usedBeing(stranger, horse);
    assert.equal(s.clilocs(stranger).at(-1), 501264);
    const wild = s.npcs.spawn('horse', { map: 0, x: 33, y: 30, z: 0 });
    assert.ok(wild);
    s.scripts.usedBeing(stranger, wild);
    assert.equal(s.clilocs(stranger).at(-1), 501263);
    s.world.relocate(master, { x: 35, y: 35, z: 0 });
    s.scripts.usedBeing(master, horse);
    assert.equal(s.clilocs(master).at(-1), 500206);
    s.world.relocate(master, { x: 30, y: 30, z: 0 });
    master.body = 0x3a;
    s.scripts.usedBeing(master, horse);
    assert.equal(s.clilocs(master).at(-1), 1061628);
    master.body = 400;
    s.scripts.usedBeing(master, horse);
    assert.ok(mounted(master));
    assert.equal(dobbin(), undefined);
  });

  test('riding is twice as quick, and a point of stamina every forty-eight steps', () => {
    const { s, master } = riding();
    assert.deepEqual([stepMs(s.world, master, false), stepMs(s.world, master, true)], [400, 200]);
    s.scripts.usedBeing(master, [...s.world.mobiles.values()].find((one) => one.npc) as Mobile);
    assert.deepEqual([stepMs(s.world, master, false), stepMs(s.world, master, true)], [200, 100]);
    master.stam = master.stamMax;
    master.stepsTaken = 0;
    let stam = master.stam;
    for (let i = 0; i < 48; i++) stam = stepCost(master, false, true).stam;
    assert.equal(stam, master.stamMax - 1);
  });

  test('a rider who dies is put on foot, and the mount stands beside the body', () => {
    const { s, master, horse, mounted, dobbin } = riding();
    s.scripts.usedBeing(master, horse);
    withLuck(0.5, () => s.combat.kill(master));
    assert.equal(mounted(master), undefined);
    const back = dobbin();
    assert.ok(back);
    assert.deepEqual([back.x, back.y], [master.x, master.y]);
  });

  test('knocked off: dazed for ten seconds', () => {
    const { s, master, horse, mounts, mounted } = riding();
    s.scripts.usedBeing(master, horse);
    const back = mounts.dismount(s.scripts.being(master), { dazedSeconds: 10 });
    assert.ok(back);
    const again = [...s.world.mobiles.values()].find((one) => one.serial === back.serial) as Mobile;
    s.scripts.usedBeing(master, again);
    assert.equal(s.clilocs(master).at(-1), 1040024);
    s.clock.advance(10_100);
    // It has wandered to its master's heel meanwhile: stood beside them again.
    s.world.relocate(again, { x: master.x + 1, y: master.y, z: 0 });
    s.scripts.usedBeing(master, again);
    assert.ok(mounted(master));
  });
});

describe('ethereal mounts', () => {
  test('summoned from the pack after two seconds of standing still, ridden on a hand, and a statuette again when got down from', () => {
    const s = scene();
    const m = s.person(1, 'Rider', 30, 30);
    const statuette = s.scripts.being(m).give('ethereal horse', 1);
    assert.ok(statuette);
    const item = s.world.items.get(statuette.serial);
    assert.ok(item);
    s.scripts.use(m, item);
    s.clock.advance(2100);
    const mount = s.world.items.equippedOn(m.serial, MOUNT);
    assert.equal(mount?.itemId, 0x3eaa);
    assert.equal(s.pets().handsFull(s.scripts.being(m)), 1);
    assert.ok(s.scripts.usedBeing(m, m));
    assert.equal(s.world.items.equippedOn(m.serial, MOUNT), undefined);
    assert.equal(
      item.place.kind === 'container' && item.place.parent,
      s.world.items.equippedOn(m.serial, 21)?.serial,
    );
    // A step while it is summoned undoes it.
    s.scripts.use(m, item);
    s.world.relocate(m, { x: 31, y: 30, z: 0 });
    s.clock.advance(2100);
    assert.equal(s.world.items.equippedOn(m.serial, MOUNT), undefined);
    assert.equal(s.told(m).at(-1), 'You fail to summon your mount.');
  });
});
