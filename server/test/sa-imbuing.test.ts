import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Thing, type TooltipLine } from '../src/scripting/index.ts';
import type { CraftTrade } from '../src/world/content.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bodyOfRace } from '../src/world/race.ts';
import {
  IMBUABLE,
  IMBUABLE_BY_KEY,
  amounts,
  categoriesOf,
  maxWeight,
  offeredIn,
  propertyCount,
  successChance,
  totalWeight,
  unravelOf,
  unravelRoll,
  type Holding,
} from '../scripts/game/crafting/_imbuing.ts';
import { MINI_CHAMP_DROPS, type ImbuingService } from '../scripts/game/crafting/imbuing.ts';
import {
  KORPRE,
  ORTANORD,
  PATHS,
  voidDrops,
  voidOf,
} from '../scripts/game/features/void-plague/_data.ts';
import type { VoidPlague } from '../scripts/game/features/void-plague/index.ts';
import { scene, withLuck } from './support/scene.ts';

type CraftTrades = Record<string, CraftTrade>;
const IMBUING = SKILL_NAMES.indexOf('Imbuing');
const [SOUL_FORGE, GOLD_RING, GOLD_NECKLACE, KATANA, PLATE_CHEST, SILVER_RING] = [
  0x4263, 0x108a, 0x1088, 0x13ff, 0x1415, 0x1f09,
];

async function world(era: EraKey = 'sa') {
  const s = scene();
  // A boura and a raptor of Ter Mur, for what they carry.
  s.scripts.builtin(
    creature('highplainsboura', {
      name: 'a high plains boura',
      bodies: [715],
      hits: [10, 10],
      damage: [1, 2],
    }),
  );
  s.scripts.builtin(
    creature('raptor', { name: 'a raptor', bodies: [730], hits: [10, 10], damage: [1, 2] }),
  );
  // The Void Plague's creatures, as plain as can be.
  for (const kind of [KORPRE, ORTANORD, ...Object.values(PATHS).flat()])
    s.scripts.builtin(
      creature(kind, { name: kind, bodies: [51], hits: [10, 10], damage: [1, 2], since: 'sa' }),
    );
  // The Royal City, and the Queen's palace within it, laid out on the test map.
  s.world.content = {
    ...s.world.content,
    // A tinker's gold ring and a smith's plate tunic, as the extractor gives them.
    crafts: {
      ...s.world.content.crafts,
      Tinkering: {
        skill: SKILL_NAMES.indexOf('Tinkering'),
        chanceAtMin: 0,
        recipes: [
          {
            label: 'gold ring',
            graphic: GOLD_RING,
            group: 'Jewelry',
            skill: [65, 115],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 2 }],
          },
        ],
      },
      Blacksmithy: {
        skill: SKILL_NAMES.indexOf('Blacksmithy'),
        chanceAtMin: 0,
        recipes: [
          {
            label: 'platemail tunic',
            graphic: PLATE_CHEST,
            group: 'Platemail',
            skill: [25, 75],
            needs: [{ label: 'iron ingot', graphics: [0x1bf2], amount: 25 }],
          },
        ],
      },
    } as CraftTrades,
    regions: [
      { name: "Queen's Palace", map: 0, kind: 'town', guarded: true, rects: [[300, 300, 10, 10]] },
      { name: 'Royal City', map: 0, kind: 'town', guarded: true, rects: [[290, 290, 40, 40]] },
    ],
  } as typeof s.world.content;
  if (era !== 'lbr') s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  s.clock.advance(100);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const thing = (record: ItemRecord): Thing => s.scripts.thing(record);
  const imbuing = (): ImbuingService =>
    s.world.services.get('imbuing') as unknown as ImbuingService;
  const ground = (graphic: number, x: number, y: number): ItemRecord =>
    s.world.items.create(graphic, { kind: 'world', map: 0, x, y, z: 0 });
  /** An artificer of so much Imbuing beside a soul forge, of a race. */
  const artificer = (serial: number, points: number, race: 'human' | 'gargoyle' = 'human') => {
    const m = s.person(serial, `A${serial}`, 30 + serial * 10, 30, { [IMBUING]: points });
    m.record.race = m.race = race;
    m.record.body = m.body = bodyOfRace(race, false);
    ground(SOUL_FORGE, 31 + serial * 10, 30);
    return m;
  };
  /** A thing in someone's pack, made by a craftsman unless said, with what it holds. */
  const made = (
    m: Mobile,
    graphic: number,
    data: Record<string, unknown> = {},
    crafted = true,
  ): Thing => {
    const one = thing(s.give(m, graphic));
    if (crafted) one.set('crafted', true);
    for (const [key, value] of Object.entries(data)) one.set(key, value);
    return one;
  };
  const tooltip = (one: Thing): TooltipLine[] =>
    (s.world.services.get('tooltips') as unknown as { item(t: Thing): TooltipLine[] }).item(one);
  /** The window last opened to someone. */
  const lastGump = (m: Mobile): [number, { typeId: number }] => {
    const found = [...m.gumps.entries()].at(-1);
    assert.ok(found, `${m.name} has no window open`);
    return found;
  };
  const press = (m: Mobile, button: number): void => {
    const [serial, open] = lastGump(m);
    s.answer(m, serial, open.typeId, button);
  };
  return { s, being, thing, imbuing, ground, artificer, made, tooltip, lastGump, press };
}

const holding = (more: Partial<Holding> = {}): Holding => ({
  sort: 'melee',
  properties: {},
  resists: {},
  skills: {},
  slayer: undefined,
  ...more,
});

describe("Imbuing's numbers", () => {
  test("only the expansion's properties: no Time of Legends slayers (the Fey's waits for it), weapon resists, hats or later skills", () => {
    const keys = IMBUABLE.map((one) => one.key);
    for (const later of ['skill:Lumberjacking', 'skill:Snooping', 'skill:Mining'])
      assert.ok(!keys.includes(later), later);
    // The Fey slayer is Time of Legends' (Publish 92): offered only from it.
    assert.equal(IMBUABLE_BY_KEY.get('slayer:fey')?.since, 'tol');
    const superSlayers = (era: string) =>
      offeredIn('melee', 'superSlayers', false, false, (one) => one === 'sa' || one === era).map(
        (one) => one.key,
      );
    assert.ok(!superSlayers('sa').includes('slayer:fey'));
    assert.ok(superSlayers('tol').includes('slayer:fey'));
    assert.ok(!keys.includes('mageArmour'));
    assert.ok(keys.includes('skill:Mysticism') && keys.includes('skill:Throwing'));
    assert.ok(keys.includes('slayer:silver') && keys.includes('slayer:repond'));
    // A weapon is offered no resistances, armour and jewels are; nothing is offered a hat.
    assert.ok(!categoriesOf('melee').includes('resists'));
    assert.ok(
      categoriesOf('armour').includes('resists') && categoriesOf('jewel').includes('resists'),
    );
    // Velocity and Balanced only on a two-handed bow; Faster Casting on a channeling weapon only to make it up.
    assert.ok(offeredIn('ranged', 'ranged', true, true).some((one) => one.key === 'velocity'));
    assert.ok(!offeredIn('ranged', 'ranged', false, true).some((one) => one.key === 'velocity'));
    assert.ok(!offeredIn('melee', 'casting', false, false).some((one) => one.key === 'castSpeed'));
    // Each with its weight and ingredients: Hit Chance Increase 1.3, of enchanted essence, tourmaline and precision.
    const hci = IMBUABLE_BY_KEY.get('hitChance')!;
    assert.deepEqual(
      [hci.weight, hci.primary, hci.gem, hci.special],
      [130, 'enchanted essence', 'tourmaline', 'essence precision'],
    );
    assert.equal(IMBUABLE_BY_KEY.get('luck')!.step, 10);
    assert.equal(IMBUABLE_BY_KEY.get('swingSpeed')!.step, 5);
  });

  test('the weight a thing may hold, and how much it holds', () => {
    assert.equal(maxWeight('armour', false), 450);
    assert.equal(maxWeight('armour', true), 500);
    assert.equal(maxWeight('jewel', true), 500);
    assert.equal(maxWeight('melee', false, { thrown: false, ranged: false, twoHanded: true }), 550);
    assert.equal(maxWeight('ranged', true, { thrown: false, ranged: true, twoHanded: true }), 550);
    assert.equal(maxWeight('ranged', false, { thrown: true, ranged: true, twoHanded: false }), 450);
    // HCI 15 weighs 130, DCI 15 110: 240; true weight a hundred each.
    const two = holding({ properties: { hitChance: 15, defendChance: 15 } });
    assert.equal(totalWeight(two), 240);
    assert.equal(totalWeight(two, undefined, true), 200);
    assert.equal(propertyCount(two), 2);
    // A hit spell replaces another: imbuing Hit Lightning leaves Hit Fireball out of the reckoning.
    const spell = holding({ properties: { hitFireball: 50, hitChance: 15 } });
    assert.equal(totalWeight(spell, IMBUABLE_BY_KEY.get('hitLightning')), 130);
    assert.equal(propertyCount(spell, IMBUABLE_BY_KEY.get('hitLightning')), 1);
    // A spell channeler's -1 Faster Casting is no property; Mage Weapon -20 is 10 of 10.
    const channel = holding({ properties: { spellChanneling: 1, castSpeed: -1, mageWeapon: 20 } });
    assert.equal(propertyCount(channel), 2);
    assert.equal(totalWeight(channel), 200);
    // A jewel's skills, five-point weight 1.4 for each fifteen.
    assert.equal(totalWeight(holding({ sort: 'jewel', skills: { Magery: 15 } })), 140);
  });

  test('the chance: by skill and weight, a gargoyle better, a jewel harder, the forge adding', () => {
    assert.equal(successChance(100, false, false, 0, 100, 0), 1.255);
    assert.equal(successChance(100, true, false, 0, 100, 0), 1.393);
    assert.equal(successChance(120, false, false, 400, 100, 0), 0.09);
    assert.equal(
      successChance(100, false, true, 0, 100, 0),
      Math.round(1.255 * 0.9162 * 1000) / 1000,
    );
    assert.equal(successChance(120, false, false, 400, 100, 0.06), 0.15);
    assert.equal(successChance(0, false, false, 400, 100, 0), 0);
  });

  test('the ingredients: gems by tenths, the basic one by fifths, the special one past ninety per cent', () => {
    const hci = IMBUABLE_BY_KEY.get('hitChance')!;
    assert.deepEqual(amounts(hci, 15, 1), { gem: 1, primary: 1, special: 0 });
    assert.deepEqual(amounts(hci, 15, 9), { gem: 6, primary: 3, special: 0 });
    assert.deepEqual(amounts(hci, 15, 14), { gem: 9, primary: 4, special: 3 });
    assert.deepEqual(amounts(hci, 15, 15), { gem: 10, primary: 5, special: 10 });
    // A property that is there or not takes the most of each.
    assert.deepEqual(amounts(IMBUABLE_BY_KEY.get('spellChanneling')!, 1, 1), {
      gem: 10,
      primary: 5,
      special: 10,
    });
  });

  test('unravelling by weight: residue, essence for 45, a relic for 95', () => {
    assert.equal(unravelOf(0), undefined);
    assert.deepEqual(unravelOf(150), { tier: 'magical residue', skill: 0 });
    assert.deepEqual(unravelOf(200), { tier: 'magical residue', skill: 0 });
    assert.deepEqual(unravelOf(201), { tier: 'enchanted essence', skill: 45 });
    assert.deepEqual(unravelOf(480), { tier: 'relic fragment', skill: 95 });
    assert.deepEqual(
      unravelRoll(
        500,
        () => true,
        () => 0,
      ),
      { ingredient: 'relic fragment', amount: 1 },
    );
    assert.deepEqual(
      unravelRoll(
        350,
        () => true,
        () => 0,
      ),
      { ingredient: 'enchanted essence', amount: 3 },
    );
  });
});

describe('Imbuing in the game', () => {
  test('a ring imbued at a soul forge: its ingredients spent, the property set, marked imbued', async () => {
    const w = await world();
    const a = w.artificer(1, 100);
    const me = w.being(a);
    const ring = w.made(a, GOLD_RING);
    me.give('magical residue', 5);
    me.give('diamond', 10);
    me.give('boura pelt', 10);
    assert.ok(withLuck(0, () => w.imbuing().imbue(me, ring, 'resist:physical', 15)));
    assert.ok(w.s.clilocs(a).includes(1079775)); // You successfully imbue the item!
    assert.deepEqual(ring.data['resists'], { physical: 15 });
    assert.equal(ring.data['timesImbued'], 1);
    assert.equal(w.s.world.items.get(ring.serial) !== undefined, true);
    assert.equal(me.pack!.contents().filter((one) => one.kind === 'boura pelt').length, 0);
    assert.ok(w.tooltip(ring).some((line) => line.cliloc === 1080418)); // (Imbued)
    assert.ok(
      w.s.events.some(
        (e) => e.type === 'imbuing.imbued' && e.data['property'] === 'resist:physical',
      ),
    );
    // Imbued, it may no longer be unravelled.
    assert.equal(w.imbuing().unravel(me, ring), false);
    assert.equal(w.s.clilocs(a).at(-1), 1080425);
    // Staff's reset clears the mark.
    w.imbuing().setTimesImbued(ring, 0);
    assert.ok(!w.tooltip(ring).some((line) => line.cliloc === 1080418));
  });

  test('failing costs the basic ingredient only; without enough the attempt is not made', async () => {
    const w = await world();
    const a = w.artificer(1, 30);
    const me = w.being(a);
    const ring = w.made(a, GOLD_RING, { resists: { fire: 15, cold: 15, poison: 15, energy: 15 } });
    me.give('magical residue', 5);
    me.give('diamond', 10);
    me.give('boura pelt', 10);
    assert.equal(
      withLuck(0.999, () => w.imbuing().imbue(me, ring, 'resist:physical', 15)),
      false,
    );
    assert.ok(w.s.clilocs(a).includes(1079774)); // You attempt to imbue the item, but fail.
    const left = (kind: string): number =>
      me
        .pack!.contents()
        .filter((one) => one.kind === kind || one.name === kind)
        .reduce((n, one) => n + one.amount, 0);
    assert.equal(left('magical residue'), 0);
    assert.equal(left('boura pelt'), 10);
    // Nothing left of the residue: told so, and nothing tried.
    w.imbuing().imbue(me, ring, 'resist:physical', 15);
    assert.equal(w.s.clilocs(a).at(-1), 1079773); // You do not have enough resources to imbue this item.
  });

  test('what may not be imbued: away from a forge, not made by a craftsman, blessed, a necklace, full', async () => {
    const w = await world();
    const a = w.artificer(1, 120);
    const me = w.being(a);
    me.give('relic fragment', 50);
    me.give('tourmaline', 50);
    me.give('essence precision', 50);
    // Found as loot: not a craftsman's.
    const found = w.made(a, KATANA, {}, false);
    w.imbuing().imbue(me, found, 'hitChance', 5);
    assert.equal(w.s.clilocs(a).at(-1), 1079576);
    // A silver ring may be, found or not.
    const silver = w.made(a, SILVER_RING, {}, false);
    assert.equal(w.imbuing().stateOf(silver).notImbuable, null);
    const blessed = w.made(a, KATANA, { blessed: true });
    w.imbuing().imbue(me, blessed, 'hitChance', 5);
    assert.equal(w.s.clilocs(a).at(-1), 1080438);
    const necklace = w.made(a, GOLD_NECKLACE);
    w.imbuing().imbue(me, necklace, 'hitChance', 5);
    assert.equal(w.s.clilocs(a).at(-1), 1079576);
    // Five properties already: no room.
    const full = w.made(a, KATANA, {
      properties: { luck: 10, hitLeechStam: 2, hitLowerAttack: 2, swingSpeed: 5, defendChance: 1 },
    });
    w.imbuing().imbue(me, full, 'hitChance', 5);
    assert.equal(w.s.clilocs(a).at(-1), 1079772);
    // Armour is not offered Hit Chance Increase.
    const plate = w.made(a, PLATE_CHEST);
    w.imbuing().imbue(me, plate, 'hitChance', 5);
    assert.equal(w.s.clilocs(a).at(-1), 1114291);
    // Away from the forge, nothing.
    const away = w.s.person(9, 'Away', 200, 200, { [IMBUING]: 120 });
    w.imbuing().imbue(w.being(away), w.made(away, KATANA), 'hitChance', 5);
    assert.equal(w.s.clilocs(away).at(-1), 1079787);
  });

  test('a hit spell replaces another, Self Repair is lost, and a resistance replaces what the making gave', async () => {
    const w = await world();
    const a = w.artificer(1, 120);
    const me = w.being(a);
    me.give('relic fragment', 50);
    me.give('amethyst', 50);
    me.give('essence passion', 50);
    const katana = w.made(a, KATANA, { properties: { hitFireball: 30, selfRepair: 3, luck: 40 } });
    assert.ok(withLuck(0, () => w.imbuing().imbue(me, katana, 'hitLightning', 40)));
    assert.deepEqual(katana.data['properties'], { luck: 40, hitLightning: 40 });
    // Armour's resistances from its making (an exceptional plate's) are not magic: imbued, the kind is replaced.
    me.give('magical residue', 10);
    me.give('ruby', 10);
    const plate = w.made(a, PLATE_CHEST, {
      resists: { fire: 3, cold: 2 },
      naturalResists: { fire: 3, cold: 2 },
    });
    assert.equal(w.imbuing().stateOf(plate).properties, 0);
    assert.ok(withLuck(0, () => w.imbuing().imbue(me, plate, 'resist:fire', 10)));
    assert.deepEqual(plate.data['resists'], { fire: 10, cold: 2 });
    assert.deepEqual(plate.data['naturalResists'], { cold: 2 });
    assert.equal(w.imbuing().stateOf(plate).properties, 1);
  });

  test('a gargoyle imbues more surely than a human at the same skill', async () => {
    const w = await world();
    const human = w.artificer(1, 100);
    const garg = w.artificer(2, 100, 'gargoyle');
    const ring = (m: Mobile): Thing => w.made(m, GOLD_RING, { properties: { luck: 100 } });
    const chances: number[] = [];
    for (const m of [human, garg]) {
      const me = w.being(m);
      me.give('enchanted essence', 10);
      me.give('tourmaline', 10);
      me.give('essence precision', 10);
      withLuck(0.999, () => w.imbuing().imbue(me, ring(m), 'hitChance', 15));
      const said = w.s.events.filter((e) => e.type === 'imbuing.failed').at(-1);
      chances.push(Number(said?.data['chance']));
    }
    assert.ok(chances[1]! > chances[0]!, `${chances.join(' < ')}`);
  });

  test("the forges: the Royal City's adds two in a hundred; the Queen's only for her nobles", async () => {
    const w = await world();
    const chanceAt = (x: number, y: number, serial: number): number => {
      const m = w.s.person(serial, `F${serial}`, x, y, { [IMBUING]: 100 });
      w.ground(SOUL_FORGE, x + 1, y);
      const me = w.being(m);
      me.give('enchanted essence', 10);
      me.give('tourmaline', 10);
      me.give('essence precision', 10);
      withLuck(0.999, () =>
        w.imbuing().imbue(me, w.made(m, GOLD_RING, { properties: { luck: 100 } }), 'hitChance', 15),
      );
      return Number(w.s.events.filter((e) => e.type === 'imbuing.failed').at(-1)?.data['chance']);
    };
    const plain = chanceAt(30, 30, 1);
    const royal = chanceAt(320, 320, 2);
    assert.equal(Math.round((royal - plain) * 1000), 20);
    // In the palace, one who is not a noble is turned away, to imbue and to unravel.
    const commoner = w.s.person(3, 'C', 302, 302, { [IMBUING]: 100 });
    w.ground(SOUL_FORGE, 303, 302);
    const me = w.being(commoner);
    w.imbuing().imbue(me, w.made(commoner, GOLD_RING), 'hitChance', 15);
    assert.equal(w.s.clilocs(commoner).at(-1), 1113736);
    w.imbuing().unravel(me, w.made(commoner, KATANA, { properties: { luck: 100 } }));
    assert.equal(w.s.clilocs(commoner).at(-1), 1113736);
  });

  test('unravelling: a relic fragment for a heavy thing at 95, essence asks 45, Item Identification says which', async () => {
    const w = await world();
    const a = w.artificer(1, 100);
    const me = w.being(a);
    const heavy = w.made(a, KATANA, {
      properties: { hitLightning: 50, hitChance: 15, defendChance: 15, luck: 100 },
    });
    assert.equal(w.imbuing().stateOf(heavy).unravelsInto?.ingredient, 'relic fragment');
    assert.ok(withLuck(0, () => w.imbuing().unravel(me, heavy)));
    assert.equal(heavy.exists, false);
    assert.ok(me.pack!.contents().some((one) => one.kind === 'relic fragment'));
    assert.ok(
      w.s.events.some(
        (e) => e.type === 'imbuing.unravelled' && e.data['ingredient'] === 'relic fragment',
      ),
    );
    // Too little skill for essence.
    const novice = w.artificer(2, 40);
    const middling = w.made(novice, KATANA, { properties: { hitChance: 15, defendChance: 15 } });
    assert.equal(w.imbuing().unravel(w.being(novice), middling), false);
    assert.equal(w.s.clilocs(novice).at(-1), 1080434);
    // Nothing magic: nothing to unravel.
    const plain = w.made(novice, KATANA);
    w.imbuing().unravel(w.being(novice), plain);
    assert.equal(w.s.clilocs(novice).at(-1), 1080437);
    // Item Identification says what it would unravel into, for one skilled enough.
    w.imbuing().identify(me, w.made(a, KATANA, { properties: { luck: 100 } }));
    assert.equal(w.s.clilocs(a).at(-1), 1111874);
    w.imbuing().identify(w.being(novice), middling);
    assert.equal(w.s.clilocs(novice).at(-1), 1111875);
  });

  test('the menu: imbue item, a category, a property at its most, imbued; reimbue last', async () => {
    const w = await world();
    const a = w.artificer(1, 120);
    const me = w.being(a);
    const ring = w.made(a, GOLD_RING);
    me.give('magical residue', 20);
    me.give('ruby', 20);
    me.give('boura pelt', 20);
    w.imbuing().open(me);
    w.press(a, 10005); // Imbue Item
    w.s.pick(a, w.s.world.items.get(ring.serial)!);
    w.press(a, 10004); // Resists
    w.press(a, 10152); // Fire Resist
    w.press(a, 10056); // to its most
    withLuck(0, () => w.press(a, 10100)); // Imbue Item
    assert.deepEqual(ring.data['resists'], { fire: 15 });
    // Reimbue Last, a second later from the menu that opens again.
    w.s.clock.advance(1600);
    withLuck(0, () => w.press(a, 10006));
    assert.equal(ring.data['timesImbued'], 2);
  });

  test("a tinker's ring is a craftsman's to Imbuing; an exceptional plate's resistances are its making's", async () => {
    const w = await world();
    interface Crafting {
      recipes(trade: string): readonly { label: string }[];
      make(by: Being, tool: Thing, trade: string, recipe: unknown): void;
    }
    const crafting = w.s.world.services.get('crafting') as unknown as Crafting;
    const recipe = (trade: string, label: string) =>
      crafting.recipes(trade).find((one) => one.label === label)!;
    const smith = w.s.person(1, 'Smi', 30, 30, {
      [SKILL_NAMES.indexOf('Tinkering')]: 100,
      [SKILL_NAMES.indexOf('Blacksmithy')]: 100,
    });
    const me = w.being(smith);
    w.ground(0x0faf, 31, 30); // an anvil
    w.ground(0x0fb1, 31, 31); // a forge
    me.pack!.add('iron ingot', 60);
    withLuck(0, () => {
      crafting.make(
        me,
        w.thing(w.s.give(smith, 0x1eb8)),
        'Tinkering',
        recipe('Tinkering', 'gold ring'),
      );
      w.s.clock.advance(3000);
    });
    const ring = me.pack!.contents().find((one) => one.graphic === GOLD_RING)!;
    assert.equal(ring.data['crafted'], true);
    assert.equal(w.imbuing().stateOf(ring).notImbuable, null);
    withLuck(0, () => {
      crafting.make(
        me,
        w.thing(w.s.give(smith, 0x13e3)),
        'Blacksmithy',
        recipe('Blacksmithy', 'platemail tunic'),
      );
      w.s.clock.advance(3000);
    });
    const plate = me.pack!.contents().find((one) => one.graphic === PLATE_CHEST)!;
    assert.equal(plate.data['quality'], 'exceptional');
    assert.deepEqual(plate.data['naturalResists'], plate.data['resists']);
    assert.equal(w.imbuing().stateOf(plate).properties, 0);
    assert.equal(w.imbuing().stateOf(plate).weight, 0);
  });

  test('the menu: unravel a container, each magic thing in it, after the warning', async () => {
    const w = await world();
    const a = w.artificer(1, 100);
    const bag = w.thing(w.s.give(a, 0x0e76));
    const magic = [0, 1].map(() => {
      const one = w.made(a, KATANA, { properties: { luck: 100 } });
      one.putIn(bag);
      return one;
    });
    w.made(a, KATANA).putIn(bag);
    w.imbuing().open(w.being(a));
    w.press(a, 10011); // Unravel Container
    w.s.pick(a, w.s.world.items.get(bag.serial)!);
    withLuck(0, () => w.press(a, 1)); // YES
    assert.ok(magic.every((one) => !one.exists));
    assert.equal(bag.contents().length, 1);
    assert.ok(w.s.clilocs(a).includes(1111814)); // Unraveled: ~1_COUNT~/~2_NUM~ items
    assert.ok(
      w
        .being(a)
        .pack!.contents()
        .some((one) => one.kind === 'magical residue'),
    );
  });

  test("creatures carry ingredients only from Stygian Abyss; the mini-champions' essences", async () => {
    for (const era of ['sa', 'ml'] as const) {
      const w = await world(era);
      const hunter = w.s.person(1, 'Hunter', 30, 30);
      const boura = w.s.npcs.spawn('highplainsboura', { map: 0, x: 31, y: 30, z: 0 }, 0);
      assert.ok(boura);
      w.s.combat.kill(boura, hunter);
      const body = w.s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
      assert.ok(body);
      const pelt = w.s.world.items
        .childrenOf(body.serial)
        .some((item) => w.thing(item).kind === 'boura pelt');
      assert.equal(pelt, era === 'sa', era);
    }
    const w = await world();
    const champs = w.s.world.services.get('mini-champs') as unknown as {
      placeOf(spot: { map: number; x: number; y: number; z: number }): string | undefined;
    };
    assert.equal(champs.placeOf({ map: 5, x: 690, y: 585, z: 0 }), 'passage of tears');
    assert.equal(champs.placeOf({ map: 0, x: 690, y: 585, z: 0 }), undefined);
    assert.deepEqual(MINI_CHAMP_DROPS['passage of tears'], ['essence singularity']);
    // The essences are their own colours, by the client's words.
    const essence = w.being(w.s.person(2, 'E', 40, 40)).give('essence singularity')!;
    assert.equal(essence.hue, 1109);
    assert.equal(essence.data['cliloc'], 1113341);
    // An imbuing bag holds one of its ingredients.
    const bag = w.being(w.s.person(3, 'B', 50, 50)).give('valuable imbuing bag')!;
    assert.ok(
      ['undying flesh', 'daemon claw'].includes(bag.contents()[0]?.name ?? '') ||
        ['undying flesh', 'daemon claw'].some(
          (name) => w.s.scripts.engine.named(name)?.graphic === bag.contents()[0]?.graphic,
        ),
    );
  });

  test('nothing of it before Stygian Abyss', async () => {
    const w = await world('ml');
    assert.equal(w.s.world.services.get('imbuing'), undefined);
    assert.equal(w.s.world.services.get('void-plague'), undefined);
    assert.equal(w.s.scripts.engine.named('relic fragment')?.kind, undefined);
  });

  test("fey wings and lodestone: the expansion's, by their words, though nothing of the expansion uses them", async () => {
    const w = await world();
    const me = w.being(w.s.person(1, 'P', 30, 30));
    assert.equal(me.give('fey wings')?.data['cliloc'], 1113332);
    assert.equal(me.give('lodestone')?.data['cliloc'], 1113348);
    // Only Time of Legends' Fey slayer takes them (Publish 92).
    assert.deepEqual(
      IMBUABLE.filter((one) => [one.primary, one.gem, one.special].includes('fey wings')).map(
        (one) => [one.key, one.since],
      ),
      [['slayer:fey', 'tol']],
    );
    assert.ok(MINI_CHAMP_DROPS['clan ribbon']!.includes('lodestone'));
  });
});

describe('the Void Plague', () => {
  test('its paths and what its bodies hold', () => {
    assert.deepEqual(voidOf(KORPRE), { stage: 0 });
    assert.deepEqual(voidOf('anlorlem'), { path: 'grouping', stage: 2 });
    assert.deepEqual(voidOf('vasanord'), { path: 'survival', stage: 3 });
    assert.equal(voidOf('ortanord'), undefined);
    assert.deepEqual(voidDrops(0), [{ item: 'void orb', chance: 0.05 }]);
    assert.deepEqual(
      voidDrops(3).map((one) => [one.item, Math.round(one.chance * 100)]),
      [
        ['void orb', 20],
        ['void essence', 12],
        ['void core', 12],
      ],
    );
  });

  test('a korpre that kills takes the killing path; three together group; one alone survives', async () => {
    const w = await world();
    const make = (kind: string, x: number) =>
      w.s.scripts.engine.makeCreature(kind, { map: 0, x, y: 80, z: 0 }, 0)!;
    // Killing.
    const killer = make(KORPRE, 60);
    const prey = w.s.person(1, 'Prey', 61, 80);
    w.s.combat.kill(prey, w.s.world.mobiles.get(killer.serial)!);
    w.s.clock.advance(100);
    assert.ok(
      w.s.events.some(
        (e) =>
          e.type === 'void-plague.evolved' &&
          e.data['to'] === 'betballem' &&
          e.data['path'] === 'killing',
      ),
    );
    // Grouping and survival, when their time comes (two hours at most).
    const group = [make(KORPRE, 100), make(KORPRE, 102), make(KORPRE, 104)];
    const alone = make(KORPRE, 200);
    w.s.clock.advance(121 * 60 * 1000);
    // Away from the killing path they evolve only with a player near: one comes to each.
    w.s.person(2, 'Watcher', 102, 90);
    w.s.person(3, 'Wanderer', 200, 90);
    withLuck(0.5, () => w.s.clock.advance(20_000));
    const evolved = w.s.events.filter((e) => e.type === 'void-plague.evolved');
    assert.equal(evolved.filter((e) => e.data['to'] === 'anlorzen').length, 3);
    assert.ok(evolved.some((e) => e.data['to'] === 'anzuanord' && e.data['x'] === 200));
    assert.ok(group.every((one) => one.dead || w.s.world.mobiles.get(one.serial) === undefined));
    assert.equal(w.s.world.mobiles.get(alone.serial), undefined);
    // Once on a path, it keeps to it; the third form evolves no further.
    const plague = w.s.world.services.get('void-plague') as unknown as VoidPlague;
    const second = plague.mutate(make('anlorzen', 300), 'killing');
    assert.equal(second?.kind, 'anlorlem');
    assert.equal(plague.mutate(make('vasanord', 310), 'survival'), undefined);
    assert.equal(plague.spawnPoints().length, 2);
  });

  test('a void creature saved keeps its time through a restart, and evolves when it comes', async () => {
    const w = await world();
    const korpre = w.s.scripts.engine.makeCreature(KORPRE, { map: 0, x: 200, y: 80, z: 0 }, 0)!;
    const due = korpre.data['voidDue'];
    assert.equal(typeof due, 'number', 'its time is kept on it');
    w.s.clock.advance(20 * 60 * 1000);

    const again = w.s.restart();
    await again.scripts.load(null);
    const back = again.scripts.engine.creatures().find((one) => one.serial === korpre.serial);
    assert.equal(back?.kind, KORPRE, 'it is back');
    assert.equal(back.data['voidDue'], due, 'with the same time');
    again.clock.advance(101 * 60 * 1000);
    // It evolves only with a player near: one comes.
    again.person(2, 'Wanderer', 200, 90);
    withLuck(0.5, () => again.clock.advance(20_000));
    assert.ok(
      again.events.some(
        (e) =>
          e.type === 'void-plague.evolved' && e.data['to'] === 'anzuanord' && e.data['x'] === 200,
      ),
      'alone when its time came, it survived',
    );
    assert.equal(again.world.mobiles.get(korpre.serial), undefined);
  });

  test("the strongest's body: a void orb, void essence and a void core", async () => {
    const w = await world();
    const hunter = w.s.person(1, 'Hunter', 30, 30);
    const vasanord = w.s.scripts.engine.makeCreature(
      'vasanord',
      { map: 0, x: 31, y: 30, z: 0 },
      0,
    )!;
    withLuck(0, () => w.s.combat.kill(w.s.world.mobiles.get(vasanord.serial)!, hunter));
    const body = w.s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
    assert.ok(body);
    const held = w.s.world.items.childrenOf(body.serial).map((item) => item.itemId);
    // A void orb, void essence and a void core, by their looks.
    assert.deepEqual(
      [0x573e, 0x4007, 0x5728].filter((graphic) => held.includes(graphic)).length,
      3,
    );
  });
});
