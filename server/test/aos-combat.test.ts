import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { creature, type Being, type Weapon } from '../src/scripting/index.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { scene, withLuck } from './support/scene.ts';

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [SWORDS, WRESTLING, TACTICS, ANATOMY, PARRYING, RESIST, MEDITATION, FOCUS] = [
  'Swordsmanship',
  'Wrestling',
  'Tactics',
  'Anatomy',
  'Parrying',
  'Resisting Spells',
  'Meditation',
  'Focus',
].map(skill) as [number, number, number, number, number, number, number, number];
const KATANA = 0x13ff;
const PLATE_CHEST = 0x1415;
const HEATER = 0x1b76;

interface Rules {
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  blow(attacker: Being, target: Being, weapon: Weapon): number;
  defend(target: Being, dealt: number, weapon: Weapon, struck: object): number;
  resisted(target: Being, amount: number, types?: object, from?: Being): number;
  swingMs(who: Being, weapon: Weapon): number;
  hitsMs(who: Being): number;
  stamMs(who: Being): number;
  manaMs(who: Being): number;
  aimMs(): number;
  canSwing(who: Being): boolean;
  status(who: Being): {
    armour: number;
    damage: readonly [number, number];
    resists?: readonly number[];
  };
}

/** A world in Age of Shadows, with a katana and plate that have that era's numbers, and the rules the scripts give it. */
async function aos() {
  const s = scene();
  s.world.content = {
    ...s.world.content,
    weapons: new Map([
      ...s.world.content.weapons,
      [
        KATANA,
        {
          skill: skill('Swordsmanship'),
          damage: [5, 26],
          speed: 58,
          aos: { damage: [10, 14], speed: 46, strength: 25 },
        },
      ],
    ]),
    armor: new Map([...s.world.content.armor, [PLATE_CHEST, 40], [HEATER, 23]]),
    resists: new Map([[PLATE_CHEST, { physical: 5, fire: 3, cold: 2, poison: 3, energy: 2 }]]),
  };
  s.world.setEra('aos', { by: 'a test', backup: null });
  await s.scripts.load(null);
  const rules = s.world.services.get('combat-rules') as unknown as Rules;
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const wear = (mobile: Mobile, graphic: number, layer: number): void =>
    void s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
  return { s, rules, being, wear };
}

describe('a fight by the rules of Age of Shadows', () => {
  test('the AOS rules are the ones in use, and the pre-AOS ones are not', async () => {
    const { s, rules } = await aos();
    const files = (s.scripts.summary().systems as { key: string; file: string }[])
      .filter((sys) => sys.key === 'combat-rules')
      .map((sys) => sys.file);
    assert.deepEqual([files, rules.aimMs()], [['built in'], 500]);
    assert.deepEqual(s.scripts.errors, []);
  });

  test('skill against skill with twenty points of padding, never less than two in a hundred', async () => {
    const { s, rules, being } = await aos();
    const [a, b, c] = [
      s.person(1, 'A', 30, 30, { [SWORDS]: 100 }),
      s.person(2, 'B', 31, 30, { [WRESTLING]: 100 }),
      s.person(3, 'C', 32, 30),
    ];
    s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    const katana = being(a).weapon;
    assert.equal(rules.hitChance(being(a), being(b), katana), 0.5);
    // Nothing against a master: (0 + 20) / ((100 + 20) * 2).
    assert.equal(rules.hitChance(being(c), being(b), being(c).weapon), 20 / 240);
  });

  test("a blow is the era's own numbers with a share for strength, Tactics and Anatomy, not halved", async () => {
    const { s, rules, being } = await aos();
    const [a, b] = [
      s.person(1, 'A', 30, 30, { [SWORDS]: 100, [TACTICS]: 100, [ANATOMY]: 100 }),
      s.person(2, 'B', 31, 30),
    ];
    a.str = 100;
    s.world.items.create(KATANA, { kind: 'equipped', parent: a.serial, layer: 1 });
    // The least of 11 to 13 (a katana's before Publish 81), and 35 + 55 + 68.75 per cent of it on top: 11 + 17.
    assert.equal(
      withLuck(0, () => rules.blow(being(a), being(b), being(a).weapon)),
      28,
    );
    // Bare hands are 1 to 6.
    assert.deepEqual(being(b).weapon.aos?.damage, [1, 6]);
  });

  test('armour gives resistances, which a player holds at seventy and Resisting Spells keeps above a floor', async () => {
    const { s, rules, being, wear } = await aos();
    const p = s.person(1, 'P', 30, 30);
    wear(p, PLATE_CHEST, 13);
    assert.deepEqual(being(p).resists, { physical: 5, fire: 3, cold: 2, poison: 3, energy: 2 });
    assert.equal(rules.resisted(being(p), 100), 95);
    assert.equal(rules.resisted(being(p), 100, { fire: 50, cold: 50 }), 97);
    being(p).setResistMod('a test', { physical: 90 });
    assert.equal(rules.resisted(being(p), 100), 30);
    being(p).setResistMod('a test', undefined);
    // A master of Resisting Spells resists forty of everything at least.
    p.skills[RESIST] = 1000;
    assert.equal(rules.resisted(being(p), 100, { energy: 100 }), 60);
    // Never less than a point.
    being(p).setResistMod('a test', { physical: 70 });
    assert.equal(rules.resisted(being(p), 1), 1);
  });

  test("a creature has its own resistances within its kind's range, and blows of its own kinds; a pet's blow on a player counts half only from Time of Legends", async () => {
    const { s, rules, being } = await aos();
    s.scripts.builtin(
      creature('test salamander', {
        name: 'a salamander',
        bodies: [51],
        hits: [50, 50],
        damage: [10, 10],
        resists: { fire: [80, 80], cold: -20 },
        damageTypes: { fire: 100 },
      }),
    );
    await s.scripts.load(null);
    const salamander = s.npcs.spawn('testsalamander', { map: 0, x: 31, y: 30, z: 0 }, 0);
    assert.ok(salamander);
    assert.deepEqual(
      [
        being(salamander).resists.fire,
        being(salamander).resists.cold,
        being(salamander).natural?.damageTypes,
      ],
      [80, -20, { fire: 100 }],
    );
    assert.deepEqual(
      [
        rules.resisted(being(salamander), 100, { fire: 100 }),
        rules.resisted(being(salamander), 100, { cold: 100 }),
      ],
      [20, 120],
    );
    const p = s.person(1, 'P', 30, 30);
    salamander.npc = { ...salamander.npc!, master: p.serial };
    const q = s.person(2, 'Q', 32, 30);
    assert.equal(rules.resisted(being(q), 100, { fire: 100 }, being(salamander)), 100);
    s.world.setEra('tol', { by: 'a test', backup: null });
    assert.equal(rules.resisted(being(q), 100, { fire: 100 }, being(salamander)), 50);
  });

  test('a parry turns a blow aside whole; otherwise armour takes its knocks and nothing off the blow', async () => {
    const { s, rules, being, wear } = await aos();
    const p = s.person(1, 'P', 30, 30, { [PARRYING]: 100 });
    wear(p, PLATE_CHEST, 13);
    wear(p, HEATER, 2);
    const fists = being(s.person(2, 'Q', 31, 30)).weapon;
    const struck: { shield?: unknown; piece?: unknown } = {};
    assert.equal(
      withLuck(0, () => rules.defend(being(p), 30, fists, struck)),
      0,
    );
    assert.ok(struck.shield, 'the shield turned it');
    const after: { shield?: unknown; piece?: unknown } = {};
    assert.equal(
      withLuck(0.99, () => rules.defend(being(p), 30, fists, after)),
      30,
    );
    assert.ok(after.piece && !after.shield, 'the plate took the knock');
  });

  test('blows come every half of 40000 / ((stamina + 100) x speed), rounded down, and no faster than a second and a quarter', async () => {
    const { s, rules, being } = await aos();
    const p = s.person(1, 'P', 30, 30);
    p.stam = 100;
    s.world.items.create(KATANA, { kind: 'equipped', parent: p.serial, layer: 1 });
    // (100 + 100) x 46 = 9200; 40000 / 9200 is 4.3, so 4, and half of that.
    assert.equal(rules.swingMs(being(p), being(p).weapon), 2000);
    assert.equal(
      rules.swingMs(being(p), { skill: 'Wrestling', damage: [1, 1], speed: 1000 }),
      1250,
    );
  });

  test('hit points every ten seconds, stamina every five and faster with Focus, mana by intelligence and three times Meditation', async () => {
    const { s, rules, being, wear } = await aos();
    const p = s.person(1, 'P', 30, 30, { [MEDITATION]: 100 });
    assert.deepEqual([rules.hitsMs(being(p)), rules.stamMs(being(p))], [10000, 5000]);
    p.skills[FOCUS] = 1000;
    // A tenth of a point a second more for each point of Focus: 0.2 + 1 a second.
    assert.equal(Math.round(rules.stamMs(being(p))), Math.round(1000 / 1.2));
    p.skills[FOCUS] = 0;
    // (100 + 300) x 0.0275 = 11; 1 / (0.1 x (2 + 11)) seconds.
    assert.equal(Math.round(rules.manaMs(being(p))), Math.round(1000 / 1.3));
    p.meditating = true;
    assert.equal(Math.round(rules.manaMs(being(p))), Math.round(1000 / 2.4));
    p.meditating = false;
    // Plate on the body cancels Meditation: only the two points of rest are left.
    wear(p, PLATE_CHEST, 13);
    assert.equal(Math.round(rules.manaMs(being(p))), 5000);
  });

  test("the status bar shows physical resistance in place of armour, the four others, and the era's damage", async () => {
    const { s, rules, being, wear } = await aos();
    const p = s.person(1, 'P', 30, 30, { [TACTICS]: 100, [ANATOMY]: 100 });
    p.str = 100;
    wear(p, PLATE_CHEST, 13);
    s.world.items.create(KATANA, { kind: 'equipped', parent: p.serial, layer: 1 });
    assert.deepEqual(rules.status(being(p)), {
      armour: 5,
      damage: [28, 33],
      resists: [3, 2, 3, 2],
      luck: 0,
    });
  });

  test("nobody swings while held fast; weapons wear one blow in forty; the era's numbers are its settings", async () => {
    const { s, rules, being } = await aos();
    const p = s.person(1, 'P', 30, 30);
    assert.equal(rules.canSwing(being(p)), true);
    being(p).setParalyzed(true);
    assert.equal(rules.canSwing(being(p)), false);
    type Setting = { key: string; value: unknown };
    const combat = (s.scripts.settingsFor('system:combat')?.settings ?? []) as Setting[];
    assert.deepEqual(
      [
        combat.find((st) => st.key === 'weaponWearOneIn')?.value,
        combat.find((st) => st.key === 'exceptionalDamagePercent')?.value,
      ],
      [40, 35],
    );
    const own = (s.scripts.settingsFor('system:combat-rules')?.settings ?? []) as Setting[];
    assert.deepEqual(
      own.map((st) => [st.key, st.value]),
      [
        ['hitsRegenSeconds', 10],
        ['stamRegenSeconds', 5],
        ['playerResistCap', 70],
        ['fastestSwingSeconds', 1.25],
      ],
    );
  });
});
