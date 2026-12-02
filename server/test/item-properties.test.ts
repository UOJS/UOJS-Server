import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, lootPack, type Being, type Thing, type Weapon } from '../src/scripting/index.ts';
import { equip, lift } from '../src/world/inventory.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, WRESTLING, TACTICS, ANATOMY, MAGERY, MACE] = [
  'Swordsmanship',
  'Wrestling',
  'Tactics',
  'Anatomy',
  'Magery',
  'Mace Fighting',
].map(skill) as [number, number, number, number, number, number];
const KATANA = 0x13ff;
const PLATE_CHEST = 0x1415;
const RING = 0x108a;

interface CombatRules {
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  blow(attacker: Being, target: Being, weapon: Weapon): number;
  resisted(target: Being, amount: number, types?: object, from?: Being): number;
  swingMs(who: Being, weapon: Weapon): number;
  hitsMs(who: Being): number;
  attackSkill(attacker: Being, weapon: Weapon): string;
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): void;
  status(who: Being): { luck?: number };
}
interface MagicRules {
  castSeconds(caster: Being, circle: number): number;
  recoverySeconds(caster: Being, setting: number): number;
  manaCost(caster: Being, mana: number): number;
  reagentsSpared(caster: Being): boolean;
  staysInHand(thing: Thing): boolean;
  strike(
    caster: Being,
    target: Being,
    base: number,
    options: object,
    resisted: () => boolean,
  ): { amount: number };
}

/** A world in Age of Shadows, with a katana and plate of that era's numbers, and the rules its scripts give it. */
async function aos() {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: SWORDS,
          damage: [5, 26],
          speed: 58,
          aos: { damage: [10, 14], speed: 46, strength: 25 },
        },
      ],
    ]),
    armor: new Map([...s.world.content.armor, [PLATE_CHEST, 40]]),
    resists: new Map([[PLATE_CHEST, { physical: 5, fire: 3, cold: 2, poison: 3, energy: 2 }]]),
  };
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const combat = s.world.services.get('combat-rules') as unknown as CombatRules;
  const magic = s.world.services.get('magic-rules') as unknown as MagicRules;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  /** Puts something on someone, with properties and skill bonuses of its own. */
  const wear = (
    mobile: Mobile,
    graphic: number,
    layer: number,
    properties: Record<string, number> = {},
    skillBonuses?: Record<string, number>,
  ): ItemRecord => {
    const item = s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
    s.world.items.setData(item, {
      props: { properties, ...(skillBonuses ? { skillBonuses } : {}) },
    });
    return item;
  };
  return { s, combat, magic, being, wear };
}

describe('item properties', () => {
  test('what is worn adds to stats, the most hit points, stamina and mana, and skills, and lets its wearer see in the dark; taken off, it is gone', async () => {
    const { s, being, wear } = await aos();
    assert.deepEqual(s.scripts.errors, []);
    const p = s.person(1, 'P', 30, 30, { [MAGERY]: 50 });
    const before = { str: p.str, hitsMax: p.hitsMax, stamMax: p.stamMax, manaMax: p.manaMax };
    const ring = wear(
      p,
      RING,
      8,
      { strBonus: 5, hitsBonus: 3, stamBonus: 4, manaBonus: 6, nightSight: 1, luck: 40 },
      { Magery: 10 },
    );
    assert.equal(p.str, before.str + 5);
    assert.equal(p.hitsMax, 50 + Math.floor((before.str + 5) / 2) + 3);
    assert.deepEqual([p.stamMax, p.manaMax], [before.stamMax + 4, before.manaMax + 6]);
    assert.equal(being(p).skill('Magery'), 60);
    assert.equal(p.nightSightWorn, true);
    // What is only carried counts for nothing.
    s.world.items.delete(ring);
    assert.deepEqual(
      { str: p.str, hitsMax: p.hitsMax, stamMax: p.stamMax, manaMax: p.manaMax },
      before,
    );
    assert.deepEqual([being(p).skill('Magery'), p.nightSightWorn], [50, false]);
  });

  test('Hit Chance and Defense Chance Increase, each held at forty-five; Damage Increase held at a hundred; Swing Speed Increase at sixty', async () => {
    const { s, combat, being, wear } = await aos();
    const [a, b] = [
      s.person(1, 'A', 30, 30, { [SWORDS]: 100, [TACTICS]: 100, [ANATOMY]: 100 }),
      s.person(2, 'B', 31, 30, { [WRESTLING]: 100 }),
    ];
    a.str = 100;
    const katana = wear(a, KATANA, 1, { hitChance: 60 });
    // (100 + 20) x 145 against (100 + 20) x 100 x 2.
    assert.equal(combat.hitChance(being(a), being(b), being(a).weapon), 0.725);
    wear(b, RING, 8, { defendChance: 10 });
    assert.equal(
      combat.hitChance(being(a), being(b), being(a).weapon),
      (120 * 145) / (120 * 110 * 2),
    );
    // The least of 11 to 13 (a katana's before Publish 81), and 35 + 55 + 68.75 + 50 per cent of it on top; at most a hundred from Damage Increase.
    s.world.items.setData(katana, { props: { properties: { damageIncrease: 50 } } });
    assert.equal(
      withLuck(0, () => combat.blow(being(a), being(b), being(a).weapon)),
      33,
    );
    s.world.items.setData(katana, { props: { properties: { damageIncrease: 200 } } });
    assert.equal(
      withLuck(0, () => combat.blow(being(a), being(b), being(a).weapon)),
      39,
    );
    // Swing Speed Increase: the pace raised by its share, held at sixty.
    s.world.items.setData(katana, { props: { properties: { swingSpeed: 90 } } });
    let pace = (a.stam + 100) * 46;
    pace += Math.trunc((pace * 60) / 100);
    assert.equal(
      combat.swingMs(being(a), being(a).weapon),
      Math.max(1.25, Math.floor(40000 / pace) * 0.5) * 1000,
    );
  });

  test("a weapon may fight with its wielder's best skill, or with Magery; Hit Point Regeneration and luck count", async () => {
    const { s, combat, being, wear } = await aos();
    const a = s.person(1, 'A', 30, 30, { [SWORDS]: 20, [MACE]: 80, [MAGERY]: 90 });
    const katana = wear(a, KATANA, 1, { useBestSkill: 1 });
    assert.equal(combat.attackSkill(being(a), being(a).weapon), 'Mace Fighting');
    s.world.items.setData(katana, { props: { properties: { mageWeapon: 20 } } });
    // Magery is lowered by twenty while it is held, and still the better.
    assert.equal(being(a).skill('Magery'), 70);
    assert.equal(combat.attackSkill(being(a), being(a).weapon), 'Magery');
    assert.equal(combat.hitsMs(being(a)), 10_000);
    wear(a, RING, 8, { regenHits: 10, luck: 120 });
    assert.equal(combat.hitsMs(being(a)), 1000 / (0.1 + 1));
    assert.equal(combat.status(being(a)).luck, 120);
  });

  test("a blow that lands may leech life, mana and stamina, and lower the target's attack; a blow is reflected", async () => {
    const { s, combat, being, wear } = await aos();
    const [a, b] = [
      s.person(1, 'A', 30, 30, { [SWORDS]: 100 }),
      s.person(2, 'B', 31, 30, { [SWORDS]: 100 }),
    ];
    wear(a, KATANA, 1, {
      hitLeechHits: 50,
      hitLeechMana: 50,
      hitLeechStam: 50,
      hitLowerAttack: 10,
    });
    wear(b, KATANA, 1);
    [a.hits, a.mana, a.stam] = [10, 0, 0];
    const chance = combat.hitChance(being(b), being(a), being(b).weapon);
    withLuck(0, () => combat.landed(being(a), being(b), being(a).weapon, 20));
    // Three tenths of the blow as life, two fifths as mana, all of it as stamina.
    assert.deepEqual([a.hits, a.mana, a.stam], [16, 8, 20]);
    // Twenty-five per cent off the target's chance to hit, for a while.
    assert.equal(combat.hitChance(being(b), being(a), being(b).weapon), (chance * 75) / 100);
    // Half the physical harm that lands on plate (5 resisted of it) goes back.
    const p = s.person(3, 'P', 32, 30);
    wear(p, PLATE_CHEST, 13, { reflectPhysical: 50 });
    const hits = b.hits;
    assert.equal(combat.resisted(being(p), 100, { physical: 100 }, being(b)), 95);
    assert.equal(b.hits, hits - 47);
  });

  test('magic: Faster Casting held at two, Faster Cast Recovery, Lower Mana Cost held at forty, Lower Reagent Cost, Spell Damage Increase, Spell Channeling', async () => {
    const { s, magic, being, wear } = await aos();
    const m = s.person(1, 'M', 30, 30, { [MAGERY]: 100 });
    const ring = wear(m, RING, 8, {
      castSpeed: 5,
      castRecovery: 2,
      lowerManaCost: 50,
      lowerReagentCost: 100,
    });
    assert.equal(Math.round(magic.castSeconds(being(m), 1) * 100) / 100, 0.4);
    assert.equal(magic.recoverySeconds(being(m), 1.5), 1);
    assert.equal(magic.manaCost(being(m), 20), 12);
    assert.equal(magic.reagentsSpared(being(m)), true);
    const plain = withLuck(
      0,
      () => magic.strike(being(m), being(m), 20, { kinds: { fire: 100 } }, () => false).amount,
    );
    s.world.items.setData(ring, { props: { properties: { spellDamage: 100 } } });
    assert.ok(
      withLuck(
        0,
        () => magic.strike(being(m), being(m), 20, { kinds: { fire: 100 } }, () => false).amount,
      ) > plain,
    );
    const katana = wear(m, KATANA, 1, { spellChanneling: 1 });
    assert.equal(magic.staysInHand(s.scripts.thing(katana)), true);
    s.world.items.setData(katana, {});
    assert.equal(magic.staysInHand(s.scripts.thing(katana)), false);
  });

  test('Mage Armor and Spell Channeling armour do not hinder meditation; Lower Requirements lowers the strength a weapon needs', async () => {
    const { s, being, wear } = await aos();
    const p = s.person(1, 'P', 30, 30);
    const plate = wear(p, PLATE_CHEST, 13);
    assert.equal(being(p).meditationHindered, true);
    s.world.items.setData(plate, { props: { properties: { mageArmour: 1 } } });
    assert.equal(being(p).meditationHindered, false);
    // A katana needs 25 strength from Age of Shadows on; half that with Lower Requirements 50.
    p.str = 20;
    const take = (item: ItemRecord): string => {
      assert.equal(lift(s.world, p, item.serial, 1), undefined);
      equip(s.world, p, item.serial, 1, p.serial);
      return item.place.kind;
    };
    const heavy = s.give(p, KATANA);
    assert.equal(take(heavy), 'container');
    const light = s.give(p, KATANA);
    s.world.items.setData(light, { props: { properties: { lowerRequirements: 50 } } });
    assert.equal(take(light), 'equipped');
  });

  test("staff set them through what the system offers: by key or name, 0 taking one off, held to each one's limits and five skills", async () => {
    const { s, wear } = await aos();
    const p = s.person(1, 'P', 30, 30);
    const katana = s.scripts.thing(wear(p, KATANA, 1));
    const magic = s.world.services.get('item-properties') as unknown as {
      list(): {
        properties: { key: string }[];
        skills: { count: number; most: number; names: string[] };
      };
      change(
        thing: Thing,
        properties?: Record<string, number>,
        skills?: Record<string, number>,
      ): string | undefined;
      describe(thing: Thing): string;
    };
    // Age of Shadows' own: Mondain's Legacy's Balanced and Velocity, and Stygian Abyss's, are not offered before their eras.
    assert.equal(magic.list().properties.length, 44);
    assert.match(magic.change(katana, { velocity: 10 }) ?? '', /Mondain's Legacy's/);
    assert.deepEqual([magic.list().skills.count, magic.list().skills.most], [5, 25]);
    assert.equal(
      magic.change(katana, { hitChance: 10, 'spell channeling': 1 }, { magery: 5 }),
      undefined,
    );
    assert.equal(magic.describe(katana), 'Hit Chance Increase 10, Spell Channeling, Magery +5');
    assert.equal(magic.change(katana, { hitChance: 0 }), undefined);
    assert.equal(magic.describe(katana), 'Spell Channeling, Magery +5');
    assert.match(
      magic.change(katana, { hitChance: 46 }) ?? '',
      /Hit Chance Increase must be a whole number from 0 to 45/,
    );
    assert.match(magic.change(katana, { luckiness: 1 }) ?? '', /no property called/);
    assert.match(
      magic.change(katana, {}, { Alchemy: 1, Anatomy: 1, Archery: 1, Begging: 1, Camping: 1 }) ??
        '',
      /at most 5 skills/,
    );
    // A thing that is not worn takes none.
    assert.match(
      magic.change(s.scripts.thing(s.give(p, 0x0eed)), { luck: 10 }) ?? '',
      /Only something that is worn/,
    );
  });

  test('a slayer: a lesser one triples a blow on its creatures, a super one doubles it, and the opposed group hits back twice as hard', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('orc', {
        bodies: [17],
        hits: [50, 50],
        damage: [1, 2],
        wrestling: 50,
        name: 'an orc',
      }),
    );
    s.scripts.builtin(
      creature('lich', {
        bodies: [24],
        hits: [50, 50],
        damage: [10, 10],
        wrestling: 50,
        name: 'a lich',
      }),
    );
    s.world.content = {
      ...s.world.content,
      weapons: new Map([
        ...s.world.content.weapons,
        [
          KATANA,
          {
            skill: SWORDS,
            damage: [5, 26],
            speed: 58,
            aos: { damage: [10, 14], speed: 46, strength: 25 },
          },
        ],
      ]),
    };
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    const combat = s.world.services.get('combat-rules') as unknown as CombatRules;
    const magic = s.world.services.get('item-properties') as unknown as {
      change(
        thing: Thing,
        p?: object,
        sk?: object,
        r?: object,
        w?: { slayer?: string },
      ): string | undefined;
      describe(thing: Thing): string;
    };
    const p = s.person(1, 'P', 30, 30);
    const katana = s.world.items.create(KATANA, { kind: 'equipped', parent: p.serial, layer: 1 });
    const orc = s.npcs.spawn('orc', { map: 0, x: 31, y: 30, z: 0 }, 0);
    const lich = s.npcs.spawn('lich', { map: 0, x: 32, y: 30, z: 0 }, 0);
    assert.ok(orc && lich);
    const [me, them, undead] = [s.scripts.being(p), s.scripts.being(orc), s.scripts.being(lich)];
    const plain = withLuck(0, () => combat.blow(me, them, me.weapon));
    assert.equal(
      magic.change(s.scripts.thing(katana), {}, {}, {}, { slayer: 'orc slaying' }),
      undefined,
    );
    assert.equal(
      withLuck(0, () => combat.blow(me, them, me.weapon)),
      Math.floor(plain * 3),
    );
    assert.equal(
      withLuck(0, () => combat.blow(me, undead, me.weapon)),
      plain,
      'no slayer of liches',
    );
    assert.equal(
      magic.change(s.scripts.thing(katana), {}, {}, {}, { slayer: 'repond' }),
      undefined,
    );
    assert.equal(
      withLuck(0, () => combat.blow(me, them, me.weapon)),
      Math.floor(plain * 2),
    );
    // Undead stand against the humanoid group: a lich hits the repond-wielder twice as hard.
    const lichBlow = withLuck(0, () => combat.blow(undead, me, undead.weapon));
    assert.equal(magic.change(s.scripts.thing(katana), {}, {}, {}, { slayer: 'none' }), undefined);
    assert.equal(
      lichBlow,
      Math.floor(withLuck(0, () => combat.blow(undead, me, undead.weapon)) * 2),
    );
    assert.match(
      magic.change(s.scripts.thing(katana), {}, {}, {}, { slayer: 'cat slaying' }) ?? '',
      /no slayer called/,
    );
    assert.equal(
      magic.change(s.scripts.thing(katana), {}, {}, {}, { slayer: 'silver' }),
      undefined,
    );
    assert.equal(magic.describe(s.scripts.thing(katana)), 'silver slayer');
  });

  test('magic loot, as ServUO makes it: at the strongest, every property at its most; and a creature of an ultra rich pack leaves six', async () => {
    const s = scene();
    s.scripts.builtin(
      creature('test hoarder', {
        bodies: [50],
        hits: [80, 80],
        damage: [2, 4],
        wrestling: 40,
        name: 'a test hoarder',
        loot: lootPack('ultra rich'),
      }),
    );
    s.world.setEra('aos', { by: 'a test', backup: null });
    await s.scripts.load(null);
    assert.deepEqual(s.scripts.errors, []);
    const magic = s.world.services.get('magic-items') as unknown as {
      make(into: Thing, magic: object, killer?: Being): Thing | undefined;
    };
    const listed = (
      s.world.services.get('item-properties') as unknown as {
        list(): { properties: { key: string; least: number; most: number }[] };
      }
    ).list();
    const catalogue = new Map(listed.properties.map((info) => [info.key, info]));
    const box = s.scripts.thing(
      s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 40, y: 40, z: 0 }),
    );
    // With every roll at its luckiest: five properties, each chosen first in ServUO's order and each at its most.
    const jewel = withLuck(0, () =>
      magic.make(box, {
        properties: 5,
        intensity: [0, 100],
        kinds: { weapon: 0, ranged: 0, armour: 0, shield: 0, jewel: 1 },
      }),
    );
    assert.deepEqual(jewel?.data['resists'], {
      physical: 15,
      fire: 15,
      cold: 15,
      poison: 15,
      energy: 15,
    });
    const sword = withLuck(0, () =>
      magic.make(box, {
        properties: 5,
        intensity: [0, 100],
        kinds: { weapon: 1, ranged: 0, armour: 0, shield: 0, jewel: 0 },
      }),
    );
    assert.deepEqual(sword?.data['properties'], {
      hitPhysicalArea: 50,
      hitMagicArrow: 50,
      useBestSkill: 1,
      damageIncrease: 50,
      defendChance: 15,
    });
    // At random, whatever is made has from one to five, each within its range.
    for (let i = 0; i < 200; i++) {
      const made = magic.make(box, { properties: 5, intensity: [0, 100] });
      assert.ok(made);
      const own = (made.data['properties'] ?? {}) as Record<string, number>;
      const count =
        Object.keys(own).length -
        (own['spellChanneling'] && own['castSpeed'] === -1 ? 1 : 0) +
        Object.keys(made.data['resists'] ?? {}).length +
        Object.keys(made.data['skillBonuses'] ?? {}).length +
        (made.data['slayer'] ? 1 : 0) +
        Object.keys(made.data['damageKinds'] ?? {}).length;
      assert.ok(count >= 1 && count <= 5, `${count} properties`);
      for (const [key, value] of Object.entries(own)) {
        const info = catalogue.get(key);
        assert.ok(info && value >= info.least && value <= info.most, `${key} ${value}`);
      }
      made.remove();
    }
    // An ultra rich creature leaves six magic things beside its gold and the rest, in Age of Shadows.
    const hunter = s.person(1, 'Hunter', 30, 30);
    const hoarder = s.npcs.spawn('testhoarder', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(hoarder);
    withLuck(0, () => s.combat.kill(hoarder, hunter));
    const body = s.world.items.at(0, 31, 30).find((item) => item.itemId === 0x2006);
    assert.ok(body);
    const magical = s.world.items
      .childrenOf(body.serial)
      .filter(
        (item) =>
          item.data?.props?.['properties'] ||
          item.data?.props?.['resists'] ||
          item.data?.props?.['skillBonuses'],
      );
    assert.equal(magical.length, 6);
    assert.deepEqual(s.scripts.errors, []);
  });
});
