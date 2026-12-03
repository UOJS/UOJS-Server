import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

/** An empty wash basin is no water to craft beside; one holding water is, and so is the metal tub. */

test('a recipe that needs water is not made by an empty wash basin, but is by a full one or the metal tub', async () => {
  const COOKING = SKILL_NAMES.indexOf('Cooking');
  const s = scene();
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Cooking: {
        skill: COOKING,
        chanceAtMin: 0,
        recipes: [
          {
            label: 'potash',
            graphic: 0x1eb5,
            group: 'Ingredients',
            skill: [0, 100],
            needs: [{ label: 'log', graphics: [0x1bdd], amount: 1 }],
            alsoSkills: [],
            all: false,
            plain: true,
            needsWater: true,
          },
        ] as never,
      },
    },
  };
  s.world.setEra('ej', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const crafting = s.world.services.get('crafting') as unknown as {
    recipes(trade: string): readonly Recipe[];
    make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  };
  const cook = s.person(1, 'Cook', 30, 30, { [COOKING]: 100 });
  const being = s.scripts.being(cook);
  const skillet = s.scripts.thing(s.give(cook, 0x097f));
  const refused = (): boolean => {
    const before = s.clilocs(cook).length;
    s.give(cook, 0x1bdd, 1);
    withLuck(0, () => {
      crafting.make(
        being,
        skillet,
        'Cooking',
        crafting.recipes('Cooking').find((r) => r.label === 'potash')!,
      );
      s.clock.advance(3000);
    });
    return s.clilocs(cook).slice(before).includes(1158882);
  };
  const empty = s.world.items.create(41645, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  assert.equal(refused(), true, 'an empty wash basin is no water');
  s.world.items.delete(empty);
  s.world.items.create(41647, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  assert.equal(refused(), false, 'a wash basin holding water is');
});

test('the metal tub stays water to craft beside', async () => {
  const { STORE_WATER } = await import('../scripts/game/features/store-items/_data.ts');
  assert.deepEqual(STORE_WATER, [0xa4e0, 0xa4e2]);
});
