import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing, Weapon } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { DOOM_ARTIFACTS } from '../scripts/game/features/doom/_artifacts.ts';
import { GREATER_TREASURES } from '../scripts/game/features/treasures-of-tokuno/_artifacts.ts';
import { PARAGON_ARTIFACTS } from '../scripts/game/creatures/_paragon-artifacts.ts';
import { RECIPE_ARTIFACTS } from '../scripts/game/crafting/_recipe-artifacts.ts';
import { SA_STEALABLE_ARMS } from '../scripts/game/features/stealable-artifacts/_data.ts';
import { propertiesOf } from '../scripts/game/items/_properties.ts';
import { scene } from './support/scene.ts';

/**
 * Mage Weapon is kept as how much Magery it lowers (the emulators keep 30
 * less that): "Mage Weapon -0 Skill", the Staff of the Magi's, is there at
 * 0, lowering nothing and still fighting with Magery; and each hand-made
 * artifact's amount is as its source says.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, MAGERY] = [skill('Swordsmanship'), skill('Magery')] as [number, number];
const KATANA = 0x13ff;

const mageOf = (
  list: readonly { key: string; properties?: Record<string, number> }[],
  key: string,
) => list.find((one) => one.key === key)?.properties?.['mageWeapon'];

describe('Mage Weapon', () => {
  test("each artifact's is as its source has it: the skill lowered, 30 less the emulators' number", () => {
    // Staff of the Magi: "Mage Weapon -0 Skill" (uo.com); the emulators' 30.
    assert.equal(mageOf(DOOM_ARTIFACTS, 'staff of the magi'), 0);
    // Swords of Prosperity: the emulators' 30.
    assert.equal(mageOf(GREATER_TREASURES, 'swords of prosperity'), 0);
    // Staff of Power: the emulators' 15.
    assert.equal(mageOf(PARAGON_ARTIFACTS, 'staff of power'), 15);
    // The Runesabre: "Mage Weapon -29 Skill".
    assert.equal(mageOf(RECIPE_ARTIFACTS, 'runesabre'), 29);
    // The Staff of Resonance: the emulators' 10.
    assert.equal(mageOf(SA_STEALABLE_ARMS, 'staff of resonance'), 20);
  });

  test('at 0 it is there: the tooltip says -0, Magery is not lowered and still fights; staff take it off with -1', async () => {
    const s = scene();
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          KATANA,
          { skill: SWORDS, damage: [5, 26], speed: 58, aos: { damage: [10, 14], speed: 46 } },
        ],
      ]),
    };
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const combat = s.world.services.get('combat-rules') as unknown as {
      attackSkill(attacker: Being, weapon: Weapon): string;
    };
    const tooltips = s.world.services.get('tooltips') as unknown as {
      item(thing: Thing): { cliloc: number; args?: string }[];
    };
    const magic = s.world.services.get('item-properties') as unknown as {
      change(thing: Thing, properties: Record<string, number>): string | undefined;
    };
    const a: Mobile = s.person(1, 'A', 30, 30, { [SWORDS]: 20, [MAGERY]: 90 });
    const being = s.scripts.being(a);
    const katana: ItemRecord = s.world.items.create(KATANA, {
      kind: 'equipped',
      parent: a.serial,
      layer: 1,
    });
    const thing = s.scripts.thing(katana);
    assert.equal(combat.attackSkill(being, being.weapon), 'Swordsmanship', 'no Mage Weapon');
    assert.equal(magic.change(thing, { mageWeapon: 0 }), undefined);
    assert.deepEqual(propertiesOf(thing), { mageWeapon: 0 });
    assert.equal(being.skill('Magery'), 90, 'nothing lowered');
    assert.equal(combat.attackSkill(being, being.weapon), 'Magery');
    assert.ok(
      tooltips.item(thing).some((line) => line.cliloc === 1060438 && line.args === '0'),
      'mage weapon -0 skill',
    );
    // Staff of the Magi, as made.
    const staff = being.give('staff of the magi', 1)!;
    assert.equal(propertiesOf(staff)['mageWeapon'], 0);
    // -1 takes it off.
    assert.equal(magic.change(thing, { mageWeapon: -1 }), undefined);
    assert.deepEqual(propertiesOf(thing), {});
    assert.equal(combat.attackSkill(being, being.weapon), 'Swordsmanship');
  });
});
