import type { EraKey, Thing } from '@uojs/server/scripting';
import {
  LEATHERS,
  METALS,
  WOODS,
  materialNamed,
  materialOf,
  runicOf,
} from '../../crafting/_materials.ts';
import { ITEM_SET, SET_OF_PIECE } from '../../items/_item-sets.ts';
import { RARE_FISH } from '../../skills/_sea-fish.ts';
import { CLEANUP_STEALABLES, STEALABLE_REGIONS } from '../stealable-artifacts/_data.ts';

/**
 * Clean Up Britannia's numbers (index.ts says what is done with
 * them): what each thing thrown away is worth, and the rewards.
 *
 * What things are worth, as the game had it by the end of High Seas: the
 * game's table of Publish 72 (21 September 2011), with Publish 83's (12
 * September 2013) where that publish gave a thing anew (lava rock 250 not
 * 500, the Horn of Plenty 1,000, the armour sets of Mondain's Legacy 1,000
 * a piece, refinements 50 a level, a rare fish of High Seas 5 a stone and a
 * legendary one 10, a talisman 10, the stone pavers and footwear and geodes
 * 250) and gold and bank checks, which Publish 72 names ("Gold and Bank
 * Checks") at a hundredth of a point a coin:
 *
 * - An artifact, by its name in the client's words (`cliloc` in its data):
 *   the virtue artifacts 1,500, the Doom and Tokuno majors 5,500 and 2,500,
 *   Stygian Abyss's 5,000, the replicas 5,000, the minor ones 100, and so on.
 * - A plain thing by its kind or look: ingots by their metal (iron a tenth,
 *   valorite ten), boards by their wood, leather by its kind, gems a third
 *   of a point (Stygian Abyss's 25), arrows and bolts a twentieth, scales a
 *   tenth; a pile is worth its amount of them.
 * - A runic tool by its uses and material (a dull copper hammer five a use,
 *   valorite 8,000; spined kits ten, barbed 400); a power scroll by its
 *   value (105: 50, 110: 100, 115: 500, 120: 2,500); a scroll of
 *   transcendence twenty a point; bait ten a use; a treasure map by its
 *   level (25 for the youngest to 1,000 for the sixth and seventh); a
 *   message in a bottle or an SOS 100, an ancient SOS 2,500; Pigments of
 *   Tokuno 500 a use.
 * - Arms, armour and jewels a crafter makes (what is in its first
 *   resource, by its material: a tenth of a point a piece of iron or plain
 *   leather, more for the coloured), and a thirtieth of a point more for
 *   every point of its magic's weight as Imbuing reckons it.
 * - Anything from a wreck worth less than 100 is worth 100.
 * - Vice vs Virtue's things nothing.
 *
 * From Endless Journey, Publish 105's (18 June 2019, "Cleanup Britannia
 * Update": "Loads of new items were added to Cleanup Britannia for turn-in")
 * where this server has the thing it names (`EJ_BY_KIND` and the rest below),
 * in place of what it was worth before: Shadowguard's artifacts 5,000, the
 * stealables that had no points 750, counterfeit platinum 150, the Artisan
 * Festival's rewards and a crafter's talisman 100, the anniversary cards and
 * bags 20 or 30, and so on down to the reagents at three hundredths.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** Artifacts and other things named by the client's words, by that number: what each is worth. */
export const BY_CLILOC: ReadonlyMap<number, number> = new Map([
  [1149955, 500], // Large Fishing Net
  [1149958, 500], // Antique Wedding Dress
  [1149957, 500], // Bronzed Armor of the Valkyrie
  [1096489, 1], // a crab or lobster
  [1149960, 500], // Kelp Woven Leggings
  [1063451, 2500], // Fabled Fishing Net
  [1151166, 250], // lava rock (Publish 83)
  [1149961, 500], // Runed Driftwood Bow
  [1150016, 10], // a small piece of blackrock
  [1060860, 2750], // Legacy of the Dread Lord
  [1061110, 2750], // The Taskmaster
  [1079532, 1500], // Tenth Anniversary Sculpture
  [1079525, 1500], // Ankh Pendant
  [1079791, 1500], // Dragon's End
  [1079790, 1500], // Jaana's Staff
  [1079789, 1500], // Katrina's Crook
  [1079793, 1500], // Lord Blackthorn's Exemplar
  [1079792, 1500], // Sentinel's Guard
  [1075191, 1500], // Arms of Compassion
  [1075190, 1500], // Breastplate of Justice
  [1075238, 1500], // Gauntlets of Valor
  [1075189, 1500], // Gorget of Honesty
  [1075237, 1500], // Helm of Spirituality
  [1075193, 1500], // Legs of Honor
  [1075194, 1500], // Sollerets of Sacrifice
  [1063489, 100], // Gold Bricks
  [1070638, 100], // Alchemist's Bauble
  [1063481, 100], // Arctic Death Dealer
  [1063486, 100], // Blaze of Death
  [1063473, 100], // Burglar's Bandana
  [1063472, 100], // Cavorting Club
  [1063482, 100], // Enchanted Titan Leg Bone
  [1063480, 100], // Gwenno's Harp
  [1063479, 100], // Iolo's Lute
  [1063469, 100], // Luna Lance
  [1063475, 100], // Night's Kiss
  [1063485, 100], // Nox Ranger's Heavy Crossbow
  [1070637, 100], // Polar Bear Mask
  [1063471, 100], // Violet Courage
  [1070690, 100], // Gloves of the Pugilist
  [1070854, 100], // Pixie Swatter
  [1070853, 100], // Wrath of the Dryad
  [1070692, 100], // Staff of Power
  [1070691, 100], // Orcish Visage
  [1070636, 100], // Bow of the Juka King
  [1112401, 100], // Creeping Vine
  [1116234, 100], // Forged Pardon
  [1116230, 500], // Mana Phasing Orb
  [1116231, 100], // Runed Sash of Warding
  [1116232, 100], // Surge Shield
  [1070817, 100], // Heart of the Lion
  [1070693, 100], // Shield of Invulnerability
  [1075047, 100], // Aegis of Grace
  [1075033, 100], // Blade Dance
  [1075034, 100], // Bloodwood Spirit
  [1075030, 100], // Bonesmasher
  [1075032, 100], // Boomstick
  [1075039, 100], // Brightsight Lenses
  [1075041, 100], // Fey Leggings
  [1075045, 100], // Flesh Ripper
  [1075037, 100], // Helm of Swiftness
  [1075048, 100], // Pads of the Cu Sidhe
  [1075038, 100], // Quiver of Rage
  [1075040, 100], // Quiver of the Elements
  [1075036, 100], // Raed's Glory
  [1075049, 100], // Righteous Anger
  [1075082, 100], // Robe of the Eclipse
  [1075042, 100], // Robe of the Equinox
  [1075046, 100], // Soul Seeker
  [1075029, 100], // Talon Bite
  [1075035, 100], // Totem of the Void
  [1075044, 100], // Wildfire Bow
  [1075031, 100], // Windsong
  [1075043, 100], // Crimson Cincture
  [1075089, 100], // Dread Flute
  [1072092, 100], // Dread's Revenge
  [1072115, 100], // Melisande's Corroded Hatchet
  [1075004, 100], // An Albino Squirrel Imprisoned in a Crystal
  [1074475, 100], // Grizzled Mare Statuette
  [1072084, 100], // Paroxysmus Swamp Dragon Statuette
  [1072080, 100], // Scepter of the Chief
  [1075096, 100], // Crystalline Ring
  [1074493, 100], // Mark of Travesty
  [1075091, 100], // An Imprisoned Dog
  [1070922, 100], // Ancient Farmer's Kasa
  [1070926, 100], // Ancient Samurai Do
  [1071014, 100], // Ancient Urn
  [1070921, 100], // Arms of Tactical Excellence
  [1070919, 100], // Black Lotus Hood
  [1070937, 100], // Chest of Heirlooms
  [1070920, 100], // Daimyo's Helm
  [1070917, 100], // Demon Forks
  [1070915, 100], // The Destroyer
  [1070914, 100], // Dragon Nunchaku
  [1070913, 100], // Exiler
  [1070927, 100], // Flute of Renewal
  [1070924, 100], // Gloves of the Sun
  [1070918, 100], // Hanzo's Bow
  [1071015, 100], // Honorable Swords
  [1070925, 100], // Legs of Stability
  [1070912, 100], // Peasant's Bokuto
  [1070916, 100], // Pilfered Dancer Fans
  [1070934, 100], // Tome of Enlightenment
  [1113520, 5000], // Abyssal Blade
  [1113517, 5000], // Axes of Fury
  [1113529, 5000], // Banshee's Call
  [1113525, 5000], // Blade of Battle
  [1114790, 5000], // Burning Amber
  [1113538, 5000], // Cast-off Zombie Skin
  [1113518, 5000], // Channeler's Defender
  [1113758, 5000], // Claws of the Berserker
  [1113526, 5000], // Death's Head
  [1113651, 5000], // Demon Bridle Ring
  [1113532, 5000], // Dragon Hide Shield
  [1114789, 5000], // Draconi's Wrath
  [1113867, 5000], // Fallen Mystic's Spellbook
  [1113537, 5000], // Giant Steps
  [1113759, 5000], // Ironwood Composite Bow
  [1114843, 5000], // Lavaliere
  [1113524, 5000], // Life Syphon
  [1114842, 5000], // Mangler
  [1114785, 5000], // Night Eyes
  [1113528, 5000], // Petrified Snake
  [1113533, 5000], // Pillar of Strength
  [1113761, 5000], // Protector of the Battle Mage
  [1113703, 500], // Shroud of the Condemned
  [1113534, 5000], // Sign of Order
  [1113535, 5000], // Sign of Chaos
  [1114782, 5000], // Slither
  [1113522, 5000], // Standard of Chaos
  [1113523, 5000], // Stone Dragon's Tooth
  [1112770, 5000], // Sword of Shattered Hopes
  [1113540, 5000], // Summoner's Kilt
  [1114784, 5000], // Tangle
  [1113652, 5000], // Token of Holy Favor
  [1113873, 5000], // Vampiric Essence
  [1114783, 5000], // Venom
  [1113722, 5000], // Wall of Hungry Mouths
  [1070966, 2500], // Darkened Sky
  [1070969, 2500], // Kasa of the Raj-in
  [1070968, 2500], // Rune Beetle Carapace
  [1070970, 2500], // Stormgrip
  [1070964, 2500], // Sword of the Stampede
  [1070963, 2500], // Swords of Prosperity
  [1070967, 2500], // The Horselord
  [1070971, 2500], // Tome of Lost Knowledge
  [1070965, 2500], // Wind's Edge
  [1061090, 5500], // The Dryad Bow
  [1061104, 5500], // Ring of the Elements
  [1061101, 5500], // Arcane Shield
  [1061601, 5500], // Serpent's Fang
  [1061105, 5500], // Ornament of the Magician
  [1061596, 5500], // Bone Crusher
  [1061095, 5500], // Ornate Crown of the Harrower
  [1061595, 5500], // Hunter's Headdress
  [1061289, 5500], // Divine Countenance
  [1061103, 5500], // Bracelet of Health
  [1061602, 5500], // Aegis
  [1061106, 5500], // Axe of the Heavens
  [1061096, 5500], // Helm of Insight
  [1061111, 5500], // Frostbringer
  [1061600, 5500], // Staff of the Magi
  [1061248, 5500], // The Dragon Slayer
  [1061109, 5500], // Breath of the Dead
  [1061097, 5500], // Holy Knight's Breastplate
  [1061099, 5500], // Tunic of Fire
  [1061598, 5500], // Shadow Dancer Leggings
  [1061094, 5500], // Voice of the Fallen King
  [1061108, 5500], // The Berserker's Maul
  [1061597, 5500], // Hat of the Magi
  [1061088, 5500], // Blade of Insanity
  [1061594, 5500], // Jackal's Collar
  [1072937, 35], // Pendant of the Magi
  [1094912, 5000], // Tattered Ancient Mummy Wrapping (a replica)
  [1094925, 5000], // Wind Spirit
  [1094902, 5000], // Gauntlets of Anger
  [1094913, 5000], // A Necromancer Shroud
  [1094911, 5000], // Captain John's Hat
  [1094894, 5000], // Detective Boots
  [1094901, 5000], // Embroidered Oak Leaf Cloak
  [1112407, 5000], // Jade Armband
  [1094910, 5000], // Lieutenant of the Britannian Royal Guard
  [1112410, 5000], // Magical Door
  [1112409, 5000], // Royal Guard Investigator's Cloak
  [1094926, 5000], // Samaritan Robe
  [1094893, 5000], // The Most Knowledge Person
  [1094931, 5000], // The Robe of Britannia "Ari"
  [1094927, 5000], // Djinni's Ring
  [1094909, 5000], // Brave Knight of the Britannia
  [1094916, 5000], // Oblivion's Needle
  [1094918, 5000], // Royal Guard Survival Knife
  [1153526, 5000], // Asclepius
  [1153523, 5000], // Bracers of Alchemical Devastation
  [1153524, 5000], // Hygieia's Amulet
  [1153521, 5000], // Scroll of Valiant Commendation
  [1074281, 25], // a pet parrot
  [1149779, 250], // Corgul's Handbook on Mysticism
  [1113638, 250], // a dusty pillow
  [1072093, 1000], // an eternally corrupt tree
  [1149954, 500], // a grape vine
  [1074676, 20], // Grobu's Fur
  [1077666, 2], // Jockles' Quicksword
  [1072088, 1000], // the mangled head of Dreadhorn
  [1112811, 100], // a power crystal
  [1074560, 10], // a recipe scroll
  [1112774, 100], // a tasty treat
  [1112991, 200], // a tattered ancient scroll
  [1077693, 2], // Tunic of Guarding
  [1112903, 1000], // an undead gargoyle horn
  [1112992, 200], // an untranslated ancient tome
  [1075088, 1000], // a tainted mushroom
  [1113348, 75], // lodestone (Publish 83)
  [1113332, 75], // fey wings (Publish 83)
  [1074812, 3], // a stout whip (Publish 83)
]);

/** Things of a scripted kind, by kind, as Publish 83 names them where it does. */
export const BY_KIND: Readonly<Record<string, number>> = {
  'slith eye': 500,
  'kepetch wax': 500,
  'vile tentacles': 75,
  'plant clippings': 1,
  talisman: 10,
  'geode south': 250,
  'geode east': 250,
  'stone paver': 250,
  'stone footwear': 250,
  'white cloth dye tub': 300,
  'champion skull': 1000,
  'golden skull': 1000,
  'medusa blood': 1000,
  'tribal berry': 10,
  'bag of sending': 250,
  lockpick: 0.1,
  'message in a bottle': 100,
  // The peerless bosses' trophies, named in words here rather than by number.
  'albino squirrel imprisoned in crystal': 100,
  'grizzled mare statuette': 100,
  'imprisoned dog': 100,
  'paroxysmus swamp dragon statuette': 100,
  'tainted mushroom': 1000,
  'mangled head of dreadhorn': 1000,
  'eternally corrupt tree': 1000,
  'pet parrot': 25,
  'grobus fur': 20,
  'stout whip': 3,
  'jockles quicksword': 2,
  'tunic of guarding': 2,
  'creeping vine': 100,
  'dusty pillow': 250,
  'power crystal': 100,
  // The dungeons' stealable artifacts, by their rarity (game/features/stealable-artifacts/_data.ts).
  ...CLEANUP_STEALABLES,
};

/** Plain things by their look, whatever their colour, each one of a pile. */
export const BY_GRAPHIC: ReadonlyMap<number, number> = new Map([
  [0xeed, 0.01], // gold
  [0xf25, 0.3], // amber
  [0xf15, 0.3], // citrine
  [0xf13, 0.3], // ruby
  [0xf18, 0.3], // tourmaline
  [0xf16, 0.3], // amethyst
  [0xf10, 0.3], // emerald
  [0xf11, 0.3], // sapphire
  [0xf0f, 0.3], // star sapphire
  [0xf26, 0.3], // diamond
  [0x3198, 25], // blue diamond
  [0x3197, 25], // fire ruby
  [0x3194, 25], // perfect emerald
  [0x3192, 25], // dark sapphire
  [0x3193, 25], // turquoise
  [0x3195, 25], // ecru citrine
  [0x3196, 25], // white pearl
  [0x318f, 1.6], // bark fragment
  [0x3191, 2], // luminescent fungi
  [0x2f5f, 3], // switch
  [0x3190, 6], // parasitic plant
  [0x3199, 62], // brilliant amber
  [0xf3f, 0.05], // arrow
  [0x1bfb, 0.05], // bolt
  [0x26b4, 0.1], // scales
  [0xf0e, 0.25], // an empty bottle
  [0x1875, 0.1], // fur
  [0x170d, 2], // sandals
  [0x1ea8, 50], // a clockwork assembly
  [0xf90, 1], // dead wood
  [0x14fc, 0.1], // lockpick
  [0x14fb, 0.1], // lockpicks
]);

/** A pile of a material, by the material: an ingot, a board or a piece of leather. Plain iron, wood and leather first. */
export const MATERIAL_POINTS: Readonly<Record<string, number>> = {
  iron: 0.1,
  'dull copper': 0.5,
  'shadow iron': 0.75,
  copper: 1,
  bronze: 1.5,
  golden: 2.5,
  agapite: 5,
  verite: 8.5,
  valorite: 10,
  wood: 0.05,
  oak: 0.1,
  ash: 0.25,
  yew: 0.5,
  heartwood: 1,
  bloodwood: 2,
  frostwood: 3,
  leather: 0.1,
  spined: 0.5,
  horned: 1,
  barbed: 2,
};
const INGOTS = [0x1bf2, 0x1bef];
const BOARDS = [0x1bd7, 0x1bda];
const LEATHER = [0x1081, 0x1082];

/** What a made thing's material counts for, a piece of its first resource: the game's own numbers. */
export const CRAFTED_MATERIAL: Readonly<Record<string, number>> = {
  'dull copper': 0.47,
  'shadow iron': 0.73,
  copper: 1,
  bronze: 1.47,
  golden: 2.5,
  agapite: 5,
  verite: 8.5,
  valorite: 10,
  spined: 0.5,
  horned: 1,
  barbed: 2,
  oak: 0.17,
  ash: 0.33,
  yew: 0.67,
  heartwood: 1,
  bloodwood: 2.17,
  frostwood: 3.17,
};
const CRAFTED_PLAIN = 0.1;

/** A runic tool's worth a use, by its material. */
export const RUNIC_POINTS: Readonly<Record<string, number>> = {
  'dull copper': 5,
  'shadow iron': 10,
  copper: 25,
  bronze: 100,
  golden: 250,
  agapite: 1000,
  verite: 4000,
  valorite: 8000,
  spined: 10,
  horned: 100,
  barbed: 400,
};
export const POWER_SCROLL_POINTS: Readonly<Record<number, number>> = {
  105: 50,
  110: 100,
  115: 500,
  120: 2500,
};
/** A treasure map by its level: the youngest (0) to the seventh. */
export const MAP_POINTS: readonly number[] = [25, 50, 100, 250, 500, 750, 1000, 1000];
/** From Endless Journey, a map of Publish 105's five levels: Stash (1) to Trove (5); a youthful one (0) as before. */
export const EJ_MAP_POINTS: readonly number[] = [25, 50, 100, 250, 750, 1000];
/** The armour sets of Mondain's Legacy that Publish 83 names, at 1,000 a piece. */
export const SET_PIECE_POINTS = 1000;
const NAMED_SETS = [
  'hunter',
  'mage',
  'paladin',
  'assassin',
  'necromancer',
  'myrmidon',
  'acolyte',
  'marksman',
  'juggernaut',
  'grizzle',
];
/** What a wreck's things are worth at the least, unless blessed. */
export const SHIPWRECKED_LEAST = 100;

/** What a valuation asks of the world: a made thing's first resource, and its magic's weight. */
export interface Appraiser {
  /** How many of its first resource a crafter's recipe of this look takes, if one makes it. */
  firstResource(graphic: number): number | undefined;
  /** Its magic's weight, as Imbuing reckons it. */
  weightOf(thing: Thing): number;
  /** A thing of Vice vs Virtue's. */
  isVvVItem(thing: Thing): boolean;
  /** Whether the world is of an expansion or later; none, and it is of none after High Seas. */
  atLeast?(era: EraKey): boolean;
}

// ---- Endless Journey's, Publish 105's ------------------------------------------------------

/** Publish 105's, by kind, of what this server has: each one of a pile. */
export const EJ_BY_KIND: Readonly<Record<string, number>> = {
  'death certificate': 30,
  'green marble fireplace deed': 100,
  'blue marble fireplace deed': 100,
  'gold marble fireplace deed': 100,
  'marble fireplace': 100,
  'steam powered beverage maker': 100,
  grinder: 100,
  // The 17th anniversary's marble bar.
  'marble bar countertop': 100,
  'marble bar countertop cabinet': 100,
  'marble bar sink': 100,
  'mannequin deed': 75, // Mannequin Deeds (2015 Christmas)
  'boat paint': 70,
  'permanent boat paint': 70,
  'boat paint remover': 70,
  'anniversary plate': 50, // the 18th anniversary's commemorative plate
  'enchanted timepiece': 50, // the 18th anniversary's Sun Dial
  'bar sign': 50,
  'potted coffee plant': 50,
  'buffet table deed': 50,
  'formal dining table deed': 50,
  'ancient clay vase': 40,
  'hunting permit': 40,
  'holiday bells': 25,
  'holiday ribbon': 25,
  'firefly garland': 25,
  'power scroll book': 20,
  'personal telescope': 15, // the 21st anniversary's telescope
  'parrot perch': 15, // A Deed from a Parrot Perch
  'melisandes fermented wine': 15, // Explosive Liquor from Lady M
  'brass orrery': 15,
  'mirror of purification': 15,
  'counterfeit platinum': 150,
  'rough meteorite': 10,
  'plague beast gland': 10, // the Healthy Gland of a Plague Beast
  'coils fang': 10,
  'mastery primer': 10,
  'inoperative automaton head': 10,
  phylactery: 10, // the Elemental Titans' soul trapped in a phylactery
  'runic atlas': 5,
  runebook: 1,
  'goza mat east deed': 1,
  'goza mat south deed': 1,
  'square goza mat east deed': 1,
  'square goza mat south deed': 1,
  'brocade goza mat east deed': 1,
  'brocade goza mat south deed': 1,
  'brocade square goza mat east deed': 1,
  'brocade square goza mat south deed': 1,
};
/** Publish 105's anniversary bags, by name: the 17th's, 18th's and 19th's 30, the 20th's and 21st's 20. */
export const EJ_BAGS: ReadonlyMap<number, number> = new Map([
  [1155416, 30],
  [1156141, 30],
  [1156877, 30],
  [1157666, 20],
  [1158481, 20],
]);
/** Its anniversary cards, by their year's line: the 18th's and 19th's 30, the 21st's 20; the 17th's card is a broadsword (100). */
export const EJ_CARDS: ReadonlyMap<number, number> = new Map([
  [1156146, 30],
  [1156889, 30],
  [1158486, 20],
]);
const SEVENTEENTH_BROADSWORD = 1155422;
/** "(2015) Shadowguard Artifacts", by name: Publish 90's sixteen and the time rift. */
export const SHADOWGUARD_ARTIFACTS: ReadonlySet<number> = new Set([
  1156295, 1156296, 1156297, 1156298, 1156299, 1156130, 1156129, 1156127, 1156128, 1156131, 1156125,
  1156344, 1156300, 1156301, 1156294, 1156132, 1156320,
]);
/** "Current Stealables that don't have Clean-Up Points": every dungeon's of this server that its table left out. */
const UNVALUED_STEALABLES: ReadonlySet<string> = new Set(
  STEALABLE_REGIONS.flatMap((region) => region.entries.map((one) => one.kind)).filter(
    (kind) => CLEANUP_STEALABLES[kind] === undefined,
  ),
);
/** "Body Parts received as loot" (0.1), by look: the arms, legs, torsos and heads. */
const isBodyPart = (graphic: number): boolean =>
  (graphic >= 0x1cdd && graphic <= 0x1cec) || (graphic >= 0x1d9f && graphic <= 0x1da4);
/** The reagents (0.03 each): the mage's, the necromancer's and the mystic's. */
const REAGENTS: ReadonlySet<number> = new Set([
  0xf7a, 0xf7b, 0xf84, 0xf85, 0xf86, 0xf88, 0xf8c, 0xf8d, 0xf8f, 0xf8a, 0xf8e, 0xf7d, 0xf78, 0xf81,
  0x4077, 0xf80, 0xf7e,
]);
/** The spellbooks it names, full: a spellweaving book of 16 spells (5), a necromancer's of 17, a hallowed one of 34 and a mystic's of 5 (1 each). */
const SPELLBOOKS: readonly {
  kinds: readonly string[];
  graphic?: number;
  spells: number;
  points: number;
}[] = [
  { kinds: ['spellweaving book'], spells: 16, points: 5 },
  { kinds: ['complete necromancer spellbook'], graphic: 0x2253, spells: 17, points: 1 },
  { kinds: ['hallowed spellbook'], spells: 34, points: 1 },
  { kinds: ['mysticism book'], spells: 5, points: 1 },
];

/** What a thing is worth by Publish 105, if it names it: undefined for what it does not. */
function ejPointsOf(thing: Thing): number | undefined {
  const kind = thing.kind ?? '';
  const data = thing.data;
  const amount = Math.max(1, thing.amount);
  const cliloc = typeof data['cliloc'] === 'number' ? data['cliloc'] : undefined;
  if (cliloc !== undefined && SHADOWGUARD_ARTIFACTS.has(cliloc)) return 5000;
  if (UNVALUED_STEALABLES.has(kind)) return 750;
  if (data['artisanFestivalReward'] === true) return 100;
  // A crafter's talisman: one of a trade's success or exceptional bonus.
  const talisman = data['talisman'] as { craft?: string } | undefined;
  if (kind === 'talisman' && talisman?.craft) return 100;
  if (cliloc !== undefined && EJ_BAGS.has(cliloc)) return EJ_BAGS.get(cliloc);
  if (kind === 'anniversary card' && typeof data['line'] === 'number')
    return EJ_CARDS.get(data['line']);
  const line = data['nameLine'] as { cliloc?: number } | undefined;
  if (kind === 'broadsword' && line?.cliloc === SEVENTEENTH_BROADSWORD) return 100;
  const own = EJ_BY_KIND[kind];
  if (own !== undefined) return own * (thing.stacks ? amount : 1);
  // A map of Publish 105's levels: Stash 50 to Trove 1,000.
  if (kind === 'treasure map' && data['ej'] === true)
    return EJ_MAP_POINTS[Number(data['level'] ?? 1)] ?? 0;
  const book = SPELLBOOKS.find(
    (one) =>
      one.kinds.includes(kind) ||
      (one.graphic !== undefined && one.graphic === thing.graphic && !kind),
  );
  if (book) return thing.engine.spellsIn(thing).length >= book.spells ? book.points : undefined;
  if (isBodyPart(thing.graphic) && thing.madeAs === undefined) return 0.1 * amount;
  if (REAGENTS.has(thing.graphic) && thing.madeAs === undefined && !kind) return 0.03 * amount;
  return undefined;
}

/** Whether a thing is equipment (arms, armour, a shield, a jewel or worn clothing) that a crafter's recipe might make. */
const isEquipment = (thing: Thing): boolean =>
  thing.arms !== undefined || thing.wornOn !== undefined;

/**
 * What a thing is worth to Clean Up Britannia, on its own (not what it holds):
 * nothing for what is worth nothing.
 */
export function pointsOf(thing: Thing, by: Appraiser): number {
  if (by.isVvVItem(thing)) return 0;
  const points = baseOf(thing, by);
  // What came out of a wreck is worth at least a hundred, if not blessed.
  if (
    points < SHIPWRECKED_LEAST &&
    thing.data['shipwrecked'] === true &&
    thing.data['blessed'] !== true
  )
    return SHIPWRECKED_LEAST;
  return points;
}

function baseOf(thing: Thing, by: Appraiser): number {
  const amount = Math.max(1, thing.amount);
  const kind = thing.kind ?? '';
  const data = thing.data;
  // A bank check: its worth in gold.
  if (kind === 'bank check') return Number(data['worth'] ?? 0) * 0.01;
  // From Endless Journey, Publish 105's values, where it names the thing.
  if (by.atLeast?.('ej')) {
    const ej = ejPointsOf(thing);
    if (ej !== undefined) return ej;
  }
  // Of a set of Mondain's Legacy (Publish 83: "Armor Sets ... 1000").
  const set = kind ? SET_OF_PIECE.get(kind)?.set : undefined;
  if (set && NAMED_SETS.includes(set.key)) return SET_PIECE_POINTS;
  // A refinement or its component (Publish 83: "Refinements: 50 x level").
  const refinement = data['refinement'] as { level?: number } | undefined;
  if (refinement && typeof refinement.level === 'number') return 50 * (refinement.level + 1);
  // A rare or legendary fish of High Seas, by its weight.
  if (data['rareFish'] === true)
    return (
      (RARE_FISH.find((one) => one.key === kind)?.legendary ? 10 : 5) * Number(data['weight'] ?? 0)
    );
  const runic = runicOf(thing);
  if (runic) return (RUNIC_POINTS[runic.name] ?? 0) * Number(data['uses'] ?? 0);
  if (kind === 'power scroll') return POWER_SCROLL_POINTS[Number(data['value'] ?? 0)] ?? 0;
  if (kind === 'scroll of transcendence') return Number(data['value'] ?? 0) * 20;
  if (kind === 'bait') return 10 * Number(data['uses'] ?? 1);
  if (kind === 'treasure map') return MAP_POINTS[Number(data['level'] ?? 1)] ?? 0;
  if (kind === 'sos') return Number(data['level'] ?? 1) >= 4 ? 2500 : 100;
  if (kind === 'pigments of tokuno') return 500 * Number(data['uses'] ?? 0);
  const byKind = BY_KIND[kind];
  if (byKind !== undefined) return byKind * (thing.stacks ? amount : 1);
  const cliloc = typeof data['cliloc'] === 'number' ? BY_CLILOC.get(data['cliloc']) : undefined;
  if (cliloc !== undefined) return cliloc * (thing.stacks ? amount : 1);
  // Piles of a material.
  const material = materialOf(thing);
  if (material && /ingot|board|leather/.test(kind))
    return (MATERIAL_POINTS[material.name] ?? 0) * amount;
  if (!material && thing.hue === 0 && thing.madeAs === undefined) {
    if (INGOTS.includes(thing.graphic)) return MATERIAL_POINTS['iron']! * amount;
    if (BOARDS.includes(thing.graphic)) return MATERIAL_POINTS['wood']! * amount;
    if (LEATHER.includes(thing.graphic)) return MATERIAL_POINTS['leather']! * amount;
  }
  if (isEquipment(thing)) {
    const crafted = equipmentPoints(thing, by);
    if (crafted > 0) return crafted;
  }
  const plain = BY_GRAPHIC.get(thing.graphic);
  if (plain !== undefined && thing.madeAs === undefined && data['artifact'] !== true)
    return plain * amount;
  return 0;
}

/**
 * Arms, armour or a jewel as a crafter makes it: so much of its first
 * resource, by its material, and a point for every thirty of its magic's
 * weight (whole points, as the game counts them).
 */
function equipmentPoints(thing: Thing, by: Appraiser): number {
  const amount = by.firstResource(thing.graphic);
  if (amount === undefined) return 0;
  const material = materialNamed(thing.data['material'] as string | undefined)?.name;
  let award = amount * (material ? (CRAFTED_MATERIAL[material] ?? CRAFTED_PLAIN) : CRAFTED_PLAIN);
  const weight = by.weightOf(thing);
  if (weight > 0) award += Math.floor(weight / 30);
  return Math.floor(award);
}

/** The material piles in the game's table: every metal, wood and leather (for the panel). */
export const MATERIALS_COUNTED: readonly string[] = [...METALS, ...WOODS, ...LEATHERS].map(
  (one) => one.name,
);

// ---- the rewards ------------------------------------------------------------------

/** A reward: the kind of item given, its picture and colour in the window, its tooltip by the client's words, its points, and the publish it came with. */
export interface CleanupReward {
  readonly item: string;
  readonly graphic: number;
  readonly hue?: number;
  readonly label: number;
  readonly points: number;
  readonly publish: number;
}

const r = (
  item: string,
  graphic: number,
  label: number,
  hue: number,
  points: number,
  publish = 72,
): CleanupReward => ({ item, graphic, label, ...(hue ? { hue } : {}), points, publish });

/** The set pieces as rewards: each piece's kind and look, in the set's colour. */
const setRewards = (key: string, label: (i: number) => number, points: number, publish = 72) => {
  const set = ITEM_SET.get(key)!;
  return set.pieces.map((piece, i) =>
    r(piece.key, piece.graphic, label(i), piece.hue ?? set.hue ?? 0, points, publish),
  );
};

/**
 * The pigments ("Compassion" pigments, the game calls them): each a colour
 * of its own, five uses, that dyes an artifact or a thing of a coloured
 * material in the pack. By the words of each, Publish 72's first four
 * (Polished Bronze to Deep Violet), Publish 74's four (Aura of Amber to
 * Gleaming Fuchsia), the next four of Publish 77, Publish 78's (Vibrant
 * Crimson, Reflective Shadow), Publish 81's (Star Blue, Mother of Pearl),
 * Publish 83's (Liquid Sunshine, Dark Void, and "all of the old dyes ...
 * added back") and the six of Publish 86.
 */
export const PIGMENTS: readonly {
  readonly key: string;
  readonly cliloc: number;
  readonly hue: number;
  readonly publish: number;
}[] = [
  { key: 'intense teal pigment', cliloc: 1154732, hue: 2691, publish: 86 },
  { key: 'tyrian purple pigment', cliloc: 1154735, hue: 2716, publish: 86 },
  { key: 'mottled sunset blue pigment', cliloc: 1154734, hue: 2714, publish: 86 },
  { key: 'mossy green pigment', cliloc: 1154731, hue: 2684, publish: 86 },
  { key: 'vibrant ocher pigment', cliloc: 1154736, hue: 2725, publish: 86 },
  { key: 'olive green pigment', cliloc: 1154733, hue: 2709, publish: 86 },
  { key: 'polished bronze pigment', cliloc: 1151909, hue: 1944, publish: 72 },
  { key: 'glossy blue pigment', cliloc: 1151910, hue: 1916, publish: 72 },
  { key: 'black and green pigment', cliloc: 1151911, hue: 1979, publish: 72 },
  { key: 'deep violet pigment', cliloc: 1151912, hue: 1929, publish: 72 },
  { key: 'aura of amber pigment', cliloc: 1152308, hue: 1967, publish: 74 },
  { key: 'murky seagreen pigment', cliloc: 1152309, hue: 1992, publish: 74 },
  { key: 'shadowy blue pigment', cliloc: 1152310, hue: 1960, publish: 74 },
  { key: 'gleaming fuchsia pigment', cliloc: 1152311, hue: 1930, publish: 74 },
  { key: 'glossy fuchsia pigment', cliloc: 1152347, hue: 1919, publish: 77 },
  { key: 'deep blue pigment', cliloc: 1152348, hue: 1939, publish: 77 },
  { key: 'vibrant seagreen pigment', cliloc: 1152349, hue: 1970, publish: 77 },
  { key: 'murky amber pigment', cliloc: 1152350, hue: 1989, publish: 77 },
  { key: 'vibrant crimson pigment', cliloc: 1153386, hue: 1964, publish: 78 },
  { key: 'reflective shadow pigment', cliloc: 1153387, hue: 1910, publish: 78 },
  { key: 'star blue pigment', cliloc: 1154121, hue: 2723, publish: 81 },
  { key: 'mother of pearl pigment', cliloc: 1154120, hue: 2720, publish: 81 },
  { key: 'liquid sunshine pigment', cliloc: 1154213, hue: 1923, publish: 83 },
  { key: 'dark void pigment', cliloc: 1154214, hue: 2068, publish: 83 },
];
export const PIGMENT_USES = 5;
export const PIGMENT_GRAPHIC = 0x0eff;
function PIGMENTS_OFFERED(): CleanupReward[] {
  return PIGMENTS.map((one) =>
    r(one.key, PIGMENT_GRAPHIC, one.cliloc, one.hue, 250000, one.publish),
  );
}

/**
 * The rewards, by their cost, as the game's list had them by the end of High
 * Seas: Publish 72's (the robes, the mailbox, the replicas and the new sets,
 * the boots, tapestries and furniture, the virtue tiles), Publish 78's
 * steward (in the Bless Deed's place), Publish 83's (the refinement
 * amalgamator, Nature's Tears, Lune Rouge and Soleil Rouge, the dyes), and
 * Publish 86's (the talismans, the slayer instruments, the presentation
 * stone, the Vollem held in crystal). Each number of the client's words is
 * from the years it came.
 */
export const REWARDS: readonly CleanupReward[] = [
  r('mailbox', 0x4142, 1113927, 0, 1000),
  r('humans and elves robe', 0x1f03, 1151202, 0, 1000),
  r('gargoyles are our friends robe', 0x1f03, 1151203, 0, 1000),
  r('we are pirates robe', 0x1f03, 1151204, 0, 1000),
  r('follower of bane robe', 0x1f03, 1151205, 0, 1000),
  r('queen dawn forever robe', 0x1f03, 1151206, 0, 1000),
  r('lilly pad', 0xdbc, 1023516, 0, 5000),
  r('lilly pads', 0xdbe, 1023518, 0, 5000),
  r('mushrooms one', 0x0d0f, 1023340, 0, 5000),
  r('mushrooms two', 0x0d12, 1023340, 0, 5000),
  r('mushrooms three', 0x0d10, 1023340, 0, 5000),
  r('mushrooms four', 0x0d13, 1023340, 0, 5000),
  r('nocturne earrings', 0x1f07, 1151243, 0x3e5, 5000),
  r('sherry the mouse statue', 0x20d0, 1080171, 0, 10000),
  r('refinement amalgamator', 0x9966, 1154340, 0x480, 10000, 83),
  r('chaos tile deed', 0x14ef, 1080490, 0, 10000),
  r('honesty virtue tile deed', 0x14ef, 1080488, 0, 10000),
  r('compassion virtue tile deed', 0x14ef, 1080481, 0, 10000),
  r('valor virtue tile deed', 0x14ef, 1080486, 0, 10000),
  r('spirituality virtue tile deed', 0x14ef, 1080484, 0, 10000),
  r('honor virtue tile deed', 0x14ef, 1080485, 0, 10000),
  r('humility virtue tile deed', 0x14ef, 1080483, 0, 10000),
  r('sacrifice virtue tile deed', 0x14ef, 1080482, 0, 10000),
  r('justice virtue tile deed', 0x14ef, 1080487, 0, 10000),
  r('steward deed', 0x14f0, 1153344, 0, 10000, 78),
  ...setRewards(
    'knights',
    (i) =>
      [1151247, 1151244, 1151245, 1151246, 1151252, 1151253, 1151250, 1151249, 1151248, 1151251][
        i
      ]!,
    10000,
  ),
  ...setRewards(
    'scout',
    (i) => [1151254, 1151255, 1151258, 1151261, 1151262, 1151257, 1151259, 1151256, 1151260][i]!,
    10000,
  ),
  ...setRewards(
    'sorcerer',
    (i) => [1151263, 1151266, 1151267, 1151265, 1151268, 1151264, 1151270, 1151269][i]!,
    10000,
  ),
  r('yucca tree', 0x0d37, 1023383, 0, 15000),
  r('cleanup table lamp', 0x49c1, 1151220, 0, 15000),
  r('cleanup bamboo', 0x246d, 1029324, 0, 15000),
  r('horse barding deed', 0x14ef, 1080212, 0, 20000),
  r('scroll of alacrity', 0x14ef, 1078604, 1195, 20000),
  r('snake skin boots', 0x170b, 1151224, 0x7d9, 20000),
  r('boots of the lava lizard', 0x170b, 1151223, 0x674, 20000),
  r('boots of the ice wyrm', 0x170b, 1151225, 0x482, 20000),
  r('boots of the crystal hydra', 0x170b, 1151226, 0x47e, 20000),
  r('boots of the thrasher', 0x170b, 1151227, 0x497, 20000),
  r('natures tears', 0x0e9c, 1154374, 2075, 20000, 83),
  r('primordial decay', 0x0e9c, 1154737, 1927, 20000, 86),
  r('arachnid doom', 0x0e9c, 1154738, 1944, 20000, 86),
  r('sophisticated elven tapestry', 0x2d70, 1151222, 0, 50000),
  r('ornate elven tapestry', 0x2d72, 1031633, 0, 50000),
  r('chest of drawers', 0x0a2c, 1022604, 0, 50000),
  r('footed chest of drawers', 0x0a30, 1151221, 0, 50000),
  r('dragon head deed', 0x2234, 1028756, 0, 50000),
  r('nest with eggs', 0x1ad4, 1026868, 2415, 50000),
  ...setRewards(
    'fisherman',
    (i) => [1151238, 1151239, 1151240, 1151237, 1151578, 1151579, 1151580, 1151581][i]!,
    50000,
  ),
  ...setRewards(
    'bestial',
    (i) => [1151229, 1151230, 1151231, 1151232, 1151549, 1151550, 1151547, 1151548][i]!,
    50000,
  ),
  ...setRewards(
    'virtuoso',
    (i) => [1151324, 1151325, 1151560, 1151323, 1151563, 1151564, 1151562, 1151561][i]!,
    50000,
  ),
  r('fire pit deed', 0x29fd, 1080206, 0, 75000),
  r('presentation stone', 0x32f2, 1154745, 0, 75000, 86),
  r('beehive', 0x091a, 1080263, 0, 80000),
  r('archery butte deed', 0x100b, 1024106, 0, 80000),
  r('novo bleue', 0x1086, 1151242, 1165, 150000),
  r('etoile bleue', 0x108a, 1151241, 1165, 150000),
  r('soleil rouge', 0x1086, 1154382, 1166, 150000, 83),
  r('lune rouge', 0x108a, 1154380, 1166, 150000, 83),
  ...PIGMENTS_OFFERED(),
  r('lucky charm', 0x2f5b, 1154739, 1923, 300000, 86),
  r('soldiers medal', 0x2f5b, 1154740, 1902, 300000, 86),
  r('duelists edge', 0x2f58, 1154741, 1902, 300000, 86),
  r('necromancers phylactery', 0x2f5a, 1154742, 1912, 300000, 86),
  r('wizards curio', 0x2f58, 1154743, 1912, 300000, 86),
  r('mystics memento', 0x2f5b, 1154744, 1912, 300000, 86),
  r('vollem held in crystal', 0x1f19, 1113629, 1154, 500000, 86),
];

/** The reward of a kind, if it is one. */
export const REWARD_OF: ReadonlyMap<string, CleanupReward> = new Map(
  REWARDS.map((one) => [one.item, one]),
);
