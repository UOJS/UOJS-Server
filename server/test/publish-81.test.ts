import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { EraKey } from '../src/world/eras.ts';
import { scene } from './support/scene.ts';
import {
  armourResists,
  materialNamed,
  type Material,
} from '../scripts/game/crafting/_materials.ts';
import { bardingResists } from '../scripts/game/creatures/dragon-barding.ts';

/**
 * Publish 81 (16 April 2013) set every weapon's damage and swing again and
 * gave some weapons other moves, and gave the coloured ores and leathers more
 * resistance. An era is its expansion and its publishes until the next, so
 * Age of Shadows to Stygian Abyss have the numbers of before it and High Seas
 * those of after (the item catalogue's `aos.hs`, lib/weapon-revamp.mjs).
 */

const KATANA = 0x13ff,
  BROADSWORD = 0xf5e,
  BOW = 0x13b2,
  WAR_MACE = 0x1407,
  BUTCHER_KNIFE = 0x13f6,
  SAI = 0x27af,
  CLUB = 0x13b4,
  GARGISH_KATANA = 0x48ba,
  GLASS_SWORD = 0x90c,
  MAGIC_WAND = 0xdf2,
  YUMI = 0x27a5;

/** The world's weapons in an era, as the item catalogue lays them out. */
async function weaponsIn(era: EraKey) {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  return (graphic: number) => {
    const weapon = s.world.content.weapons.get(graphic);
    assert.ok(weapon?.aos, `0x${graphic.toString(16)}`);
    const { damage, speed, strength, abilities, ml } = weapon.aos;
    return { damage, speed, strength, abilities, ml };
  };
}

describe('weapons before and after Publish 81', () => {
  test("Age of Shadows to Stygian Abyss have a weapon's numbers of before it; High Seas the ones it set", async () => {
    const katana = { damage: [11, 13], speed: 46, strength: 25 };
    for (const era of ['aos', 'se', 'ml', 'sa'] as const) {
      const weapon = await weaponsIn(era);
      assert.deepEqual(
        weapon(KATANA),
        {
          ...katana,
          abilities: ['DoubleStrike', 'ArmorIgnore'],
          ml: { damage: [11, 13], seconds: 2.5, strength: 25 },
        },
        era,
      );
      assert.deepEqual(weapon(BROADSWORD).damage, [14, 15], era);
      assert.deepEqual(weapon(WAR_MACE).damage, [16, 17], era);
    }
    const weapon = await weaponsIn('hs');
    assert.deepEqual(weapon(KATANA), {
      damage: [10, 14],
      speed: 46,
      strength: 25,
      abilities: ['DoubleStrike', 'ArmorIgnore'],
      ml: { damage: [10, 14], seconds: 2.5, strength: 25 },
    });
    assert.deepEqual([weapon(BROADSWORD).damage, weapon(BROADSWORD).ml?.seconds], [[13, 17], 3.25]);
    assert.deepEqual([weapon(WAR_MACE).damage, weapon(WAR_MACE).ml?.seconds], [[16, 20], 4]);
  });

  test("a bow's damage changed with Mondain's Legacy (Publish 39) and again with Publish 81", async () => {
    assert.deepEqual((await weaponsIn('aos'))(BOW).damage, [16, 18]);
    for (const era of ['ml', 'sa'] as const)
      assert.deepEqual((await weaponsIn(era))(BOW).ml?.damage, [15, 19], era);
    assert.deepEqual((await weaponsIn('hs'))(BOW).ml?.damage, [17, 21]);
  });

  test("the strength a weapon needs, where Publish 81 changed it; its notes' own numbers where they differ from the later scripts'", async () => {
    const before = await weaponsIn('sa');
    const after = await weaponsIn('hs');
    assert.deepEqual([before(BUTCHER_KNIFE).strength, before(BUTCHER_KNIFE).ml?.strength], [5, 5]);
    assert.deepEqual([after(BUTCHER_KNIFE).strength, after(BUTCHER_KNIFE).ml?.strength], [10, 10]);
    // "Wand 11-15" and "Yumi 13-17 / 3.25 seconds".
    assert.deepEqual(
      [before(MAGIC_WAND).damage, after(MAGIC_WAND).damage],
      [
        [9, 11],
        [11, 15],
      ],
    );
    assert.deepEqual(before(YUMI).ml, { damage: [16, 20], seconds: 4.5, strength: 35 });
    assert.deepEqual(after(YUMI).ml, { damage: [13, 17], seconds: 3.25, strength: 35 });
  });

  test("the moves Publish 81 reassigned are the era's", async () => {
    const before = await weaponsIn('se');
    const after = await weaponsIn('hs');
    assert.deepEqual(before(SAI).abilities, ['Block', 'ArmorPierce']);
    assert.deepEqual(after(SAI).abilities, ['DualWield', 'ArmorPierce']);
    assert.deepEqual(before(CLUB).abilities, ['ShadowStrike', 'Dismount']);
    assert.deepEqual(after(CLUB).abilities, ['CrushingBlow', 'Dismount']);
  });

  test("a gargish weapon of a kind the others have was that weapon; one of Stygian Abyss's own keeps its numbers", async () => {
    const before = await weaponsIn('sa');
    const after = await weaponsIn('hs');
    assert.deepEqual(before(GARGISH_KATANA).damage, [11, 13]);
    assert.deepEqual(after(GARGISH_KATANA).damage, [10, 14]);
    assert.deepEqual(before(GLASS_SWORD), after(GLASS_SWORD));
  });
});

describe("the coloured materials' resistances before and after Publish 81", () => {
  const before = { atLeast: () => false };
  const after = { atLeast: () => true };
  const named = (name: string): Material => {
    const material = materialNamed(name);
    assert.ok(material, name);
    return material;
  };

  test('armour of an ore or a leather resists less before High Seas', () => {
    assert.deepEqual(armourResists(named('dull copper'), before), { physical: 6 });
    assert.deepEqual(armourResists(named('dull copper'), after), { physical: 10 });
    assert.deepEqual(armourResists(named('valorite'), before), {
      physical: 4,
      cold: 3,
      poison: 3,
      energy: 3,
    });
    assert.deepEqual(armourResists(named('valorite'), after), {
      physical: 5,
      cold: 4,
      poison: 4,
      energy: 4,
    });
    // Publish 81's own numbers: golden's cold 3.
    assert.deepEqual(armourResists(named('golden'), after), {
      physical: 2,
      fire: 2,
      cold: 3,
      energy: 3,
    });
    assert.deepEqual(armourResists(named('spined'), before), { physical: 5 });
    assert.deepEqual(armourResists(named('spined'), after), { physical: 9 });
    assert.deepEqual(armourResists(named('barbed'), before), {
      physical: 2,
      fire: 1,
      cold: 2,
      poison: 3,
      energy: 4,
    });
  });

  test("a barded dragon's resistances are its metal's in the era", () => {
    const barding = { material: 'shadow iron', exceptional: false, hp: 15000 };
    assert.deepEqual(bardingResists(barding, before), {
      physical: 25,
      fire: 15,
      cold: 10,
      poison: 15,
      energy: 25,
    });
    assert.equal(bardingResists(barding, after).energy, 35);
  });
});
