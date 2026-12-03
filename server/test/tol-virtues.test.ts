import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { scene } from './support/scene.ts';

/**
 * Time of Legends' virtues (Publish 90, 8 October 2015): Humility, its hunt
 * and its embrace of a pet, and Spirituality, gained by healing and raising
 * other players, and its shield; grey before.
 */

interface Virtues {
  points(who: Being, virtue: string): number;
  award(who: Being, virtue: string, amount: number): boolean;
  hunting(who: Being): boolean;
  mended(healer: Being, patient: Being, amount: number): void;
  raised(healer: Being, ghost: Being): void;
  humilityOf(pet: Being): number;
  shieldOf(who: Being): { by: number; reduction: number; pool: number } | undefined;
}
interface Icons {
  shown(who: Being, kind: string): boolean;
}

const HUMILITY = 108;
const SPIRITUALITY = 111;

async function world(era: EraKey) {
  const s = scene();
  Object.assign(s.world.map(0), { width: 7168, height: 4096 });
  s.scripts.builtin(
    creature('test fiend', {
      name: 'a fiend',
      bodies: [9],
      hits: [100, 100],
      damage: [1, 2],
      wrestling: 20,
      fame: 12000,
      karma: -12000,
    }),
  );
  s.scripts.builtin(
    creature('test lamb', {
      name: 'a lamb',
      bodies: [207],
      hits: [100, 100],
      damage: [1, 2],
      fame: 12000,
      karma: 500,
    }),
  );
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const virtues = s.world.services.get('virtues') as unknown as Virtues;
  const icons = s.world.services.get('buff-icons') as unknown as Icons;
  const spawn = (kind: string, x: number): Mobile =>
    s.npcs.spawn(kind, { map: 0, x, y: 30, z: 0 }, 0)!;
  const press = (who: Mobile, button: number): void =>
    void s.world.virtueRequest?.(who, who.serial, button, []);
  const slay = (victim: Mobile, by: Mobile): void => {
    const combat = s.world.services.get('combat') as unknown as {
      harm(target: Being, amount: number, kinds: Record<string, number>, from?: Being): void;
    };
    combat.harm(being(victim), 1000, { physical: 100 }, being(by));
    s.clock.advance(100);
  };
  return { s, being, virtues, icons, spawn, press, slay };
}

describe('Time of Legends: Humility', () => {
  test('grey before Time of Legends: using it says it is not active yet, and "lum lum lum" does nothing', async () => {
    const { s, being, virtues, press } = await world('hs');
    const who = s.person(1, 'Who', 30, 30);
    press(who, HUMILITY);
    press(who, SPIRITUALITY);
    assert.deepEqual(
      s.clilocs(who).filter((n) => n === 1052066),
      [1052066, 1052066],
    );
    s.say(who, 'lum lum lum');
    assert.equal(virtues.hunting(being(who)), false);
  });

  test('"lum lum lum" begins a hunt: seventy off every resistance, theirs and their pets\', no hiding, and Humility for evil slain; said again, it ends thirty seconds on, and a minute after that may begin again', async () => {
    const { s, being, virtues, icons, spawn, slay } = await world('tol');
    const hunter = s.person(1, 'Hunter', 30, 30);
    const pet = spawn('testlamb', 31);
    s.pets().adopt(s.scripts.being(pet), being(hunter));
    s.say(hunter, 'Lum lum lum!');
    assert.equal(virtues.hunting(being(hunter)), true);
    assert.ok(s.clilocs(hunter).includes(1155802), 'You have begun your journey');
    assert.ok(s.clilocs(hunter).includes(1155858), 'You are now on a Humility Hunt');
    assert.equal(being(hunter).resistMod('humility hunt')?.fire, -70);
    assert.equal(being(pet).resistMod('humility hunt')?.energy, -70);
    assert.equal(icons.shown(being(hunter), 'humility hunt'), true);
    // A pet that comes to them while it holds forgoes them too.
    const later = spawn('testlamb', 32);
    s.pets().adopt(s.scripts.being(later), being(hunter));
    s.clock.advance(2100);
    assert.equal(being(later).resistMod('humility hunt')?.cold, -70);
    // No hiding, by any means.
    for (const how of ['skill', 'spell', 'potion', 'item'])
      assert.equal(
        s.scripts.engine.forbidden('hide', being(hunter), how),
        'You cannot hide while on a Humility Hunt.',
      );
    // Evil slain is Humility: ten for each five thousand of its fame; the good is not.
    slay(spawn('testfiend', 33), hunter);
    assert.equal(virtues.points(being(hunter), 'humility'), 20);
    assert.ok(s.clilocs(hunter).includes(1155809), 'You have gained in Humility!');
    slay(spawn('testlamb', 34), hunter);
    assert.equal(virtues.points(being(hunter), 'humility'), 20);

    s.say(hunter, 'lum lum lum');
    assert.ok(s.clilocs(hunter).includes(1155800), 'You have ended your journey');
    s.clock.advance(29_000);
    assert.equal(being(hunter).resistMod('humility hunt')?.fire, -70, 'still at 29 s');
    s.say(hunter, 'lum lum lum');
    assert.ok(s.clilocs(hunter).includes(1155796), 'already ended');
    s.clock.advance(1500);
    assert.equal(being(hunter).resistMod('humility hunt'), undefined);
    assert.equal(being(pet).resistMod('humility hunt'), undefined);
    assert.equal(virtues.hunting(being(hunter)), false);
    assert.equal(s.scripts.engine.forbidden('hide', being(hunter), 'skill'), undefined);
    // A minute's rest before another.
    s.say(hunter, 'lum lum lum');
    assert.equal(virtues.hunting(being(hunter)), false, 'resting');
    s.clock.advance(61_000);
    s.say(hunter, 'lum lum lum');
    assert.equal(virtues.hunting(being(hunter)), true, 'begun again');
  });

  test('Humility embraced on a pet: a Seeker at least; 10, 20 or 30 Hit Point Regeneration by the path for twenty minutes, for 3,200 points', async () => {
    const { s, being, virtues, icons, spawn, press } = await world('tol');
    const owner = s.person(1, 'Owner', 30, 30);
    const pet = spawn('testlamb', 31);
    s.pets().adopt(s.scripts.being(pet), being(owner));
    press(owner, HUMILITY);
    assert.ok(s.clilocs(owner).includes(1155812), 'a Seeker at least');
    virtues.award(being(owner), 'humility', 10_000);
    press(owner, HUMILITY);
    s.pick(owner, owner);
    assert.ok(s.clilocs(owner).includes(1155813), 'only a pet');
    press(owner, HUMILITY);
    s.pick(owner, pet);
    assert.equal(virtues.humilityOf(being(pet)), 20, "a Follower's");
    assert.deepEqual(being(pet).data['laid humility'], {
      regenHits: 20,
      ends: s.scripts.engine.now() + 20 * 60,
      by: owner.serial,
    });
    assert.equal(virtues.points(being(owner), 'humility'), 6800);
    assert.ok(s.clilocs(owner).includes(1155818), 'You have lost some Humility.');
    assert.equal(icons.shown(being(owner), 'humility'), true);
    press(owner, HUMILITY);
    s.pick(owner, pet);
    assert.ok(s.clilocs(owner).includes(1156047), 'already embraced');
    s.clock.advance(20 * 60_000 + 1000);
    assert.equal(virtues.humilityOf(being(pet)), 0);
    assert.equal(being(pet).data['laid humility'], undefined);
    assert.ok(s.clilocs(owner).includes(1155823), "Your pet's power returns to normal");
  });
});

describe('Time of Legends: Spirituality', () => {
  test('gained by healing another player, fifty at most a time, and fifty for raising one; not for oneself, nor before Time of Legends', async () => {
    for (const era of ['hs', 'tol'] as const) {
      const { s, being, virtues } = await world(era);
      const healer = s.person(1, 'Healer', 30, 30);
      const patient = s.person(2, 'Patient', 31, 30);
      virtues.mended(being(healer), being(patient), 30);
      virtues.mended(being(healer), being(patient), 80);
      virtues.mended(being(healer), being(healer), 40);
      virtues.raised(being(healer), being(patient));
      assert.equal(virtues.points(being(healer), 'spirituality'), era === 'tol' ? 130 : 0, era);
    }
  });

  test('healing by a bandage counts', async () => {
    const { s, being, virtues } = await world('tol');
    const healer = s.person(1, 'Healer', 30, 30);
    const patient = s.person(2, 'Patient', 31, 30);
    const law = s.world.services.get('law') as unknown as {
      healed(healer: Being, patient: Being, amount: number): void;
    };
    law.healed(being(healer), being(patient), 25);
    assert.equal(virtues.points(being(healer), 'spirituality'), 25);
    assert.ok(s.clilocs(healer).includes(1155832), 'You have gained in Spirituality.');
  });

  test("its shield: a Knight's takes a fifth off the harm of creatures until 200 has got through; not that of players or their pets", async () => {
    const { s, being, virtues, icons, spawn, press } = await world('tol');
    const knight = s.person(1, 'Knight', 30, 30);
    const ally = s.person(2, 'Ally', 31, 30);
    const foe = s.person(3, 'Foe', 32, 30);
    const fiend = spawn('testfiend', 33);
    const pet = spawn('testlamb', 34);
    s.pets().adopt(s.scripts.being(pet), being(foe));
    press(knight, SPIRITUALITY);
    assert.ok(s.clilocs(knight).includes(1155829), 'a Seeker at least');
    virtues.award(being(knight), 'spirituality', 21_000);
    press(knight, SPIRITUALITY);
    s.pick(knight, fiend);
    assert.ok(s.clilocs(knight).includes(1155837), 'players and pets only');
    press(knight, SPIRITUALITY);
    s.pick(knight, ally);
    assert.deepEqual(virtues.shieldOf(being(ally)), {
      by: knight.serial,
      reduction: 20,
      pool: 200,
    });
    assert.equal(virtues.points(being(knight), 'spirituality'), 21_000 - 3200);
    assert.ok(s.clilocs(ally).includes(1155839), 'Your spirit has been embraced!');
    assert.equal(icons.shown(being(ally), 'spirituality'), true);
    const harm = (from: Mobile, amount: number): number =>
      s.scripts.engine.adjusted('harm', being(ally), being(from), amount);
    assert.equal(harm(foe, 100), 100, "a player's");
    // (A pet does a player half the harm from Time of Legends, game/creatures/pets.ts, but none of it to the shield.)
    assert.equal(harm(pet, 100), 50, "a pet's");
    assert.equal(harm(fiend, 100), 80);
    assert.equal(harm(fiend, 100), 80);
    assert.equal(virtues.shieldOf(being(ally))?.pool, 40);
    assert.equal(harm(fiend, 100), 80);
    assert.equal(virtues.shieldOf(being(ally)), undefined, 'spent');
    assert.ok(s.clilocs(ally).includes(1155840), 'no longer embraced');
    assert.equal(harm(fiend, 100), 100);
  });
});
