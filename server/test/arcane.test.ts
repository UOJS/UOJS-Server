import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Creature, Picked, Recipe, Thing } from '../src/scripting/index.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { bestiary } from './support/game.ts';
import { scene, withLuck } from './support/scene.ts';
import { testTerrain } from './support/terrain.ts';

/**
 * Arcane clothing and arcane gems (items/arcane.ts): casting from the charges
 * of what is worn when the reagents are wanting, recharging and making arcane
 * with a gem by Tailoring, the tooltip and the name, and the golem controller
 * who wears them.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [MAGERY, EVAL, TAILORING, NECROMANCY, SPIRIT_SPEAK] = [
  skill('Magery'),
  skill('Evaluating Intelligence'),
  skill('Tailoring'),
  skill('Necromancy'),
  skill('Spirit Speak'),
];
const ROBE = 0x1f03,
  CLOAK = 0x1515,
  BOOTS = 0x1711,
  GLOVES = 0x13c6,
  SHIRT = 0x1517,
  GEM = 0x1ea7;
const ARCANE = { robe: 0x26ae, cloak: 0x26ad, boots: 0x26af, gloves: 0x26b0 } as const;
const FIREBALL = 18,
  LIGHTNING = 30,
  PAIN_SPIKE = 109;
const MORE_REAGENTS = 'More reagents are needed for this spell.';
const ONLY_ON =
  'You can only use this on exceptionally crafted robes, thigh boots, cloaks, or leather gloves.';

async function world(era?: 'aos', creatures: readonly string[] = []) {
  const s = scene();
  const terrain = testTerrain();
  s.world.tileData = terrain.data;
  s.world.map(0).tiles = terrain.tiles;
  if (creatures.length > 0)
    for (const kind of await bestiary()) if (creatures.includes(kind.key)) s.scripts.builtin(kind);
  if (era) s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  // Leather gloves as the data files have them: leather, of thirteen, that do not hinder meditation.
  s.world.content = {
    ...s.world.content,
    armor: new Map([...s.world.content.armor, [GLOVES, 13]]),
    resists: new Map([
      ...s.world.content.resists,
      [GLOVES, { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 }],
    ]),
    meditation: new Map([...s.world.content.meditation, [GLOVES, 0]]),
    materials: new Map([...s.world.content.materials, [GLOVES, 'Leather']]),
  };
  s.scripts.apply();
  return s;
}
type Scene = Awaited<ReturnType<typeof world>>;

const charges = (s: Scene, item: ItemRecord): [number, number] => {
  const data = s.scripts.thing(item).data;
  return [Number(data['arcaneCharges'] ?? 0), Number(data['arcaneMost'] ?? 0)];
};
/** Something arcane, worn on a layer or in the pack, with so many of so many charges. */
function arcane(
  s: Scene,
  who: Mobile,
  graphic: number,
  layer: number | 'pack',
  left: number,
  most = left,
): ItemRecord {
  const pack = s.world.items.equippedOn(who.serial, 21)!;
  const item =
    layer === 'pack'
      ? s.world.items.create(graphic, { kind: 'container', parent: pack.serial, x: 5, y: 5 })
      : s.world.items.create(graphic, { kind: 'equipped', parent: who.serial, layer });
  const thing = s.scripts.thing(item);
  thing.set('arcaneMost', most);
  thing.set('arcaneCharges', left);
  thing.setHue(left > 0 ? 2117 : 0);
  if (left === 0) thing.set('arcaneHue', 2117);
  return item;
}
const fullSet = (s: Scene, who: Mobile, each: number): ItemRecord[] => [
  arcane(s, who, ARCANE.robe, 22, each),
  arcane(s, who, ARCANE.cloak, 20, each),
  arcane(s, who, ARCANE.boots, 3, each),
  arcane(s, who, ARCANE.gloves, 7, each),
];
/** Takes every reagent from someone's pack. */
function noReagents(s: Scene, who: Mobile): void {
  const pack = s.world.items.equippedOn(who.serial, 21)!;
  for (const item of s.world.items.childrenOf(pack.serial))
    if (item.itemId >= 0x0f78 && item.itemId <= 0x0f91) s.world.items.delete(item);
}
const reagentsLeft = (s: Scene, who: Mobile): number =>
  s.world.items
    .childrenOf(s.world.items.equippedOn(who.serial, 21)!.serial)
    .filter((item) => item.itemId >= 0x0f78 && item.itemId <= 0x0f91)
    .reduce((sum, item) => sum + item.amount, 0);
const mage = (s: Scene, serial: number, x: number): Mobile =>
  s.person(serial, `Mage ${serial}`, x, 30, { [MAGERY]: 100, [EVAL]: 100 });

describe('casting from arcane charges', () => {
  test('a mage in a full arcane set casts without reagents, a charge for each circle, first piece first; a spent piece loses its colour', async () => {
    const s = await world();
    const caster = mage(s, 1, 30);
    const other = s.person(2, 'Other', 32, 30);
    const [robe, cloak, boots, gloves] = fullSet(s, caster, 5);
    noReagents(s, caster);
    assert.ok(!withLuck(0.01, () => s.cast(caster, FIREBALL, other)).includes(MORE_REAGENTS));
    assert.deepEqual(
      charges(s, robe!),
      [2, 5],
      'three charges for the third circle, from the robe',
    );
    s.clock.advance(1500);
    assert.ok(other.hits < other.hitsMax, 'and the fireball struck');
    s.clock.advance(2000);
    // Lightning, the fourth circle: the robe's last two, then two of the cloak's.
    assert.ok(!withLuck(0.01, () => s.cast(caster, LIGHTNING, other)).includes(MORE_REAGENTS));
    assert.deepEqual(
      [charges(s, robe!), charges(s, cloak!), charges(s, boots!), charges(s, gloves!)],
      [
        [0, 5],
        [3, 5],
        [5, 5],
        [5, 5],
      ],
    );
    assert.equal(robe!.hue, 0, 'the spent robe has lost its colour');
    assert.equal(cloak!.hue, 2117);
    assert.equal(s.scripts.thing(robe!).data['arcaneHue'], 2117, 'kept to be given back');
  });

  test('with the reagents in the pack they are used, and the charges kept', async () => {
    const s = await world();
    const caster = mage(s, 1, 30);
    const other = s.person(2, 'Other', 32, 30);
    const [robe] = fullSet(s, caster, 5);
    const before = reagentsLeft(s, caster);
    withLuck(0.01, () => s.cast(caster, FIREBALL, other));
    assert.deepEqual(charges(s, robe!), [5, 5]);
    assert.equal(reagentsLeft(s, caster), before - 1, 'its black pearl');
  });

  test('too few charges among what is worn, or none, or charges in the pack, and the reagents are needed', async () => {
    const s = await world();
    const caster = mage(s, 1, 30);
    const other = s.person(2, 'Other', 32, 30);
    noReagents(s, caster);
    const robe = arcane(s, caster, ARCANE.robe, 22, 2, 20);
    const boots = arcane(s, caster, ARCANE.boots, 3, 0, 20);
    arcane(s, caster, ARCANE.cloak, 'pack', 20);
    assert.deepEqual(s.cast(caster, FIREBALL, other), [MORE_REAGENTS]);
    assert.deepEqual(
      [charges(s, robe), charges(s, boots)],
      [
        [2, 20],
        [0, 20],
      ],
      'nothing spent',
    );
    assert.equal(other.hits, other.hitsMax);
    // As ServUO counts them, what is worn is pooled: a robe of enough charges is enough without the rest of the set.
    s.scripts.thing(robe).set('arcaneCharges', 3);
    assert.ok(!withLuck(0.01, () => s.cast(caster, FIREBALL, other)).includes(MORE_REAGENTS));
    assert.deepEqual(charges(s, robe), [0, 20]);
  });

  test('from Age of Shadows on a necromancer pays a single charge for a spell', async () => {
    const s = await world('aos');
    const caster = s.person(1, 'Necro', 30, 30, { [NECROMANCY]: 100, [SPIRIT_SPEAK]: 100 });
    const other = s.person(2, 'Other', 32, 30);
    const [robe] = fullSet(s, caster, 5);
    noReagents(s, caster);
    const magic = s.world.services.get('magic') as unknown as {
      cast(
        caster: Being,
        id: number,
        scroll?: Thing,
        options?: { granted?: boolean; at?: Picked },
      ): void;
    };
    caster.mana = caster.manaMax;
    withLuck(0.01, () => {
      magic.cast(s.scripts.being(caster), PAIN_SPIKE, undefined, {
        granted: true,
        at: { being: s.scripts.being(other) },
      });
      s.clock.advance(2000);
    });
    assert.ok(!s.told(caster).includes(MORE_REAGENTS));
    assert.deepEqual(charges(s, robe!), [4, 5]);
  });

  test('staff, scrolls and wands are paid for as ever, and no charge is spent', async () => {
    const s = await world();
    const caster = mage(s, 1, 30);
    const other = s.person(2, 'Other', 32, 30);
    const [robe] = fullSet(s, caster, 5);
    noReagents(s, caster);
    const magic = s.world.services.get('magic') as unknown as {
      cast(
        caster: Being,
        id: number,
        scroll?: Thing,
        options?: { free?: boolean; granted?: boolean; at?: Picked },
      ): void;
    };
    caster.mana = caster.manaMax;
    withLuck(0.01, () => {
      magic.cast(s.scripts.being(caster), FIREBALL, undefined, {
        free: true,
        granted: true,
        at: { being: s.scripts.being(other) },
      });
      s.clock.advance(3000);
    });
    assert.deepEqual(charges(s, robe!), [5, 5]);
    assert.ok(other.hits < other.hitsMax);
  });
});

describe('arcane gems', () => {
  const tailor = (s: Scene, points: number): Mobile =>
    s.person(1, 'Tailor', 30, 30, { [TAILORING]: points });
  const useGemOn = (
    s: Scene,
    who: Mobile,
    target: ItemRecord,
  ): { told: string[]; gemLeft: boolean } => {
    const gem = s.scripts.being(who).give('arcane gem', 1)!;
    const before = s.told(who).length;
    s.scripts.use(who, s.world.items.get(gem.serial)!);
    s.pick(who, target);
    return {
      told: s.told(who).slice(before),
      gemLeft: s.world.items.get(gem.serial) !== undefined,
    };
  };

  test('recharge a spent piece by a fifth of Tailoring, sixteen to twenty-four charges, and give back its colour', async () => {
    const s = await world();
    const who = tailor(s, 90);
    const robe = arcane(s, who, ARCANE.robe, 'pack', 0, 20);
    assert.deepEqual(useGemOn(s, who, robe), {
      told: ['You are only able to restore some of the charges.'],
      gemLeft: false,
    });
    assert.deepEqual(charges(s, robe), [18, 20]);
    assert.equal(robe.hue, 2117);
    // While it has charges, a gem does nothing and is kept.
    assert.deepEqual(useGemOn(s, who, robe), {
      told: ['This item still has charges left.'],
      gemLeft: true,
    });
    // A master tailor fills it; recharging needs no least skill, and a novice still gives sixteen.
    const master = s.person(3, 'Master', 31, 30, { [TAILORING]: 100 });
    const boots = arcane(s, master, ARCANE.boots, 'pack', 0, 20);
    assert.deepEqual(useGemOn(s, master, boots).told, [
      'Your skill in tailoring allows you to fully recharge the item.',
    ]);
    assert.deepEqual(charges(s, boots), [20, 20]);
    const novice = s.person(4, 'Novice', 32, 30, { [TAILORING]: 10 });
    const cloak = arcane(s, novice, ARCANE.cloak, 'pack', 0, 24);
    assert.deepEqual(useGemOn(s, novice, cloak).told, [
      'You are only able to restore some of the charges.',
    ]);
    assert.deepEqual(charges(s, cloak), [16, 24]);
  });

  test('make an exceptional robe, cloak, thigh boots or gloves arcane at sixty Tailoring: plain quality, the user its maker, not blessed', async () => {
    const s = await world();
    const exceptional = (who: Mobile, graphic: number): ItemRecord => {
      const made = s.give(who, graphic);
      s.scripts.thing(made).set('quality', 'exceptional');
      s.scripts.thing(made).set('maker', 'Someone');
      return made;
    };
    const low = tailor(s, 59);
    assert.deepEqual(useGemOn(s, low, exceptional(low, ROBE)), {
      told: ['You do not have enough skill in tailoring to use this.'],
      gemLeft: true,
    });
    const who = s.person(2, 'Tailor', 31, 30, { [TAILORING]: 60 });
    assert.deepEqual(
      useGemOn(s, who, s.give(who, ROBE)),
      { told: [ONLY_ON], gemLeft: true },
      'not exceptional',
    );
    assert.deepEqual(
      useGemOn(s, who, exceptional(who, SHIRT)),
      { told: [ONLY_ON], gemLeft: true },
      'not a robe',
    );
    for (const [plain, look] of [
      [ROBE, ARCANE.robe],
      [CLOAK, ARCANE.cloak],
      [BOOTS, ARCANE.boots],
      [GLOVES, ARCANE.gloves],
    ] as const) {
      const made = exceptional(who, plain);
      s.scripts.thing(made).set('blessed', true);
      assert.deepEqual(useGemOn(s, who, made), { told: [], gemLeft: false });
      const thing = s.scripts.thing(made);
      assert.equal(made.itemId, look, 'the arcane look');
      assert.equal(made.hue, 2117, 'and colour');
      assert.deepEqual(charges(s, made), [16, 16], 'sixty Tailoring gives the least, sixteen');
      assert.deepEqual(
        [thing.data['quality'], thing.data['maker'], thing.data['blessed']],
        [undefined, 'Tailor', undefined],
      );
    }
  });

  test("exceptional gloves keep only their own resistances, are still leather armour, and do not hinder meditation; an artifact's will not take a gem", async () => {
    const s = await world('aos');
    const who = s.person(1, 'Tailor', 30, 30, { [TAILORING]: 100 });
    const gloves = s.give(who, GLOVES);
    const thing = s.scripts.thing(gloves);
    thing.set('quality', 'exceptional');
    thing.set('resists', { physical: 6, fire: 8 });
    thing.set('armourBonus', 8);
    assert.deepEqual(useGemOn(s, who, gloves).told, []);
    assert.equal(gloves.itemId, ARCANE.gloves);
    assert.deepEqual(thing.arms, {
      armour: 13,
      resists: { physical: 2, fire: 4, cold: 3, poison: 3, energy: 3 },
      meditation: 0,
    });
    assert.ok(s.scripts.being(who).putOn(thing, 7));
    assert.equal(s.scripts.being(who).meditationHindered, false);
    assert.equal(s.scripts.engine.armourMaterial(ARCANE.gloves), 'Leather');
    const artifact = s.give(who, GLOVES);
    s.scripts.thing(artifact).set('quality', 'exceptional');
    s.scripts.thing(artifact).set('artifact', true);
    const before = s.clilocs(who).length;
    assert.equal(useGemOn(s, who, artifact).gemLeft, true);
    assert.deepEqual(s.clilocs(who).slice(before), [1049690]);
  });

  test('the gem must be in the pack, and so must what it is used on', async () => {
    const s = await world();
    const who = tailor(s, 100);
    const gem = s.scripts.being(who).give('arcane gem', 1)!;
    gem.place({ map: 0, x: 31, y: 30, z: 0 });
    s.scripts.use(who, s.world.items.get(gem.serial)!);
    assert.equal(s.clilocs(who).at(-1), 1042010);
    const worn = arcane(s, who, ARCANE.robe, 22, 0, 20);
    assert.deepEqual(useGemOn(s, who, worn), {
      told: ['You may only target items in your backpack.'],
      gemLeft: true,
    });
  });

  test('a tailor may make a robe exceptional, and its tooltip says so as clothing does', async () => {
    const s = await world('aos');
    const who = s.person(1, 'Tailor', 30, 30, { [TAILORING]: 100 });
    s.world.content = {
      ...s.world.content,
      crafts: {
        ...s.world.content.crafts,
        Tailoring: {
          skill: TAILORING,
          chanceAtMin: 0.5,
          recipes: [
            {
              label: 'robe',
              graphic: ROBE,
              group: 'Outer',
              skill: [53.9, 78.9],
              needs: [{ label: 'cloth', graphics: [0x1766], amount: 16 }],
            },
          ],
        },
      },
    };
    s.give(who, 0x1766, 16);
    const kit = s.give(who, 0x0f9d);
    const crafting = s.world.services.get('crafting') as unknown as {
      recipes(trade: string): readonly Recipe[];
      make(by: Being, tool: Thing, trade: string, recipe: Recipe): void;
    };
    withLuck(0, () => {
      crafting.make(
        s.scripts.being(who),
        s.scripts.thing(kit),
        'Tailoring',
        crafting.recipes('Tailoring')[0]!,
      );
      s.clock.advance(5000);
    });
    const robe = s.world.items
      .childrenOf(s.world.items.equippedOn(who.serial, 21)!.serial)
      .find((item) => item.itemId === ROBE);
    assert.ok(robe, `a robe made: ${s.told(who).join(' | ')}`);
    const thing = s.scripts.thing(robe);
    assert.deepEqual(
      [thing.data['quality'], thing.data['maker'], thing.data['hits']],
      ['exceptional', 'Tailor', undefined],
    );
    const tooltips = s.world.services.get('tooltips') as unknown as {
      item(thing: Thing): { cliloc: number; args?: string }[];
    };
    assert.ok(tooltips.item(thing).some((line) => line.cliloc === 1018303));
    // And a gem makes it arcane.
    assert.deepEqual(useGemOn(s, who, robe).told, []);
    assert.equal(robe.itemId, ARCANE.robe);
  });
});

describe('what arcane things say of themselves', () => {
  test('from Age of Shadows on the tooltip counts the charges after the maker; the name is the arcane look', async () => {
    const s = await world('aos');
    const who = s.person(1, 'Mage', 30, 30);
    const robe = arcane(s, who, ARCANE.robe, 22, 12, 20);
    s.scripts.thing(robe).set('maker', 'Tailor');
    const tooltips = s.world.services.get('tooltips') as unknown as {
      item(thing: Thing): { cliloc: number; args?: string }[];
    };
    assert.deepEqual(tooltips.item(s.scripts.thing(robe)), [
      { cliloc: 1020000 + ARCANE.robe },
      { cliloc: 1050043, args: 'Tailor' },
      { cliloc: 1061837, args: '12\t20' },
    ]);
    // Something of the arcane look that holds no charges says nothing of them.
    const bare = s.give(who, ARCANE.cloak);
    assert.deepEqual(tooltips.item(s.scripts.thing(bare)), [{ cliloc: 1020000 + ARCANE.cloak }]);
  });

  test('before Age of Shadows its name says its charges', async () => {
    const s = await world();
    const who = s.person(1, 'Mage', 30, 30);
    const gloves = arcane(s, who, ARCANE.gloves, 7, 3, 20);
    assert.equal(s.scripts.looks(gloves), 'arcane gloves (arcane charges: 3 / 20)');
    const gem = s.scripts.being(who).give('arcane gem', 1)!;
    assert.equal(gem.name, 'arcane gem');
  });
});

describe('the golem controller', () => {
  test('wears a robe, thigh boots, gloves and a cloak, all arcane of twenty charges, which stay with him; carries an arcane gem seven times in ten', async () => {
    const s = await world(undefined, ['golemcontroller', 'jukamage']);
    const spawn = (kind: string, x: number, luck: number): Creature =>
      withLuck(luck, () => s.scripts.engine.makeCreature(kind, { map: 0, x, y: 30, z: 0 }, 0)!);
    const controller = spawn('golemcontroller', 30, 0.5);
    const worn = new Map(controller.worn().map(({ thing, layer }) => [layer, thing]));
    for (const [layer, look] of [
      [22, ARCANE.robe],
      [3, ARCANE.boots],
      [7, ARCANE.gloves],
      [20, ARCANE.cloak],
    ] as const) {
      const piece = worn.get(layer);
      assert.equal(piece?.graphic, look);
      assert.equal(piece?.hue, 2117);
      assert.deepEqual([piece?.data['arcaneCharges'], piece?.data['arcaneMost']], [20, 20]);
    }
    const bodyOf = (x: number): readonly ItemRecord[] => {
      const corpse = s.world.items.inRange(0, x, 30, 1).find((item) => item.itemId === 0x2006);
      assert.ok(corpse);
      return s.world.items.childrenOf(corpse.serial);
    };
    const killer = s.person(1, 'Killer', 40, 40);
    withLuck(0.5, () => s.combat.kill(s.world.mobiles.get(controller.serial)!, killer));
    const inside = bodyOf(30);
    assert.ok(
      inside.some((item) => item.itemId === GEM),
      'a gem',
    );
    assert.ok(
      !inside.some((item) => Object.values(ARCANE).includes(item.itemId as never)),
      'but not his clothes',
    );
    const unlucky = spawn('golemcontroller', 50, 0.5);
    withLuck(0.8, () => s.combat.kill(s.world.mobiles.get(unlucky.serial)!, killer));
    assert.ok(!bodyOf(50).some((item) => item.itemId === GEM), 'three times in ten, none');
    // A juka mage always has one.
    const juka = spawn('jukamage', 60, 0.5);
    withLuck(0.99, () => s.combat.kill(s.world.mobiles.get(juka.serial)!, killer));
    assert.ok(bodyOf(60).some((item) => item.itemId === GEM));
  });
});
