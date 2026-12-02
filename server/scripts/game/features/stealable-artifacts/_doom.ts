import type { EraKey } from '@uojs/server/scripting';
import type { Artifact } from '../../creatures/_paragon-artifacts.ts';

/**
 * Dungeon Doom's stealable artifacts (index.ts lays them,
 * game/features/stealable-artifacts/items-doom.ts makes them): things set about the dungeon
 * that a thief of 100 Stealing may take, each back in its place a while
 * after it is taken, the rarer the longer (from about a day to four months).
 *
 * Age of Shadows' thirty-three: the rock, skull candle, bottle and damaged
 * books (rarity 1), the stretched hide and brazier (2), the lamp post, which
 * is coloured one time in ten, and three piles of books (3), the studded
 * leggings, egg case, skinned goat, gruesome standard, bloody water, tarot
 * cards and backpack (5), the bamboo stool (6), the studded tunic and cocoon
 * (7), the skinned deer (8), the saddle and leather tunic (9), the Zyronic
 * Claw, Titan's Hammer, Blade of the Righteous and Inquisitor's Resolution,
 * arms and armour (10), and the ruined painting (12).
 *
 * Time of Legends' (Publish 96: "Doom stealables added: Incense Burner,
 * Alchemist Shelf, Arcane Table, and Hanging Plate Chest, Arms, and Legs"):
 * the hanging platemail tunic, leggings and arms (8), the bookshelf and
 * arcane table (9) and the incense burner (12); and from it the brazier,
 * the studded tunic, the Zyronic Claw and Titan's Hammer stand elsewhere.
 *
 * Each entry: what it is (a kind of game/features/stealable-artifacts/items-doom.ts), where it
 * stands on Malas, where from Time of Legends if it moved, the era it came
 * with, and the minutes, least and most, before it is back once taken.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const MALAS = 3;
type Spot3 = readonly [x: number, y: number, z: number];

export interface Stealable {
  readonly kind: string;
  readonly at: Spot3;
  /** Where it stands from Time of Legends, where that is elsewhere. */
  readonly tol?: Spot3;
  /** Its map, where not Malas. */
  readonly map?: number;
  readonly since: EraKey;
  readonly minutes: readonly [number, number];
}

/** The minutes before one of each rarity is back. */
const BY_RARITY: Readonly<Record<number, readonly [number, number]>> = {
  1: [72, 108],
  2: [144, 216],
  3: [288, 432],
  5: [1152, 1728],
  6: [2304, 3456],
  7: [4608, 6912],
  8: [9216, 13824],
  9: [18432, 27648],
  10: [36864, 55296],
  12: [147456, 221184],
};
const s = (kind: string, rarity: number, at: Spot3, more: Partial<Stealable> = {}): Stealable => ({
  kind,
  at,
  since: 'aos',
  minutes: BY_RARITY[rarity]!,
  ...more,
});

export const DOOM_STEALABLES: readonly Stealable[] = [
  s('rock artifact', 1, [317, 56, -1]),
  s('skull candle artifact', 1, [360, 31, 8]),
  s('bottle artifact', 1, [369, 372, -1]),
  s('damaged books artifact', 1, [378, 372, 0]),
  s('stretched hide artifact', 2, [432, 16, -1]),
  s('brazier artifact', 2, [489, 9, 0], { tol: [462, 17, -1] }),
  s('lamp post artifact', 3, [471, 96, -1]),
  s('books north artifact', 3, [421, 198, 2]),
  s('books west artifact', 3, [431, 189, -1]),
  s('books face down artifact', 3, [435, 196, -1]),
  s('studded leggings artifact', 5, [447, 9, 8]),
  s('egg case artifact', 5, [423, 28, 0]),
  s('skinned goat artifact', 5, [347, 44, 4]),
  s('gruesome standard artifact', 5, [497, 57, -1]),
  s('bloody water artifact', 5, [381, 375, 11]),
  s('tarot cards artifact', 5, [489, 369, 2]),
  s('backpack artifact', 5, [497, 369, 5]),
  s('bamboo stool artifact', 6, [499, 372, -1]),
  s('studded tunic artifact', 7, [475, 23, 4], { tol: [485, 8, 6] }),
  s('cocoon artifact', 7, [423, 28, 0]),
  s('skinned deer artifact', 8, [354, 36, -1]),
  s('hanging platemail tunic', 8, [274, 231, 0], { since: 'tol' }),
  s('hanging platemail leggings', 8, [445, 119, -1], { since: 'tol' }),
  s('hanging platemail arms', 8, [421, 197, -1], { since: 'tol' }),
  s('saddle artifact', 9, [433, 11, -1]),
  s('leather tunic artifact', 9, [403, 31, 4]),
  s('artifact bookshelf', 9, [378, 371, -1], { since: 'tol' }),
  s('arcane table', 9, [487, 364, -1], { since: 'tol' }),
  s('zyronic claw', 10, [257, 70, -2], { tol: [396, 8, 4] }),
  s('titans hammer', 10, [354, 176, 7], { tol: [261, 97, -1] }),
  s('blade of the righteous', 10, [369, 389, -1]),
  s('inquisitors resolution', 10, [467, 92, 4]),
  s('ruined painting artifact', 12, [487, 364, -1]),
  s('incense burner', 12, [263, 28, 0], { since: 'tol' }),
];

/** The decorations among them: graphic, rarity, the client's name where its own (else its graphic's), and the other ways it may be turned. */
export const DOOM_DECORATIONS: readonly {
  readonly kind: string;
  readonly graphic: number;
  readonly rarity: number;
  readonly cliloc?: number;
  readonly alsoGraphics?: readonly number[];
  readonly since: EraKey;
}[] = [
  { kind: 'backpack artifact', graphic: 0x09b2, rarity: 5, since: 'aos' },
  { kind: 'bloody water artifact', graphic: 0x0e23, rarity: 5, since: 'aos' },
  { kind: 'books west artifact', graphic: 0x1e25, rarity: 3, since: 'aos' },
  { kind: 'books north artifact', graphic: 0x1e24, rarity: 3, since: 'aos' },
  { kind: 'books face down artifact', graphic: 0x1e21, rarity: 3, since: 'aos' },
  { kind: 'bottle artifact', graphic: 0x0e28, rarity: 1, since: 'aos' },
  { kind: 'brazier artifact', graphic: 0x0e31, rarity: 2, since: 'aos' },
  { kind: 'cocoon artifact', graphic: 0x10da, rarity: 7, since: 'aos' },
  { kind: 'damaged books artifact', graphic: 0x0c16, rarity: 1, since: 'aos' },
  { kind: 'egg case artifact', graphic: 0x10d9, rarity: 5, since: 'aos' },
  { kind: 'gruesome standard artifact', graphic: 0x0428, rarity: 5, since: 'aos' },
  { kind: 'lamp post artifact', graphic: 0x0b24, rarity: 3, since: 'aos' },
  { kind: 'leather tunic artifact', graphic: 0x13ca, rarity: 9, since: 'aos' },
  { kind: 'rock artifact', graphic: 0x1363, rarity: 1, since: 'aos' },
  { kind: 'ruined painting artifact', graphic: 0x0c2c, rarity: 12, since: 'aos' },
  { kind: 'saddle artifact', graphic: 0x0f38, rarity: 9, since: 'aos' },
  { kind: 'skinned deer artifact', graphic: 0x1e91, rarity: 8, since: 'aos' },
  { kind: 'skinned goat artifact', graphic: 0x1e88, rarity: 5, since: 'aos' },
  { kind: 'skull candle artifact', graphic: 0x1858, rarity: 1, since: 'aos' },
  { kind: 'stretched hide artifact', graphic: 0x106b, rarity: 2, since: 'aos' },
  { kind: 'studded leggings artifact', graphic: 0x13d8, rarity: 5, since: 'aos' },
  { kind: 'studded tunic artifact', graphic: 0x13d9, rarity: 7, since: 'aos' },
  { kind: 'tarot cards artifact', graphic: 0x12a5, rarity: 5, since: 'aos' },
  { kind: 'bamboo stool artifact', graphic: 0x11fc, rarity: 6, since: 'aos' },
  {
    kind: 'hanging platemail arms',
    graphic: 0x9ee9,
    rarity: 8,
    cliloc: 1124703,
    alsoGraphics: [0x9eea],
    since: 'tol',
  },
  {
    kind: 'hanging platemail leggings',
    graphic: 0x9eeb,
    rarity: 8,
    cliloc: 1124703,
    alsoGraphics: [0x9eec],
    since: 'tol',
  },
  {
    kind: 'hanging platemail tunic',
    graphic: 0x9ee7,
    rarity: 8,
    cliloc: 1124703,
    alsoGraphics: [0x9ee8],
    since: 'tol',
  },
  {
    kind: 'arcane table',
    graphic: 0x9ee5,
    rarity: 9,
    cliloc: 1124701,
    alsoGraphics: [0x9ee6],
    since: 'tol',
  },
  {
    kind: 'artifact bookshelf',
    graphic: 0x9ee3,
    rarity: 9,
    cliloc: 1124699,
    alsoGraphics: [0x9ee4],
    since: 'tol',
  },
];

/** The incense burner: unlit and lit, each of two ways; its names, burning and not. */
export const INCENSE = {
  unlit: [0x9eed, 0x9eee],
  lit: [0x9edb, 0x9edf],
  burning: 1124691,
  cold: 1124709,
  rarity: 12,
} as const;

/** The lamp post's colours one time in ten. */
export const LAMP_POST_HUES = [0x455, 0x47e, 0x482, 0x486, 0x48f, 0x4f2, 0x58c, 0x66c] as const;

/** The arms and armour among them, artifacts of rarity 10. */
export const DOOM_STEALABLE_ARMS: readonly Artifact[] = [
  {
    key: 'zyronic claw',
    cliloc: 1061593,
    graphic: 0x0f45, // an executioner's axe
    hues: [0x485],
    properties: { hitLeechMana: 81, hitChance: 30, damageIncrease: 50 },
    slayer: 'elemental ban',
    damageKinds: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
    durability: 255,
  },
  {
    key: 'titans hammer',
    cliloc: 1060024,
    graphic: 0x1439, // a war hammer
    hues: [0x482],
    properties: { hitEnergyArea: 100, strBonus: 15, hitChance: 15, damageIncrease: 50 },
    durability: 255,
  },
  {
    key: 'blade of the righteous',
    cliloc: 1061107,
    graphic: 0x0f61, // a longsword
    hues: [0x47e],
    properties: { hitLeechHits: 87, useBestSkill: 1, hitsBonus: 10, damageIncrease: 50 },
    slayer: 'exorcism',
    durability: 255,
  },
  {
    key: 'inquisitors resolution',
    cliloc: 1060206,
    graphic: 0x1414, // plate gloves
    hues: [0x4f2],
    properties: { castRecovery: 3, lowerManaCost: 8, mageArmour: 1 },
    baseResists: { cold: 22, energy: 17 },
    durability: 255,
  },
];
