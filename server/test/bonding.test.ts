import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { drop, lift } from '../src/world/inventory.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const [VETERINARY, LORE, TAMING] = ['Veterinary', 'Animal Lore', 'Animal Taming'].map((name) =>
  SKILL_NAMES.indexOf(name),
) as [number, number, number];
const MEAT = 0x09f1,
  BANDAGE = 0x0e21,
  DAY = 24 * 60 * 60 * 1000;

interface Service {
  bonded?: boolean;
  bondingBegin?: number;
}

async function farm(era: 'lbr' | 'aos' = 'aos') {
  const s = scene();
  if (era === 'aos') s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const master = s.person(1, 'Master', 30, 30, { [VETERINARY]: 100, [LORE]: 100, [TAMING]: 100 });
  const horse = s.npcs.spawn('horse', { map: 0, x: 31, y: 30, z: 0 }, 0);
  assert.ok(horse);
  s.pets().adopt(s.scripts.being(horse), s.scripts.being(master));
  const service = (): Service => s.scripts.being(horse).data['service'] as Service;
  const feed = (): void => {
    const meat = s.give(master, MEAT, 1);
    lift(s.world, master, meat.serial, 1);
    withLuck(0, () =>
      drop(s.world, master, master.holding?.item.serial ?? 0, 0, 0, 0, horse.serial),
    );
  };
  return { s, master, horse, service, feed };
}

/** Bandages a patient and waits for the work to be done, with the luckiest dice. */
function bandage(s: ReturnType<typeof scene>, healer: Mobile, patient: Mobile): void {
  const roll = s.give(healer, BANDAGE, 5);
  s.scripts.use(healer, roll);
  s.pick(healer, patient);
  withLuck(0, () => s.clock.advance(15_000));
}

describe('bonded pets, from Age of Shadows on', () => {
  test('fed by its master, a pet bonds a week after the first feeding; before Age of Shadows it never does', async () => {
    for (const era of ['lbr', 'aos'] as const) {
      const { s, master, service, feed } = await farm(era);
      feed();
      if (era === 'lbr') {
        assert.equal(service().bondingBegin, undefined);
        continue;
      }
      const begun = service().bondingBegin;
      assert.ok(begun && Math.abs(begun - Date.now()) < 5000);
      feed();
      assert.notEqual(service().bonded, true, 'not before the week is out');
      service().bondingBegin = Date.now() - 8 * DAY;
      feed();
      assert.equal(service().bonded, true);
      assert.ok(s.clilocs(master).includes(1049666));
    }
  });

  test("a bonded pet that dies stays, a ghost at its master's heel; its master's bandage brings it back", async () => {
    const { s, master, horse, service } = await farm();
    service().bonded = true;
    s.combat.kill(horse, master);
    assert.ok(s.world.mobiles.has(horse.serial), 'it is still here');
    assert.deepEqual([horse.dead, horse.hits], [true, 0]);
    // Its master's client is told it is dead.
    assert.ok(
      s
        .packets(master, 0xbf)
        .some(
          (p) =>
            p.readUInt16BE(3) === 0x19 &&
            p.readUInt32BE(6) === horse.serial &&
            p.readUInt8(10) === 1,
        ),
    );
    bandage(s, master, horse);
    assert.equal(horse.dead, false);
    assert.ok(horse.hits >= 10 && horse.hits < 15, 'ten hit points, and what it has mended since');
    assert.ok(
      s
        .packets(master, 0xbf)
        .some(
          (p) =>
            p.readUInt16BE(3) === 0x19 &&
            p.readUInt32BE(6) === horse.serial &&
            p.readUInt8(10) === 0,
        ),
    );
  });

  test("by another's bandage, only once its master sanctifies it; a ghost left a day alone is gone; not bonded, it dies", async () => {
    const { s, master, horse, service } = await farm();
    service().bonded = true;
    const vet = s.person(2, 'Vet', 32, 30, { [VETERINARY]: 100, [LORE]: 100 });
    s.combat.kill(horse, master);
    bandage(s, vet, horse);
    assert.ok(s.clilocs(vet).includes(1049658));
    assert.equal(horse.dead, true, 'not until its master says');
    const [serial, open] = [...master.gumps.entries()].at(-1) ?? [];
    assert.ok(serial !== undefined && open);
    s.answer(master, serial, open.typeId, 1);
    assert.equal(horse.dead, false);

    // Dead again, and its master gone from the game a day.
    s.combat.kill(horse, master);
    // Its master leaves the game.
    master.client = undefined;
    s.clock.advance(61_000);
    (s.scripts.being(horse).data['service'] as { abandoned?: number }).abandoned =
      Date.now() - 2 * DAY;
    s.clock.advance(61_000);
    assert.equal(s.world.mobiles.has(horse.serial), false);

    const { s: s2, master: m2, horse: unbonded } = await farm();
    s2.combat.kill(unbonded, m2);
    assert.equal(
      s2.world.mobiles.has(unbonded.serial),
      false,
      'a pet that is not bonded dies as any creature does',
    );
  });
});
