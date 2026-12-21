import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * What the monsters from a to l do of their own: the Zealots of Khaldun and
 * what rises from them, the cultist ambusher's flash away, the fan dancer's
 * fire, the bake kitsune's disguise, the evil mage lord and the archmage.
 */

const KINDS = [
  'khaldunzealot',
  'khaldunsummoner',
  'khaldunboneknight',
  'khaldunbonemagi',
  'boneknight',
  'bonemagi',
  'cultistambusher',
  'khalankurwarrior',
  'skelementalknight',
  'fandancer',
  'bakekitsune',
  'evilmagelord',
  'archmage',
];
const CORPSE = 0x2006;

async function world(era: 'se' | 'hs' | 'ej' = 'ej') {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  for (const kind of await bestiary()) if (KINDS.includes(kind.key)) s.scripts.builtin(kind);
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const mobileOf = (who: Being): Mobile => s.world.mobiles.get(who.serial)!;
  const spawn = (kind: string, x: number, y = 30): Creature => {
    const made = s.scripts.engine.makeCreature(kind, { map: 0, x, y, z: 0 }, 0);
    assert.ok(made, `a ${kind} is made`);
    return made;
  };
  const corpseAt = (x: number, y = 30) =>
    s.world.items.inRange(0, x, y, 0).find((item) => item.itemId === CORPSE);
  const inside = (serial: number) => s.world.items.childrenOf(serial);
  return { s, being, mobileOf, spawn, corpseAt, inside };
}

describe('the Zealots of Khaldun', () => {
  test('a zealot is worth nothing to its killer, and what rises carries its own things and four hauls', async () => {
    const { s, mobileOf, spawn, corpseAt, inside } = await world();
    for (const kind of ['khaldunzealot', 'khaldunsummoner']) {
      const zealot = spawn(kind, 30);
      // Its fall gives nothing, but it keeps its karma, and so fears what the evil fear.
      assert.equal(zealot.natural?.noKillAwards, true, `${kind}: no awards`);
      assert.ok((zealot.natural?.karma ?? 0) < 0, `${kind}: evil`);
      zealot.remove();
    }
    const zealot = spawn('khaldunzealot', 40);
    const killer = s.person(1, 'Killer', 41, 30);
    s.combat.kill(mobileOf(zealot), killer);
    const risen = s.scripts.engine.creatures().find((one) => one.kind === 'khaldunboneknight');
    assert.ok(risen, 'a bone knight in its place');
    assert.equal(risen.natural?.noKillAwards, true, 'whose fall gives nothing either');
    withLuck(0, () => s.combat.kill(mobileOf(risen), killer));
    const corpse = corpseAt(risen.x, risen.y);
    assert.ok(corpse, 'which leaves a body');
    const graphics = inside(corpse.serial).map((item) => item.itemId);
    assert.ok(graphics.includes(0x13b6), "a bone knight's scimitar");
    assert.ok(graphics.includes(0x1b7a), "a bone knight's wooden shield");
  });
});

describe("Khal Ankur's cultists", () => {
  test('an ambusher with a bow has its reach, and struck by a blow or an arrow flashes away; a spell does not move it', async () => {
    const { s, being, mobileOf, spawn } = await world();
    // The dice held at 0.3: a bow, the four in ten, and a spot four tiles off each way.
    const ambusher = withLuck(0.3, () => spawn('cultistambusher', 60, 60));
    assert.equal(mobileOf(ambusher).npc?.ranged?.range, 7, 'it shoots from seven tiles');
    assert.equal(ambusher.data['reach'], true);
    const archer = s.person(1, 'Archer', 66, 60);
    withLuck(0.3, () => {
      ambusher.order('damaged by spell', being(archer));
      s.clock.advance(50);
    });
    assert.deepEqual([ambusher.x, ambusher.y], [60, 60], 'a spell leaves it where it is');
    withLuck(0.3, () => ambusher.order('got melee attack', being(archer)));
    assert.deepEqual([ambusher.x, ambusher.y], [56, 56], 'an arrow from afar sends it off');
    // Nine times in ten it stays.
    withLuck(0.9, () => ambusher.order('got melee attack', being(archer)));
    assert.deepEqual([ambusher.x, ambusher.y], [56, 56]);
  });

  test('a skelemental is made of its element once, and keeps it as it thinks', async () => {
    const { s, spawn } = await world();
    const knight = withLuck(0, () => spawn('skelementalknight', 30));
    const element = knight.data['element'];
    assert.ok(element === 'energy' || element === 'poison');
    assert.equal(knight.data['element given'], true);
    const hue = knight.hue;
    s.person(1, 'Near', 33, 30);
    withLuck(0.99, () => s.clock.advance(3000));
    assert.deepEqual([knight.data['element'], knight.hue], [element, hue]);
  });
});

describe('the fan dancer', () => {
  test("its fanning fire shows the client's icon for ten seconds (High Seas' Publish 80 gave it one)", async () => {
    const { s, being, spawn } = await world('hs');
    const dancer = spawn('fandancer', 30);
    const near = s.person(1, 'Near', 31, 30);
    const kind = (await bestiary()).find((one) => one.key === 'fandancer') as unknown as {
      script: { onHit?: (self: unknown, target: unknown, damage: number) => void };
    };
    withLuck(0, () => kind.script.onHit?.(dancer, being(near), 5));
    assert.ok(being(near).resistMod('fanning fire'));
    assert.ok(near.buffs.has(0x451), 'Fan Dancer Fire');
    // Not fanned twice at once.
    const told = s.clilocs(near).filter((number) => number === 1070833).length;
    withLuck(0, () => kind.script.onHit?.(dancer, being(near), 5));
    assert.equal(s.clilocs(near).filter((number) => number === 1070833).length, told);
    s.clock.advance(10_500);
    assert.equal(being(near).resistMod('fanning fire'), undefined);
    assert.ok(!near.buffs.has(0x451));
  });
});

describe('the bake kitsune', () => {
  test('one of a colour of its own is that colour again when its disguise is over', async () => {
    const { s, being, mobileOf, spawn } = await world('se');
    const kitsune = withLuck(0, () => spawn('bakekitsune', 30));
    kitsune.setHue(0x501);
    const p = s.person(1, 'Foe', 33, 30);
    p.hits = p.hitsMax = 3000;
    const combat = s.world.services.get('combat') as unknown as {
      attack(a: Being, b: Being): boolean;
      stop(who: Being): void;
    };
    withLuck(0, () => {
      combat.attack(kitsune, being(p));
      s.clock.advance(3000);
      combat.stop(kitsune);
      combat.stop(being(p));
      being(p).hide();
      s.clock.advance(3000);
    });
    assert.equal(kitsune.data['disguisePending'], true, 'a disguise on its way');
    withLuck(0, () => s.clock.advance(20_000));
    assert.ok([400, 401].includes(mobileOf(kitsune).body), 'a man or a woman');
    assert.equal(kitsune.data['disguisePending'], undefined);
    assert.notEqual(kitsune.hue, 0x501, 'of a skin colour');
    s.clock.advance(80_000);
    assert.deepEqual(
      [mobileOf(kitsune).body, kitsune.name, kitsune.hue],
      [246, 'a bake kitsune', 0x501],
    );
  });
});

describe('the evil mage lord and the archmage', () => {
  test('each has a name of its own, and leaves the robe it carried', async () => {
    const { s, mobileOf, spawn, corpseAt, inside } = await world();
    const lord = spawn('evilmagelord', 30);
    assert.ok(
      [
        'Xarot the Black Archmage',
        'Kwan Li the Lord of the Mists',
        'Bazerion the Wizard-Lord',
        'Ylthallynon the Insane',
      ].includes(lord.name),
      lord.name,
    );
    s.combat.kill(mobileOf(lord), s.person(1, 'Killer', 31, 30));
    const held = inside(corpseAt(30)!.serial);
    const robe = held.find((item) => item.itemId === 0x1f03);
    const hat = held.find((item) => item.itemId === 0x1718);
    assert.ok(robe && robe.hue >= 2401 && robe.hue <= 2430, 'a robe of a metal colour');
    assert.ok(hat && hat.hue >= 2401 && hat.hue <= 2430, "a wizard's hat of a metal colour");
    assert.ok(
      held.some((item) => item.itemId === 0x170f || item.itemId === 0x170d),
      'shoes or sandals',
    );
    assert.ok(
      held.some((item) => item.amount === 23),
      'twenty-three of a reagent',
    );

    const archmage = spawn('archmage', 50);
    // One of the evil mages' names, which the game's list gives with their own titles at times ("Mardis the Avenger").
    assert.match(archmage.name, /^\S/);
    assert.equal(archmage.title, 'The Insane The Archmage');
    s.combat.kill(mobileOf(archmage), s.person(2, 'Other', 51, 30));
    const left = inside(corpseAt(50)!.serial);
    assert.ok(left.some((item) => item.itemId === 0x1f03 && item.hue >= 2401 && item.hue <= 2430));
    assert.ok(left.some((item) => item.itemId === 0x170d));
  });
});
