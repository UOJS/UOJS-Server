import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { WeaponDefinition } from '../src/world/content.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES, Skill } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const ARMS_LORE = SKILL_NAMES.indexOf('Arms Lore');
const DAGGER = 0x0f52,
  MACE = 0x0f5c,
  GORGET = 0x1413,
  SHIELD = 0x1b76;
const NECK_LAYER = 10;

describe('weapons and armour wearing out', () => {
  const setup = () => {
    const s = scene();
    // A mace and a gorget, which the server's own few arms do not include.
    (s.world.content.weapons as Map<number, WeaponDefinition>).set(MACE, {
      skill: Skill.maceFighting,
      damage: [8, 32],
      speed: 30,
    });
    (s.world.content.armor as Map<number, number>).set(GORGET, 40);
    const fighter = s.person(1, 'Fighter', 30, 30, { [ARMS_LORE]: 100 });
    const knight = s.person(2, 'Knight', 31, 30);
    fighter.warMode = true;
    const arm = (mobile: Mobile, graphic: number, layer: number): ItemRecord =>
      s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
    /** One blow from the fighter, with the dice all rolling the same; the knight does not answer it. */
    const blow = (luck: number): void =>
      withLuck(luck, () => {
        s.combat.setHits(knight, knight.hitsMax);
        s.combat.stop(fighter);
        s.clock.advance(5000);
        s.combat.attack(fighter, knight);
        s.clock.advance(100);
        s.combat.stop(fighter);
        s.combat.stop(knight);
      });
    const state = (item: ItemRecord): unknown[] => [
      item.data?.props?.['hits'],
      item.data?.props?.['maxHits'],
    ];
    return { s, fighter, knight, arm, blow, state };
  };

  test('a weapon loses a point of its condition now and then, fails, and is at last destroyed', () => {
    const { s, fighter, arm, blow, state } = setup();
    const dagger = arm(fighter, DAGGER, 1);
    // Most blows cost it nothing; and until one does, nothing is kept of its condition at all.
    blow(0.5);
    assert.deepEqual(state(dagger), [undefined, undefined]);
    // The dice at their lowest: this is the one blow in twenty-five, and the dagger is one of the frailer made.
    blow(0);
    assert.deepEqual(state(dagger), [30, 31]);

    // With no condition left it loses what it can ever have, and its owner is told.
    s.scripts.thing(dagger).set('hits', 0);
    blow(0);
    assert.deepEqual(
      [state(dagger), s.clilocs(fighter).at(-1)],
      [[0, 30], 1061121], // Your equipment is severely damaged.
    );
    // And with none of that left, it is gone.
    s.scripts.thing(dagger).set('maxHits', 1);
    blow(0);
    assert.equal(s.world.items.get(dagger.serial), undefined);
    assert.equal(s.told(fighter).at(-1), 'Your equipment has been destroyed.');
    assert.equal(s.world.items.equippedOn(fighter.serial, 1), undefined);
  });

  test('armour that meets a blow wears too, and a mace wears it by half of what it turned aside', () => {
    const { s, fighter, knight, arm, blow, state } = setup();
    const gorget = arm(knight, GORGET, NECK_LAYER);
    const shield = arm(knight, SHIELD, 2);
    const dagger = arm(fighter, DAGGER, 1);
    // With the dice at their lowest every blow lands on the neck, and a blade costs the armour there a point or none: none, this time.
    blow(0);
    assert.deepEqual(state(gorget), [undefined, undefined]);
    // The shield turned it too, and is no worse for a blade either.
    assert.deepEqual(state(shield), [undefined, undefined]);

    // A mace: the gorget is rated 40 and took 20 of the blow, so it is 10 the worse.
    s.world.items.delete(dagger);
    arm(fighter, MACE, 1);
    blow(0);
    assert.deepEqual(state(gorget), [21, 31]);

    // Arms Lore tells what state a thing is in, and what it is worth.
    s.clock.advance(11_000);
    s.skills.use(fighter, ARMS_LORE);
    s.world.relocate(fighter, { x: 31, y: 30, z: 0 });
    s.pick(fighter, gorget);
    // 21 of 31: "It looks to be in fairly good condition."; rated 40: "This armor is superbly crafted to provide maximum protection."
    assert.deepEqual(s.clilocs(fighter).slice(-2), [1038291, 1038302]);
    s.clock.advance(2000);
    s.skills.use(fighter, ARMS_LORE);
    s.pick(fighter, knight);
    assert.equal(s.clilocs(fighter).at(-1), 500352); // This is neither weapon nor armor.
  });
});
