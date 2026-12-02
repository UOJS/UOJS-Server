import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const COOKING = SKILL_NAMES.indexOf('Cooking');
const SKILLET = 0x097f,
  OPEN_FLOUR = 0x103a,
  PITCHER = 0x1f9d,
  EMPTY_PITCHER = 0x0ff6,
  OVEN = 0x0461,
  BREAD = 0x103b,
  PIE = 0x1041,
  UNBAKED = 0x1042;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
}

async function kitchen() {
  const s = scene();
  const recipe = (
    label: string,
    graphic: number,
    group: string,
    needs: { label: string; graphic: number }[],
  ): Recipe => ({
    label,
    graphic,
    group,
    skill: [0, 100],
    needs: needs.map((n) => ({ label: n.label, graphics: [n.graphic], amount: 1 })),
    alsoSkills: [],
    all: false,
    plain: false,
  });
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Cooking: {
        skill: COOKING,
        chanceAtMin: 0,
        recipes: [
          recipe('bread loaf', BREAD, 'Baking', [{ label: 'dough', graphic: 0x103d }]),
          recipe('apple pie', PIE, 'Baking', [{ label: 'unbaked apple pie', graphic: UNBAKED }]),
        ] as never,
      },
    },
  };
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  const cook = s.person(1, 'Cook', 30, 30, { [COOKING]: 100 });
  const skillet = s.give(cook, SKILLET);
  const make = (label: string): void => {
    const found = crafting.recipes('Cooking').find((r) => r.label === label);
    assert.ok(found, `no recipe for ${label}`);
    withLuck(0, () => {
      crafting.make(s.scripts.being(cook), s.scripts.thing(skillet), 'Cooking', found);
      s.clock.advance(3000);
    });
  };
  const inPack = (mobile: Mobile): readonly ItemRecord[] =>
    s.world.items.childrenOf(s.world.items.equippedOn(mobile.serial, 21)?.serial ?? 0);
  return { s, cook, make, inPack };
}

describe('cooking', () => {
  test('dough from an open sack of flour and a pitcher of water, which has five uses; bread only beside an oven', async () => {
    const { s, cook, make, inPack } = await kitchen();
    s.give(cook, OPEN_FLOUR, 1);
    const pitcher = s.give(cook, PITCHER);
    make('dough');
    assert.equal(inPack(cook).filter((i) => i.data?.kind === 'dough').length, 1);
    assert.equal(s.scripts.thing(pitcher).data['quantity'], 4);
    make('bread loaf');
    assert.equal(s.clilocs(cook).at(-1), 1044493, 'You must be near an oven to bake that.');
    s.world.items.create(OVEN, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    make('bread loaf');
    assert.ok(inPack(cook).some((i) => i.itemId === BREAD));
    // The last of the water leaves an empty pitcher.
    s.scripts.thing(pitcher).set('quantity', 1);
    s.give(cook, OPEN_FLOUR, 1);
    make('dough');
    assert.ok(inPack(cook).some((i) => i.itemId === EMPTY_PITCHER));
  });

  test('a pie is made of its own unbaked pie, and not of another that looks the same', async () => {
    const { s, cook, make, inPack } = await kitchen();
    s.world.items.create(OVEN, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
    s.scripts.being(cook).give('unbaked quiche', 1);
    make('apple pie');
    assert.equal(inPack(cook).filter((i) => i.data?.kind === 'apple pie').length, 0);
    s.scripts.being(cook).give('unbaked apple pie', 1);
    make('apple pie');
    assert.equal(inPack(cook).filter((i) => i.data?.kind === 'apple pie').length, 1);
    assert.equal(
      inPack(cook).filter((i) => i.data?.kind === 'unbaked quiche').length,
      1,
      'the quiche is untouched',
    );
  });
});
