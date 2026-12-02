/**
 * The shared and decorative artifacts a champion may give. A shared artifact is one of the
 * replicas several champions give; a decorative one is a tile, skull, web, stain or
 * statuette to set in a house. Each is in the same shape as a paragon's artifact
 * (game/creatures/_paragon-artifacts.ts). A monster statuette is one entry for each kind the champion
 * gives, made as that kind of statuette (game/items/statuettes-items.ts):
 * one that, locked down and turned on, cries out as someone passes, and that the
 * statuette dye tub colours.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the
 * scripts beside it.
 */

import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

export interface ChampionLoot {
  /** Its own, one of them at random where it has several (Stygian Abyss's champions). */
  unique?: readonly Artifact[];
  shared: readonly Artifact[];
  decorative: readonly Artifact[];
}

// Shared replicas.
const royalGuardSurvivalKnife: Artifact = {
  key: 'royal guard survival knife',
  cliloc: 1094918,
  graphic: 3780,
  hues: [0],
  properties: {
    spellChanneling: 1,
    luck: 140,
    enhancePotions: 25,
    useBestSkill: 1,
    lowerRequirements: 50,
  },
  durability: 150,
};
// It may give 3 to 5 hit points; here always the first, 3.
const theMostKnowledgePerson: Artifact = {
  key: 'the most knowledge person',
  cliloc: 1094893,
  graphic: 9860,
  hues: [279],
  properties: { hitsBonus: 3 },
  durability: 150,
};
const lieutenantOfTheBritannianRoyalGuard: Artifact = {
  key: 'lieutenant of the britannian royal guard',
  cliloc: 1094910,
  graphic: 5441,
  hues: [232],
  properties: { intBonus: 5, regenMana: 2, lowerReagentCost: 10 },
  durability: 150,
};
const oblivionsNeedle: Artifact = {
  key: 'oblivions needle',
  cliloc: 1094916,
  graphic: 3922,
  hues: [0],
  properties: {
    stamBonus: 20,
    hitChance: 20,
    defendChance: -20,
    damageIncrease: 40,
    hitLeechStam: 50,
  },
  durability: 150,
};
const aNecromancerShroud: Artifact = {
  key: 'a necromancer shroud',
  cliloc: 1094913,
  graphic: 7939,
  hues: [1109],
  baseResists: { cold: 5 },
  durability: 150,
};
const theRobeOfBritanniaAri: Artifact = {
  key: 'the robe of britannia ari',
  cliloc: 1094931,
  graphic: 0x2684,
  hues: [0x48b],
  baseResists: { physical: 10 },
  durability: 150,
};
const braveKnightOfTheBritannia: Artifact = {
  key: 'brave knight of the britannia',
  cliloc: 1094909,
  graphic: 5119,
  hues: [1150],
  properties: {
    swingSpeed: 30,
    damageIncrease: 35,
    hitLeechStam: 48,
    hitHarm: 26,
    hitLeechHits: 22,
  },
  damageKinds: { fire: 40, cold: 30, poison: 10, energy: 20 },
  durability: 150,
};
const djinnisRing: Artifact = {
  key: 'djinnis ring',
  cliloc: 1094927,
  graphic: 7945,
  hues: [0],
  properties: { intBonus: 5, spellDamage: 10, castSpeed: 2 },
  durability: 150,
};
const samaritanRobe: Artifact = {
  key: 'samaritan robe',
  cliloc: 1094926,
  graphic: 7939,
  hues: [675],
  baseResists: { physical: 5 },
  durability: 150,
};
// They may be of a level of 0 to 2 (name 1094894 + level, 2 + level intelligence); here always the first, 0.
const detectiveBoots: Artifact = {
  key: 'detective boots',
  cliloc: 1094894,
  graphic: 5899,
  hues: [1109],
  properties: { intBonus: 2 },
  durability: 150,
};
const embroideredOakLeafCloak: Artifact = {
  key: 'embroidered oak leaf cloak',
  cliloc: 1094901,
  graphic: 9860,
  hues: [1155],
  skillBonuses: { Stealth: 5 },
  durability: 150,
};
const gauntletsOfAnger: Artifact = {
  key: 'gauntlets of anger',
  cliloc: 1094902,
  graphic: 5140,
  hues: [667],
  properties: { hitsBonus: 8, regenHits: 2, defendChance: 10 },
  baseResists: { physical: 4, fire: 4, cold: 5, poison: 6, energy: 5 },
  durability: 150,
};
const captainJohnsHat: Artifact = {
  key: 'captain johns hat',
  cliloc: 1094911,
  graphic: 5915,
  hues: [1109],
  properties: { dexBonus: 8, nightSight: 1, hitChance: 15 },
  baseResists: { physical: 2, fire: 6, cold: 9, poison: 7, energy: 23 },
  skillBonuses: { Swordsmanship: 20 },
  durability: 150,
};

// The first six champions' own, one each (the Orc Chieftain Helm two ways, below).
const gladiatorsCollar: Artifact = {
  key: 'gladiators collar',
  cliloc: 1094917,
  graphic: 0x1413, // a plate gorget
  hues: [0x26d],
  properties: { hitsBonus: 10, hitChance: 10, mageArmour: 1 },
  baseResists: { physical: 18, fire: 18, cold: 17, poison: 18, energy: 16 },
  durability: 150,
};
const calm: Artifact = {
  key: 'calm',
  cliloc: 1094915,
  graphic: 0x143e, // a halberd
  hues: [0x2cb],
  properties: {
    spellChanneling: 1,
    swingSpeed: 20,
    damageIncrease: 50,
    hitLeechMana: 100,
    useBestSkill: 1,
  },
  durability: 150,
};
const crownOfTalKeesh: Artifact = {
  key: 'crown of tal keesh',
  cliloc: 1094903,
  graphic: 0x1540, // a bandana
  hues: [0x4f2],
  properties: { intBonus: 8, regenMana: 4, spellDamage: 10 },
  baseResists: { physical: 0, fire: 5, cold: 9, poison: 20, energy: 20 },
  durability: 150,
};
// It has either 30 hit points or 30% hit chance, an even chance of each.
const orcChieftainHelm = (bonus: 'hitsBonus' | 'hitChance'): Artifact => ({
  key: 'orc chieftain helm',
  cliloc: 1094924,
  graphic: 0x1f0b, // an orc helm
  hues: [0x2a3],
  properties: { luck: 100, regenHits: 3, [bonus]: 30 },
  baseResists: { physical: 23, fire: 1, cold: 23, poison: 3, energy: 5 },
  durability: 150,
});
const fangOfRactus: Artifact = {
  key: 'fang of ractus',
  cliloc: 1094892,
  graphic: 0x1401, // a kryss
  hues: [0x117],
  properties: {
    spellChanneling: 1,
    hitChance: 5,
    defendChance: 5,
    damageIncrease: 35,
    hitPoisonArea: 20,
  },
  resists: { poison: 15 },
  durability: 150,
};
const shroudOfDeceit: Artifact = {
  key: 'shroud of deceit',
  cliloc: 1094914,
  graphic: 0x144f, // a bone chest
  hues: [0x38f],
  properties: { regenHits: 3, mageArmour: 1 },
  baseResists: { physical: 11, fire: 6, cold: 18, poison: 15, energy: 13 },
  skillBonuses: { 'Resisting Spells': 10 },
  durability: 150,
};

// Stygian Abyss's, of the Abyssal Infernal and the Primeval Lich. Publish 60 (8 September 2009)
// names Death's Head, the Abyssal Blade, Banshee's Call, the Cast-Off Zombie Skin, the Channeler's
// Defender and the Token of Holy Favor among its new artifacts; the replicas beside them (Tongue of
// the Beast, the Royal Guard Investigator's Cloak, the Jade Armband, the Magical Door, the Mummified
// Corpse, 1112400 to 1112410), Wall of Hungry Mouths (1113722) and Protector of the Battle Mage
// (1113761) have words of the expansion's own too, before High Seas' (from 1114000).
const deathsHead: Artifact = {
  key: 'deaths head',
  cliloc: 1113526,
  graphic: 2307, // a disc mace
  hues: [1154],
  properties: {
    hitFatigue: 10,
    hitLightning: 45,
    hitLowerDefend: 30,
    swingSpeed: 20,
    damageIncrease: 45,
  },
  durability: 255,
};
const abyssalBlade: Artifact = {
  key: 'abyssal blade',
  cliloc: 1113520,
  graphic: 2304, // a stone war sword
  hues: [2404],
  properties: {
    hitManaDrain: 50,
    hitFatigue: 50,
    hitLeechHits: 60,
    hitLeechStam: 60,
    hitLeechMana: 60,
    swingSpeed: 20,
    damageIncrease: 60,
  },
  damageKinds: { chaos: 100 },
  durability: 255,
};
const tongueOfTheBeast: Artifact = {
  key: 'tongue of the beast',
  cliloc: 1112405,
  graphic: 7032, // a wooden kite shield
  hues: [153],
  properties: { spellChanneling: 1, regenStam: 3, regenMana: 3 },
  baseResists: { physical: 10, energy: 5 },
  durability: 150,
};
const wallOfHungryMouths: Artifact = {
  key: 'wall of hungry mouths',
  cliloc: 1113722,
  graphic: 7030, // a heater shield
  hues: [1034],
  properties: { eaterEnergy: 20, eaterPoison: 20, eaterCold: 20, eaterFire: 20 },
  baseResists: { physical: 5, fire: 1, cold: 0, poison: 0, energy: 0 },
  durability: 255,
};
const bansheesCall: Artifact = {
  key: 'banshees call',
  cliloc: 1113529,
  graphic: 2305, // a cyclone
  hues: [1266],
  properties: {
    hitHarm: 40,
    strBonus: 5,
    hitLeechHits: 45,
    swingSpeed: 30,
    damageIncrease: 50,
    velocity: 35,
  },
  damageKinds: { cold: 100 },
  durability: 255,
};
// Its 5% Increased Karma Loss is not a property here, and is left out.
const castOffZombieSkin: Artifact = {
  key: 'cast off zombie skin',
  cliloc: 1113538,
  graphic: 770, // gargish leather arms
  hues: [1893],
  properties: { lowerManaCost: 5, lowerReagentCost: 8 },
  baseResists: { physical: 13, fire: -2, cold: 17, poison: 18, energy: 6 },
  skillBonuses: { Necromancy: 5, 'Spirit Speak': 5 },
  durability: 255,
};
const channelersDefender: Artifact = {
  key: 'channelers defender',
  cliloc: 1113518,
  graphic: 2316, // a glass sword
  hues: [95],
  properties: {
    defendChance: 10,
    hitChance: 5,
    lowerManaCost: 5,
    swingSpeed: 20,
    castRecovery: 1,
    spellChanneling: 1,
    hitLowerAttack: 60,
  },
  damageKinds: { energy: 100 },
  durability: 255,
};
const tokenOfHolyFavor: Artifact = {
  key: 'token of holy favor',
  cliloc: 1113652,
  graphic: 0x1086, // a gold bracelet
  hues: [96],
  properties: {
    hitsBonus: 5,
    castRecovery: 2,
    castSpeed: 1,
    defendChance: 10,
    hitChance: 10,
    spellDamage: 4,
  },
  resists: { cold: 5, poison: 5 },
  durability: 255,
};
const protectorOfTheBattleMage: Artifact = {
  key: 'protector of the battle mage',
  cliloc: 1113761,
  graphic: 5068, // a leather tunic
  hues: [1159],
  properties: {
    lowerManaCost: 8,
    regenMana: 2,
    lowerReagentCost: 10,
    spellDamage: 5,
    castingFocus: 3,
  },
  baseResists: { physical: 10, fire: 16, cold: 10, poison: 8, energy: 8 },
  durability: 255,
};
const royalGuardInvestigatorsCloak: Artifact = {
  key: 'royal guard investigators cloak',
  cliloc: 1112409,
  graphic: 5397, // a cloak
  hues: [1163],
  skillBonuses: { Stealth: 20 },
  durability: 150,
};
const jadeArmband: Artifact = {
  key: 'jade armband',
  cliloc: 1112407,
  graphic: 0x1086, // a gold bracelet
  hues: [2126],
  properties: { hitChance: 10, defendChance: 10, swingSpeed: 5 },
  resists: { poison: 20 },
  durability: 150,
};
// It may be any of four doors (7905, 7914, 7923, 7932); here always the first.
const magicalDoor: Artifact = { key: 'magical door', cliloc: 1112410, graphic: 7905, hues: [0] };
const mummifiedCorpse: Artifact = {
  key: 'mummified corpse',
  cliloc: 1112400,
  graphic: 0x1c20,
  hues: [0],
};
const abyssalInfernalStatuette: Artifact = {
  key: 'abyssal infernal statuette',
  cliloc: 1113628,
  graphic: 0x4287,
  hues: [0],
  kind: 'abyssal infernal statuette',
};
const archDemonStatuette: Artifact = {
  key: 'arch demon statuette',
  cliloc: 1112411,
  graphic: 0x20d3,
  hues: [2021],
  kind: 'arch demon statuette',
};

// Decorations.
const lavaTile: Artifact = { key: 'lava tile', cliloc: 1024846, graphic: 4846, hues: [0] };
// It may be any of four graphics from 0x224E; here always the first.
const demonSkull: Artifact = { key: 'demon skull', cliloc: 1028782, graphic: 8782, hues: [0] };
// It may be any of 0x10D7, 0x10D8, 0x10DD; here always the first.
const web: Artifact = { key: 'web', cliloc: 1024311, graphic: 4311, hues: [0] };
const waterTile: Artifact = { key: 'water tile', cliloc: 1033422, graphic: 13422, hues: [0] };
const windSpirit: Artifact = { key: 'wind spirit', cliloc: 1094925, graphic: 7967, hues: [0] };
// It may be any of 0x3486, 0x348B, 0x03AE; here always the first.
const pier: Artifact = { key: 'pier', cliloc: 1033446, graphic: 13446, hues: [0] };
const swampTile: Artifact = { key: 'swamp tile', cliloc: 1032813, graphic: 12813, hues: [0] };
// It may be 0x1D95 or 0x1D94; here always the first.
const wallBlood: Artifact = { key: 'wall blood', cliloc: 1027573, graphic: 7573, hues: [0] };
const tatteredAncientMummyWrapping: Artifact = {
  key: 'tattered ancient mummy wrapping',
  cliloc: 1094912,
  graphic: 3617,
  hues: [2313],
};

// Monster statuettes, one for each kind (Items/Decorative/MonsterStatuette.cs).
const spiderStatuette: Artifact = {
  key: 'spider statuette',
  cliloc: 1029668,
  graphic: 9668,
  hues: [0],
  kind: 'spider statuette',
};
const ophidianArchMageStatuette: Artifact = {
  key: 'ophidian arch mage statuette',
  cliloc: 1029641,
  graphic: 9641,
  hues: [0],
  kind: 'ophidian arch mage statuette',
};
const ophidianWarriorStatuette: Artifact = {
  key: 'ophidian warrior statuette',
  cliloc: 1029645,
  graphic: 9645,
  hues: [0],
  kind: 'ophidian warrior statuette',
};
// A slime statuette takes a random slime hue, 2201 to 2224.
const slimeStatuette: Artifact = {
  key: 'slime statuette',
  cliloc: 1015246,
  graphic: 8424,
  hues: Array.from({ length: 24 }, (_, i) => 2201 + i),
  kind: 'slime statuette',
};

/** By champion creature kind: 'semidar', 'mephitis', 'rikktor', 'lord oaks', 'barracoon', 'neira', 'ilhenir', 'abyssal infernal', 'primeval lich'. */
export const CHAMPION_LOOT: Readonly<Record<string, ChampionLoot>> = {
  semidar: {
    unique: [gladiatorsCollar],
    shared: [royalGuardSurvivalKnife, theMostKnowledgePerson, lieutenantOfTheBritannianRoyalGuard],
    decorative: [lavaTile, demonSkull],
  },
  mephitis: {
    unique: [calm],
    shared: [oblivionsNeedle, aNecromancerShroud],
    decorative: [web, spiderStatuette],
  },
  rikktor: {
    unique: [crownOfTalKeesh],
    shared: [
      theMostKnowledgePerson,
      braveKnightOfTheBritannia,
      lieutenantOfTheBritannianRoyalGuard,
    ],
    // Each of these three is a third.
    decorative: [lavaTile, ophidianArchMageStatuette, ophidianWarriorStatuette],
  },
  'lord oaks': {
    unique: [orcChieftainHelm('hitsBonus'), orcChieftainHelm('hitChance')],
    shared: [
      royalGuardSurvivalKnife,
      djinnisRing,
      lieutenantOfTheBritannianRoyalGuard,
      samaritanRobe,
      detectiveBoots,
      theMostKnowledgePerson,
    ],
    decorative: [waterTile, windSpirit, pier],
  },
  barracoon: {
    unique: [fangOfRactus],
    shared: [embroideredOakLeafCloak, djinnisRing, detectiveBoots, gauntletsOfAnger],
    decorative: [swampTile, slimeStatuette],
  },
  neira: {
    unique: [shroudOfDeceit],
    shared: [aNecromancerShroud, captainJohnsHat, detectiveBoots],
    decorative: [wallBlood, tatteredAncientMummyWrapping],
  },
  // Stygian Abyss's champion of Bedlam: four replicas, and nothing to decorate a house (its list names a monster statuette of no kind).
  ilhenir: {
    shared: [
      aNecromancerShroud,
      lieutenantOfTheBritannianRoyalGuard,
      oblivionsNeedle,
      theRobeOfBritanniaAri,
    ],
    decorative: [],
  },
  // Stygian Abyss's champion of the Abyssal Lair.
  'abyssal infernal': {
    unique: [tongueOfTheBeast, deathsHead, wallOfHungryMouths, abyssalBlade],
    shared: [royalGuardInvestigatorsCloak, detectiveBoots, jadeArmband],
    decorative: [magicalDoor, abyssalInfernalStatuette, archDemonStatuette],
  },
  // Stygian Abyss's champion of the Lands of the Lich. Light's Rampart, which the emulators add to its
  // own, is left out: it is in none of the expansion's lists, and the words they give it are the
  // Jade Armband's (1112407).
  'primeval lich': {
    unique: [bansheesCall, castOffZombieSkin, channelersDefender],
    shared: [
      tokenOfHolyFavor,
      theMostKnowledgePerson,
      lieutenantOfTheBritannianRoyalGuard,
      protectorOfTheBattleMage,
    ],
    decorative: [mummifiedCorpse],
  },
};

/** What the Harrower may leave: its own robe, a replica it shares, and two things to set in a house. */
export const HARROWER_LOOT: Required<ChampionLoot> = {
  unique: [
    {
      key: 'acid proof robe',
      cliloc: 1095236,
      graphic: 0x1f03,
      hues: [0x455],
      baseResists: { fire: 4 },
      durability: 150,
    },
  ],
  shared: [theRobeOfBritanniaAri],
  decorative: [
    { key: 'evil idol', cliloc: 1095237, graphic: 0x1f18, hues: [0] },
    { key: 'skull pole', cliloc: 1028708, graphic: 0x2204, hues: [0] },
  ],
};
