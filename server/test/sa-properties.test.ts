import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing, TooltipLine, Weapon } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { ItemRecord } from '../src/world/item.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { SKILL_NAMES } from '../src/world/skills.ts';
import { lootArms } from '../scripts/game/items/_loot-arms.ts';
import { PROPERTY } from '../scripts/game/items/_properties.ts';
import {
  eaten,
  leechCap,
  leeched,
  lustBonus,
  reactiveSeconds,
  shieldMalus,
  throwChance,
  throwReach,
} from '../scripts/game/items/_sa-properties.ts';
import type { SaProperties } from '../scripts/game/items/sa-properties.ts';
import { scene, withLuck } from './support/scene.ts';

/**
 * Stygian Abyss's item properties, Throwing and its moves, the gargoyles'
 * arms in the item catalogue and in loot, and the leech rework.
 */

const skill = (name: string): number => SKILL_NAMES.indexOf(name);
const [THROWING, TACTICS, SWORDS, PARRYING] = [
  'Throwing',
  'Tactics',
  'Swordsmanship',
  'Parrying',
].map(skill) as [number, number, number, number];
const BOOMERANG = 0x08ff;
const CYCLONE = 0x0901;
const SOUL_GLAIVE = 0x090a;
const KATANA = 0x13ff;
const RING = 0x108a;
const METAL_SHIELD = 0x1b7b;
/** The client's numbers for the moves this test uses. */
const CONCUSSION_BLOW = 3,
  INFUSED_THROW = 30,
  MYSTIC_ARC = 31;

interface Rules {
  hitChance(attacker: Being, target: Being, weapon: Weapon): number;
  blow(attacker: Being, target: Being, weapon: Weapon): number;
  landed(attacker: Being, target: Being, weapon: Weapon, dealt: number): void;
}
interface Combat {
  attack(attacker: Being, target: Being): boolean;
  stop(who: Being): void;
  harm(target: Being, amount: number, kinds: object, from?: Being): void;
  reachOf(who: Being, weapon: Weapon): number;
}
interface Specials {
  choose(who: Being, index: number): void;
  chosen(who: Being): string | undefined;
  beginBleed(attacker: Being, target: Being, splinter: boolean): boolean;
}
interface ItemProperties {
  list(): { properties: { key: string; since?: string }[] };
  change(thing: Thing, properties?: Record<string, number>): string | undefined;
}

/** A world in an era, its scripts and the item catalogue read. */
async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (mobile: Mobile): Being => s.scripts.being(mobile);
  const service = <T>(name: string): T => s.world.services.get(name) as unknown as T;
  /** Puts something on someone, with properties of its own. */
  const wear = (
    mobile: Mobile,
    graphic: number,
    layer: number,
    properties: Record<string, number> = {},
  ): ItemRecord => {
    const item = s.world.items.create(graphic, { kind: 'equipped', parent: mobile.serial, layer });
    if (Object.keys(properties).length > 0) s.world.items.setData(item, { props: { properties } });
    return item;
  };
  /** A gargoyle thrower: a weapon of the three in hand, and the skills to throw it. */
  const thrower = (serial: number, x: number, graphic = BOOMERANG, str = 60): Mobile => {
    const m = s.person(serial, `T${serial}`, x, 30, { [THROWING]: 100, [TACTICS]: 100 });
    m.record.race = m.race = 'gargoyle';
    m.record.body = m.body = 666;
    m.str = str;
    wear(m, graphic, 1);
    return m;
  };
  /** One swing at luck's say: wait out the last, attack, let the first blow come, stop. */
  const swing = (a: Mobile, b: Mobile, roll = 0): void =>
    withLuck(roll, () => {
      s.clock.advance(5000);
      const combat = service<Combat>('combat');
      combat.attack(being(a), being(b));
      s.clock.advance(60);
      combat.stop(being(a));
      combat.stop(being(b));
    });
  const tooltip = (thing: Thing): TooltipLine[] =>
    service<{ item(thing: Thing): TooltipLine[] }>('tooltips').item(thing);
  return { s, being, service, wear, thrower, swing, tooltip };
}

describe("Stygian Abyss's numbers", () => {
  test('the eaters: their kind, or Damage Eater where better, each held at its cap; one heal a kind', () => {
    assert.deepEqual(eaten(40, { fire: 100 }, { fire: 30 }, 0), [12]);
    assert.deepEqual(eaten(40, { fire: 100 }, { fire: 50 }, 0), [12], 'held at 30');
    assert.deepEqual(eaten(40, { fire: 50, cold: 50 }, { fire: 10 }, 18), [3, 3]);
    assert.deepEqual(eaten(40, { fire: 100 }, {}, 40), [7], 'Damage Eater held at 18');
    assert.deepEqual(
      eaten(40, { poison: 100 }, { fire: 30 }, 0),
      [],
      'nothing of a kind not eaten',
    );
  });

  test('battle lust: its points for each foe, at most 45 on a player and 90 on a creature', () => {
    assert.equal(lustBonus(15, 1, false), 15);
    assert.equal(lustBonus(15, 3, true), 45);
    assert.equal(lustBonus(15, 7, true), 45);
    assert.equal(lustBonus(15, 7, false), 90);
    assert.equal(lustBonus(20, 1, false), 15, 'fifteen points at most');
    assert.equal(lustBonus(4, 0, false), 4, 'one foe at the least');
  });

  test('reactive paralyze holds eight seconds less a tenth of Resisting Spells, at least one', () => {
    assert.equal(reactiveSeconds(0, 0), 8);
    assert.equal(reactiveSeconds(100, 0), 10);
    assert.equal(reactiveSeconds(0, 50), 3);
    assert.equal(reactiveSeconds(0, 120), 1);
  });

  test("leech: anywhere from nothing to the property's share, and its most by the weapon's speed", () => {
    // A hundred per cent of 30% of 50 is 15.
    assert.equal(leeched(50, 100, 30, 0), 0);
    assert.equal(leeched(50, 100, 30, 0.999), 15);
    assert.equal(leeched(50, 50, 40, 0.999), 10);
    assert.equal(leeched(50, 0, 30, 0.999), 0);
    // A katana of 2.5 seconds: 62 at most, 48 with thirty Swing Speed Increase; a bow half.
    assert.equal(leechCap(2.5, 0, false), 62);
    assert.equal(leechCap(2.5, 30, false), 48);
    assert.equal(leechCap(4, 0, true), 50);
    assert.equal(leechCap(4.25, 0, false), 106);
  });

  test("a thrown weapon's reach grows with strength to its best at 140, past it to eleven at most", () => {
    // The boomerang: 4 to 7, a tile for each 38 points over 25.
    assert.equal(throwReach(7, 25, 25), 4);
    assert.equal(throwReach(7, 62, 25), 4);
    assert.equal(throwReach(7, 63, 25), 5);
    assert.equal(throwReach(7, 140, 25), 7);
    assert.equal(throwReach(7, 300, 25), 11);
    assert.equal(throwReach(7, 10, 25), 4, 'never less than its least');
    // The cyclone and the soul glaive, at 140.
    assert.equal(throwReach(9, 140, 40), 9);
    assert.equal(throwReach(11, 140, 60), 11);
    assert.equal(throwReach(11, 200, 60), 11);
  });

  test('too close, or a shield in hand, is a poorer throw; Swordsmanship makes up the near miss', () => {
    assert.equal(throwChance(0.5, 5, 4, 0, undefined), 0.5);
    assert.ok(Math.abs(throwChance(0.5, 1, 4, 0, undefined) - 0.38) < 1e-9);
    assert.ok(Math.abs(throwChance(0.5, 1, 4, 100, undefined) - 0.5) < 1e-9);
    assert.ok(throwChance(0.5, 1, 4, 120, undefined) > 0.5, 'a little more at Legendary');
    assert.ok(Math.abs(throwChance(0.5, 2, 4, 120, undefined) - 0.38) < 1e-9);
    assert.equal(shieldMalus(100), 12);
    assert.equal(shieldMalus(120), 10);
    assert.equal(shieldMalus(0), 90);
    assert.ok(Math.abs(throwChance(0.5, 5, 4, 0, 100) - 0.44) < 1e-9);
  });
});

describe("Stygian Abyss's item properties", () => {
  test('each with its words, and only from its era: not offered, said or given before it', async () => {
    for (const key of ['eaterFire', 'resonanceCold', 'castingFocus', 'soulCharge', 'hitCurse'])
      assert.equal(PROPERTY.get(key)?.since, 'sa');
    assert.equal(PROPERTY.get('hitFatigue')?.cliloc, 1113700);
    assert.equal(PROPERTY.get('splintering')?.cliloc, 1112857);
    assert.equal(PROPERTY.get('reactiveParalyze')?.flag, true);
    const aos = await world('aos');
    const p = aos.s.person(1, 'P', 30, 30);
    const katana = aos.s.scripts.thing(aos.wear(p, KATANA, 1, { hitCurse: 20, hitChance: 5 }));
    const properties = aos.service<ItemProperties>('item-properties');
    assert.ok(!properties.list().properties.some((info) => info.key === 'hitCurse'));
    assert.match(properties.change(katana, { castingFocus: 5 }) ?? '', /Stygian Abyss/);
    const lines = aos.tooltip(katana).map((line) => line.cliloc);
    assert.ok(lines.includes(1060415) && !lines.includes(1113712), 'Hit Curse not said');
    const sa = await world('sa');
    const q = sa.s.person(1, 'Q', 30, 30);
    const blade = sa.s.scripts.thing(sa.wear(q, KATANA, 1, { hitCurse: 20 }));
    const offered = sa.service<ItemProperties>('item-properties');
    assert.ok(offered.list().properties.some((info) => info.key === 'castingFocus'));
    assert.equal(offered.change(blade, { castingFocus: 5, eaterFire: 30 }), undefined);
    assert.match(offered.change(blade, { castingFocus: 13 }) ?? '', /from 0 to 12/);
    const said = sa.tooltip(blade);
    assert.ok(said.some((line) => line.cliloc === 1113712 && line.args === '20'));
    assert.ok(said.some((line) => line.cliloc === 1113696 && line.args === '5'));
    assert.ok(said.some((line) => line.cliloc === 1113593 && line.args === '30'));
  });

  test('the eaters heal three seconds later what they eat of harm of their kind', async () => {
    const { s, being, service, wear } = await world();
    const p = s.person(1, 'P', 30, 30);
    const foe = s.person(2, 'F', 32, 30);
    wear(p, RING, 8, { eaterFire: 30 });
    p.hits = p.hitsMax;
    service<Combat>('combat').harm(being(p), 40, { fire: 100 }, being(foe));
    const hurt = p.hits;
    assert.ok(hurt <= p.hitsMax - 40);
    s.clock.advance(2900);
    assert.ok(!s.clilocs(p).includes(1113617), 'not yet');
    s.clock.advance(200);
    assert.ok(p.hits >= hurt + 12, `${p.hits} from ${hurt}`);
    assert.ok(s.clilocs(p).includes(1113617));
    // Cold is not fire's.
    const before = s.clilocs(p).length;
    service<Combat>('combat').harm(being(p), 20, { cold: 100 }, being(foe));
    s.clock.advance(3100);
    assert.equal(
      s
        .clilocs(p)
        .slice(before)
        .filter((n) => n === 1113617).length,
      0,
    );
  });

  test('Soul Charge gives back a share of harm as mana, once in forty seconds', async () => {
    const { s, being, service, wear } = await world();
    const p = s.person(1, 'P', 30, 30);
    const foe = s.person(2, 'F', 32, 30);
    wear(p, METAL_SHIELD, 2, { soulCharge: 100 });
    p.mana = 0;
    const harm = (): void =>
      withLuck(0, () =>
        service<Combat>('combat').harm(being(p), 20, { physical: 100 }, being(foe)),
      );
    harm();
    assert.equal(p.mana, 6);
    assert.ok(s.clilocs(p).includes(1113636));
    harm();
    assert.equal(p.mana, 6, 'resting');
    s.clock.advance(40_000);
    p.hits = p.hitsMax;
    p.mana = 0;
    harm();
    assert.equal(p.mana, 6);
  });

  test('Casting Focus and Resonance keep a spell through harm, by their chance and caps', async () => {
    const { s, being, service, wear } = await world();
    const sa = service<SaProperties>('sa-properties');
    const p = s.person(1, 'P', 30, 30);
    const foe = s.person(2, 'F', 32, 30);
    wear(p, RING, 8, { castingFocus: 12, resonanceFire: 40 });
    assert.equal(
      withLuck(0.11, () => sa.keepsFocus(being(p))),
      true,
    );
    assert.ok(s.clilocs(p).includes(1113690));
    // Above twelve, only Resonance: harm all of fire.
    service<Combat>('combat').harm(being(p), 10, { fire: 100 }, being(foe));
    assert.equal(
      withLuck(0.3, () => sa.keepsFocus(being(p))),
      true,
    );
    assert.equal(
      withLuck(0.45, () => sa.keepsFocus(being(p))),
      false,
    );
    service<Combat>('combat').harm(being(p), 10, { fire: 50, cold: 50 }, being(foe));
    assert.equal(
      withLuck(0.3, () => sa.keepsFocus(being(p))),
      false,
      'not for mixed harm',
    );
  });

  test('Reactive Paralyze holds an attacker whose blow a shield turned', async () => {
    const { s, being, service, wear } = await world();
    const sa = service<SaProperties>('sa-properties');
    const d = s.person(1, 'D', 30, 30);
    const a = s.person(2, 'A', 31, 30);
    wear(d, METAL_SHIELD, 2, { reactiveParalyze: 1 });
    withLuck(0, () => sa.parried(being(d), being(a)));
    assert.equal(a.paralyzed, true);
    const e = s.person(3, 'E', 33, 30);
    const f = s.person(4, 'F', 34, 30);
    withLuck(0, () => sa.parried(being(e), being(f)));
    assert.equal(f.paralyzed, false, 'nothing without it');
  });

  test("a weapon's Hit Fatigue, Hit Mana Drain, Hit Curse and Splintering on a blow that lands", async () => {
    const { s, being, service, wear } = await world();
    const sa = service<SaProperties>('sa-properties');
    const a = s.person(1, 'A', 30, 30);
    const t = s.person(2, 'T', 31, 30);
    const blade = wear(a, KATANA, 1, { hitFatigue: 100, hitManaDrain: 100 });
    t.stam = t.stamMax;
    t.mana = t.manaMax;
    const [stam, mana] = [t.stam, t.mana];
    withLuck(0, () => sa.landed(being(a), being(t), being(a).weapon, 50, 1));
    assert.equal(t.stam, stam - 10, 'a fifth of 50');
    assert.equal(t.mana, mana - 10);
    s.world.items.setData(blade, { props: { properties: { hitCurse: 100, splintering: 100 } } });
    withLuck(0, () => sa.landed(being(a), being(t), being(a).weapon, 50, 1));
    assert.equal(being(t).statMod('str', 'curse'), -10, 'cursed: ten points off');
    assert.equal(being(t).statMod('int', 'curse'), -10);
    assert.ok(s.clilocs(t).includes(1112486) && s.clilocs(a).includes(1113077));
    assert.equal(being(t).speed, 'walk');
    // The splinter's bleeding: a wound two seconds later.
    const hits = t.hits;
    s.clock.advance(2100);
    assert.ok(t.hits < hits);
    s.clock.advance(2000);
    assert.equal(being(t).speed, 'normal');
    assert.ok(s.clilocs(t).includes(1112487));
  });

  test('Blood Drinker heals its wielder by what the bleeding draws', async () => {
    const { s, being, service, wear } = await world();
    const a = s.person(1, 'A', 30, 30);
    const t = s.person(2, 'T', 31, 30);
    wear(a, KATANA, 1, { bloodDrinker: 1 });
    a.hits = 10;
    const specials = service<Specials>('weapon-abilities');
    assert.equal(specials.beginBleed(being(a), being(t), false), true);
    const before = t.hits;
    s.clock.advance(2100);
    assert.equal(a.hits, 10 + (before - t.hits));
    assert.ok(s.clilocs(a).includes(1113606));
  });

  test('Battle Lust: heavy blows taken fuel it, a point in two seconds, one lost in six; harder blows for each foe', async () => {
    const { s, being, service, wear } = await world();
    const sa = service<SaProperties>('sa-properties');
    const p = s.person(1, 'P', 30, 30);
    const foe = s.person(2, 'F', 31, 30);
    wear(p, KATANA, 1, { battleLust: 1 });
    s.scripts.engine.harmed(being(p), being(foe));
    sa.harmed(being(p), 20, { physical: 100 }, being(foe));
    assert.equal(sa.lustOf(being(p)), 0, 'not heavy enough');
    sa.harmed(being(p), 30, { physical: 100 }, being(foe));
    assert.equal(sa.lustOf(being(p)), 1);
    assert.ok(s.clilocs(p).includes(1113748));
    sa.harmed(being(p), 30, { physical: 100 }, being(foe));
    assert.equal(sa.lustOf(being(p)), 1, 'not again within two seconds');
    s.clock.advance(2000);
    sa.harmed(being(p), 30, { physical: 100 }, being(foe));
    assert.equal(sa.lustOf(being(p)), 2);
    assert.equal(sa.lust(being(p), being(foe)), 2);
    s.clock.advance(4100);
    assert.equal(sa.lustOf(being(p)), 1);
    s.clock.advance(6000);
    assert.equal(sa.lustOf(being(p)), 0);
  });

  test('from Stygian Abyss, leech on every blow, up to its share; before it by chance', async () => {
    const { s, being, service, wear } = await world();
    const rules = service<Rules>('combat-rules');
    const a = s.person(1, 'A', 30, 30);
    const t = s.person(2, 'T', 31, 30);
    wear(a, KATANA, 1, { hitLeechHits: 100 });
    a.hits = 10;
    withLuck(0.999, () => rules.landed(being(a), being(t), being(a).weapon, 50));
    assert.equal(a.hits, 25, '0 to 15 of 50, at its most');
    a.hits = 10;
    withLuck(0, () => rules.landed(being(a), being(t), being(a).weapon, 50));
    assert.equal(a.hits, 10, 'nothing, at its least');
  });
});

describe('Throwing', () => {
  test('the three thrown weapons, as the catalogue has them', async () => {
    const { s, being, thrower, tooltip } = await world();
    for (const [graphic, best, strength, seconds] of [
      [BOOMERANG, 7, 25, 2.75],
      [CYCLONE, 9, 40, 3.25],
      [SOUL_GLAIVE, 11, 60, 4],
    ] as const) {
      const weapon = s.world.content.weapons.get(graphic);
      assert.equal(weapon?.skill, THROWING);
      assert.deepEqual(weapon?.ranged, { range: best, effect: graphic, ammo: 0 });
      assert.equal(weapon?.aos?.strength, strength);
      assert.equal(weapon?.aos?.ml?.seconds, seconds);
    }
    assert.deepEqual(s.world.content.weapons.get(CYCLONE)?.aos?.abilities, [
      'MovingShot',
      'InfusedThrow',
    ]);
    const t = thrower(1, 30);
    const lines = tooltip(being(t).weapon.thing!).map((line) => [line.cliloc, line.args]);
    assert.ok(
      lines.some(([cliloc]) => cliloc === 1112075),
      'skill required: throwing',
    );
    assert.ok(lines.some(([cliloc, args]) => cliloc === 1061169 && args === '7'));
  });

  test('nothing is used up, and the reach goes by strength', async () => {
    const { s, being, service, thrower, swing } = await world();
    const combat = service<Combat>('combat');
    const weak = thrower(1, 30, BOOMERANG, 60);
    const strong = thrower(2, 40, BOOMERANG, 140);
    assert.equal(combat.reachOf(being(weak), being(weak).weapon), 4);
    assert.equal(combat.reachOf(being(strong), being(strong).weapon), 7);
    const far = s.person(3, 'X', 46, 30);
    far.hits = far.hitsMax;
    swing(strong, far);
    assert.ok(far.hits < far.hitsMax, 'struck from six tiles');
    const out = s.person(4, 'Y', 36, 30);
    out.hits = out.hitsMax;
    swing(weak, out);
    assert.equal(out.hits, out.hitsMax, 'six tiles is beyond a weak arm');
    assert.ok(!s.told(strong).some((line) => /no arrows/.test(line)));
  });

  test('too close, or holding a shield, is a poorer throw; striking at a thrower with one the easier', async () => {
    const { s, being, service, wear, thrower } = await world();
    const rules = service<Rules>('combat-rules');
    const a = thrower(1, 30);
    a.skills[PARRYING] = 1000;
    const at = (x: number): Mobile => s.person(x, `B${x}`, x, 30);
    const chance = (target: Mobile): number =>
      rules.hitChance(being(a), being(target), being(a).weapon);
    const sweet = chance(at(35));
    assert.ok(Math.abs(chance(at(31)) - (sweet - 0.12)) < 1e-9, 'adjacent');
    assert.ok(Math.abs(chance(at(32)) - (sweet - 0.12)) < 1e-9, 'within its least');
    a.skills[SWORDS] = 1000;
    const b = at(36);
    const near = s.person(40, 'N', 31, 31);
    assert.ok(Math.abs(chance(near) - sweet) < 1e-9, 'Swordsmanship makes up the near miss');
    wear(a, METAL_SHIELD, 2);
    assert.ok(Math.abs(chance(b) - sweet * 0.88) < 1e-9, 'twelve per cent at a hundred Parrying');
    // Whoever strikes at a thrower with a shield in hand, the easier.
    const swordsman = s.person(50, 'S', 31, 31, { [SWORDS]: 100 });
    const against = rules.hitChance(being(swordsman), being(a), being(swordsman).weapon);
    a.skills[PARRYING] = 1200;
    const better = rules.hitChance(being(swordsman), being(a), being(swordsman).weapon);
    assert.ok(better < against, 'less of an opening at 120 Parrying');
  });

  test("a blow beyond the weapon's best reach loses 47 per cent", async () => {
    const { s, being, service, thrower } = await world();
    const rules = service<Rules>('combat-rules');
    const a = thrower(1, 30, BOOMERANG, 300);
    const near = s.person(2, 'N', 35, 30);
    const far = s.person(3, 'F', 39, 30);
    const blow = (t: Mobile): number =>
      withLuck(0.5, () => rules.blow(being(a), being(t), being(a).weapon));
    assert.equal(blow(far), Math.max(0, Math.floor((blow(near) * 53) / 100)));
  });

  test('Infused Throw: chaos harm, and held fast on foot', async () => {
    const { s, being, service, thrower, swing } = await world();
    const specials = service<Specials>('weapon-abilities');
    const a = thrower(1, 30, CYCLONE, 100);
    a.mana = a.manaMax = 100;
    const t = s.person(2, 'T', 34, 30);
    specials.choose(being(a), INFUSED_THROW);
    assert.equal(specials.chosen(being(a)), 'InfusedThrow');
    swing(a, t);
    assert.equal(a.mana, 75);
    assert.ok(s.clilocs(a).includes(1149563) && s.clilocs(t).includes(1149564));
    assert.equal(t.paralyzed, true);
  });

  test('Mystic Arc: energy harm, and on to another foe of the thrower; in an earlier era no move at all', async () => {
    const { s, being, service, thrower, swing } = await world();
    const specials = service<Specials>('weapon-abilities');
    const a = thrower(1, 30, BOOMERANG, 140);
    a.mana = a.manaMax = 100;
    const t = s.person(2, 'T', 33, 30);
    const other = s.person(3, 'O', 34, 32);
    being(other).setFighting(being(a));
    other.hits = other.hitsMax;
    specials.choose(being(a), MYSTIC_ARC);
    swing(a, t);
    assert.equal(a.mana, 75); // Twenty-five before High Seas (Publish 81 made it twenty).
    withLuck(0, () => s.clock.advance(500));
    assert.ok(other.hits < other.hitsMax, 'the arc struck the other');
    const ml = await world('ml');
    const b = ml.thrower(1, 30);
    ml.service<Specials>('weapon-abilities').choose(ml.being(b), MYSTIC_ARC);
    assert.equal(ml.service<Specials>('weapon-abilities').chosen(ml.being(b)), undefined);
  });

  test('Concussion Blow from Stygian Abyss: ten harm, and half the mana for six seconds, then not again for a while', async () => {
    const { s, being, service, thrower, swing } = await world();
    const specials = service<Specials>('weapon-abilities');
    const a = thrower(1, 30, BOOMERANG, 100);
    a.mana = a.manaMax = 100;
    const t = s.person(2, 'T', 34, 30);
    t.mana = t.manaMax = 100;
    specials.choose(being(a), CONCUSSION_BLOW);
    swing(a, t);
    assert.ok(s.clilocs(a).includes(1060165));
    assert.equal(t.mana, 50);
    s.clock.advance(6100);
    assert.ok(t.mana >= 100 - 1, `${t.mana} given back`);
    specials.choose(being(a), CONCUSSION_BLOW);
    swing(a, t);
    assert.ok(t.mana >= 99, 'spared a second drain so soon');
  });
});

describe("the gargoyles' arms", () => {
  test("the plate, stone and leather pieces, necklace and earrings have their numbers; the male's leather legs their own art", async () => {
    const { s } = await world();
    const { armor, resists } = s.world.content;
    assert.equal(armor.get(0x308), 40);
    assert.deepEqual(resists.get(0x308), { physical: 8, fire: 6, cold: 5, poison: 6, energy: 5 });
    assert.equal(armor.get(0x286), 40);
    assert.equal(armor.get(0x302), 13);
    assert.equal(armor.get(0x306), 13, "the male's legs");
    assert.equal(armor.get(0x305), 13, "the female's");
    for (const graphic of [0x4210, 0x4213, 0x4d0b]) {
      assert.equal(armor.get(graphic), 28);
      assert.deepEqual(resists.get(graphic), {
        physical: 1,
        fire: 2,
        cold: 2,
        poison: 2,
        energy: 3,
      });
    }
    assert.equal(armor.get(0x4d0a), 40, 'the stone amulet');
  });

  test('their arms are loot on Ter Mur only, and only from Stygian Abyss', async () => {
    const sa = await world('sa');
    const engine = sa.s.scripts.engine;
    const terMur = lootArms(engine, 5, true);
    assert.ok(terMur.weapon.includes(0x0903) && terMur.weapon.includes(0x0f61));
    assert.ok(terMur.ranged.includes(BOOMERANG) && terMur.ranged.includes(SOUL_GLAIVE));
    assert.ok(terMur.armour.includes(0x030a) && terMur.armour.includes(0x4213));
    // (Its shields are told from armour by the client's tiledata, which this test has none of.)
    assert.ok(terMur.jewel.includes(0x4212));
    const britannia = lootArms(engine, 0, true);
    assert.ok(!britannia.weapon.includes(0x0903) && !britannia.ranged.includes(BOOMERANG));
    assert.ok(!britannia.jewel.includes(0x4212));
    assert.ok(!lootArms(engine, 5, false).ranged.includes(BOOMERANG), "nor a treasure chest's");
    const ml = await world('ml');
    assert.ok(!lootArms(ml.s.scripts.engine, 5, true).weapon.includes(0x0903));
  });

  test("from Stygian Abyss a loot weapon's leech is held at what its speed allows", async () => {
    const { s } = await world();
    const magic = s.world.services.get('magic-items') as unknown as {
      enchant(thing: Thing, kind: string, magic: object, luck?: number, crafted?: boolean): void;
    };
    const box = s.world.items.create(0x0e75, { kind: 'world', map: 0, x: 40, y: 40, z: 0 });
    const katana = s.world.items.create(KATANA, {
      kind: 'container',
      parent: box.serial,
      x: 1,
      y: 1,
    });
    s.world.items.setData(katana, {
      props: { properties: { hitLeechHits: 100, hitLeechMana: 30, swingSpeed: 30 } },
    });
    const thing = s.scripts.thing(katana);
    magic.enchant(thing, 'weapon', { properties: 0, intensity: [0, 0] }, 0, true);
    assert.deepEqual(thing.data['properties'], {
      hitLeechHits: 48,
      hitLeechMana: 30,
      swingSpeed: 30,
    });
  });
});
