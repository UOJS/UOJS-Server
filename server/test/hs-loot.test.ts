import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing, type TooltipLine } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import {
  ANTIQUE_POWDERED,
  BUDGET,
  LOOT_TABLE,
  chargesFor,
  chestBudgetRange,
  creatureBudget,
  drawbackFor,
  itemPower,
  nameOffered,
  namedCounts,
  optionsColumn,
  powerCliloc,
  propertiesBy,
  reforgeBudget,
  reforgeCount,
  reforgedDurability,
  reforgedValue,
  scaled,
  weightOf,
  withoutOption,
} from '../scripts/game/items/_loot-revamp.ts';
import type { LootRevamp } from '../scripts/game/items/loot-revamp.ts';
import type { ArmourRefinement } from '../scripts/game/crafting/armour-refinement.ts';
import type { RunicReforging } from '../scripts/game/crafting/runic-reforging.ts';
import { fortify } from '../scripts/game/items/powder-of-fortifying.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * High Seas' loot (part 8): the random item generator (Publishes 73 and 86),
 * Runic Reforging (Publish 74) and Armor Refinement (Publishes 81 and 83).
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [KATANA, PLATE_CHEST, LEATHER_CHEST, RING, SOUL_FORGE, CORPSE] = [
  0x13ff, 0x1415, 0x13cc, 0x108a, 0x4263, 0x2006,
];

async function world(era: EraKey = 'hs') {
  const s = scene();
  s.scripts.builtin(
    creature('loot test daemon', {
      name: 'a loot test daemon',
      bodies: [9],
      hits: [10, 10],
      damage: [1, 2],
      fame: 24000,
      loot: [
        {
          magic: {
            properties: 5,
            intensity: [50, 100],
            kinds: { weapon: 1, ranged: 0, armour: 0, shield: 0, jewel: 0 },
          },
        },
      ],
    }),
  );
  s.world.content = {
    ...s.world.content,
    crafts: {
      ...s.world.content.crafts,
      Blacksmithy: {
        skill: skill('Blacksmithy'),
        chanceAtMin: 0,
        recipes: [
          {
            label: 'katana',
            graphic: KATANA,
            group: 'Swords',
            skill: [44, 94],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 8 }],
          },
          {
            label: 'platemail tunic',
            graphic: PLATE_CHEST,
            group: 'Platemail',
            skill: [25, 75],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 25 }],
          },
        ],
      },
    } as Record<string, CraftTrade>,
    regions: [
      ...(s.world.content.regions ?? []),
      { name: 'Britain', map: 0, kind: 'town', guarded: true, rects: [[100, 100, 50, 50]] },
    ],
  } as typeof s.world.content;
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  const tooltip = (one: Thing): TooltipLine[] =>
    service<{ item(t: Thing): TooltipLine[] }>('tooltips').item(one);
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  const press = (m: Mobile, button: number): void => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, `${m.name} has no window open`);
    s.answer(m, found[0], found[1].typeId, button);
  };
  const made = (m: Mobile, graphic: number, data: Record<string, unknown> = {}): Thing => {
    const one = thing(s.give(m, graphic));
    one.set('crafted', true);
    for (const [key, value] of Object.entries(data)) one.set(key, value);
    return one;
  };
  return { s, being, thing, service, tooltip, ground, press, made };
}

describe("the generator's numbers", () => {
  test("a creature's budget: its fame over 29, at least 150, at most 700; the renowned the most and a hundred more; a boss more", () => {
    assert.equal(BUDGET.fameDivisor, 29);
    assert.equal(creatureBudget(24000, 'balron'), 700);
    assert.equal(creatureBudget(5800, 'troll'), 200);
    assert.equal(creatureBudget(100, 'rat'), 150);
    assert.equal(creatureBudget(0, 'rat'), 0);
    // The most, and the renowned's own bonus of a hundred.
    assert.equal(creatureBudget(100, 'devourer renowned'), 800);
    assert.equal(creatureBudget(22500, 'semidar'), 850);
    assert.equal(creatureBudget(22500, 'travesty'), 950);
    assert.equal(creatureBudget(30000, 'clockwork exodus'), 1050);
  });

  test('how strong a thing is, by its weight against what Imbuing lets it hold', () => {
    // A weapon of 450 holds to 550 before the artifacts; 1,200 the top.
    assert.equal(itemPower(0, 450, 0, false), 0);
    assert.equal(itemPower(200, 450, 2, false), 1);
    assert.equal(itemPower(300, 450, 3, false), 2);
    assert.equal(itemPower(400, 450, 4, false), 3);
    assert.equal(itemPower(540, 450, 5, false), 4);
    assert.equal(itemPower(600, 450, 6, false), 5);
    assert.equal(itemPower(700, 450, 6, false), 6);
    assert.equal(itemPower(900, 450, 7, false), 7);
    assert.equal(itemPower(1100, 450, 8, false), 8);
    // Five properties at most is never Legendary; a reforged thing has its own five.
    assert.equal(itemPower(1100, 450, 5, false), 7);
    assert.equal(itemPower(200, 450, 2, true), 9);
    assert.equal(itemPower(900, 450, 7, true), 12);
    assert.equal(itemPower(1100, 450, 8, true), 13);
    assert.equal(powerCliloc(1), 1151488);
    assert.equal(powerCliloc(8), 1151495);
    assert.equal(powerCliloc(9), 1152281);
  });

  test('what properties weigh: their Imbuing weight over their most, a weapon’s regeneration over its own', () => {
    assert.equal(weightOf('melee', 'hitChance', 15), 130);
    assert.equal(weightOf('melee', 'regenHits', 9), 100);
    assert.equal(weightOf('armour', 'resist:fire', 15), 100);
    assert.equal(weightOf('jewel', 'skill:Magery', 15), 140);
    assert.equal(weightOf('melee', 'kind:fire', 100), 100);
    assert.equal(weightOf('melee', 'slayer:repond', 1), 130);
  });

  test('a value by the share of its range; luck adds ten', () => {
    assert.equal(
      scaled(1, 15, 0, 100, false, false, () => 50),
      8,
    );
    assert.equal(
      scaled(1, 15, 0, 100, false, false, () => 100),
      15,
    );
    assert.equal(
      scaled(1, 15, 20, 50, false, false, () => 0),
      3,
    );
    assert.equal(
      scaled(1, 15, 0, 100, true, false, () => 50),
      9,
    );
  });

  test('how many properties, and the chests’ budgets', () => {
    assert.equal(
      propertiesBy(5, () => 0),
      5,
    );
    assert.equal(
      propertiesBy(5, () => 99),
      0,
    );
    assert.deepEqual(chestBudgetRange(0), [500, 1300]);
    assert.deepEqual(chestBudgetRange(80), [100, 600]);
    // A shield's loot has Soul Charge and Reactive Paralyze; a weapon's no Mage Armor.
    assert.ok(LOOT_TABLE.shield.some((one) => one.key === 'soulCharge'));
    assert.ok(!LOOT_TABLE.melee.some((one) => one.key === 'mageArmour'));
  });

  test('at most one drawback, likelier the stronger; a jewel never Brittle', () => {
    assert.equal(
      drawbackFor(
        1,
        false,
        () => 0.99,
        () => 0,
      ),
      undefined,
    );
    assert.equal(
      drawbackFor(
        2,
        false,
        () => 0.9,
        () => 0,
      ),
      undefined,
    );
    assert.deepEqual(
      drawbackFor(
        2,
        false,
        () => 0.99,
        () => 6,
      ),
      { drawback: 'massive', budget: 100 },
    );
    assert.deepEqual(
      drawbackFor(
        8,
        false,
        () => 0.5,
        () => 0,
      ),
      { drawback: 'antique', budget: 100 },
    );
    assert.deepEqual(
      drawbackFor(
        8,
        false,
        () => 0.97,
        () => 0,
      ),
      { drawback: 'brittle', budget: 100 },
    );
    assert.deepEqual(
      drawbackFor(
        8,
        true,
        () => 0.1,
        () => 0,
      ),
      { drawback: 'cursed', budget: 100 },
    );
    assert.deepEqual(
      drawbackFor(
        5,
        true,
        () => 0.1,
        () => 0,
      ),
      { drawback: 'cursed', budget: 150 },
    );
    assert.deepEqual(ANTIQUE_POWDERED, [250, 200, 150]);
  });
});

describe('the reforging numbers', () => {
  test('charges, budgets, counts, durability and the names a tool may give', () => {
    assert.equal(chargesFor([]), 1);
    assert.equal(chargesFor(['powerful', 'structural', 'fortified']), 4);
    assert.equal(reforgeBudget('valorite', []), 750);
    assert.equal(reforgeBudget('dull copper', ['powerful', 'structural', 'fundamental']), 360);
    assert.deepEqual(reforgeCount('valorite'), [5, 5]);
    assert.deepEqual(reforgeCount('ash'), [2, 2]);
    assert.equal(reforgedDurability(['structural', 'fortified']), 150);
    assert.equal(reforgedDurability(['fundamental', 'integral']), 255);
    assert.equal(optionsColumn(['powerful', 'structural', 'fundamental']), 6);
    assert.equal(optionsColumn(['structural']), 2);
    // Taking Grand Artifice away takes the artifices that need it.
    assert.deepEqual(withoutOption(['grand', 'inspired', 'exalted', 'powerful'], 'grand'), [
      'powerful',
    ]);
    // A valorite hammer never gives a weapon Fortified, Auspicious or Charmed; dull copper does without options.
    assert.equal(nameOffered(8, 'melee', 'valorite', []), false);
    assert.equal(nameOffered(8, 'melee', 'dull copper', []), true);
    assert.equal(
      nameOffered(8, 'melee', 'dull copper', ['powerful', 'structural', 'fundamental']),
      false,
    );
    assert.equal(nameOffered(6, 'armour', 'dull copper', []), false, 'Vampiric is a weapon’s');
    assert.equal(nameOffered(10, 'shield', 'dull copper', []), false);
  });

  test("a name's property by its table: its most, or between three quarters of the row's least and that", () => {
    const leech = { key: 'hitLeechHits', table: 'leech' } as const;
    assert.equal(
      reforgedValue(
        leech,
        'melee',
        0,
        0,
        2,
        1,
        () => 0,
        () => true,
      ),
      11,
    );
    assert.equal(
      reforgedValue(
        leech,
        'melee',
        2,
        6,
        2,
        1,
        (least) => least,
        () => false,
      ),
      22,
    );
    assert.equal(
      reforgedValue(
        { key: 'spellDamage', fixed: 18 },
        'jewel',
        0,
        0,
        1,
        1,
        () => 0,
        () => true,
      ),
      18,
    );
    assert.deepEqual(
      namedCounts(5, true, false, 4, 0, () => 0),
      { prefix: 2, suffix: 0 },
    );
    assert.deepEqual(
      namedCounts(5, true, true, 4, 4, () => 0),
      { prefix: 2, suffix: 3 },
    );
  });
});

describe('loot in a High Seas world', () => {
  test("a kill's magic weapon has the generator's properties, its power in its tooltip; before High Seas, the old loot", async () => {
    for (const era of ['hs', 'sa'] as const) {
      const w = await world(era);
      const killer = w.s.person(1, 'Killer', 30, 30);
      const victim = w.s.npcs.spawn('loottestdaemon', { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(victim, 'the daemon');
      withLuck(0.3, () => w.being(victim).damage(100, w.being(killer)));
      const body = [...w.s.world.items.all()].find((item) => item.itemId === CORPSE);
      assert.ok(body, 'a body');
      const inside = w.s.world.items.childrenOf(body.serial).map((one) => w.thing(one));
      const blade = inside.find((one) => one.arms?.weapon);
      assert.ok(blade, 'a weapon');
      if (era === 'hs') {
        const power = Number(blade.data['itemPower']);
        assert.ok(power >= 1 && power <= 8, `power ${power}`);
        assert.ok(w.tooltip(blade).some((line) => line.cliloc === powerCliloc(power)));
      } else assert.equal(blade.data['itemPower'], undefined);
    }
  });

  test('a budget gives a named, weighed thing; a reward without a kill by the strength asked', async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const loot = w.service<LootRevamp>('loot-revamp');
    const blade = p.give(KATANA)!;
    withLuck(0.2, () => loot.generate(blade, { budget: 900, exact: true, prefix: 2, suffix: 0 }));
    assert.equal(blade.data['reforgedPrefix'], 2);
    const props = blade.data['properties'] as Record<string, number>;
    assert.ok(Object.keys(props).length >= 3, JSON.stringify(props));
    // Mystic's weapon package: Hit Mana Leech, Mana Increase, Intelligence, Lower Mana Cost.
    assert.ok(['hitLeechMana', 'manaBonus', 'intBonus', 'lowerManaCost'].some((key) => props[key]));
    const name = w.tooltip(blade)[0]!;
    assert.equal(name.cliloc, 1151757);
    assert.match(name.args ?? '', /^#1151684\t#/);
    const state = loot.state(blade)!;
    assert.equal(state.prefix, 'Mystic');
    assert.ok(state.weight > 0);
    // As a runic tool's strength: three properties at 50 to 100 is 300 to 840 or so.
    const budget = withLuck(0.5, () =>
      loot.budgetFor(blade, { properties: 3, intensity: [50, 100] }, false),
    );
    assert.ok(budget >= 300 && budget <= 840, String(budget));
  });

  test('the drawbacks: Prized dearer to insure and not blessed, Massive too heavy for the weak, Cursed not insured', async () => {
    const w = await world();
    const m = w.s.person(1, 'P', 30, 30);
    const p = w.being(m);
    const loot = w.service<LootRevamp>('loot-revamp');
    const blade = p.give(KATANA)!;
    blade.set('properties', { hitChance: 15 });
    loot.setDrawback(blade, 'prized');
    assert.equal((blade.data['properties'] as Record<string, number>)['prized'], 1);
    assert.ok(w.tooltip(blade).some((line) => line.cliloc === 1154910));
    const deed = p.give('clothing bless deed')!;
    w.s.scripts.use(m, w.s.world.items.get(deed.serial)!);
    const shirt = p.give(0x1517)!;
    shirt.set('properties', { prized: 1 });
    w.s.pick(m, w.s.world.items.get(shirt.serial)!);
    assert.ok(w.s.clilocs(m).includes(1045114), 'You can not bless that item');
    assert.notEqual(shirt.data['blessed'], true);
    // Massive: 125 strength, said as its strength requirement.
    loot.setDrawback(blade, 'massive');
    assert.ok(w.tooltip(blade).some((line) => line.cliloc === 1061170 && line.args === '125'));
    assert.match(
      w.s.world.forbidden?.('equip', m, w.s.world.items.get(blade.serial)!) ?? '',
      /not strong enough/,
    );
    // So does armour, whatever its own piece asks.
    const helm = p.give(0x1412)!;
    const asked = (): string | undefined =>
      w.tooltip(helm).find((line) => line.cliloc === 1061170)?.args;
    assert.equal(asked(), '80');
    loot.setDrawback(helm, 'massive');
    assert.equal(asked(), '125');
    // Unwieldy: fifty stones; Cursed: said, and not insurable.
    loot.setDrawback(blade, 'unwieldy');
    assert.equal(blade.data['weight'], 50);
    loot.setDrawback(blade, 'cursed');
    assert.equal(blade.data['weight'], undefined);
    assert.ok(w.tooltip(blade).some((line) => line.cliloc === 1049643));
  });

  test("staff's say: the tables, and a thing's magic taken away", async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const loot = w.service<LootRevamp>('loot-revamp');
    const table = loot.table() as { names: { id: number; name: string }[]; drawbacks: string[] };
    assert.equal(table.names.length, 12);
    assert.equal(table.names[11]!.name, 'Towering');
    assert.ok(table.drawbacks.includes('antique'));
    const ring = p.give(RING)!;
    withLuck(0.1, () => loot.generate(ring, { budget: 400, exact: true }));
    assert.ok(loot.state(ring));
    loot.clear(ring);
    assert.equal(ring.data['properties'], undefined);
    assert.equal(loot.state(ring), undefined);
  });

  test('an Antique thing takes the powder three times, each at a lower most', async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const blade = p.give(KATANA)!;
    blade.set('properties', { antique: 1 });
    const powder = p.give('powder of fortifying')!;
    powder.set('uses', 10);
    for (const most of [250, 200, 150]) {
      assert.equal(fortify(powder, p, blade), 1049084);
      assert.equal(blade.data['maxHits'], most);
      assert.equal(blade.data['hits'], most);
    }
    assert.equal(fortify(powder, p, blade), 1049085);
  });
});

describe('Runic Reforging', () => {
  test('by a soul forge, with the skill: a plain katana reforged by a valorite hammer, its charges spent', async () => {
    const w = await world();
    const m = w.s.person(1, 'Smith', 30, 30, {
      [skill('Imbuing')]: 120,
      [skill('Blacksmithy')]: 100,
    });
    w.ground(SOUL_FORGE, 31, 30);
    const p = w.being(m);
    const hammer = p.give('valorite runic hammer')!;
    hammer.set('uses', 20);
    const blade = w.made(m, KATANA);
    w.s.scripts.use(m, w.s.world.items.get(hammer.serial)!);
    assert.ok(w.s.clilocs(m).includes(1152112), 'Target the item to reforge.');
    w.s.pick(m, w.s.world.items.get(blade.serial)!);
    // Powerful (100), Structural (101), Fortified (102); then reforge (3).
    w.press(m, 100);
    w.press(m, 101);
    w.press(m, 102);
    withLuck(0.3, () => w.press(m, 3));
    assert.ok(w.s.clilocs(m).includes(1152286), 'You re-forge the item!');
    assert.equal(hammer.data['uses'], 16);
    const props = blade.data['properties'] as Record<string, number>;
    assert.equal(props['brittle'], 1);
    assert.equal(blade.data['maxHits'], 150);
    const power = Number(blade.data['itemPower']);
    assert.ok(power >= 9 && power <= 13, `a reforged power: ${power}`);
    assert.ok(w.s.events.some((event) => event.type === 'runic-reforging.reforged'));
    // Now magic, it cannot be reforged again.
    const reforging = w.service<RunicReforging>('runic-reforging');
    assert.equal(reforging.whyNot(p, hammer, blade), 1152113);
  });

  test('away from a soul forge, or without the skill, the tool crafts as before; tools combine', async () => {
    const w = await world();
    const m = w.s.person(1, 'Smith', 30, 30, { [skill('Imbuing')]: 120 });
    const p = w.being(m);
    const reforging = w.service<RunicReforging>('runic-reforging');
    const hammer = p.give('valorite runic hammer')!;
    assert.equal(reforging.use(hammer, p), false);
    assert.ok(w.s.clilocs(m).includes(1152334));
    w.ground(SOUL_FORGE, 31, 30);
    const other = p.give('valorite runic hammer')!;
    hammer.set('uses', 30);
    other.set('uses', 40);
    assert.equal(reforging.use(hammer, p), true);
    w.s.pick(m, w.s.world.items.get(other.serial)!);
    assert.ok(w.s.clilocs(m).includes(1152278));
    assert.equal(hammer.data['uses'], 70);
    assert.equal(other.exists, false);
    // A coloured metal's katana, or one another trade makes, is refused.
    const copper = w.made(m, KATANA, { material: 'copper' });
    assert.equal(reforging.whyNot(p, hammer, copper), 1152113);
    const ring = w.made(m, RING);
    assert.equal(reforging.whyNot(p, hammer, ring), 1152279);
  });

  test('Fundamental: Cannot Be Repaired, durability 200, and no smith mends it', async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const reforging = w.service<RunicReforging>('runic-reforging');
    const plate = p.give(PLATE_CHEST)!;
    withLuck(0.4, () => reforging.reforge(plate, 'gold', ['fundamental', 'grand', 'exalted']));
    const props = plate.data['properties'] as Record<string, number>;
    assert.equal(props['noRepair'], 1);
    assert.equal(plate.data['maxHits'], 200);
    assert.equal(plate.hue, 2500);
    assert.ok(w.tooltip(plate).some((line) => line.cliloc === 1151782));
    // Exalted gives both names: prefix and suffix.
    assert.ok(Number(plate.data['reforgedPrefix']) > 0 && Number(plate.data['reforgedSuffix']) > 0);
  });
});

describe('Armor Refinement', () => {
  test('a component made a refinement by a grandmaster, applied at the shop, the caps in the tooltip', async () => {
    const w = await world();
    const m = w.s.person(1, 'Smith', 120, 120, { [skill('Blacksmithy')]: 100 });
    const p = w.being(m);
    const refinement = w.service<ArmourRefinement>('armour-refinement');
    const component = refinement.component(p.pack!, {
      kind: 'reinforcing',
      trade: 'blacksmith',
      armour: 'platemail',
      level: 2,
    })!;
    assert.equal(component.kind, 'refinement component');
    assert.equal(w.tooltip(component)[0]?.cliloc, 1153966);
    // No raw material: refused.
    w.s.scripts.use(m, w.s.world.items.get(component.serial)!);
    assert.ok(w.s.clilocs(m).includes(1153978));
    p.give('malleable alloy', 20);
    withLuck(0.99, () => w.s.scripts.use(m, w.s.world.items.get(component.serial)!));
    const made = p.pack!.contents().find((one) => one.kind === 'armour refinement');
    assert.ok(made, 'a refinement');
    assert.equal(made.data['changes'], 2);
    assert.equal(component.exists, false);
    // Away from a blacksmith's shop in Britain or Cove, it is not applied.
    w.s.scripts.use(m, w.s.world.items.get(made.serial)!);
    assert.ok(w.s.clilocs(m).some((n) => n === 1154009 || n === 1154012));
    assert.ok(w.s.npcs.spawn('blacksmith', { map: 0, x: 122, y: 120, z: 0 }, 0));
    w.s.scripts.use(m, w.s.world.items.get(made.serial)!);
    // Choose the first change physical, the second fire, then refine a plate tunic.
    w.press(m, 100);
    w.press(m, 101);
    const plate = w.made(m, PLATE_CHEST);
    w.press(m, 1);
    w.s.pick(m, w.s.world.items.get(plate.serial)!);
    assert.deepEqual(plate.data['refined'], { physical: 1, fire: 1 });
    assert.equal(made.exists, false);
    const lines = w.tooltip(plate);
    assert.ok(lines.some((line) => line.cliloc === 1153735 && line.args?.endsWith('+\t1')));
    assert.ok(lines.some((line) => line.cliloc === 1153733 && line.args === '\t-2'));
    assert.ok(w.s.events.some((event) => event.type === 'armour-refinement.refined'));
  });

  test("a refined piece worn moves its wearer's caps: a resistance's most, and Defense Chance Increase's the other way", async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const plate = p.give(PLATE_CHEST)!;
    plate.set('resists', { physical: 90 });
    assert.ok(p.putOn(plate, 13));
    const rules = w.service<{ status(who: Being): { armour: number } }>('combat-rules');
    assert.equal(rules.status(p).armour, 70);
    w.service<ArmourRefinement>('armour-refinement').set(plate, { physical: 3 });
    assert.equal(rules.status(p).armour, 73);
    w.service<ArmourRefinement>('armour-refinement').set(plate, { physical: 5 });
    assert.equal(rules.status(p).armour, 75, 'held at 75');
    w.service<ArmourRefinement>('armour-refinement').set(plate, { physical: -5 });
    assert.equal(rules.status(p).armour, 65);
  });

  test('leather lets its wearer meditate: no refinement for it; staff set one, five changes at most', async () => {
    const w = await world();
    const p = w.being(w.s.person(1, 'P', 30, 30));
    const refinement = w.service<ArmourRefinement>('armour-refinement');
    const leather = p.give(LEATHER_CHEST)!;
    assert.equal(refinement.fits(leather, 'studded leather'), false);
    const plate = p.give(PLATE_CHEST)!;
    assert.equal(refinement.fits(plate, 'platemail'), true);
    assert.equal(refinement.fits(plate, 'chainmail'), false);
    assert.match(refinement.set(plate, { fire: 4, cold: 2 }) ?? '', /five changes/);
    assert.equal(refinement.set(plate, { fire: -3 }), undefined);
    assert.deepEqual(refinement.refinedOf(plate), { fire: -3 });
  });

  test('the amalgamator: two Defense components make one Protection', async () => {
    const w = await world();
    const m = w.s.person(1, 'P', 30, 30);
    const p = w.being(m);
    const refinement = w.service<ArmourRefinement>('armour-refinement');
    const of = { kind: 'deflecting', trade: 'tailor', armour: 'bone', level: 0 } as const;
    const first = refinement.component(p.pack!, of)!;
    const second = refinement.component(p.pack!, of)!;
    const tool = p.give('refinement amalgamator')!;
    w.s.scripts.use(m, w.s.world.items.get(tool.serial)!);
    w.s.pick(m, w.s.world.items.get(first.serial)!);
    w.s.pick(m, w.s.world.items.get(second.serial)!);
    assert.ok(w.s.clilocs(m).includes(1154352));
    assert.equal(second.exists, false);
    assert.equal((first.data['refinement'] as { level: number }).level, 1);
  });
});
