import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import { holdInBothHands } from '../src/world/inventory.ts';
import { HELD_IN_BOTH, itemTraits } from '../src/world/item-traits.ts';
import type { Mobile } from '../src/world/mobile.ts';
import type { TileData } from '../src/world/tile-data.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Two-handed weapons' special blows before Age of Shadows (game/combat/two-handed-blows.ts): a
 * mace's crushing, a sword's concussion and a spear's paralyzing blow, from Renaissance until Age
 * of Shadows, a quarter of the attacker's Anatomy in a hundred.
 */
const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const ANATOMY = skill('Anatomy');
const HAMMER = 0x1439;
const MACE = 0x0f5c;
const QUARTER_STAFF = 0x0e89;
const HALBERD = 0x143e;
const KATANA = 0x13ff;
const WAND = 0x0df2;
const SPEAR = 0x0f62;

interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
}
interface Blows {
  crush(attacker: Being): number;
}

async function ring(era: EraKey = 'uor', kinds: readonly string[] = []) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  if (kinds.length)
    for (const kind of await bestiary()) if (kinds.includes(kind.key)) s.scripts.builtin(kind);
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const combat = s.world.services.get('combat') as unknown as Combat;
  const blows = s.world.services.get('two-handed-blows') as unknown as Blows | undefined;
  const fighter = (serial: number, x: number, graphic?: number, anatomy = 100): Mobile => {
    const m = s.person(serial, `F${serial}`, x, 30, {
      [skill('Swordsmanship')]: 100,
      [skill('Mace Fighting')]: 100,
      [skill('Fencing')]: 100,
      [skill('Wrestling')]: 100,
      [ANATOMY]: anatomy,
    });
    m.str = 100;
    m.hits = m.hitsMax = 100;
    if (graphic !== undefined)
      s.world.items.create(graphic, {
        kind: 'equipped',
        parent: m.serial,
        layer: [MACE, KATANA, WAND].includes(graphic) ? 1 : 2,
      });
    return m;
  };
  /** One swing, the last waited out, with the dice held at `luck`. */
  const swing = (a: Mobile, b: Mobile, luck = 0): void =>
    withLuck(luck, () => {
      for (const one of [a, b]) combat.stop(being(one));
      s.clock.advance(7000);
      b.hits = b.hitsMax;
      a.hits = a.hitsMax;
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      for (const one of [a, b]) combat.stop(being(one));
    });
  return { s, being, combat, blows: blows!, fighter, swing };
}
const words = (kind: string): [string, string] => [
  `You deliver a ${kind} blow!`,
  `You receive a ${kind} blow!`,
];

describe("two-handed weapons' special blows, from Renaissance until Age of Shadows", () => {
  test('only those eras have them', async () => {
    for (const [era, there] of [
      ['t2a', false],
      ['uor', true],
      ['lbr', true],
      ['aos', false],
    ] as const) {
      const { s, blows, fighter, swing } = await ring(era);
      const [a, b] = [fighter(1, 30, SPEAR), fighter(2, 31)];
      swing(a, b);
      assert.equal(blows !== undefined, there, era);
      assert.equal(b.frozen, there, era);
      assert.equal(s.told(a).includes(words('paralyzing')[0]), there, era);
    }
  });

  test('a two-handed mace crushes, half as hard again; a staff and a mace for one hand never do', async () => {
    const { s, being, blows, fighter, swing } = await ring();
    const a = fighter(1, 30, HAMMER);
    assert.equal(
      withLuck(0, () => blows.crush(being(a))),
      50,
    );
    assert.ok(s.told(a).includes(words('crushing')[0]));
    for (const [serial, graphic] of [
      [3, QUARTER_STAFF],
      [4, MACE],
      [5, HALBERD],
      [6, undefined],
    ] as const) {
      const other = fighter(serial, 40 + serial, graphic);
      assert.equal(
        withLuck(0, () => blows.crush(being(other))),
        0,
        String(graphic),
      );
    }
    // In a fight, with the dice alike: one with a point of Anatomy, whose luck just holds, against one with none.
    const harm = (anatomy: number): number => {
      const [x, y] = [fighter(10 + anatomy, 60, HAMMER, anatomy), fighter(20 + anatomy, 61)];
      swing(x, y, 0.001);
      const lost = y.hitsMax - y.hits;
      s.world.remove(x);
      s.world.remove(y);
      return lost;
    };
    assert.ok(harm(1) > harm(0), 'a crushing blow does more');
  });

  test("the chance is a quarter of the attacker's Anatomy", async () => {
    const { being, blows, fighter } = await ring();
    for (const [serial, anatomy, luck, crushes] of [
      [1, 100, 0.249, true],
      [2, 100, 0.251, false],
      [3, 40, 0.099, true],
      [4, 40, 0.101, false],
      [5, 0, 0, false],
    ] as const) {
      const a = fighter(serial, 30 + serial, HAMMER, anatomy);
      assert.equal(
        withLuck(luck, () => blows.crush(being(a))) > 0,
        crushes,
        `${anatomy} at ${luck}`,
      );
    }
  });

  test('an axe or a pole arm gives a concussion: intelligence halved for thirty seconds, once at a time, beside a curse', async () => {
    const { s, being, fighter, swing } = await ring();
    const [a, b] = [fighter(1, 30, HALBERD), fighter(2, 31)];
    const before = b.int;
    swing(a, b);
    assert.equal(b.int, before - Math.floor(before / 2));
    assert.ok(b.mana <= b.int, 'and no more mana than that');
    assert.ok(s.told(a).includes(words('concussion')[0]));
    assert.ok(s.told(b).includes(words('concussion')[1]));
    // Another meanwhile does nothing.
    swing(a, b);
    assert.equal(s.told(b).filter((one) => one === words('concussion')[1]).length, 1);
    assert.equal(b.int, before - Math.floor(before / 2));
    // A curse adds to it, and lasts longer than it.
    const afflictions = s.world.services.get('afflictions') as unknown as {
      curse(who: Being, stats: string[], by: number, seconds: number): boolean;
    };
    assert.ok(afflictions.curse(being(b), ['int'], 10, 60));
    assert.equal(b.int, before - Math.floor(before / 2) - 10);
    s.clock.advance(24_000);
    assert.equal(b.int, before - 10);
    assert.ok(s.clilocs(b).includes(1005033));
  });

  test('a spear holds its victim fast four seconds, though hurt and without a word of being free, and they cannot strike back', async () => {
    const { s, being, combat, fighter, swing } = await ring();
    const [a, b] = [fighter(1, 30, SPEAR), fighter(2, 31)];
    swing(a, b);
    assert.ok(b.frozen);
    assert.ok(s.told(b).includes(words('paralyzing')[1]));
    being(b).damage(1, being(a));
    assert.ok(!s.clilocs(b).includes(502382), 'not told they can move');
    const swings = (): number => s.packets(b, 0x2f).length;
    const seen = swings();
    combat.attack(being(b), being(a));
    s.clock.advance(3800);
    assert.ok(b.paralyzed);
    assert.equal(swings(), seen);
    // A step at a time, and no further than their first swing: whoever they strike fights back, and may stun them again.
    for (let i = 0; i < 7 && b.paralyzed; i++) s.clock.advance(100);
    assert.ok(!b.paralyzed);
    for (let i = 0; i < 5 && swings() === seen; i++) s.clock.advance(100);
    assert.ok(swings() > seen);
  });

  test('a paralysis is still broken by harm, even on one who is frozen besides', async () => {
    const { s, being, fighter } = await ring();
    const b = fighter(2, 31);
    being(b).setFrozen(true);
    being(b).damage(1);
    assert.ok(!s.clilocs(b).includes(502382));
    being(b).setFrozen(false);
    const afflictions = s.world.services.get('afflictions') as unknown as {
      paralyze(who: Being, seconds: number): void;
    };
    afflictions.paralyze(being(b), 20);
    being(b).setFrozen(true);
    being(b).damage(1);
    assert.ok(s.clilocs(b).includes(502382));
    being(b).setFrozen(false);
    assert.ok(!b.paralyzed);
  });

  test('beasts suffer them, and a creature with the Anatomy and the weapon strikes them', async () => {
    // The executioner came with Third Dawn.
    const { s, being, fighter, swing } = await ring('lbr', ['executioner']);
    const a = fighter(1, 30, HALBERD);
    const beast = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 })!;
    const before = beast.int;
    swing(a, beast);
    assert.equal(beast.int, before - Math.floor(before / 2));
    const executioner = s.npcs.spawn('executioner', { map: 0, x: 50, y: 30, z: 0 })!;
    assert.ok(being(executioner).inHands.length > 0, 'it holds its axe');
    const b = fighter(2, 51);
    swing(executioner, b);
    assert.ok(s.told(b).includes(words('concussion')[1]));
  });

  test("bows, war hammers, battle axes and war cleavers take both hands, whatever the client's data says; a mace takes one", () => {
    const oneHanded = {
      itemFlag: () => 0x0040_0000,
      itemQuality: () => 1,
    } as unknown as TileData;
    for (const graphic of HELD_IN_BOTH)
      for (const data of [oneHanded, undefined])
        assert.equal(itemTraits(data, graphic, 'uor').layer, 2, graphic.toString(16));
    assert.equal(itemTraits(oneHanded, MACE, 'uor').layer, 1);
  });

  test('a bow saved in one hand is put in both as the world loads, and the shield beside it in the pack', async () => {
    const { s, fighter } = await ring();
    const hold = (who: Mobile, graphic: number, layer: number) =>
      s.world.items.create(graphic, { kind: 'equipped', parent: who.serial, layer });
    const [a, b] = [fighter(1, 30), fighter(2, 31)];
    const [bow, shield] = [hold(a, 0x13b2, 1), hold(a, 0x1b76, 2)];
    const [mace, own] = [hold(b, MACE, 1), hold(b, 0x1b76, 2)];
    assert.equal(holdInBothHands(s.world), 1);
    assert.deepEqual(bow.place, { kind: 'equipped', parent: a.serial, layer: 2 });
    assert.equal(shield.place.kind, 'container');
    assert.deepEqual(
      [mace.place, own.place].map((p) => p.kind),
      ['equipped', 'equipped'],
    );
    assert.equal(holdInBothHands(s.world), 0, 'and only once');
  });

  test('a mace costs whoever it strikes three to five stamina: a staff but in UOR and TD, a wand only in T2A, a sword never', async () => {
    for (const [era, weapon, tires] of [
      ['t2a', MACE, true],
      ['t2a', QUARTER_STAFF, true],
      ['uor', MACE, true],
      ['uor', HAMMER, true],
      ['uor', QUARTER_STAFF, false],
      ['td', QUARTER_STAFF, false],
      ['lbr', QUARTER_STAFF, true],
      ['lbr', KATANA, false],
      ['t2a', WAND, true],
      ['uor', WAND, false],
      ['lbr', WAND, false],
      ['aos', MACE, true],
      ['aos', QUARTER_STAFF, true],
      ['aos', WAND, false],
      ['aos', KATANA, false],
      ['tol', MACE, true],
    ] as const) {
      const { s, fighter, swing } = await ring(era);
      const a = fighter(1, 30, weapon, 0);
      const beast = s.npcs.spawn('nightmare', { map: 0, x: 31, y: 30, z: 0 })!;
      beast.stam = beast.stamMax = 100;
      swing(a, beast, 0);
      assert.equal(beast.stam, tires ? 97 : 100, `${era} ${weapon.toString(16)}`);
    }
  });

  test('a staff freeze during a stun outlasts it, and staff letting go frees them of both', async () => {
    const { s, being, combat, fighter, swing } = await ring();
    const [a, b] = [fighter(1, 30, SPEAR), fighter(2, 31)];
    swing(a, b);
    being(b).setFrozen(true, 'staff');
    s.clock.advance(5000);
    assert.ok(b.frozen, 'the stun has passed, but staff hold them still');
    // Nor does any other freeze that ends.
    being(b).setFrozen(true);
    being(b).setFrozen(false);
    assert.ok(b.frozen);
    being(b).setFrozen(false, 'staff');
    assert.ok(!b.frozen);
    swing(a, b);
    assert.ok(b.frozen);
    being(b).setFrozen(false, 'staff');
    assert.ok(!b.frozen, 'staff free the stunned too');
    const swings = s.packets(b, 0x2f).length;
    combat.attack(being(b), being(a));
    s.clock.advance(3000);
    assert.ok(s.packets(b, 0x2f).length > swings, 'and they can strike back at once');
  });

  test('the blow a weapon breaks on is a whole one', async () => {
    const { being, fighter, swing } = await ring();
    const [a, b] = [fighter(1, 30, HALBERD), fighter(2, 31)];
    const halberd = being(a).inHands[0]!;
    halberd.set('hits', 0);
    halberd.set('maxHits', 1);
    const before = b.int;
    swing(a, b);
    assert.ok(!halberd.exists, 'it broke');
    assert.equal(b.int, before - Math.floor(before / 2), 'and gave its concussion all the same');
    const [c, d] = [fighter(3, 40, MACE), fighter(4, 41)];
    d.dex = d.stam = d.stamMax = 100;
    const mace = being(c).inHands[0]!;
    mace.set('hits', 0);
    mace.set('maxHits', 1);
    swing(c, d);
    assert.ok(!mace.exists);
    assert.ok(d.stam <= 97, 'and the mace tired them');
  });

  test('death ends a concussion', async () => {
    const { s, being, fighter, swing } = await ring();
    const [a, b] = [fighter(1, 30, HALBERD), fighter(2, 31)];
    const before = b.int;
    swing(a, b);
    assert.ok(b.int < before);
    being(b).damage(1000, being(a));
    assert.ok(b.dead);
    assert.equal(b.int, before);
    s.clock.advance(31_000);
    assert.ok(!s.clilocs(b).includes(1005033));
  });
});
