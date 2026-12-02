import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { item } from '../src/scripting/index.ts';
import { Skill } from '../src/world/skills.ts';
import { scene } from './support/scene.ts';

/** Graphics no item of the game has, for kinds of the test's own. */
const SWORD = 0x9990,
  SWORD_FLIPPED = 0x9991,
  TUNIC = 0x9992,
  HAMMER = 0x9993,
  CLUB = 0x9994,
  SHIELD = 0x9995;

describe("the plain items' numbers are their scripts'", () => {
  test("a weapon's and a piece of armour's numbers are every item's of its graphics", async () => {
    const s = scene();
    s.scripts.builtin(
      item('test sword', {
        graphic: SWORD,
        alsoGraphics: [SWORD_FLIPPED],
        plain: true,
        weapon: {
          skill: 'Swordsmanship',
          damage: [5, 26],
          speed: 58,
          strength: 10,
          action: 9,
          hitSound: 0x23b,
          missSound: 0x23a,
          aos: {
            damage: [10, 14],
            speed: 46,
            strength: 25,
            abilities: ['DoubleStrike', 'ArmorIgnore'],
          },
        },
      }),
    );
    s.scripts.builtin(
      item('test tunic', {
        graphic: TUNIC,
        plain: true,
        armour: 13,
        resists: { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 },
        material: 'Leather',
        meditation: 0,
      }),
    );
    // A tool that is a weapon only in a thing marked as one, and only where no weapon has its graphic.
    s.scripts.builtin(
      item('test hammer', {
        graphic: HAMMER,
        alsoGraphics: [SWORD],
        plain: true,
        weapon: {
          skill: 'Mace Fighting',
          damage: [13, 17],
          speed: 40,
          since: 'aos',
          onlyMarked: true,
        },
      }),
    );
    await s.scripts.load(null);
    const { weapons, armor, resists, materials, meditation } = s.world.content;
    const sword = {
      skill: Skill.swordsmanship,
      damage: [5, 26],
      speed: 58,
      strength: 10,
      action: 9,
      hitSound: 0x23b,
      missSound: 0x23a,
      aos: {
        damage: [10, 14],
        speed: 46,
        strength: 25,
        abilities: ['DoubleStrike', 'ArmorIgnore'],
      },
    };
    assert.deepEqual(weapons.get(SWORD), sword);
    assert.deepEqual(weapons.get(SWORD_FLIPPED), sword, 'turned the other way');
    assert.deepEqual(weapons.get(HAMMER), {
      skill: Skill.maceFighting,
      damage: [13, 17],
      speed: 40,
      since: 'aos',
      onlyMarked: true,
    });
    assert.equal(weapons.get(SWORD)?.onlyMarked, undefined, 'the sword keeps its graphic');
    assert.deepEqual(
      [armor.get(TUNIC), resists.get(TUNIC), materials.get(TUNIC), meditation.get(TUNIC)],
      [13, { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 }, 'Leather', 0],
    );
    // An item of the graphic, however it was made, is that weapon.
    const made = s.world.items.create(SWORD_FLIPPED, { kind: 'world', map: 0, x: 1, y: 1, z: 0 });
    assert.equal(s.world.weaponOf(made)?.skill, Skill.swordsmanship);
  });

  test('a plain name that gives way to a kind described by hand keeps its numbers for its graphic', async () => {
    const s = scene();
    s.scripts.builtin(item('test club', { graphic: CLUB, everyOne: true, onUse: () => undefined }));
    s.scripts.builtin(
      item('test club', {
        graphic: CLUB,
        plain: true,
        weapon: { skill: 'Mace Fighting', damage: [8, 24], speed: 40 },
      }),
    );
    s.scripts.builtin(item('test shield', { graphic: SHIELD, plain: true, armour: 8 }));
    await s.scripts.load(null);
    assert.equal(s.scripts.itemKinds().find((k) => k.key === 'test club')?.plain, false);
    assert.deepEqual(s.world.content.weapons.get(CLUB)?.damage, [8, 24]);
    assert.equal(s.world.content.armor.get(SHIELD), 8);
  });

  test("the game's own catalogue gives the plain weapons and armour their numbers", async () => {
    const s = scene();
    await s.scripts.load(null);
    const { weapons, armor, meditation } = s.world.content;
    // A katana and the one turned the other way; a leather tunic, which lets one meditate.
    assert.deepEqual(weapons.get(0x13ff)?.damage, [5, 26]);
    assert.deepEqual(weapons.get(0x13fe), weapons.get(0x13ff));
    assert.equal(armor.get(0x13cc), 13);
    assert.equal(meditation.get(0x13cc), 0);
    // Plate, which does not.
    assert.equal(armor.get(0x1415), 40);
    assert.equal(meditation.get(0x1415), undefined);
  });
});
