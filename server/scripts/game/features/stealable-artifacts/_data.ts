import type { EraKey } from '@uojs/server/scripting';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';
import { DOOM_DECORATIONS, DOOM_STEALABLES, MALAS, type Stealable } from './_doom.ts';

/** Doom's decorations of Age of Shadows, kind and rarity (Publish 96's are not on Clean Up Britannia's list). */
const DOOM_DECORATIONS_RARITY = () =>
  DOOM_DECORATIONS.filter((one) => one.since === 'aos').map(
    (one) => [one.kind, one.rarity] as const,
  );

/**
 * The stealable artifacts of the dungeons (index.ts lays them;
 * game/features/stealable-artifacts/items.ts and items-doom.ts make them): things
 * set about a dungeon for a thief of 100 Stealing to take, each back in its
 * place a while after it is taken, the rarer the longer. Each dungeon's from
 * the era that brought it:
 *
 * - Dungeon Doom's, Age of Shadows' (and six more of Time of Legends'):
 *   _doom.ts; laid while Doom is raised.
 * - The Yomotsu Mines' and the Fan Dancer's Dojo's on Malas, Samurai Empire's:
 *   baskets, urns, sculptures, teapots, a tower lantern, fans, bowls, cups,
 *   sake, Tokuno's paintings and sword displays, flowers, dolphins and the
 *   man statuettes (rarities 1 to 9).
 * - Bedlam's academic books (Malas), Mondain's Legacy's (its words, 1071202,
 *   are of Mondain's Legacy's years).
 * - The Abyss's and the Underworld's on Ter Mur, Stygian Abyss's: dying
 *   plants, a pewter bowl, the gargoyles' totems, vases, portrait, memorial
 *   statue and Book of Truth, the pushme pullyu; the Underworld's stolen
 *   liquor, spoiled wine, Navrey's webs, the goblins' suppers, pans, ink
 *   well, fake copper ingots, oars, "priceless treasure", Tyball's flask
 *   stand and the block and tackle; and five arms and armour of rarity 5 (the
 *   Crown of Arcane Temperament, Light in the Void, the Staff of Resonance
 *   with one resonance of five, the Valkyrie's Glaive, the Mystic's Guard).
 * - The BMV Ararat's (Exploring the Deep, Publish 83) and Castle
 *   Blackthorn's on both facets (Publish 85), High Seas': the stern anchor,
 *   ship's bell and figurehead; the King's gilded statue and two paintings,
 *   which do not show their rarity.
 * - The Valley of Eodon's on Ter Mur, Time of Legends': the stretched
 *   dinosaur hide, the carved Myrmidex glyph, Waku on a spit, the sacred lava
 *   rock, the white tiger figurine and the dragon turtle hatchling net, of
 *   rarity 11, which they do not show.
 *
 * Wrong's (High Seas) are game/features/wrong/index.ts's own. The numbers and places are the
 * emulators' (the publishes name the things, not where they stand).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const FELUCCA = 0;
export const TRAMMEL = 1;
export const TER_MUR = 5;
export { MALAS };

/** The minutes before one of each rarity is back. */
const BY_RARITY: Readonly<Record<number, readonly [number, number]>> = {
  1: [72, 108],
  2: [144, 216],
  3: [288, 432],
  4: [576, 864],
  5: [1152, 1728],
  6: [2304, 3456],
  7: [4608, 6912],
  8: [9216, 13824],
  9: [18432, 27648],
  11: [36864, 55296],
};

/** A kind's name from the emulators' class name: "Basket5NorthArtifact" is "basket 5 north artifact". */
export const kindOf = (name: string): string =>
  name
    .replace(/([a-z])([A-Z0-9])/g, '$1 $2')
    .replace(/([0-9])([A-Z])/g, '$1 $2')
    .toLowerCase();

/** One of the decorations: its class name, graphic, rarity, the era that brought it, and what more. */
export interface Decoration {
  readonly kind: string;
  readonly graphic: number;
  readonly rarity: number;
  readonly since: EraKey;
  readonly cliloc?: number;
  readonly name?: string;
  readonly hue?: number;
  /** It does not say its rarity (Castle Blackthorn's, the Valley's). */
  readonly quiet?: true;
}
const d = (
  name: string,
  graphic: number,
  rarity: number,
  since: EraKey,
  more: Partial<Decoration> = {},
): Decoration => ({ kind: kindOf(name), graphic, rarity, since, ...more });

export const DECORATIONS: readonly Decoration[] = [
  // Samurai Empire's: the Yomotsu Mines' and the Fan Dancer's Dojo's.
  d('Basket1Artifact', 0x24dd, 1, 'se'),
  d('Basket2Artifact', 0x24d7, 1, 'se'),
  d('Basket3NorthArtifact', 0x24da, 1, 'se'),
  d('Basket3WestArtifact', 0x24d9, 1, 'se'),
  d('Basket4Artifact', 0x24d8, 2, 'se'),
  d('Basket5NorthArtifact', 0x24db, 2, 'se'),
  d('Basket5WestArtifact', 0x24dc, 2, 'se'),
  d('Basket6Artifact', 0x24d5, 2, 'se'),
  d('ZenRock1Artifact', 0x24e4, 2, 'se'),
  d('Urn1Artifact', 0x241d, 3, 'se'),
  d('Urn2Artifact', 0x241e, 3, 'se'),
  d('Sculpture1Artifact', 0x2419, 3, 'se'),
  d('Sculpture2Artifact', 0x241b, 3, 'se'),
  d('TeapotNorthArtifact', 0x24e6, 3, 'se'),
  d('TeapotWestArtifact', 0x24e7, 3, 'se'),
  d('TowerLanternArtifact', 0x24c0, 3, 'se'),
  d('FanNorthArtifact', 0x2409, 3, 'se'),
  d('FanWestArtifact', 0x240a, 3, 'se'),
  d('BowlsVerticalArtifact', 0x24df, 3, 'se'),
  d('ZenRock2Artifact', 0x24e3, 3, 'se'),
  d('ZenRock3Artifact', 0x24e5, 3, 'se'),
  d('Painting1NorthArtifact', 0x240d, 4, 'se'),
  d('Painting1WestArtifact', 0x240e, 4, 'se'),
  d('Painting2NorthArtifact', 0x240f, 4, 'se'),
  d('Painting2WestArtifact', 0x2410, 4, 'se'),
  d('TripleFanNorthArtifact', 0x240b, 4, 'se'),
  d('TripleFanWestArtifact', 0x240c, 4, 'se'),
  d('BowlArtifact', 0x24de, 4, 'se'),
  d('CupsArtifact', 0x24e1, 4, 'se'),
  d('BowlsHorizontalArtifact', 0x24e0, 4, 'se'),
  d('SakeArtifact', 0x24e2, 4, 'se'),
  d('SwordDisplay1NorthArtifact', 0x2843, 5, 'se'),
  d('SwordDisplay1WestArtifact', 0x2842, 5, 'se'),
  d('Painting3Artifact', 0x2411, 5, 'se'),
  d('Painting4NorthArtifact', 0x2411, 6, 'se'),
  d('Painting4WestArtifact', 0x2412, 6, 'se'),
  d('SwordDisplay2NorthArtifact', 0x2845, 6, 'se'),
  d('SwordDisplay2WestArtifact', 0x2844, 6, 'se'),
  d('FlowersArtifact', 0x284a, 7, 'se'),
  d('DolphinLeftArtifact', 0x2846, 8, 'se'),
  d('DolphinRightArtifact', 0x2847, 8, 'se'),
  d('SwordDisplay3SouthArtifact', 0x2855, 8, 'se'),
  d('SwordDisplay3EastArtifact', 0x2856, 8, 'se'),
  d('SwordDisplay4WestArtifact', 0x2853, 8, 'se'),
  d('Painting5NorthArtifact', 0x2415, 8, 'se'),
  d('Painting5WestArtifact', 0x2416, 8, 'se'),
  d('SwordDisplay4NorthArtifact', 0x2854, 9, 'se'),
  d('SwordDisplay5NorthArtifact', 0x2852, 9, 'se'),
  d('SwordDisplay5WestArtifact', 0x2851, 9, 'se'),
  d('Painting6NorthArtifact', 0x2417, 9, 'se'),
  d('Painting6WestArtifact', 0x2418, 9, 'se'),
  d('ManStatuetteSouthArtifact', 0x2848, 9, 'se'),
  d('ManStatuetteEastArtifact', 0x2849, 9, 'se'),
  // Mondain's Legacy's: Bedlam's.
  d('AcademicBooksArtifact', 0x1e25, 8, 'ml', { cliloc: 1071202, hue: 2413 }),
  // Stygian Abyss's: the Abyss's and the Underworld's.
  d('DyingPlantArtifact', 0x42ba, 5, 'sa', { cliloc: 1095954 }),
  d('LargePewterBowlArtifact', 0x42be, 5, 'sa', { cliloc: 1095958 }),
  d('LargeDyingPlantArtifact', 0x42b9, 6, 'sa', { cliloc: 1095953 }),
  d('GargishLuckTotemArtifact', 0x42c0, 6, 'sa', { cliloc: 1095960 }),
  d('BookOfTruthArtifact', 0x42bf, 6, 'sa', { cliloc: 1095959 }),
  d('GargishTraditionalVaseArtifact', 0x42b2, 6, 'sa', { cliloc: 1095946 }),
  d('GargishProtectiveTotemArtifact', 0x42bb, 6, 'sa', { cliloc: 1095955 }),
  d('GargishBentasVaseArtifact', 0x42b3, 7, 'sa', { cliloc: 1095947 }),
  d('GargishPortraitArtifact', 0x42b6, 7, 'sa', { cliloc: 1095950 }),
  d('GargishKnowledgeTotemArtifact', 0x42c1, 7, 'sa', { cliloc: 1095961 }),
  d('GargishMemorialStatueArtifact', 0x42c3, 7, 'sa', { cliloc: 1095962 }),
  d('PushmePullyuArtifact', 0x40bd, 8, 'sa', { cliloc: 1095445 }),
  d('MysteriousSupperArtifact', 0x09db, 3, 'sa', { cliloc: 1113663 }),
  d('JugsOfGoblinRotgutArtifact', 0x098e, 3, 'sa', { cliloc: 1113681 }),
  d('StolenBottlesOfLiquor1Artifact', 0x099c, 4, 'sa', { cliloc: 1113667 }),
  d('StolenBottlesOfLiquor2Artifact', 0x09a0, 4, 'sa', { cliloc: 1113667 }),
  d('BottlesOfSpoiledWine1Artifact', 0x09c6, 4, 'sa', { cliloc: 1113676 }),
  d('NaverysWeb1Artifact', 0x0ee3, 4, 'sa', { cliloc: 1113671 }),
  d('NaverysWeb2Artifact', 0x0ee5, 4, 'sa', { cliloc: 1113672 }),
  d('BloodySpoonArtifact', 0x09c2, 5, 'sa', { cliloc: 1113664 }),
  d('RemnantsOfMeatLoafArtifact', 0x09ae, 5, 'sa', { cliloc: 1113661 }),
  d('HalfEatenSupperArtifact', 0x0a19, 5, 'sa', { cliloc: 1113658 }),
  d('NaverysWeb3Artifact', 0x0ee4, 5, 'sa', { cliloc: 1113673 }),
  d('NaverysWeb4Artifact', 0x0ee6, 5, 'sa', { cliloc: 1113675 }),
  d('NaverysWeb5Artifact', 0x10d2, 5, 'sa', { cliloc: 1113672 }),
  d('NaverysWeb6Artifact', 0x10d3, 5, 'sa', { cliloc: 1113671 }),
  d('BatteredPanArtifact', 0x09de, 6, 'sa', { cliloc: 1113669 }),
  d('RustedPanArtifact', 0x09e8, 6, 'sa', { cliloc: 1113670 }),
  d('BottlesOfSpoiledWine2Artifact', 0x09c5, 6, 'sa', { cliloc: 1113677 }),
  d('StolenBottlesOfLiquor3Artifact', 0x099d, 7, 'sa', { cliloc: 1113666 }),
  d('BottlesOfSpoiledWine3Artifact', 0x09c4, 7, 'sa', { cliloc: 1113678 }),
  d('DriedUpInkWellArtifact', 0x2d61, 7, 'sa', { cliloc: 1113662 }),
  d('FakeCopperIngotsArtifact', 0x1be5, 7, 'sa', { cliloc: 1113679 }),
  d('StolenBottlesOfLiquor4Artifact', 0x099e, 8, 'sa', { cliloc: 1113668 }),
  d('RottedOarsArtifact', 0x1e2b, 8, 'sa', { cliloc: 1113665 }),
  d('PricelessTreasureArtifact', 0x1b54, 8, 'sa', { cliloc: 1113680 }),
  d('TyballsFlaskStandArtifact', 0x1829, 9, 'sa', { cliloc: 1113659 }),
  d('BlockAndTackleArtifact', 0x1e9a, 9, 'sa', { cliloc: 1113660 }),
  // High Seas': the BMV Ararat's and Castle Blackthorn's.
  d('SternAnchorOfBmvArarat', 0x14f7, 8, 'hs', {
    name: 'Stern Anchor of the BMV Ararat',
    hue: 2959,
  }),
  d('ShipsBellOfBmvArarat', 0x4c5e, 8, 'hs', { name: "Ship's Bell Of The Bmv Ararat", hue: 2968 }),
  d('FigureheadOfBmvArarat', 0x2d0e, 8, 'hs', { name: 'Figurehead Of The Bmv Ararat', hue: 2968 }),
  d('KingsGildedStatue', 0x139d, 8, 'hs', {
    name: 'A Gilded Statue from the Personal Collection of the King',
    hue: 2721,
    quiet: true,
  }),
  d('KingsPainting1', 19552, 8, 'hs', {
    name: 'A Painting From The Personal Collection Of The King',
    quiet: true,
  }),
  d('KingsPainting2', 19558, 8, 'hs', {
    name: 'A Painting From The Personal Collection Of The King',
    quiet: true,
  }),
  // Time of Legends': the Valley of Eodon's.
  d('StretchedDinosaurHide', 4202, 11, 'tol', {
    name: 'Stretched Dinosaur Hide',
    hue: 2523,
    quiet: true,
  }),
  d('CarvedMyrmydexGlyph', 4676, 11, 'tol', {
    name: 'Carved Myrmydex Glyph',
    hue: 2952,
    quiet: true,
  }),
  d('WakuOnASpit', 7832, 11, 'tol', { name: 'Waku on a Spit', quiet: true }),
  d('SacredLavaRock', 4962, 11, 'tol', { name: 'Sacred Lava Rock', hue: 1964, quiet: true }),
  d('WhiteTigerFigurine', 38980, 11, 'tol', {
    name: 'Hand Carved White Tiger Figurine',
    hue: 2500,
    quiet: true,
  }),
  d('DragonTurtleHatchlingNet', 3574, 11, 'tol', {
    name: 'Dragon Turtle Hatchling Net',
    quiet: true,
  }),
];

/** The Abyss's and the Underworld's arms and armour (rarity 5, unshown), made as artifacts are. */
export const SA_STEALABLE_ARMS: readonly (Artifact & { readonly resonance?: number })[] = [
  {
    key: 'crown of arcane temperament',
    cliloc: 1113762,
    graphic: 0x2b6e, // a circlet
    hues: [2012],
    properties: { manaBonus: 8, regenMana: 3, spellDamage: 8, lowerManaCost: 6, castingFocus: 2 },
    baseResists: { physical: 10, fire: 14, cold: 4, poison: 12, energy: 7 },
    durability: 255,
  },
  {
    key: 'light in the void',
    cliloc: 1113521,
    graphic: 0x0908, // a gargish talwar
    hues: [1072],
    properties: {
      hitLightning: 45,
      hitLowerDefend: 30,
      strBonus: 8,
      hitChance: 10,
      castSpeed: 1,
      swingSpeed: 20,
      damageIncrease: 35,
    },
    slayer: 'silver',
  },
  {
    // One resonance of five at twenty, drawn as it is made.
    key: 'staff of resonance',
    cliloc: 1113527,
    graphic: 0x0905, // a glass staff
    hues: [1451],
    properties: {
      spellChanneling: 1,
      mageWeapon: 20,
      hitHarm: 50,
      defendChance: 10,
      swingSpeed: 20,
      damageIncrease: -40,
      lowerManaCost: 5,
    },
    damageKinds: { poison: 100 },
    resonance: 20,
  },
  {
    key: 'valkyries glaive',
    cliloc: 1113531,
    graphic: 0x090a, // a soul glaive
    hues: [1651],
    properties: {
      spellChanneling: 1,
      hitFireball: 40,
      strBonus: 5,
      swingSpeed: 20,
      damageIncrease: 20,
    },
    slayer: 'silver',
  },
  {
    key: 'mystics guard',
    cliloc: 1113536,
    graphic: 0x4200, // a gargish wooden shield
    hues: [0x671],
    properties: { soulCharge: 30, spellChanneling: 1, defendChance: 10, castRecovery: 2 },
    baseResists: { physical: 10, energy: 1 },
  },
];

/**
 * What Clean Up Britannia (game/features/cleanup-britannia/index.ts) gives for a stealable, by
 * its rarity, of those the emulators list (rarity 1, 5 points; 2, 15; 3, 25;
 * 4, 50; 5, 100; 6, 200; 7, 350; 8, 750; 9, 1,400; Doom's arms of 10,
 * 2,750): Doom's and Tokuno's dungeons', the Abyss's and the Underworld's
 * decorations. The rest (Doom's ruined painting and Publish 96's, Bedlam's,
 * the Ararat's, Blackthorn's, the Valley's, the Abyss's arms) are not on
 * that list, nor Doom's bamboo stool, and are worth nothing to it.
 */
const CLEANUP_BY_RARITY: Readonly<Record<number, number>> = {
  1: 5,
  2: 15,
  3: 25,
  4: 50,
  5: 100,
  6: 200,
  7: 350,
  8: 750,
  9: 1400,
  10: 2750,
};
const CLEANUP_NOT = new Set(
  [
    'RuinedPaintingArtifact',
    'BambooStoolArtifact',
    'AcademicBooksArtifact',
    'SternAnchorOfBmvArarat',
    'ShipsBellOfBmvArarat',
    'FigureheadOfBmvArarat',
    'KingsGildedStatue',
    'KingsPainting1',
    'KingsPainting2',
    'StretchedDinosaurHide',
    'CarvedMyrmydexGlyph',
    'WakuOnASpit',
    'SacredLavaRock',
    'WhiteTigerFigurine',
    'DragonTurtleHatchlingNet',
  ].map(kindOf),
);
/** Doom's of rarity 10 and the decorations of Doom (Age of Shadows'), Tokuno and the Stygian Abyss, by kind. */
export const CLEANUP_STEALABLES: Readonly<Record<string, number>> = Object.fromEntries([
  ...[...DOOM_DECORATIONS_RARITY(), ...DECORATIONS.map((one) => [one.kind, one.rarity] as const)]
    .filter(([kind, rarity]) => !CLEANUP_NOT.has(kind) && CLEANUP_BY_RARITY[rarity] !== undefined)
    .map(([kind, rarity]) => [kind, CLEANUP_BY_RARITY[rarity]!] as const),
  ...['zyronic claw', 'titans hammer', 'blade of the righteous', 'inquisitors resolution'].map(
    (kind) => [kind, CLEANUP_BY_RARITY[10]!] as const,
  ),
]);

/** One dungeon's stealables. */
export interface StealableRegion {
  readonly key: string;
  readonly name: string;
  readonly since: EraKey;
  /** Laid while Doom is raised, not by staff's placing. */
  readonly withDoom?: true;
  readonly entries: readonly Stealable[];
}

const at = (
  name: string,
  rarity: number,
  map: number,
  x: number,
  y: number,
  z: number,
  since: EraKey,
): Stealable => ({
  kind: kindOf(name),
  at: [x, y, z],
  map,
  since,
  minutes: BY_RARITY[rarity]!,
});
const se = (name: string, rarity: number, x: number, y: number, z: number) =>
  at(name, rarity, MALAS, x, y, z, 'se');
const sa = (name: string, rarity: number, x: number, y: number, z: number) =>
  at(name, rarity, TER_MUR, x, y, z, 'sa');
const both = (name: string, x: number, y: number, z: number): Stealable[] => [
  at(name, 8, TRAMMEL, x, y, z, 'hs'),
  at(name, 8, FELUCCA, x, y, z, 'hs'),
];
const tol = (name: string, x: number, y: number, z: number) =>
  at(name, 11, TER_MUR, x, y, z, 'tol');

export const STEALABLE_REGIONS: readonly StealableRegion[] = [
  { key: 'doom', name: 'Dungeon Doom', since: 'aos', withDoom: true, entries: DOOM_STEALABLES },
  {
    key: 'yomotsu',
    name: 'the Yomotsu Mines',
    since: 'se',
    entries: [
      se('Basket1Artifact', 1, 18, 110, -1),
      se('Basket2Artifact', 1, 66, 114, -1),
      se('Basket4Artifact', 2, 63, 12, 11),
      se('Basket5NorthArtifact', 2, 5, 29, -1),
      se('Basket5WestArtifact', 2, 30, 81, 3),
      se('Urn1Artifact', 3, 115, 7, -1),
      se('Urn2Artifact', 3, 85, 13, -1),
      se('Sculpture1Artifact', 3, 110, 53, -1),
      se('Sculpture2Artifact', 3, 108, 37, -1),
      se('TeapotNorthArtifact', 3, 121, 14, -1),
      se('TeapotWestArtifact', 3, 121, 115, -1),
      se('TowerLanternArtifact', 3, 84, 40, -1),
      se('ManStatuetteSouthArtifact', 9, 94, 7, -1),
    ],
  },
  {
    key: 'fan dancer',
    name: "the Fan Dancer's Dojo",
    since: 'se',
    entries: [
      se('Basket3NorthArtifact', 1, 113, 640, -2),
      se('Basket3WestArtifact', 1, 102, 355, -1),
      se('Basket6Artifact', 2, 99, 370, -1),
      se('ZenRock1Artifact', 2, 100, 357, -1),
      se('FanNorthArtifact', 3, 73, 473, -1),
      se('FanWestArtifact', 3, 99, 372, -1),
      se('BowlsVerticalArtifact', 3, 92, 326, -1),
      se('ZenRock2Artifact', 3, 97, 470, -1),
      se('ZenRock3Artifact', 3, 103, 691, -1),
      se('Painting1NorthArtifact', 4, 103, 336, 4),
      se('Painting1WestArtifact', 4, 59, 381, 4),
      se('Painting2NorthArtifact', 4, 84, 401, 2),
      se('Painting2WestArtifact', 4, 59, 392, 2),
      se('TripleFanNorthArtifact', 4, 107, 483, -1),
      se('TripleFanWestArtifact', 4, 50, 475, -1),
      se('BowlArtifact', 4, 107, 460, -1),
      se('CupsArtifact', 4, 90, 502, -1),
      se('BowlsHorizontalArtifact', 4, 107, 688, -1),
      se('SakeArtifact', 4, 112, 676, -1),
      se('SwordDisplay1NorthArtifact', 5, 135, 614, -1),
      se('SwordDisplay1WestArtifact', 5, 50, 482, -1),
      se('Painting3Artifact', 5, 119, 672, -1),
      se('Painting4NorthArtifact', 6, 90, 326, -1),
      se('Painting4WestArtifact', 6, 99, 354, -1),
      se('SwordDisplay2NorthArtifact', 6, 179, 652, -1),
      se('SwordDisplay2WestArtifact', 6, 118, 627, -1),
      se('FlowersArtifact', 7, 90, 483, -1),
      se('DolphinLeftArtifact', 8, 71, 562, -1),
      se('DolphinRightArtifact', 8, 102, 677, -1),
      se('SwordDisplay3SouthArtifact', 8, 61, 499, 0),
      se('SwordDisplay3EastArtifact', 8, 182, 669, -1),
      se('SwordDisplay4WestArtifact', 8, 162, 647, -1),
      se('Painting5NorthArtifact', 8, 124, 624, 0),
      se('Painting5WestArtifact', 8, 146, 649, 2),
      se('SwordDisplay4NorthArtifact', 9, 100, 488, -1),
      se('SwordDisplay5NorthArtifact', 9, 175, 606, 0),
      se('SwordDisplay5WestArtifact', 9, 157, 608, -1),
      se('Painting6NorthArtifact', 9, 187, 643, 1),
      se('Painting6WestArtifact', 9, 146, 623, 1),
      se('ManStatuetteEastArtifact', 9, 178, 629, -1),
    ],
  },
  {
    key: 'bedlam',
    name: 'Bedlam',
    since: 'ml',
    entries: [
      at('AcademicBooksArtifact', 8, MALAS, 168, 1609, 0, 'ml'),
      at('AcademicBooksArtifact', 8, MALAS, 165, 1650, 0, 'ml'),
      at('AcademicBooksArtifact', 8, MALAS, 85, 1644, 20, 'ml'),
    ],
  },
  {
    key: 'abyss',
    name: 'the Stygian Abyss',
    since: 'sa',
    entries: [
      sa('DyingPlantArtifact', 5, 717, 416, 50),
      sa('LargePewterBowlArtifact', 5, 951, 542, -14),
      sa('CrownOfArcaneTemperament', 5, 877, 527, -13),
      sa('LightInTheVoid', 5, 345, 621, 26),
      sa('StaffOfResonance', 5, 585, 853, -45),
      sa('ValkyriesGlaive', 5, 843, 665, 27),
      sa('LargeDyingPlantArtifact', 6, 785, 442, -15),
      sa('GargishLuckTotemArtifact', 6, 849, 281, -6),
      sa('BookOfTruthArtifact', 6, 916, 374, -6),
      sa('GargishTraditionalVaseArtifact', 6, 669, 819, -108),
      sa('GargishProtectiveTotemArtifact', 6, 715, 782, 27),
      sa('GargishBentasVaseArtifact', 7, 368, 605, 26),
      sa('GargishPortraitArtifact', 7, 670, 441, 50),
      sa('GargishKnowledgeTotemArtifact', 7, 555, 670, 55),
      sa('GargishMemorialStatueArtifact', 7, 948, 393, 88),
      sa('PushmePullyuArtifact', 8, 926, 598, -5),
    ],
  },
  {
    key: 'underworld',
    name: 'the Underworld',
    since: 'sa',
    entries: [
      sa('MysteriousSupperArtifact', 3, 1046, 1106, -63),
      sa('JugsOfGoblinRotgutArtifact', 3, 1239, 1019, -37),
      sa('StolenBottlesOfLiquor1Artifact', 4, 1015, 1013, -35),
      sa('StolenBottlesOfLiquor2Artifact', 4, 1015, 1029, -35),
      sa('BottlesOfSpoiledWine1Artifact', 4, 1210, 1035, -22),
      sa('NaverysWeb1Artifact', 4, 1077, 975, -23),
      sa('NaverysWeb2Artifact', 4, 1094, 990, -23),
      sa('BloodySpoonArtifact', 5, 1049, 1109, -65),
      sa('MysticsGuard', 5, 1047, 1108, -65),
      sa('RemnantsOfMeatLoafArtifact', 5, 1137, 1134, -38),
      sa('HalfEatenSupperArtifact', 5, 1134, 1204, 7),
      sa('NaverysWeb3Artifact', 5, 1083, 983, -19),
      sa('NaverysWeb4Artifact', 5, 1081, 992, -21),
      sa('NaverysWeb5Artifact', 5, 1146, 1011, -52),
      sa('NaverysWeb6Artifact', 5, 1119, 974, -41),
      sa('BatteredPanArtifact', 6, 1015, 1018, -35),
      sa('RustedPanArtifact', 6, 1007, 975, -22),
      sa('BottlesOfSpoiledWine2Artifact', 6, 1188, 1015, -35),
      sa('StolenBottlesOfLiquor3Artifact', 7, 1015, 1026, -35),
      sa('BottlesOfSpoiledWine3Artifact', 7, 1226, 963, -22),
      sa('DriedUpInkWellArtifact', 7, 1089, 1126, -36),
      sa('FakeCopperIngotsArtifact', 7, 1227, 964, -29),
      sa('StolenBottlesOfLiquor4Artifact', 8, 1031, 998, -38),
      sa('RottedOarsArtifact', 8, 1017, 1150, -64),
      sa('PricelessTreasureArtifact', 8, 1226, 966, -29),
      sa('TyballsFlaskStandArtifact', 9, 1066, 1193, -36),
      sa('BlockAndTackleArtifact', 9, 1131, 1128, -42),
    ],
  },
  {
    key: 'ararat',
    name: 'the BMV Ararat',
    since: 'hs',
    entries: [
      at('SternAnchorOfBmvArarat', 8, TRAMMEL, 6303, 1664, 11, 'hs'),
      at('ShipsBellOfBmvArarat', 8, TRAMMEL, 6303, 1756, 20, 'hs'),
      at('FigureheadOfBmvArarat', 8, TRAMMEL, 6313, 1753, -14, 'hs'),
    ],
  },
  {
    key: 'blackthorn',
    name: 'Castle Blackthorn',
    since: 'hs',
    entries: [
      ...both('KingsGildedStatue', 6436, 2606, 11),
      ...both('KingsPainting1', 6298, 2673, 0),
      ...both('KingsPainting2', 6455, 2700, 0),
    ],
  },
  {
    key: 'eodon',
    name: 'the Valley of Eodon',
    since: 'tol',
    entries: [
      tol('StretchedDinosaurHide', 538, 1496, 40),
      tol('CarvedMyrmydexGlyph', 174, 1808, 80),
      tol('WakuOnASpit', 630, 1689, 100),
      tol('SacredLavaRock', 688, 2125, 45),
      tol('WhiteTigerFigurine', 393, 1838, 0),
      tol('DragonTurtleHatchlingNet', 421, 1571, 40),
    ],
  },
];
