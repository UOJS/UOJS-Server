/**
 * The duelling arenas of High Seas' Publish 73 (17 November 2011): where each
 * stands, and the reckonings of a duel that need nothing of the world. The
 * system is index.ts.
 *
 * Four arenas, of two builds: the Lost Lands', near the way in to Khaldun, on
 * both facets, and the island's, which is Haven on Trammel and Ocllo on
 * Felucca ("The arenas are located in the Lost Lands (both facets), Haven,
 * and Ocllo"). Each has its arena stone, its Arena Manager, two banners to
 * leave by, the place its gate opens, the lines of fire that part the
 * duellists' corners until the fight begins, ten corners to start in, its
 * floor, the guarded ground about it, and where the living and the dead are
 * put out.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts).
 */

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}
export interface Point {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface ArenaDefinition {
  readonly key: string;
  readonly name: string;
  readonly map: number;
  readonly stone: Point;
  readonly manager: Point;
  readonly banners: readonly [Point, Point];
  readonly bannerGraphics: readonly [number, number];
  readonly gate: Point;
  /** The lines of fire between the corners, which no one crosses until the fight begins. */
  readonly lines: readonly Rect[];
  /** The ten corners to start in: the first two for the first of each side. */
  readonly starts: readonly Rect[];
  /** The arena's floor. */
  readonly floor: Rect;
  /** The guarded ground about it. */
  readonly guarded: Rect;
  /** Where the living are put out (beside the stone) and the dead (beside the manager). */
  readonly eject: Rect;
  readonly deadEject: Rect;
}

const r = (x: number, y: number, width: number, height: number): Rect => ({ x, y, width, height });
const p = (x: number, y: number, z: number): Point => ({ x, y, z });

const LOST_LANDS_STARTS = [
  r(6071, 3719, 4, 3),
  r(6092, 3719, 4, 3),
  r(6077, 3713, 5, 4),
  r(6084, 3713, 5, 4),
  r(6076, 3724, 5, 4),
  r(6084, 3724, 5, 4),
  r(6073, 3716, 1, 1),
  r(6073, 3724, 1, 1),
  r(6091, 3714, 2, 2),
  r(6091, 3724, 2, 2),
];
const lostLands = (map: number, key: string, name: string, lastLine: Rect): ArenaDefinition => ({
  key,
  name,
  map,
  stone: p(6102, 3721, 25),
  manager: p(6097, 3730, 20),
  banners: [p(6081, 3713, 26), p(6087, 3713, 26)],
  bannerGraphics: [17101, 17099],
  gate: p(6100, 3721, 25),
  lines: [
    r(6072, 3718, 24, 1),
    r(6072, 3723, 24, 1),
    r(6075, 3714, 1, 14),
    r(6083, 3713, 1, 16),
    lastLine,
  ],
  starts: LOST_LANDS_STARTS,
  floor: r(6070, 3713, 27, 16),
  guarded: r(6059, 3697, 53, 56),
  eject: r(6099, 3718, 5, 7),
  deadEject: r(6097, 3729, 2, 2),
});

export const ARENAS: readonly ArenaDefinition[] = [
  lostLands(1, 'lost-lands-trammel', 'Lost Lands (Trammel)', r(6091, 3714, 1, 14)),
  lostLands(0, 'lost-lands-felucca', 'Lost Lands (Felucca)', r(6090, 3713, 1, 16)),
  {
    key: 'haven',
    name: 'Haven',
    map: 1,
    stone: p(3793, 2770, 6),
    manager: p(3790, 2783, 6),
    banners: [p(3760, 2769, 12), p(3783, 2761, 10)],
    bannerGraphics: [17102, 17099],
    gate: p(3792, 2768, 6),
    lines: [
      r(3760, 2766, 25, 1),
      r(3760, 2772, 25, 1),
      r(3765, 2761, 1, 16),
      r(3772, 2761, 1, 16),
      r(3780, 2761, 1, 16),
    ],
    starts: [
      r(3760, 2767, 4, 4),
      r(3781, 2767, 3, 4),
      r(3766, 2761, 4, 4),
      r(3773, 2761, 4, 4),
      r(3766, 2773, 4, 4),
      r(3773, 2773, 4, 4),
      r(3760, 2761, 3, 3),
      r(3781, 2761, 3, 3),
      r(3781, 2773, 3, 3),
      r(3760, 2773, 3, 3),
    ],
    floor: r(3760, 2761, 25, 16),
    guarded: r(3740, 2747, 63, 51),
    eject: r(3791, 2766, 4, 9),
    deadEject: r(3790, 2781, 2, 5),
  },
  {
    key: 'ocllo',
    name: 'Ocllo',
    map: 0,
    stone: p(3782, 2766, 5),
    manager: p(3779, 2778, 5),
    banners: [p(3749, 2765, 12), p(3772, 2757, 10)],
    bannerGraphics: [17102, 17099],
    gate: p(3781, 2764, 5),
    lines: [
      r(3749, 2762, 25, 1),
      r(3749, 2768, 25, 1),
      r(3754, 2757, 1, 16),
      r(3761, 2757, 1, 16),
      r(3769, 2757, 1, 16),
    ],
    starts: [
      r(3749, 2763, 4, 4),
      r(3770, 2763, 3, 4),
      r(3755, 2757, 4, 4),
      r(3762, 2757, 4, 4),
      r(3755, 2769, 4, 4),
      r(3762, 2769, 4, 4),
      r(3749, 2757, 3, 3),
      r(3770, 2757, 3, 3),
      r(3770, 2769, 3, 3),
      r(3749, 2769, 3, 3),
    ],
    floor: r(3749, 2757, 25, 16),
    guarded: r(3735, 2747, 68, 51),
    eject: r(3780, 2763, 4, 9),
    deadEject: r(3779, 2776, 2, 5),
  },
];

export const arenaNamed = (key: string): ArenaDefinition | undefined =>
  ARENAS.find((one) => one.key === key);

export const within = (rect: Rect, x: number, y: number): boolean =>
  x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;

/** Every tile of the lines of fire, as "x,y". */
export const lineTiles = (arena: ArenaDefinition): Set<string> => {
  const tiles = new Set<string>();
  for (const line of arena.lines)
    for (let x = line.x; x < line.x + line.width; x++)
      for (let y = line.y; y < line.y + line.height; y++) tiles.add(`${x},${y}`);
  return tiles;
};

// ---- the rules a host may set (the rules menu) -----------------------------------

export type Mode = 'survival' | 'team';
export type Room = 'public' | 'private';
export type Potions = 'all' | 'none' | 'no healing';
export interface Rules {
  /** How many may take part: 2 to 10. */
  entries: number;
  room: Room;
  mode: Mode;
  ranked: boolean;
  /** In minutes: 5, 10, 15, 20 or 30. */
  minutes: number;
  /** How many pet slots each may bring: 0 to 5. */
  petSlots: number;
  ridingFlying: boolean;
  ranged: boolean;
  summons: boolean;
  fields: boolean;
  potions: Potions;
}

export const MAX_ENTRIES = 10;
export const MAX_PET_SLOTS = 5;
export const TIME_LIMITS = [5, 10, 15, 20, 30] as const;
export const POTION_RULES: readonly Potions[] = ['all', 'none', 'no healing'];

/** A host's first rules: two, public, a team battle, ranked, ten minutes, five pet slots, and everything allowed. */
export const DEFAULT_RULES: Rules = {
  entries: 2,
  room: 'public',
  mode: 'team',
  ranked: true,
  minutes: 10,
  petSlots: 5,
  ridingFlying: true,
  ranged: true,
  summons: true,
  fields: true,
  potions: 'all',
};

/** Rules as kept, made whole and within bounds. */
export function rulesFrom(kept: Partial<Rules> | undefined): Rules {
  const rules = { ...DEFAULT_RULES, ...(kept ?? {}) };
  const whole = (n: unknown, min: number, max: number, fallback: number): number =>
    typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : fallback;
  return {
    entries: whole(rules.entries, 2, MAX_ENTRIES, DEFAULT_RULES.entries),
    room: rules.room === 'private' ? 'private' : 'public',
    mode: rules.mode === 'survival' ? 'survival' : 'team',
    ranked: rules.ranked !== false,
    minutes: (TIME_LIMITS as readonly number[]).includes(rules.minutes)
      ? rules.minutes
      : DEFAULT_RULES.minutes,
    petSlots: whole(rules.petSlots, 0, MAX_PET_SLOTS, DEFAULT_RULES.petSlots),
    ridingFlying: rules.ridingFlying !== false,
    ranged: rules.ranged !== false,
    summons: rules.summons !== false,
    fields: rules.fields !== false,
    potions: POTION_RULES.includes(rules.potions) ? rules.potions : 'all',
  };
}

/** The next of a rule's values, as each press of its button turns it. */
export function nextRule(rules: Rules, which: keyof Rules): Rules {
  const next = { ...rules };
  switch (which) {
    case 'entries':
      next.entries = rules.entries >= MAX_ENTRIES ? 2 : rules.entries + 1;
      break;
    case 'room':
      next.room = rules.room === 'public' ? 'private' : 'public';
      break;
    case 'mode':
      next.mode = rules.mode === 'team' ? 'survival' : 'team';
      break;
    case 'minutes': {
      const at = TIME_LIMITS.indexOf(rules.minutes as (typeof TIME_LIMITS)[number]);
      next.minutes = TIME_LIMITS[(at + 1) % TIME_LIMITS.length]!;
      break;
    }
    case 'petSlots':
      next.petSlots = rules.petSlots >= MAX_PET_SLOTS ? 0 : rules.petSlots + 1;
      break;
    case 'potions':
      next.potions = POTION_RULES[(POTION_RULES.indexOf(rules.potions) + 1) % POTION_RULES.length]!;
      break;
    default:
      next[which] = !rules[which] as never;
  }
  return next;
}

// ---- ratings and titles ------------------------------------------------------------

/** A duellist's first rating in an arena's rankings, and what a ranked win or loss moves it by. */
export const START_RATING = 10000;
export const RATING_STEP = 33;

/**
 * The arena titles of Publish 74 (31 January 2012), by duels fought: Fledgling
 * Gladiator at the first, Budding at 50, Gladiator at 100, Well-Known at 250
 * and Veteran at 500. Their words are 1152068, 1152069 and 1152071 to 1152073.
 */
export const TITLES: readonly { duels: number; cliloc: number }[] = [
  { duels: 1, cliloc: 1152068 },
  { duels: 50, cliloc: 1152069 },
  { duels: 100, cliloc: 1152071 },
  { duels: 250, cliloc: 1152072 },
  { duels: 500, cliloc: 1152073 },
];

/** The titles earned by so many duels. */
export const titlesFor = (duels: number): number[] =>
  TITLES.filter((one) => duels >= one.duels).map((one) => one.cliloc);

/** The penalty for riding or flying where the rules forbid it: the first time, and every time after. */
export const RIDING_PENALTY = [37, 237] as const;
