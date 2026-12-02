import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { Being, Thing } from '../src/scripting/index.ts';
import type { EraKey } from '../src/world/eras.ts';
import type { Mobile } from '../src/world/mobile.ts';
import { bodyOfRace } from '../src/world/race.ts';
import { PROPERTY } from '../scripts/game/items/_properties.ts';
import {
  CLAWS_CONDITION,
  SA_ARTIFACT_KEYS,
  SA_BOSS_ARTIFACTS,
} from '../scripts/game/items/sa-artifacts.ts';
import { scene } from './support/scene.ts';

/** Stygian Abyss's bosses' artifacts: each as it is made, who may wear it, and its era. */

async function world(era: EraKey = 'sa') {
  const s = scene();
  s.world.setEra(era, { by: 'a test', backup: null });
  await s.scripts.load(null);
  assert.deepEqual(s.scripts.errors, []);
  const being = (m: Mobile): Being => s.scripts.being(m);
  const player = (serial: number, race: 'human' | 'gargoyle'): Mobile => {
    const m = s.person(serial, `P${serial}`, 50 + serial, 50);
    m.record.race = m.race = race;
    m.record.body = m.body = bodyOfRace(race, false);
    return m;
  };
  return { s, being, player };
}

type Want = {
  cliloc: number;
  graphic: number;
  hue: number;
  properties?: Record<string, number>;
  skills?: Record<string, number>;
  resists?: Record<string, number>;
  kinds?: Record<string, number>;
  slayer?: string;
  lasting?: boolean;
  gargish?: boolean;
};

const SIGN_OF_ORDER = { hitChance: 5, defendChance: 10, castSpeed: 1, castRecovery: 1 };
const SIGN_OF_CHAOS = { soulCharge: 20, hitChance: 5, defendChance: 10, castSpeed: 1 };
const STANDARD = {
  hitHarm: 30,
  hitFireball: 20,
  hitLightning: 10,
  hitLowerDefend: 40,
  swingSpeed: 30,
  damageIncrease: -40,
  castSpeed: 1,
};

const EXPECT: Record<string, Want> = {
  'burning amber': {
    cliloc: 1114790,
    graphic: 0x108a,
    hue: 1174,
    properties: { castRecovery: 3, regenMana: 2, dexBonus: 5 },
  },
  'draconis wrath': {
    cliloc: 1114789,
    graphic: 0x13ff,
    hue: 1177,
    properties: {
      eaterFire: 20,
      hitFireball: 60,
      hitChance: 15,
      damageIncrease: 50,
      useBestSkill: 1,
    },
    lasting: true,
  },
  'dragon hide shield': {
    cliloc: 1113532,
    graphic: 0x4201,
    hue: 44,
    properties: { eaterFire: 20, regenHits: 2, defendChance: 10 },
    resists: { physical: 15, energy: -4 },
    lasting: true,
    gargish: true,
  },
  'fallen mystics spellbook': {
    cliloc: 1113867,
    graphic: 0x2d9d,
    hue: 687,
    properties: {
      lowerManaCost: 5,
      regenMana: 1,
      lowerReagentCost: 10,
      castRecovery: 1,
      castSpeed: 1,
      spellDamage: 10,
    },
    skills: { Mysticism: 10 },
    slayer: 'fey',
  },
  'life syphon': {
    cliloc: 1113524,
    graphic: 0x8fe,
    hue: 1172,
    properties: {
      bloodDrinker: 1,
      hitHarm: 30,
      hitLeechHits: 100,
      hitsBonus: 10,
      swingSpeed: 25,
      damageIncrease: 50,
    },
    lasting: true,
    gargish: true,
  },
  'sign of order': {
    cliloc: 1113534,
    graphic: 0x1bc4,
    hue: 0,
    properties: SIGN_OF_ORDER,
    skills: { Chivalry: 10 },
    resists: { physical: 1, cold: 5, poison: 5 },
    lasting: true,
  },
  'gargish sign of order': {
    cliloc: 1113534,
    graphic: 0x422a,
    hue: 0,
    properties: SIGN_OF_ORDER,
    skills: { Chivalry: 10 },
    resists: { physical: 1, cold: 5, poison: 5 },
    lasting: true,
    gargish: true,
  },
  'vampiric essence': {
    cliloc: 1113873,
    graphic: 0x1441,
    hue: 39,
    properties: {
      hitLeechHits: 100,
      hitHarm: 50,
      swingSpeed: 20,
      damageIncrease: 50,
      bloodDrinker: 1,
    },
    kinds: { cold: 100 },
    lasting: true,
  },
  'axes of fury': {
    cliloc: 1113517,
    graphic: 0x8fd,
    hue: 33,
    properties: {
      hitFireball: 45,
      hitLowerDefend: 40,
      dexBonus: 5,
      defendChance: -15,
      hitChance: 20,
      damageIncrease: 45,
      swingSpeed: 30,
    },
    lasting: true,
    gargish: true,
  },
  'summoners kilt': {
    cliloc: 1113540,
    graphic: 0x408,
    hue: 1266,
    properties: {
      manaBonus: 5,
      regenMana: 2,
      spellDamage: 5,
      castingFocus: 2,
      lowerManaCost: 8,
      lowerReagentCost: 10,
    },
    resists: { physical: 5, fire: 7, cold: 21, poison: 6, energy: 21 },
    lasting: true,
    gargish: true,
  },
  'giant steps': {
    cliloc: 1113537,
    graphic: 0x28a,
    hue: 656,
    properties: { strBonus: 5, dexBonus: 5, hitsBonus: 5, regenHits: 2, damageIncrease: 10 },
    resists: { physical: 18, fire: 16, cold: 4, poison: 8, energy: 12 },
    lasting: true,
    gargish: true,
  },
  'token of holy favor': {
    cliloc: 1113652,
    graphic: 0x1086,
    hue: 96,
    properties: {
      hitsBonus: 5,
      castRecovery: 2,
      castSpeed: 1,
      defendChance: 10,
      hitChance: 10,
      spellDamage: 4,
    },
    lasting: true,
  },
  'blade of battle': {
    cliloc: 1113525,
    graphic: 0x907,
    hue: 2045,
    properties: {
      hitLowerDefend: 40,
      battleLust: 1,
      hitChance: 15,
      defendChance: 10,
      swingSpeed: 25,
      damageIncrease: 50,
    },
    lasting: true,
    gargish: true,
  },
  'demon bridle ring': {
    cliloc: 1113651,
    graphic: 0x108a,
    hue: 39,
    properties: {
      castRecovery: 2,
      castSpeed: 1,
      regenHits: 1,
      regenMana: 1,
      defendChance: 10,
      lowerManaCost: 4,
    },
    lasting: true,
  },
  'pillar of strength': {
    cliloc: 1113533,
    graphic: 0x4205,
    hue: 0,
    properties: { strBonus: 10, hitsBonus: 10, damageIncrease: 20 },
    resists: { physical: 10, fire: 0, cold: 0, poison: 1, energy: 0 },
    lasting: true,
    gargish: true,
  },
  'sword of shattered hopes': {
    cliloc: 1112770,
    graphic: 0x90c,
    hue: 91,
    properties: { hitDispel: 25, splintering: 20, swingSpeed: 30, damageIncrease: 50 },
    lasting: true,
    gargish: true,
  },
  'petrified snake': {
    cliloc: 1113528,
    graphic: 0x906,
    hue: 460,
    properties: {
      eaterPoison: 20,
      hitMagicArrow: 30,
      hitLowerDefend: 30,
      swingSpeed: 30,
      damageIncrease: 50,
    },
    kinds: { poison: 100 },
    slayer: 'reptilian death',
    lasting: true,
    gargish: true,
  },
  slither: {
    cliloc: 1114782,
    graphic: 0x2f5b,
    hue: 0x587,
    properties: { hitsBonus: 10, regenHits: 2, defendChance: 10 },
  },
  'ironwood composite bow': {
    cliloc: 1113759,
    graphic: 0x26c2,
    hue: 1410,
    properties: {
      hitFireball: 40,
      hitLowerDefend: 30,
      dexBonus: 5,
      swingSpeed: 25,
      damageIncrease: 45,
      velocity: 30,
    },
    slayer: 'fey',
    lasting: true,
  },
  venom: {
    cliloc: 1114783,
    graphic: 0x1086,
    hue: 1371,
    properties: { castRecovery: 1, castSpeed: 2, spellDamage: 10 },
  },
  'stone dragons tooth': {
    cliloc: 1113523,
    graphic: 0x902,
    hue: 2407,
    properties: {
      swingSpeed: 10,
      damageIncrease: 50,
      regenHits: 3,
      hitMagicArrow: 40,
      hitLowerDefend: 30,
      eaterPoison: 10,
    },
    kinds: { poison: 100 },
    lasting: true,
    gargish: true,
  },
  'claws of the berserker': {
    cliloc: 1113758,
    graphic: 0x27ab,
    hue: 1172,
    properties: {
      hitLightning: 45,
      hitLowerDefend: 50,
      battleLust: 1,
      castSpeed: 1,
      swingSpeed: 25,
      damageIncrease: 60,
    },
  },
  lavaliere: {
    cliloc: 1114843,
    graphic: 0x1088,
    hue: 1194,
    properties: { eaterKinetic: 20, defendChance: 10, lowerManaCost: 10, lowerReagentCost: 20 },
  },
  mangler: {
    cliloc: 1114842,
    graphic: 0xf5e,
    hue: 2001,
    properties: {
      hitLeechMana: 50,
      damageIncrease: 50,
      swingSpeed: 25,
      hitHarm: 50,
      useBestSkill: 1,
      hitLowerDefend: 30,
    },
    lasting: true,
  },
  'sign of chaos': {
    cliloc: 1113535,
    graphic: 0x1bc3,
    hue: 2075,
    properties: SIGN_OF_CHAOS,
    resists: { physical: 3, fire: 2, cold: 2, poison: 2, energy: 2 },
    lasting: true,
  },
  'gargish sign of chaos': {
    cliloc: 1113535,
    graphic: 0x4228,
    hue: 2075,
    properties: SIGN_OF_CHAOS,
    resists: { physical: 3, fire: 2, cold: 2, poison: 2, energy: 2 },
    lasting: true,
    gargish: true,
  },
  'standard of chaos': {
    cliloc: 1113522,
    graphic: 0x26bf,
    hue: 2209,
    properties: STANDARD,
    kinds: { chaos: 100 },
    lasting: true,
  },
  'gargish standard of chaos': {
    cliloc: 1113522,
    graphic: 0x904,
    hue: 2209,
    properties: STANDARD,
    kinds: { chaos: 100 },
    lasting: true,
    gargish: true,
  },
  'night eyes': {
    cliloc: 1114785,
    graphic: 0x2fb8,
    hue: 26,
    properties: { nightSight: 1, defendChance: 10, castRecovery: 3 },
    resists: { physical: 10, fire: 10, cold: 10, poison: 10, energy: 10 },
    lasting: true,
  },
  tangle: {
    cliloc: 1114784,
    graphic: 0x153b,
    hue: 506,
    properties: { intBonus: 10, defendChance: 5, regenMana: 2 },
  },
};

/** What jewels and weapons resist besides, on top of nothing. */
const ADDED: Record<string, Record<string, number>> = {
  'burning amber': { fire: 20 },
  'token of holy favor': { cold: 5, poison: 5 },
  'demon bridle ring': { fire: 5 },
  'sword of shattered hopes': { fire: 15 },
  'petrified snake': { poison: 10 },
  venom: { poison: 20 },
  'stone dragons tooth': { fire: 10 },
  lavaliere: { physical: 15 },
};

describe("Stygian Abyss's bosses' artifacts", () => {
  test('the lists: every key once in all, with the Medusa statue and the floor deed', () => {
    const listed = new Set(
      Object.values(SA_BOSS_ARTIFACTS).flatMap(({ own, shared }) => [...own, ...shared]),
    );
    assert.deepEqual(
      [...SA_ARTIFACT_KEYS].sort(),
      [...Object.keys(EXPECT), 'medusa floor tile deed', 'medusa statue'].sort(),
    );
    assert.equal(listed.size, SA_ARTIFACT_KEYS.size - 1, 'all but the statue are drawn');
    assert.deepEqual(Object.keys(SA_BOSS_ARTIFACTS).sort(), [
      'medusa',
      'navrey',
      'slasherofveils',
      'stygiandragon',
    ]);
    // Every property they have is one there is, and of no era after Stygian Abyss.
    for (const want of Object.values(EXPECT))
      for (const key of Object.keys(want.properties ?? {}))
        assert.ok(PROPERTY.has(key), `${key} is a property`);
  });

  test('each is made in Stygian Abyss as its script has it', async () => {
    const { s, being, player } = await world('sa');
    const hero = being(player(1, 'human'));
    const made = (key: string): Thing => {
      const one = hero.give(key, 1);
      assert.ok(one, `${key} is made`);
      return one;
    };
    for (const [key, want] of Object.entries(EXPECT)) {
      const one = made(key);
      assert.equal(one.kind, key);
      assert.equal(one.data['cliloc'], want.cliloc, `${key}: its name`);
      assert.equal(one.graphic, want.graphic, `${key}: its look`);
      assert.equal(one.hue, want.hue, `${key}: its colour`);
      assert.equal(one.data['artifact'], true, `${key}: an artifact`);
      assert.equal(one.data['saArtifact'], key);
      assert.deepEqual(one.data['properties'], want.properties, `${key}: its properties`);
      assert.deepEqual(one.data['skillBonuses'], want.skills, `${key}: its skills`);
      assert.deepEqual(one.data['damageKinds'], want.kinds, `${key}: what its blows are`);
      assert.equal(one.data['slayer'], want.slayer, `${key}: its slayer`);
      if (want.resists)
        for (const [kind, value] of Object.entries(want.resists))
          assert.equal(
            (one.arms?.resists as Record<string, number> | undefined)?.[kind] ?? 0,
            value,
            `${key}: ${kind}`,
          );
      if (ADDED[key]) assert.deepEqual(one.data['resists'], ADDED[key], `${key}: resists besides`);
      if (key !== 'claws of the berserker')
        assert.equal(one.data['maxHits'], want.lasting ? 255 : undefined, `${key}: its condition`);
      assert.equal(
        one.wearers.race,
        want.gargish ? 'gargoyle' : undefined,
        `${key}: ${want.gargish ? 'for gargoyles only' : 'not for gargoyles alone'}`,
      );
    }
    // The Claws of the Berserker are of 35 to 60 condition.
    for (let i = 0; i < 20; i++) {
      const claws = made('claws of the berserker');
      const hits = claws.data['maxHits'] as number;
      assert.ok(hits >= CLAWS_CONDITION[0] && hits <= CLAWS_CONDITION[1], `${hits}`);
      assert.equal(claws.data['hits'], hits);
    }
    // Slither is a talisman, bound to its first wearer only now and then.
    const slither = made('slither');
    const talisman = slither.data['talisman'] as Record<string, unknown>;
    assert.equal(talisman['maxCharges'], 0);
    assert.equal(talisman['summoner'], undefined);
    // The Fallen Mystic's Spellbook is an empty book of Mysticism.
    assert.equal(s.scripts.engine.spellsIn(made('fallen mystics spellbook')).length, 0);
    // Medusa's floor is a deed of an add-on of five tiles by five; her statue a thing of stone.
    const deed = made('medusa floor tile deed');
    assert.equal(deed.name, 'Medusa Floor deed');
    const statue = made('medusa statue');
    assert.equal(statue.graphic, 0x40bc);
    assert.equal(statue.name, 'Medusa');
    assert.equal(statue.data['weight'], 10);
  });

  test('the gargish ones are for gargoyles only, the others not for them', async () => {
    const { s, being, player } = await world('sa');
    const human = player(1, 'human');
    const gargoyle = player(2, 'gargoyle');
    // Strong enough for any shield: it is who may wear what that is asked here, not the strength it asks.
    for (const one of [human, gargoyle]) one.str = 100;
    const may = (who: Mobile, key: string): string | undefined => {
      const one = being(human).give(key, 1)!;
      return s.world.forbidden?.('equip', who, s.world.items.get(one.serial)!);
    };
    for (const key of ['gargish sign of order', 'gargish sign of chaos', 'summoners kilt']) {
      assert.equal(may(human, key), 'Only gargoyles can wear this.', key);
      assert.equal(may(gargoyle, key), undefined, key);
    }
    for (const key of ['sign of order', 'sign of chaos', 'standard of chaos', 'tangle']) {
      assert.equal(may(human, key), undefined, key);
      assert.equal(may(gargoyle, key), "Gargoyles can't wear this.", key);
    }
    // Jewels every people wears.
    assert.equal(may(gargoyle, 'venom'), undefined);
    assert.equal(may(human, 'venom'), undefined);
  });

  test('none of them before Stygian Abyss', async () => {
    const { being, player } = await world('ml');
    const hero = being(player(1, 'human'));
    for (const key of SA_ARTIFACT_KEYS) assert.equal(hero.give(key, 1), undefined, key);
  });
});
