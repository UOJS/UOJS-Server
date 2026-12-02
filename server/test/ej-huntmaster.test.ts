import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { answerGump } from '../src/world/interaction.ts';
import { drop, lift } from '../src/world/inventory.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import type { HuntStatus, Huntmaster } from '../scripts/game/features/huntmaster/index.ts';
import { REWARDS, SPECIES, speciesOfKind } from '../scripts/game/features/huntmaster/_data.ts';
import { RECIPE_SCROLLS } from '../scripts/game/crafting/_recipes.ts';
import keeper from '../scripts/game/people/townsfolk/sea-market-tavern-keeper.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * The Huntmaster's Challenge in Endless Journey: Publish 102's, 109's and
 * 111's prey and their trophies, the rewards of Publishes 102, 106 and 111
 * (the barbecue recipes, the satchels and bushels, the Harvester's Axe and
 * the bake-kitsune hat), what the recipes take (the dinosaurs' and sea
 * serpent's meat, fresh seasoning and the Sea Market's salt), and the runed
 * switch that recharges an axe or a talisman.
 */

const GOLD = 0x0eed;
const BOARD = 0x1bd7;
const REWARD = 0x5000 + 0x7c41,
  CONFIRM = 0x5000 + 0x7c42;
const EJ_BEASTS = new Set(['raptor', 'seaserpent', 'scorpion', 'gianttoad', 'platinumdrake']);
const KINDS = (await bestiary()).filter((kind) => EJ_BEASTS.has(kind.key));

const press = (m: Mobile, kind: number, button: number): void => {
  const open = [...m.gumps].find(([, g]) => g.typeId === kind);
  assert.ok(open, `${m.name} has no window of kind ${kind.toString(16)} open`);
  answerGump(m, open[0], kind, { button, switches: [], text: new Map() });
};

async function world(era: EraKey = 'ej') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  for (const kind of KINDS) s.scripts.builtin(kind);
  await s.scripts.load(null);
  assert.deepEqual(
    s.scripts.errors.filter((e) =>
      /hunt|taxidermy|blade|gathering|crafting|talisman/.test(e.where),
    ),
    [],
  );
  s.clock.advance(100);
  const hunt = s.world.services.get('huntmaster') as unknown as Huntmaster;
  const being = (m: Mobile): Being => s.scripts.being(m);
  const record = (one: Thing): ItemRecord => s.world.items.get(one.serial)!;
  const has = (m: Mobile, kind: string): Thing | undefined =>
    being(m)
      .pack?.contents()
      .find((one) => one.kind === kind);
  const use = (m: Mobile, thing: Thing): void => void s.scripts.use(m, record(thing));
  const pickThing = (m: Mobile, thing: Thing): void => s.pick(m, record(thing));
  const trade = s.world.services.get('trade') as unknown as {
    chooseMenu(viewer: Being, serial: number, index: number): void;
  };
  const hero = s.person(1, 'Hero', 30, 30);
  const master = s.npcs.spawn('huntmaster', { map: 0, x: 31, y: 30, z: 0 }, 0)!;
  const corpseOf = (kind: string): Thing | undefined =>
    [...s.world.items.all()]
      .map((one) => s.scripts.thing(one))
      .filter((one) => one.graphic === 0x2006 && one.data['creature'] === kind)
      .at(-1);
  /** A permit bought, a beast of a kind killed by the hero, and its corpse picked. */
  const hunted = (kind: string, roll = 0): Thing => {
    being(hero).bankBox.add(GOLD, 5000);
    trade.chooseMenu(being(hero), master.serial, 0);
    const permit = has(hero, 'hunting permit')!;
    assert.ok(permit, 'a permit');
    const beast = s.npcs.spawn(kind, { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(beast, `a ${kind}`);
    s.combat.kill(beast, hero);
    use(hero, permit);
    withLuck(roll, () => pickThing(hero, corpseOf(kind)!));
    return permit;
  };
  const status = (): HuntStatus => hunt.status();
  return { s, hunt, being, record, has, use, pickThing, trade, hero, master, hunted, status };
}
type World = Awaited<ReturnType<typeof world>>;

/** A point earned and the rewards window opened from the Huntmaster's menu. */
function aPoint(w: World): void {
  const permit = w.hunted('raptor', 0);
  (
    w.s.scripts as unknown as {
      systems: { given(giver: Mobile, receiver: Mobile, item: unknown): boolean };
    }
  ).systems.given(w.hero, w.master, w.s.world.items.get(permit.serial));
  w.hunt.staff('end-month');
  w.trade.chooseMenu(w.being(w.hero), w.master.serial, 1);
}

describe("The Huntmaster's Challenge in Endless Journey", () => {
  test('the beasts by publish, measured by weight, and none of them before', async () => {
    const ej = SPECIES.filter((one) => one.since === 'ej');
    assert.deepEqual(
      ej.map((one) => `${one.key}:${one.publish}`),
      [
        'raptor:Publish 102',
        'seaserpent:Publish 102',
        'scorpion:Publish 102',
        'gianttoad:Publish 109',
        'platinumdrake:Publish 109',
        'gorilla:Publish 111',
        'kraken:Publish 111',
      ],
    );
    assert.ok(ej.every((one) => one.measuredBy === 'weight' && one.display === undefined));
    assert.equal(speciesOfKind('crimsondrake'), undefined, 'a crimson drake is no platinum one');
    const w = await world();
    assert.equal(w.status().leaders.length, 26);
    const tol = await world('tol');
    assert.equal(tol.status().leaders.length, 19);
    const permit = tol.hunted('raptor', 0);
    assert.equal(permit.data['kill'], undefined, 'no raptor before Endless Journey');
    assert.ok(tol.s.clilocs(tol.hero).includes(1155706));
  });

  test("a raptor's kill measures between its bounds, and its trophy is the client's raptor trophy", async () => {
    const w = await world();
    const permit = w.hunted('raptor', 0);
    const kill = permit.data['kill'] as Record<string, unknown>;
    assert.deepEqual([kill['species'], kill['measurement']], ['raptor', 800]);
    const low = await world();
    const small = low.hunted('scorpion', 0.99999);
    assert.equal((small.data['kill'] as Record<string, unknown>)['measurement'], 250);
    w.s.give(w.hero, BOARD, 10);
    w.hero.skills[SKILL_NAMES.indexOf('Carpentry')] = 900;
    const kit = w.being(w.hero).give('taxidermy kit', 1)!;
    w.use(w.hero, kit);
    w.pickThing(w.hero, permit);
    const trophy = w.has(w.hero, 'hunt trophy')!;
    assert.deepEqual([trophy.graphic, trophy.data['cliloc']], [0xa20e, 1125509]);
    // The hall shows none of Endless Journey's: no source says where.
    w.hunt.staff('place');
    const displays = [...w.s.world.items.all()]
      .map((one) => w.s.scripts.thing(one))
      .filter((one) => one.kind === 'hunting display trophy');
    assert.equal(displays.length, 19);
  });

  test('a point buys the rewards of the era, five to a page; a recipe scroll of its number', async () => {
    const tol = await world('tol');
    assert.equal(tol.status().rewards.length, 5);
    const w = await world();
    assert.deepEqual(
      w.status().rewards.map((one) => one.key),
      REWARDS.map((one) => one.key),
    );
    assert.equal(REWARDS.length, 18);
    aPoint(w);
    assert.deepEqual(
      w.status().unclaimed.map((one) => one.points),
      [1],
    );
    // The third button is the hamburger's recipe.
    press(w.hero, REWARD, 3);
    press(w.hero, CONFIRM, 1);
    const scroll = w.has(w.hero, 'recipe scroll')!;
    assert.equal(scroll.data['recipe'], 605);
    assert.equal(RECIPE_SCROLLS.get(605)?.label, 'hamburger');
    assert.deepEqual(
      [606, 607, 608, 609, 610].map((id) => RECIPE_SCROLLS.get(id)?.since),
      ['ej', 'ej', 'ej', 'ej', 'ej'],
    );
    assert.deepEqual(w.status().unclaimed, []);
  });

  test('the satchels and bushels: half the weight, and only what each is for', async () => {
    const w = await world();
    const me = w.being(w.hero);
    const miner = me.give("miner's satchel", 1)!;
    assert.equal(miner.data['weightReduction'], 50);
    const lumber = me.give("lumberjack's satchel", 1)!;
    const fish = me.give("fisherman's bushel", 1)!;
    const trapper = me.give("trapper's bushel", 1)!;
    /** Lifted and dropped into it: whether it went in. */
    const put = (thing: Thing, into: Thing): boolean => {
      assert.equal(lift(w.s.world, w.hero, thing.serial, thing.amount), undefined);
      drop(w.s.world, w.hero, thing.serial, 0, 0, 0, into.serial);
      const inside = thing.container?.serial === into.serial;
      return inside;
    };
    const ingots = me.give(0x1bf2, 10)!;
    const logs = me.give(0x1bdd, 10)!;
    const steak = me.give('raw serpent steak', 1)!;
    assert.equal(put(ingots, miner), true);
    assert.equal(put(logs, miner), false);
    assert.equal(put(logs, lumber), true);
    assert.equal(put(ingots, lumber), false);
    const crab = me.give('blue crab', 1);
    const perch = me.give('yellow perch', 1);
    if (crab) {
      assert.equal(put(crab, trapper), true);
      assert.equal(put(crab, fish), false);
    }
    if (perch) {
      assert.equal(put(perch, fish), true);
      assert.equal(put(perch, trapper), false);
    }
    assert.equal(put(steak, fish), false);
  });

  test('the bake-kitsune hat is exceptional with its resists; the axe has its thousand charges', async () => {
    const w = await world();
    const me = w.being(w.hero);
    const hat = me.give('bake-kitsune hat', 1)!;
    assert.equal(hat.data['quality'], 'exceptional');
    const axe = me.give("harvester's axe", 1)!;
    assert.equal(axe.data['harvesterCharges'], 1000);
    assert.equal(axe.graphic, 0x1443);
    const gargish = me.give("gargish harvester's axe", 1)!;
    assert.equal(gargish.graphic, 0x48b2);
  });

  test("a runed switch recharges a spent Harvester's Axe, and is used up", async () => {
    const w = await world();
    const me = w.being(w.hero);
    const axe = me.give("harvester's axe", 1)!;
    axe.set('harvesterCharges', 0);
    const runed = me.give('runed switch', 1)!;
    w.use(w.hero, runed);
    w.pickThing(w.hero, axe);
    assert.equal(axe.data['harvesterCharges'], 1000);
    assert.equal(runed.exists, false);
    assert.ok(w.s.clilocs(w.hero).includes(1075100));
    const other = me.give('runed switch', 1)!;
    w.use(w.hero, other);
    w.pickThing(w.hero, me.give(0x1bdd, 1)!);
    assert.ok(w.s.clilocs(w.hero).includes(1046439), 'a log is no target');
    assert.equal(other.exists, true);
  });

  test("a Harvester's Axe chops boards while it has charges, a charge each time", async () => {
    const w = await world();
    const TREE = 0x0cca;
    w.s.world.map(0).tiles = {
      contains: () => true,
      landId: () => 3,
      landZ: () => 0,
      staticsAt: (x: number, y: number) => (x === 40 && y === 40 ? [{ id: TREE, z: 0 }] : []),
    } as never;
    w.hero.skills[SKILL_NAMES.indexOf('Lumberjacking')] = 1000;
    w.s.world.relocate(w.hero, { x: 39, y: 40, z: 0 });
    const axe = w.being(w.hero).give("harvester's axe", 1)!;
    axe.set('uses', 1000);
    w.use(w.hero, axe);
    // A tree of plain wood: the bank's wood is thrown as the tree is first chopped.
    withLuck(0.99, () => w.s.pick(w.hero, { x: 40, y: 40 }));
    w.s.clock.advance(3300);
    const boards = w
      .being(w.hero)
      .pack!.contents()
      .filter((one) => one.graphic === BOARD);
    assert.ok(boards.length > 0, 'boards in the pack');
    assert.equal(axe.data['harvesterCharges'], 999);
    assert.ok(w.s.clilocs(w.hero).includes(1158776));
  });

  test("a dinosaur's body gives raw dino ribs and a sea serpent's five raw serpent steaks, from Endless Journey", async () => {
    const carve = async (era: EraKey, creature: string, carves: Record<string, unknown>) => {
      const w = await world(era);
      const corpse = w.s.world.items.create(0x2006, { kind: 'world', map: 0, x: 31, y: 31, z: 0 });
      w.s.scripts.thing(corpse).set('carves', { ...carves, creature });
      const dagger = w.s.give(w.hero, 0x0f52);
      w.s.scripts.use(w.hero, dagger);
      w.s.pick(w.hero, corpse);
      return w.s.scripts.thing(corpse).contents();
    };
    /** How many of a kind a body holds, in all its piles. */
    const count = (things: readonly Thing[], kind: string): number =>
      things.filter((one) => one.kind === kind).reduce((sum, one) => sum + one.amount, 0);
    assert.equal(count(await carve('ej', 'raptor', { meat: 7, hides: 11 }), 'raw dino ribs'), 7);
    assert.equal(count(await carve('tol', 'raptor', { meat: 7, hides: 11 }), 'raw dino ribs'), 0);
    assert.equal(count(await carve('ej', 'sea serpent', { hides: 10 }), 'raw serpent steak'), 5);
    assert.equal(count(await carve('tol', 'sea serpent', { hides: 10 }), 'raw serpent steak'), 0);
  });

  test("the barbecue: Publish 106's dishes from their scrolls, fresh seasoning of salt, and 45 Cooking for Publish 102's", async () => {
    const w = await world();
    w.s.world.content = {
      ...w.s.world.content,
      crafts: {
        ...w.s.world.content.crafts,
        Cooking: {
          skill: SKILL_NAMES.indexOf('Cooking'),
          recipes: [
            {
              label: 'hamburger',
              graphic: 0xa0da,
              group: 'Barbecue',
              skill: [40, 80],
              needs: [{ label: 'bread loaf', graphics: [0x103b], amount: 1 }],
              recipe: 605,
              since: 'ej',
            },
          ],
        } as never,
      },
    } as typeof w.s.world.content;
    const crafting = w.s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
    };
    const cooking = crafting.recipes('Cooking');
    const of = (label: string): Recipe | undefined => cooking.find((one) => one.label === label);
    assert.deepEqual(of('hamburger')?.skill, [45, 95]);
    assert.deepEqual(
      ['grilled serpent steak', 'bbq dino ribs', 'waku chicken'].map((label) => of(label)?.recipe),
      [608, 609, 610],
    );
    assert.deepEqual(
      of('fresh seasoning')?.needs.map((one) => [one.label, one.amount]),
      [
        ['dried herbs', 1],
        ['salt', 3],
      ],
    );
    const tol = await world('tol');
    const before = (tol.s.world.services.get('crafting') as unknown as typeof crafting).recipes(
      'Cooking',
    );
    assert.equal(
      before.some((one) => one.label === 'grilled serpent steak'),
      false,
    );
    // The Sea Market's tavern keeper sells salt.
    assert.deepEqual(
      keeper.script.sells
        ?.filter((one) => one.item === 'salt')
        .map((one) => [one.price, one.since]),
      [[1052, 'ej']],
    );
  });
});
