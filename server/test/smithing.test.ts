import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SMITHING, MINING] = [skill('Blacksmithy'), skill('Mining')];
const TONGS = 0x0fbb,
  INGOT = 0x1bf2,
  ANVIL = 0x0faf,
  FORGE = 0x0fb1,
  DAGGER = 0x0f52,
  BUCKLER = 0x1b73,
  BLANK = 0x0ef3;

interface Crafting {
  recipes(trade: string): readonly Recipe[];
  make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
  repair(by: Being, tool: Thing, thing: Thing): void;
  resmelt(by: Being, tool: Thing, thing: Thing): void;
  enhance(by: Being, tool: Thing, thing: Thing): void;
}

/** A smithy: an anvil and a forge beside a master smith with tongs and iron. */
async function smithy(era?: 'aos') {
  const s = scene();
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  const crafting = s.world.services.get('crafting') as unknown as Crafting;
  s.world.items.create(ANVIL, { kind: 'world', map: 0, x: 31, y: 30, z: 0 });
  s.world.items.create(FORGE, { kind: 'world', map: 0, x: 30, y: 32, z: 0 });
  const smith = s.person(1, 'Hob', 30, 30, { [SMITHING]: 100 });
  const tongs = s.give(smith, TONGS);
  const being = s.scripts.being(smith);
  const pack = s.world.items.equippedOn(smith.serial, 21)!;
  const inPack = (graphic: number, kind?: string): ItemRecord[] =>
    s.world.items
      .childrenOf(pack.serial)
      .filter(
        (item) => item.itemId === graphic && (kind === undefined || item.data?.kind === kind),
      );
  const count = (graphic: number, kind?: string): number =>
    inPack(graphic, kind).reduce((sum, item) => sum + item.amount, 0);
  const make = (label: string): ItemRecord => {
    const recipe = crafting.recipes('Blacksmithy').find((one) => one.label === label)!;
    withLuck(0.99, () => crafting.make(being, s.scripts.thing(tongs), 'Blacksmithy', recipe));
    s.clock.advance(2600);
    const made = s.world.items
      .childrenOf(pack.serial)
      .filter((item) => item.itemId === recipe.graphic)
      .at(-1);
    assert.ok(made, `no ${label} was made`);
    return made;
  };
  const said = (who: Mobile = smith): number | undefined => s.clilocs(who).at(-1);
  return { s, crafting, smith, tongs, being, count, make, said, pack };
}

describe('smelting down, enhancing, and repair service contracts', () => {
  test('a smith melts arms of metal back to ingots: two thirds of the metal for what a player made, one for anything else, of its own colour', async () => {
    const { s, crafting, smith, tongs, being, count, make, said } = await smithy();
    s.give(smith, INGOT, 10);
    const buckler = make('buckler');
    assert.equal(count(INGOT), 0);
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(buckler));
    assert.equal(said(), 1044270, 'You melt the item down into ingots.');
    assert.equal(s.world.items.get(buckler.serial), undefined);
    assert.equal(count(INGOT), 6, 'two thirds of ten, rounded down');
    assert.deepEqual(
      s.events
        .filter((e) => e.type === 'craft.resmelted')
        .map((e) => [e.data['item'], e.data['ingots'], e.data['metal']]),
      [['buckler', 6, 'iron']],
    );
    // One that was bought or found gives a single ingot.
    const bought = s.give(smith, BUCKLER);
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(bought));
    assert.equal(
      said(),
      500418,
      'This item is of imported material, probably bought from a store, and does not yield much metal.',
    );
    assert.equal(count(INGOT), 7);
    // An artifact that only has a buckler's look is none of a smith's making, and will not melt.
    const relic = s.give(smith, BUCKLER);
    s.scripts.thing(relic).set('artifact', true);
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(relic));
    assert.equal(said(), 1044272, "You can't melt that down into ingots.");
    assert.ok(s.world.items.get(relic.serial), 'kept');
    s.world.items.delete(relic);
    // Of a coloured metal, ingots of that metal, by the skill it asks (Mining or Blacksmithy).
    const valorite = s.give(smith, BUCKLER);
    s.scripts.thing(valorite).set('material', 'valorite');
    s.scripts.thing(valorite).set('crafted', true);
    smith.skills[SMITHING] = 900;
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(valorite));
    assert.equal(said(), 1044269, 'You have no idea how to work this metal.');
    smith.skills[MINING] = 1000;
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(valorite));
    assert.equal(said(), 1044270);
    assert.equal(count(INGOT, 'valorite ingots'), 6);
    // What takes no metal, or too little, will not melt.
    const scroll = s.give(smith, BLANK);
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(scroll));
    assert.equal(said(), 1044272, "You can't melt that down into ingots.");
    // Nor away from the forge.
    s.world.relocate(smith, { x: 20, y: 20, z: 0 });
    const dagger = s.give(smith, DAGGER);
    crafting.resmelt(being, s.scripts.thing(tongs), s.scripts.thing(dagger));
    assert.equal(s.told(smith).at(-1), 'You must be near an anvil and a forge to smith items.');
  });

  test("the smith's menu offers smelting in every era, and enhancing only from Age of Shadows on", async () => {
    const before = await smithy();
    before.s.scripts.use(before.smith, before.s.world.items.get(before.tongs.serial)!);
    // What the smith's window offers, from its layout in the packet: SMELT ITEM (1044259), ENHANCE ITEM (1061001).
    const buttons = (s: typeof before.s, who: Mobile): string =>
      (s.packets(who, 0xb0).at(-1)?.toString('latin1') ?? '').replace(/\0/g, '');
    assert.match(buttons(before.s, before.smith), / 1044259 /);
    assert.doesNotMatch(buttons(before.s, before.smith), / 1061001 /);
    before.crafting.enhance(
      before.being,
      before.s.scripts.thing(before.tongs),
      before.s.scripts.thing(before.s.give(before.smith, BUCKLER)),
    );
    assert.equal(before.said(), 1061011, 'nothing is enhanced before Age of Shadows');
    const after = await smithy('aos');
    after.s.scripts.use(after.smith, after.s.world.items.get(after.tongs.serial)!);
    assert.match(buttons(after.s, after.smith), / 1061001 /);
  });

  test('from Age of Shadows on a smith enhances plain arms with coloured metal: success takes its colour and all it gives; a failure loses half the metal; a catastrophe the thing too', async () => {
    const { s, crafting, smith, tongs, being, count, said } = await smithy('aos');
    const enhance = (thing: ItemRecord, luck: number): number | undefined => {
      withLuck(luck, () => crafting.enhance(being, s.scripts.thing(tongs), s.scripts.thing(thing)));
      return said();
    };
    const buckler = s.give(smith, BUCKLER);
    // Working in iron, there is nothing to enhance it with.
    assert.equal(
      enhance(buckler, 0.5),
      1061010,
      'You must select a special material in order to enhance an item with its properties.',
    );
    being.data['craft metal'] = 'bronze';
    // It takes the metal the thing takes to make.
    enhance(buckler, 0.5);
    assert.equal(s.told(smith).at(-1), 'You do not have enough bronze ingots to make that.');
    const bronze = being.give('bronze ingots', 30)!;
    assert.ok(bronze);
    // Each roll comes out well: it is bronze now.
    assert.equal(
      enhance(buckler, 0.5),
      1061008,
      'You enhance the item with the properties of the special material.',
    );
    const done = s.world.items.get(buckler.serial)!;
    assert.deepEqual(
      [
        done.hue,
        done.data?.props?.['material'],
        (done.data?.props?.['resists'] as Record<string, number>)?.['cold'],
      ],
      // Bronze's cold before Publish 81 (7 from High Seas on).
      [0x972, 'bronze', 5],
    );
    assert.equal(count(INGOT, 'bronze ingots'), 20, 'the ten it takes to make one');
    assert.equal(
      enhance(buckler, 0.5),
      1061012,
      'This item is already enhanced with the properties of a special material.',
    );
    // A roll under ten fails: half the metal is lost, the thing is kept.
    const second = s.give(smith, BUCKLER);
    assert.equal(
      enhance(second, 0.05),
      1061082,
      'You attempt to enhance the item, but fail. Some material is lost in the process.',
    );
    assert.deepEqual(
      [count(INGOT, 'bronze ingots'), s.world.items.get(second.serial)?.data?.props?.['material']],
      [15, undefined],
    );
    // Under twenty and what the thing has of it, the thing is lost too.
    assert.equal(
      enhance(second, 0.15),
      1061080,
      'You attempt to enhance the item, but fail catastrophically. The item is lost.',
    );
    assert.deepEqual(
      [count(INGOT, 'bronze ingots'), s.world.items.get(second.serial)],
      [10, undefined],
    );
    assert.deepEqual(
      s.events.filter((e) => e.type === 'craft.enhanced').map((e) => e.data['result']),
      ['success', 'failure', 'broken'],
    );
    // Only what is in the pack.
    const lying = s.world.items.create(BUCKLER, { kind: 'world', map: 0, x: 30, y: 31, z: 0 });
    assert.equal(enhance(lying, 0.5), 1061005, 'The item must be in your backpack to enhance it.');
  });

  test('a smith writes a repair service contract on a blank scroll; it mends at that skill, in a town near a blacksmith, and is used up by the trying', async () => {
    const { s, crafting, smith, tongs, being, said } = await smithy();
    const scroll = s.give(smith, BLANK, 2);
    smith.skills[SMITHING] = 400;
    crafting.repair(being, s.scripts.thing(tongs), s.scripts.thing(scroll));
    assert.equal(
      said(),
      1047005,
      'You must be at least apprentice level to create a repair service contract.',
    );
    smith.skills[SMITHING] = 976;
    crafting.repair(being, s.scripts.thing(tongs), s.scripts.thing(scroll));
    assert.equal(said(), 500442, 'You create the item and put it in your backpack.');
    assert.equal(s.world.items.get(scroll.serial)?.amount, 1, 'a scroll is used');
    const contract = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'repair service contract',
    )!;
    assert.ok(contract);
    assert.deepEqual(
      [
        contract.data?.name,
        contract.data?.props?.['skill'],
        contract.data?.props?.['maker'],
        contract.data?.props?.['trade'],
      ],
      ['a repair service contract from a Master Blacksmith', 90, 'Hob', 'Blacksmithy'],
    );

    // Anyone may use it, but only in a town, near a blacksmith.
    const customer = s.person(2, 'Ann', 100, 100);
    s.world.items.move(contract, {
      kind: 'container',
      parent: s.world.items.equippedOn(customer.serial, 21)!.serial,
      x: 1,
      y: 1,
    });
    s.scripts.use(customer, contract);
    assert.equal(said(customer), 1047013, 'not in a town, nor near a smith');
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Minoc', kind: 'town', guarded: false, rects: [[90, 90, 40, 40]] }],
    };
    s.scripts.use(customer, contract);
    assert.equal(said(customer), 1047013, 'in a town, but no smith near');
    s.npcs.spawn('blacksmith', { map: 0, x: 103, y: 100, z: 0 }, 0);
    const dagger = s.give(customer, DAGGER);
    s.scripts.thing(dagger).set('hits', 20);
    s.scripts.thing(dagger).set('maxHits', 31);
    s.scripts.use(customer, contract);
    assert.equal(said(customer), 1044276, 'Target an item to repair.');
    const learnt = customer.skills[SMITHING] ?? 0;
    withLuck(0.99, () => s.pick(customer, dagger));
    assert.equal(said(customer), 1044279, 'You repair the item.');
    assert.deepEqual([dagger.data?.props?.['hits'], dagger.data?.props?.['maxHits']], [31, 31]);
    assert.equal(s.world.items.get(contract.serial), undefined, 'the contract is used up');
    assert.equal(customer.skills[SMITHING] ?? 0, learnt, 'and nobody learns from it');
  });

  test('a contract fails as the mending is hard for its skill, and is destroyed; from Age of Shadows on a bowyer writes them too', async () => {
    const { s, crafting, smith, tongs, being, said } = await smithy();
    const scroll = s.give(smith, BLANK);
    smith.skills[SMITHING] = 500;
    crafting.repair(being, s.scripts.thing(tongs), s.scripts.thing(scroll));
    const contract = [...s.world.items.all()].find(
      (item) => item.data?.kind === 'repair service contract',
    )!;
    assert.equal(contract.data?.name, 'a repair service contract from an Apprentice Blacksmith');
    s.world.content = {
      ...s.world.content,
      regions: [{ name: 'Minoc', kind: 'town', guarded: false, rects: [[20, 20, 20, 20]] }],
    };
    s.npcs.spawn('blacksmith', { map: 0, x: 32, y: 30, z: 0 }, 0);
    const dagger = s.give(smith, DAGGER);
    // At its last legs: a job for a master, beyond an apprentice's contract.
    s.scripts.thing(dagger).set('hits', 1);
    s.scripts.thing(dagger).set('maxHits', 40);
    s.scripts.use(smith, contract);
    withLuck(0.99, () => s.pick(smith, dagger));
    assert.equal(said(), 1061137, 'You fail to repair the item. [And the contract is destroyed]');
    assert.equal(s.world.items.get(contract.serial), undefined);

    // Before Age of Shadows a bowyer does not mend, so writes no contract; from it on, one does.
    const later = await smithy('aos');
    const tailor = later.s.person(3, 'Tam', 30, 31, { [skill('Bowcraft and Fletching')]: 100 });
    const kit = later.s.give(tailor, 0x1022);
    const blank = later.s.give(tailor, BLANK);
    later.crafting.repair(
      later.s.scripts.being(tailor),
      later.s.scripts.thing(kit),
      later.s.scripts.thing(blank),
    );
    const theirs = [...later.s.world.items.all()].find(
      (item) => item.data?.kind === 'repair service contract',
    );
    assert.deepEqual(
      [theirs?.data?.name, theirs?.data?.props?.['trade']],
      ['a repair service contract from a Grandmaster Bowyer', 'BowFletching'],
    );
    const tailorThen = s.person(4, 'Tib', 30, 31, { [skill('Bowcraft and Fletching')]: 100 });
    const oldKit = s.give(tailorThen, 0x1022);
    crafting.repair(
      s.scripts.being(tailorThen),
      s.scripts.thing(oldKit),
      s.scripts.thing(s.give(tailorThen, BLANK)),
    );
    assert.equal(s.told(tailorThen).at(-1), 'You cannot repair that.');
  });
});
