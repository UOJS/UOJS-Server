import { item, type ItemScript, type Thing } from '@uojs/server/scripting';
import { dressArtifact } from './_artifacts.ts';
import type { Artifact } from '../creatures/_paragon-artifacts.ts';
import type { TalismanState } from './_talismans.ts';
import type { Talismans } from './talismans.ts';
import { SPELLBOOK } from '../magic/spellbook.ts';

/**
 * The artifacts of Stygian Abyss's bosses, from that expansion on: each made
 * on the plain thing it is and given its name, colour and properties as it is
 * made, as any artifact is (game/items/_artifacts.ts). What is made on a
 * gargish thing (a gargish shield, kilt, legs or blade) is for gargoyles only,
 * as that thing is (game/people/race-equipment.ts); the Sign of Order and of Chaos and
 * the Standard of Chaos are each in a human's and a gargoyle's make.
 *
 * - The Stygian Dragon's own: Burning Amber, Draconi's Wrath, the Dragon Hide
 *   Shield, the Fallen Mystic's Spellbook (an empty book of Mysticism, a fey
 *   slayer), Life Syphon, the Sign of Order and Vampiric Essence.
 * - Medusa's own: Slither (a talisman, bound to its first wearer one time in
 *   fifty), the Ironwood Composite Bow she shoots with, Venom, the Petrified
 *   Snake, the Stone Dragon's Tooth and the deed of her floor (an add-on,
 *   game/housing/addons.ts). Her statue lies in her body one time in forty.
 * - The Slasher of Veils's own: the Claws of the Berserker, the Lavaliere,
 *   the Mangler, the Sign of Chaos and the Standard of Chaos.
 * - Navrey Night-Eyes's: Night Eyes and Tangle.
 * - Shared among them: the Axes of Fury, the Summoner's Kilt, Giant Steps,
 *   the Token of Holy Favor, the Blade of Battle, the Demon Bridle Ring, the
 *   Pillar of Strength, the Sword of Shattered Hopes and the Petrified Snake.
 */

type Own = Omit<Artifact, 'key' | 'graphic' | 'hues' | 'cliloc'> & { hue?: number };
const LASTING = 255;

function artifact(
  key: string,
  graphic: number,
  cliloc: number,
  own: Own,
  more: Partial<ItemScript> = {},
): ReturnType<typeof item> {
  const made: Artifact = { key, graphic, cliloc, hues: [own.hue ?? 0], ...own };
  return item(key, {
    graphic,
    since: 'sa',
    ...more,
    onCreate(thing) {
      dressArtifact(thing, made);
      thing.set('saArtifact', key);
      more.onCreate?.(thing);
    },
  });
}

const talismans = (thing: Thing): Talismans | undefined =>
  thing.engine.service<Talismans>('talismans');

/** The Claws of the Berserker's condition, drawn as they are made. */
export const CLAWS_CONDITION = [35, 60] as const;

/** Medusa's statue: one time in forty in her body, besides any artifact. */
export const MEDUSA_STATUE_CHANCE = 0.025;

/** The bosses' artifacts by boss: those that are theirs alone, and those they share with others. */
export const SA_BOSS_ARTIFACTS: Readonly<
  Record<string, { own: readonly string[]; shared: readonly string[] }>
> = {
  stygiandragon: {
    own: [
      'burning amber',
      'draconis wrath',
      'dragon hide shield',
      'fallen mystics spellbook',
      'life syphon',
      'gargish sign of order',
      'sign of order',
      'vampiric essence',
    ],
    shared: ['axes of fury', 'summoners kilt', 'giant steps', 'token of holy favor'],
  },
  medusa: {
    own: [
      'slither',
      'ironwood composite bow',
      'venom',
      'petrified snake',
      'stone dragons tooth',
      'medusa floor tile deed',
    ],
    shared: ['summoners kilt'],
  },
  slasherofveils: {
    own: [
      'claws of the berserker',
      'lavaliere',
      'mangler',
      'sign of chaos',
      'gargish sign of chaos',
      'gargish standard of chaos',
      'standard of chaos',
    ],
    shared: [
      'axes of fury',
      'blade of battle',
      'demon bridle ring',
      'petrified snake',
      'pillar of strength',
      'sword of shattered hopes',
      'summoners kilt',
    ],
  },
  navrey: { own: ['night eyes', 'tangle'], shared: [] },
};

/** Every one of them, and Medusa's statue. */
export const SA_ARTIFACT_KEYS: ReadonlySet<string> = new Set([
  ...Object.values(SA_BOSS_ARTIFACTS).flatMap(({ own, shared }) => [...own, ...shared]),
  'medusa statue',
]);

const SIGN_OF_ORDER: Own = {
  skillBonuses: { Chivalry: 10 },
  properties: { hitChance: 5, defendChance: 10, castSpeed: 1, castRecovery: 1 },
  baseResists: { physical: 1, fire: 0, cold: 5, poison: 5, energy: 0 },
  durability: LASTING,
};
const SIGN_OF_CHAOS: Own = {
  hue: 2075,
  properties: { soulCharge: 20, hitChance: 5, defendChance: 10, castSpeed: 1 },
  baseResists: { physical: 3, fire: 2, cold: 2, poison: 2, energy: 2 },
  durability: LASTING,
};
const STANDARD_OF_CHAOS: Own = {
  hue: 2209,
  properties: {
    hitHarm: 30,
    hitFireball: 20,
    hitLightning: 10,
    hitLowerDefend: 40,
    swingSpeed: 30,
    damageIncrease: -40,
    castSpeed: 1,
  },
  damageKinds: { chaos: 100 },
  durability: LASTING,
};

export default [
  // The Stygian Dragon's own.
  artifact('burning amber', 0x108a, 1114790, {
    hue: 1174,
    properties: { castRecovery: 3, regenMana: 2, dexBonus: 5 },
    resists: { fire: 20 },
  }),
  artifact('draconis wrath', 0x13ff, 1114789, {
    hue: 1177,
    properties: {
      eaterFire: 20,
      hitFireball: 60,
      hitChance: 15,
      damageIncrease: 50,
      useBestSkill: 1,
    },
    durability: LASTING,
  }),
  artifact('dragon hide shield', 0x4201, 1113532, {
    hue: 44,
    properties: { eaterFire: 20, regenHits: 2, defendChance: 10 },
    baseResists: { physical: 15, fire: 0, cold: 0, poison: 0, energy: -4 },
    durability: LASTING,
  }),
  artifact(
    'fallen mystics spellbook',
    0x2d9d,
    1113867,
    {
      hue: 687,
      skillBonuses: { Mysticism: 10 },
      properties: {
        lowerManaCost: 5,
        regenMana: 1,
        lowerReagentCost: 10,
        castRecovery: 1,
        castSpeed: 1,
        spellDamage: 10,
      },
      slayer: 'fey',
    },
    // A book of Mysticism as any is: it opens, and takes a mystic's scroll (game/magic/mysticism-items.ts).
    SPELLBOOK,
  ),
  artifact('life syphon', 0x8fe, 1113524, {
    hue: 1172,
    properties: {
      bloodDrinker: 1,
      hitHarm: 30,
      hitLeechHits: 100,
      hitsBonus: 10,
      swingSpeed: 25,
      damageIncrease: 50,
    },
    durability: LASTING,
  }),
  artifact('sign of order', 0x1bc4, 1113534, SIGN_OF_ORDER),
  artifact('gargish sign of order', 0x422a, 1113534, SIGN_OF_ORDER),
  artifact('vampiric essence', 0x1441, 1113873, {
    hue: 39,
    properties: {
      hitLeechHits: 100,
      hitHarm: 50,
      swingSpeed: 20,
      damageIncrease: 50,
      bloodDrinker: 1,
    },
    damageKinds: { cold: 100 },
    durability: LASTING,
  }),

  // Shared.
  artifact('axes of fury', 0x8fd, 1113517, {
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
    durability: LASTING,
  }),
  artifact('summoners kilt', 0x408, 1113540, {
    hue: 1266,
    properties: {
      manaBonus: 5,
      regenMana: 2,
      spellDamage: 5,
      castingFocus: 2,
      lowerManaCost: 8,
      lowerReagentCost: 10,
    },
    baseResists: { physical: 5, fire: 7, cold: 21, poison: 6, energy: 21 },
    durability: LASTING,
  }),
  artifact('giant steps', 0x28a, 1113537, {
    hue: 656,
    properties: { strBonus: 5, dexBonus: 5, hitsBonus: 5, regenHits: 2, damageIncrease: 10 },
    baseResists: { physical: 18, fire: 16, cold: 4, poison: 8, energy: 12 },
    durability: LASTING,
  }),
  artifact('token of holy favor', 0x1086, 1113652, {
    hue: 96,
    properties: {
      hitsBonus: 5,
      castRecovery: 2,
      castSpeed: 1,
      defendChance: 10,
      hitChance: 10,
      spellDamage: 4,
    },
    resists: { cold: 5, poison: 5 },
    durability: LASTING,
  }),
  artifact('blade of battle', 0x907, 1113525, {
    hue: 2045,
    properties: {
      hitLowerDefend: 40,
      battleLust: 1,
      hitChance: 15,
      defendChance: 10,
      swingSpeed: 25,
      damageIncrease: 50,
    },
    durability: LASTING,
  }),
  artifact('demon bridle ring', 0x108a, 1113651, {
    hue: 39,
    properties: {
      castRecovery: 2,
      castSpeed: 1,
      regenHits: 1,
      regenMana: 1,
      defendChance: 10,
      lowerManaCost: 4,
    },
    resists: { fire: 5 },
    durability: LASTING,
  }),
  artifact('pillar of strength', 0x4205, 1113533, {
    properties: { strBonus: 10, hitsBonus: 10, damageIncrease: 20 },
    baseResists: { physical: 10, fire: 0, cold: 0, poison: 1, energy: 0 },
    durability: LASTING,
  }),
  artifact('sword of shattered hopes', 0x90c, 1112770, {
    hue: 91,
    properties: { hitDispel: 25, splintering: 20, swingSpeed: 30, damageIncrease: 50 },
    resists: { fire: 15 },
    durability: LASTING,
  }),
  artifact('petrified snake', 0x906, 1113528, {
    hue: 460,
    properties: {
      eaterPoison: 20,
      hitMagicArrow: 30,
      hitLowerDefend: 30,
      swingSpeed: 30,
      damageIncrease: 50,
    },
    slayer: 'reptilian death',
    damageKinds: { poison: 100 },
    resists: { poison: 10 },
    durability: LASTING,
  }),

  // Medusa's own.
  artifact(
    'slither',
    0x2f5b,
    1114782,
    { hue: 0x587, properties: { hitsBonus: 10, regenHits: 2, defendChance: 10 } },
    {
      // A talisman that does nothing of itself, bound to its first wearer one time in fifty (talismans-items.ts).
      onUse: (thing, by) => talismans(thing)?.use(thing, by),
      onEquip: (thing, by) => talismans(thing)?.put(thing, by),
      onUnequip: (thing, by) => talismans(thing)?.takenOff(thing, by),
      onLook: (thing) => talismans(thing)?.look(thing),
      tooltip: (thing) => talismans(thing)?.tooltip(thing) ?? [],
      onCreate(thing) {
        const state: TalismanState = { maxCharges: 0, charges: 0, maxChargeTime: 0, chargeTime: 0 };
        if (0.02 > Math.random()) state.blessed = true;
        thing.set('talisman', state);
      },
    },
  ),
  artifact('ironwood composite bow', 0x26c2, 1113759, {
    hue: 1410,
    slayer: 'fey',
    properties: {
      hitFireball: 40,
      hitLowerDefend: 30,
      dexBonus: 5,
      swingSpeed: 25,
      damageIncrease: 45,
      velocity: 30,
    },
    durability: LASTING,
  }),
  artifact('venom', 0x1086, 1114783, {
    hue: 1371,
    properties: { castRecovery: 1, castSpeed: 2, spellDamage: 10 },
    resists: { poison: 20 },
  }),
  artifact('stone dragons tooth', 0x902, 1113523, {
    hue: 2407,
    properties: {
      swingSpeed: 10,
      damageIncrease: 50,
      regenHits: 3,
      hitMagicArrow: 40,
      hitLowerDefend: 30,
      eaterPoison: 10,
    },
    resists: { fire: 10 },
    damageKinds: { poison: 100 },
    durability: LASTING,
  }),
  // Her likeness in stone, a thing to set about a house.
  item('medusa statue', {
    name: 'Medusa',
    graphic: 0x40bc,
    since: 'sa',
    onCreate(thing) {
      thing.set('weight', 10);
      thing.set('artifact', true);
      thing.set('saArtifact', 'medusa statue');
    },
  }),

  // The Slasher of Veils's own.
  artifact(
    'claws of the berserker',
    0x27ab,
    1113758,
    {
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
    {
      // Of 35 to 60 condition, not the lasting 255 of the others.
      onCreate(thing) {
        const [least, most] = CLAWS_CONDITION;
        const hits = least + Math.floor(Math.random() * (most - least + 1));
        thing.set('hits', hits);
        thing.set('maxHits', hits);
      },
    },
  ),
  artifact('lavaliere', 0x1088, 1114843, {
    hue: 1194,
    properties: { eaterKinetic: 20, defendChance: 10, lowerManaCost: 10, lowerReagentCost: 20 },
    resists: { physical: 15 },
  }),
  artifact('mangler', 0xf5e, 1114842, {
    hue: 2001,
    properties: {
      hitLeechMana: 50,
      damageIncrease: 50,
      swingSpeed: 25,
      hitHarm: 50,
      useBestSkill: 1,
      hitLowerDefend: 30,
    },
    durability: LASTING,
  }),
  artifact('sign of chaos', 0x1bc3, 1113535, SIGN_OF_CHAOS),
  artifact('gargish sign of chaos', 0x4228, 1113535, SIGN_OF_CHAOS),
  artifact('standard of chaos', 0x26bf, 1113522, STANDARD_OF_CHAOS),
  artifact('gargish standard of chaos', 0x904, 1113522, STANDARD_OF_CHAOS),

  // Navrey Night-Eyes's.
  artifact('night eyes', 0x2fb8, 1114785, {
    hue: 26,
    properties: { nightSight: 1, defendChance: 10, castRecovery: 3 },
    baseResists: { physical: 10, fire: 10, cold: 10, poison: 10, energy: 10 },
    durability: LASTING,
  }),
  artifact('tangle', 0x153b, 1114784, {
    hue: 506,
    properties: { intBonus: 10, defendChance: 5, regenMana: 2 },
  }),
];
