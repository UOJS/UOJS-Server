/**
 * Despise's revamp (High Seas, Publish 78, 31 August 2012, on Trammel
 * only): its places, its armies' creatures and the reckonings of their
 * growth, for index.ts and the creatures' scripts
 * (game/creatures/monsters/beasts/).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TRAMMEL = 1;

export type Side = 'good' | 'evil';
export type Rect = readonly [x: number, y: number, width: number, height: number];

/** The dungeon's four parts: the way in, the good level above, the evil level below it, and the depths. */
export const AREAS = {
  start: [5568, 623, 22, 20],
  good: [5380, 515, 134, 121],
  evil: [5381, 644, 149, 120],
  lower: [5379, 771, 247, 250],
} as const satisfies Record<string, Rect>;
/** The whole of it, for a quick test before the parts. */
export const BOUNDS: Rect = [5379, 515, 247, 506];

/** Where those sent out go: the way in; each side's stronghold, about its ankh; the depths' entrance and the overlord's place. */
export const KICK = [5576, 626, 6, 10] as const satisfies Rect;
export const STRONGHOLDS: Record<Side, Rect> = {
  good: [5484, 567, 15, 8],
  // About the evil ankh, on the evil level: the spot given for it elsewhere lies on the good level.
  evil: [5465, 745, 14, 8],
};
export const BOSS_ENTRANCE = [5391, 855, 13, 15] as const satisfies Rect;
export const BOSS_SPOT = { x: 5556, y: 823, z: 45 } as const;

/** The two ankhs (each two pieces), the controller's mysterious wisp by the dungeon's entrance in Britannia. */
export const ANKHS: readonly { side: Side; x: number; y: number; z: number }[] = [
  { side: 'good', x: 5474, y: 525, z: 79 },
  { side: 'evil', x: 5472, y: 754, z: 10 },
];
export const WISP_SPOT = { x: 1303, y: 1088, z: 0 } as const;

/** The three gates between the levels: each its gate, a ring of eight tiles about it, and where it leads. */
export const GATES: readonly {
  at: { x: number; y: number; z: number };
  to: { x: number; y: number; z: number };
  hue: number;
}[] = [
  { at: { x: 5476, y: 737, z: 5 }, to: { x: 5458, y: 610, z: 50 }, hue: 1965 },
  { at: { x: 5458, y: 610, z: 50 }, to: { x: 5476, y: 737, z: 5 }, hue: 1960 },
  { at: { x: 5460, y: 523, z: 60 }, to: { x: 5460, y: 675, z: 20 }, hue: 1960 },
  { at: { x: 5460, y: 675, z: 20 }, to: { x: 5460, y: 523, z: 60 }, hue: 1965 },
  { at: { x: 5388, y: 753, z: 5 }, to: { x: 5387, y: 628, z: 30 }, hue: 1965 },
  { at: { x: 5387, y: 628, z: 30 }, to: { x: 5388, y: 753, z: 5 }, hue: 1960 },
];

export const within = (rect: Rect, x: number, y: number): boolean =>
  x >= rect[0] && y >= rect[1] && x < rect[0] + rect[2] && y < rect[1] + rect[3];

/** Which part of Despise a spot is in, on Trammel: the way in is anywhere of it outside the three levels. */
export function areaAt(
  map: number,
  x: number,
  y: number,
): 'start' | 'good' | 'evil' | 'lower' | undefined {
  if (map !== TRAMMEL) return undefined;
  if (within(AREAS.lower, x, y)) return 'lower';
  if (within(AREAS.evil, x, y)) return 'evil';
  if (within(AREAS.good, x, y)) return 'good';
  if (within(AREAS.start, x, y)) return 'start';
  return undefined;
}

// ---- the armies ---------------------------------------------------------------------------------

export interface DespiseKind {
  readonly key: string;
  readonly name: string;
  readonly side: Side;
  readonly body: number;
  readonly hue?: number;
  readonly mind: 'melee' | 'mage' | 'archer';
  readonly str: readonly [number, number];
  readonly dex: readonly [number, number];
  readonly int: readonly [number, number];
  /** One of a sort whose blows grow harder with its power, a third of the time it rises. */
  readonly raiseDamage?: boolean;
  /** The most its blows reach, where not 12 to 17. */
  readonly damageMost?: readonly [number, number];
  /** It heals its own side (and players of its karma) at or below so much of their health. */
  readonly heals?: number;
  /** It plays discord on its enemies. */
  readonly discords?: boolean;
}

const evil = (k: Omit<DespiseKind, 'side'>): DespiseKind => ({ ...k, side: 'evil' });
const good = (k: Omit<DespiseKind, 'side'>): DespiseKind => ({ ...k, side: 'good' });

/** Each army's eight, the good each the like of an evil one. */
export const DESPISE_KINDS: readonly DespiseKind[] = [
  evil({
    key: 'phantom',
    name: 'Phantom',
    body: 0xfc,
    hue: 2671,
    mind: 'melee',
    str: [65, 75],
    dex: [100, 110],
    int: [100, 110],
    discords: true,
  }),
  evil({
    key: 'naba',
    name: 'Naba',
    body: 0x88,
    hue: 2707,
    mind: 'mage',
    str: [65, 80],
    dex: [70, 80],
    int: [110, 150],
  }),
  evil({
    key: 'darkmane',
    name: 'Darkmane',
    body: 0xcc,
    hue: 1910,
    mind: 'melee',
    str: [80, 100],
    dex: [110, 115],
    int: [100, 115],
    raiseDamage: true,
  }),
  evil({
    key: 'skeletrex',
    name: 'Skeletrex',
    body: 147,
    hue: 2075,
    mind: 'archer',
    str: [40, 55],
    dex: [160, 180],
    int: [110, 120],
    raiseDamage: true,
  }),
  evil({
    key: 'hellion',
    name: 'Hellion',
    body: 4,
    hue: 2671,
    mind: 'melee',
    str: [150, 175],
    dex: [90, 105],
    int: [30, 40],
    raiseDamage: true,
    damageMost: [15, 26],
  }),
  evil({
    key: 'echidnite',
    name: 'Echidnite',
    body: 250,
    hue: 2671,
    mind: 'melee',
    str: [150, 175],
    dex: [120, 130],
    int: [50, 60],
    raiseDamage: true,
  }),
  evil({
    key: 'birlingblades',
    name: 'Birling Blades',
    body: 574,
    hue: 2672,
    mind: 'melee',
    str: [100, 120],
    dex: [140, 155],
    int: [30, 50],
    raiseDamage: true,
  }),
  evil({
    key: 'prometheoid',
    name: 'Prometheoid',
    body: 305,
    hue: 2671,
    mind: 'melee',
    str: [85, 100],
    dex: [110, 125],
    int: [130, 150],
    heals: 0.5,
  }),
  good({
    key: 'silenii',
    name: 'Silenii',
    body: 0x10f,
    mind: 'melee',
    str: [65, 75],
    dex: [100, 110],
    int: [100, 110],
    discords: true,
  }),
  good({
    key: 'forestnymph',
    name: 'Forest Nymph',
    body: 266,
    mind: 'mage',
    str: [65, 80],
    dex: [70, 80],
    int: [110, 150],
  }),
  good({
    key: 'despiseunicorn',
    name: 'Unicorn',
    body: 0x7a,
    mind: 'melee',
    str: [80, 100],
    dex: [110, 115],
    int: [100, 115],
    raiseDamage: true,
  }),
  good({
    key: 'sagittarri',
    name: 'Sagittarri',
    body: 101,
    mind: 'archer',
    str: [40, 55],
    dex: [160, 180],
    int: [110, 120],
    raiseDamage: true,
  }),
  good({
    key: 'ursadane',
    name: 'Ursadane',
    body: 212,
    mind: 'melee',
    str: [150, 175],
    dex: [90, 105],
    int: [30, 40],
    raiseDamage: true,
  }),
  good({
    key: 'divineguardian',
    name: 'Divine Guardian',
    body: 123,
    mind: 'melee',
    str: [150, 175],
    dex: [120, 130],
    int: [50, 60],
    raiseDamage: true,
  }),
  good({
    key: 'dendrite',
    name: 'Dendrite',
    body: 301,
    mind: 'melee',
    str: [100, 120],
    dex: [140, 155],
    int: [30, 50],
    raiseDamage: true,
  }),
  good({
    key: 'fairy',
    name: 'Fairy',
    body: 0x108,
    mind: 'melee',
    str: [85, 100],
    dex: [110, 125],
    int: [130, 150],
    heals: 0.6,
  }),
];
export const DESPISE_KIND = new Map(DESPISE_KINDS.map((kind) => [kind.key, kind]));

/** The fourteen skills each has, from 80 to 130 at the first. */
export const DESPISE_SKILLS = [
  'Wrestling',
  'Tactics',
  'Resisting Spells',
  'Anatomy',
  'Poisoning',
  'Detecting Hidden',
  'Parrying',
  'Magery',
  'Evaluating Intelligence',
  'Meditation',
  'Necromancy',
  'Spirit Speak',
  'Focus',
  'Discordance',
] as const;

/** Its power at its making: the upper levels' one to five, the depths' four to eight. */
export const SPAWN_POWER = { upper: [1, 5], lower: [4, 8] } as const;
/** The most power one grows to: ten, or fifteen once it has turned to the other side. */
export const MAX_POWER = 10;
export const TURNED_MAX_POWER = 15;
/** Bound to an orb only up to this power; conscripted only from this. */
export const BIND_MOST = 5;
export const CONSCRIPT_LEAST = 4;

/** What a power is called: Normal (0 to 3) to Galvanized (15). */
export function powerLabel(power: number): number {
  if (power <= 3) return 1153298; // Normal
  if (power <= 6) return 1153299; // Improved
  if (power <= 8) return 1153300; // Heightened
  if (power <= 10) return 1153301; // Magnified
  if (power <= 12) return 1153302; // Amplified
  if (power <= 14) return 1153307; // Inspired
  return 1153308; // Galvanized
}

/** What a creature's stats and skills rise to at a power (each give or take five; never lower than they are). */
export function raisedTo(power: number, maxPower: number) {
  const skillMost = maxPower >= TURNED_MAX_POWER ? 130 : 110;
  return {
    skill: (skillMost / maxPower) * power,
    skillMost,
    str: Math.trunc(600 / 15) * power,
    dex: Math.trunc(150 / 15) * power,
    int: Math.trunc(450 / 15) * power,
    hits: Math.trunc(1000 / 15) * power,
    stats: { str: 600, dex: 150, int: 450, hits: 1000 },
  };
}

/** The karma a bound creature earns by a kill: a tenth of its victim's by the share of its health it did, at least one; less for a good victim. */
export function karmaForKill(victimKarma: number, harm: number, victimHitsMax: number): number {
  const karma = Math.max(1, Math.trunc((Math.abs(victimKarma) / 10) * (harm / victimHitsMax)));
  return victimKarma > 0 ? -karma : karma;
}

export const sideOfKarma = (karma: number): Side | undefined =>
  karma > 0 ? 'good' : karma < 0 ? 'evil' : undefined;

/** Whom a wild creature of a side goes for among players: the good for those of less than 1,000 karma, the evil for those of 1,000 or more. */
export const huntsPlayer = (side: Side, karma: number): boolean =>
  side === 'good' ? karma < 1000 : karma >= 1000;

// ---- the overlords ------------------------------------------------------------------------------

/** Each side's overlord and his lieutenant: the army called to battle meets the other side's. */
export const BOSSES: Record<Side, { kind: string; wisp: string }> = {
  good: { kind: 'adrianthegloriouslord', wisp: 'ensorcledwisp' },
  evil: { kind: 'androsthedreadlord', wisp: 'corruptedwisp' },
};
/** A lieutenant at hand makes its overlord's harm a third more, and what he takes a third less. */
export const WISP_SCALAR = 0.33;
/** How far a lieutenant may stray from its overlord. */
export const WISP_LEASH = 10;

/** The Final Battle's artifacts: one in twenty, more by luck (a percent each 180, ten at most), to each who fought. */
export const ARTIFACTS = [
  'compassions eye',
  'unicorn mane woven sandals',
  'unicorn mane woven talons',
  'despicable quiver',
  'unforgiven veil',
  'hailstorm',
  'gargish hailstorm',
] as const;
export const artifactChance = (luck: number): number =>
  (5 + Math.min(10, Math.trunc(Math.max(0, luck) / 180))) / 100;

/** Times, in seconds. */
export const TIMES = {
  /** Between Calls to Arms while nobody heeds them. */
  check: 5 * 60,
  /** From the Call to the overlord and the transport: the minute to conscript in. */
  muster: 60,
  /** To slay the overlord. */
  deadline: 90 * 60,
  /** The warning before the Doom Spell. */
  doomWarning: 5 * 60,
  /** To loot, once he falls. */
  loot: 5 * 60,
  /** Each lieutenant summoned anew so long after the last fell. */
  wispAgain: [40, 60] as const,
  wispFirst: 5,
} as const;

/** What the mysterious wisp offers: so many things, restocked so often, priced by their weight. */
export const SHOP = {
  count: [14, 20] as const,
  restockMinutes: [45, 65] as const,
  intensity: [40, 100] as const,
  reforgedChance: 0.1,
  reforgedBudget: [500, 860] as const,
  sixthChance: 0.05,
  pricePerWeight: 31.5,
} as const;

/** The mysterious wisp's answers to what is said to it, each in turn. */
export const WISP_TALK: readonly { words: readonly string[]; cliloc: number }[] = [
  { words: [], cliloc: 1153441 },
  { words: ['corporeal'], cliloc: 1153443 },
  { words: ['sentient'], cliloc: 1153445 },
  { words: ['deal'], cliloc: 1153447 },
  { words: ['learn', 'teach'], cliloc: 1153449 },
  { words: ['good and evil', 'good', 'evil'], cliloc: 1153451 },
  { words: ['guide'], cliloc: 1153453 },
  { words: ['follow'], cliloc: 1153455 },
  { words: ['fight'], cliloc: 1153457 },
  { words: ['resonate'], cliloc: 1153459 },
  { words: ['join'], cliloc: 1153461 },
  { words: ['command'], cliloc: 1153463 },
  { words: ['trade'], cliloc: 1153467 },
];
