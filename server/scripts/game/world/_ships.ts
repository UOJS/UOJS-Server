import type { EraKey } from '@uojs/server/scripting';

/**
 * What each kind of ship is: the boats of before High Seas, and High Seas'
 * rowboat and four galleons. Not a script itself (it begins with an
 * underscore): the boats system (boats.ts) sails them, and the reckonings
 * here (a ship's damage, its paint, its repairs, who may do what aboard a
 * galleon) are kept apart so that they can be checked on their own.
 *
 * A ship's multis come four to a kind, facing north, east, south and west;
 * a galleon has four more for each stage of damage it shows, the
 * Britannian galleon one stage fewer than the rest (the client's files have
 * no third for it, so it shows its second to the end).
 *
 * A galleon's fittings are the pieces of its multi the client's data marks
 * as no part of its fixed structure: its wheel, its ropes (mooring lines),
 * its cargo hold, the pads its cannons stand on, its masts and the rest of
 * its deck furniture. Which is which is known by where each lies in the
 * multi facing north, which is the same in every multi of a kind, turned and
 * damaged alike; the ropes by their look.
 */

export type ShipSort = 'classic' | 'rowboat' | 'galleon';

export interface BoatType {
  /** The kind of its deed. */
  deed: string;
  /** What it is: a boat of before High Seas, the rowboat, a galleon. */
  sort: ShipSort;
  /** The north multi; east, south and west follow it. A galleon's damaged ones are four on, and eight. */
  multi: number;
  /** The most hit points it has, from High Seas on. */
  hits: number;
  /** The expansion it came with. */
  since?: EraKey;
  /** What its shipwright asks for its deed, if one sells it. */
  price?: number;
  /** Its name, for staff and its docked form: "Orc ship". */
  name: string;
  /** Before High Seas' ships: how far its hold and tillerman stand from its middle, and where its starboard plank is. */
  hold?: number;
  tiller?: number;
  plank?: readonly [x: number, y: number];
  /** A galleon: how far astern its pilot stands, the height of its deck above the water's, how far astern its ship runes lead. */
  pilot?: number;
  deck?: number;
  rune?: number;
  /** A galleon: its wheel's pieces (from x, y to x, y, facing north). */
  wheel?: readonly [x1: number, y1: number, x2: number, y2: number];
  /** A galleon: its cargo hold (x, y facing north) and the rest of the hold's pieces (from x, y to x, y). */
  holdAt?: readonly [x: number, y: number];
  holdPieces?: readonly [x1: number, y1: number, x2: number, y2: number];
  /** A galleon: where its cannons may stand, facing north. */
  cannons?: readonly (readonly [x: number, y: number])[];
  /** A galleon: how much its hold holds, in stones. */
  holdStones?: number;
  /** A galleon: how many stages of damage its multis show (Pristine, then each worse). */
  stages?: number;
  /** A galleon: how many seconds a ship's captain takes over a turn (for those who sail it of their own: High Seas' pirates). */
  turnSeconds?: number;
  /** Its deed's label, and its docked form's, in the client's words. */
  deedLabel?: number;
  dockedLabel?: number;
}

/** The kinds of ship, by the number a ship's store keeps; the first six are the boats of before High Seas, in their old order. */
export const BOAT_TYPES: readonly BoatType[] = [
  {
    deed: 'small ship deed',
    name: 'small ship',
    sort: 'classic',
    multi: 0x00,
    hits: 25000,
    hold: 4,
    tiller: -4,
    plank: [2, 0],
    price: 10177,
  },
  {
    deed: 'small dragon ship deed',
    name: 'small dragon ship',
    sort: 'classic',
    multi: 0x04,
    hits: 25000,
    hold: 4,
    tiller: -4,
    plank: [2, 0],
    price: 10177,
  },
  {
    deed: 'medium ship deed',
    name: 'medium ship',
    sort: 'classic',
    multi: 0x08,
    hits: 25000,
    hold: 4,
    tiller: -5,
    plank: [2, 0],
    price: 11552,
  },
  {
    deed: 'medium dragon ship deed',
    name: 'medium dragon ship',
    sort: 'classic',
    multi: 0x0c,
    hits: 25000,
    hold: 4,
    tiller: -5,
    plank: [2, 0],
    price: 11552,
  },
  {
    deed: 'large ship deed',
    name: 'large ship',
    sort: 'classic',
    multi: 0x10,
    hits: 25000,
    hold: 5,
    tiller: -5,
    plank: [2, -1],
    price: 12927,
  },
  {
    deed: 'large dragon ship deed',
    name: 'large dragon ship',
    sort: 'classic',
    multi: 0x14,
    hits: 25000,
    hold: 5,
    tiller: -5,
    plank: [2, -1],
    price: 12927,
  },
  {
    deed: 'rowboat deed',
    name: 'rowboat',
    sort: 'rowboat',
    multi: 0x3c,
    hits: 25000,
    since: 'hs',
    price: 6252,
    deedLabel: 1116491,
  },
  {
    deed: 'orc ship deed',
    name: 'Orc ship',
    sort: 'galleon',
    multi: 0x18,
    hits: 100000,
    since: 'hs',
    pilot: 6,
    deck: 14,
    rune: -3,
    wheel: [-1, 7, 1, 7],
    holdAt: [0, 9],
    holdPieces: [-1, 9, 1, 10],
    cannons: [
      [0, -6],
      [-2, -2],
      [2, -2],
      [-2, 2],
      [2, 2],
      [-2, 6],
      [2, 6],
    ],
    holdStones: 14000,
    stages: 3,
    turnSeconds: 2,
    deedLabel: 1116738,
    dockedLabel: 1116747,
  },
  {
    deed: 'gargoyle ship deed',
    name: 'Gargoyle ship',
    sort: 'galleon',
    multi: 0x24,
    hits: 140000,
    since: 'hs',
    price: 200002,
    pilot: 1,
    deck: 16,
    rune: 3,
    wheel: [0, 2, 0, 2],
    holdAt: [0, 5],
    holdPieces: [-2, 5, 2, 8],
    cannons: [
      [0, -8],
      [-2, -5],
      [2, -5],
      [-2, -2],
      [2, -2],
      [-2, 1],
      [2, 1],
    ],
    holdStones: 12000,
    stages: 3,
    turnSeconds: 1,
    deedLabel: 1116739,
    dockedLabel: 1116748,
  },
  {
    deed: 'tokuno ship deed',
    name: 'Tokuno ship',
    sort: 'galleon',
    multi: 0x30,
    hits: 100000,
    since: 'hs',
    price: 150002,
    pilot: -1,
    deck: 7,
    rune: -3,
    wheel: [0, 7, 0, 7],
    holdAt: [0, 4],
    holdPieces: [-1, 4, 1, 5],
    cannons: [
      [0, -9],
      [-2, -3],
      [2, -3],
      [-2, 2],
      [2, 2],
    ],
    holdStones: 16000,
    stages: 3,
    turnSeconds: 3,
    deedLabel: 1116740,
    dockedLabel: 1116749,
  },
  {
    deed: 'britannian ship deed',
    name: 'Britannian ship',
    sort: 'galleon',
    multi: 0x40,
    hits: 200000,
    since: 'hs',
    pilot: 7,
    deck: 18,
    rune: -5,
    wheel: [0, 3, 0, 3],
    holdAt: [0, 8],
    holdPieces: [-1, 8, 1, 10],
    cannons: [
      [0, -9],
      [-3, -5],
      [3, -5],
      [-3, -1],
      [3, -1],
      [-3, 3],
      [3, 3],
      [-3, 7],
      [3, 7],
    ],
    holdStones: 28000,
    stages: 2,
    turnSeconds: 3,
    deedLabel: 1150017,
    dockedLabel: 1150100,
  },
  // Forsaken Foes' Pumpkin Rowboat (Publish 106: "A large pumpkin-styled rowboat"), the Fellowship Shop's: not
  // sold by shipwrights. Kept last, as each ship's kind is kept by its place in this list.
  {
    deed: 'pumpkin rowboat deed',
    name: 'pumpkin rowboat',
    sort: 'rowboat',
    multi: 0x50,
    hits: 25000,
    since: 'ej',
    deedLabel: 1159233,
  },
];

/** A ship's kind by the number its store keeps: a small ship for a number nothing knows. */
export const boatType = (index: number): BoatType => BOAT_TYPES[index] ?? BOAT_TYPES[0]!;

// ---- damage ----------------------------------------------------------------------

/** How damaged a ship is, from its durability (its hit points out of its most, as a percentage), and what the client calls it ("State: Pristine"). */
export const DAMAGE_LEVELS = ['Pristine', 'Slightly', 'Moderately', 'Heavily', 'Severely'] as const;
export type DamageLevel = (typeof DAMAGE_LEVELS)[number];

export function damageLevel(hits: number, most: number): number {
  const durability = (hits / most) * 100;
  if (durability >= 100) return 0;
  if (durability >= 75) return 1;
  if (durability >= 50) return 2;
  if (durability >= 25) return 3;
  return 4;
}

/** Below this durability a ship is scuttled: it will not sail, nor be piloted, until it is mended or held together. */
export const SCUTTLE_LEVEL = 25;
export const isScuttled = (hits: number, most: number): boolean =>
  (hits / most) * 100 < SCUTTLE_LEVEL;

/** The stage of damage a galleon's multis show for a level: none for Pristine and Slightly, the first for Moderately and Heavily, the second for Severely, as far as its kind has stages. */
export function damageStage(level: number, type: BoatType): number {
  const stage = level >= 4 ? 2 : level >= 2 ? 1 : 0;
  return Math.min(stage, (type.stages ?? 1) - 1);
}

/** A ship's multi, for where it faces (0 north to 3 west) and how damaged it shows. */
export const multiOf = (type: BoatType, facing: number, stage = 0): number =>
  type.multi + stage * 4 + (((facing % 4) + 4) % 4);

// ---- the waters ------------------------------------------------------------------

/** The ground a ship may be over: the sea's own land tiles, or the water statics laid on others. */
export const WATER_LAND: ReadonlySet<number> = new Set([168, 169, 170, 171, 310, 311]);
export const isWaterStatic = (id: number): boolean => id >= 0x1796 && id <= 0x17b2;
type Rect = readonly [x: number, y: number, width: number, height: number];
/** The waters of Felucca and Trammel a ship may be on, each x, y, width and height: all but the sixteen tiles at the maps' edges. */
const WATERS: readonly Rect[] = [
  [16, 16, 5120 - 32, 4096 - 32],
  [5136, 2320, 992, 1760],
  [6272, 1088, 319, 319],
];
/** Tokuno's waters. */
const TOKUNO_WATERS: readonly Rect[] = [[16, 16, 1448 - 32, 1448 - 32]];
/** The waters of a map that ships sail on: Felucca's and Trammel's, and Tokuno's; none elsewhere. */
export const watersOf = (map: number): readonly Rect[] =>
  map === 0 || map === 1 ? WATERS : map === 4 ? TOKUNO_WATERS : [];
export const inWaters = (map: number, x: number, y: number): boolean =>
  watersOf(map).some(
    ([wx, wy, width, height]) => x >= wx && y >= wy && x < wx + width && y < wy + height,
  );

// ---- sailing speeds --------------------------------------------------------------

/**
 * How fast a ship sails, as seconds a tile and the client's speed for it
 * (2 to 4): ahead at full speed a tile each quarter second, drifting (any
 * other way) or ahead at half speed each half second, drifting at half speed
 * each second. A rowboat, and from High Seas a ship moderately damaged or
 * worse or held together by emergency repairs, makes a tile a second
 * whatever it is told.
 */
export function sailingSpeed(
  order: { fast: boolean; drift: boolean },
  ship: { sort: ShipSort; level: number; propped: boolean },
): { seconds: number; client: number } {
  if (ship.sort === 'rowboat' || ship.propped || ship.level >= 2) return { seconds: 1, client: 2 };
  if (order.fast) return order.drift ? { seconds: 0.5, client: 3 } : { seconds: 0.25, client: 4 };
  return order.drift ? { seconds: 1, client: 2 } : { seconds: 0.5, client: 3 };
}

// ---- repairs ---------------------------------------------------------------------

/** What emergency repairs take: cloth and lumber, for so many minutes of sailing scuttled. */
export const EMERGENCY_CLOTH = 55;
export const EMERGENCY_WOOD = 25;
export const EMERGENCY_MINUTES = 6;
/** Lumber, and cloth, for each point of durability lost. */
const PER_POINT = 17;

/**
 * Permanent repairs: what mending a ship from its durability would take in
 * lumber and in cloth, less half of it at the most for the mender's
 * Carpentry and Tailoring (as 0 to 100), and at least a tenth of that to
 * begin. Given what they have, the share of the damage mended (0 to 1),
 * the lumber and the cloth used, or what is wanted to begin.
 *
 * The share is the smaller of what the lumber and the cloth each cover, and
 * each is used for that share alone.
 */
export function permanentRepair(
  durability: number,
  skill: { carpentry: number; tailoring: number },
  have: { wood: number; cloth: number },
): { share: number; wood: number; cloth: number } | { wanted: { wood: number; cloth: number } } {
  const lost = Math.max(0, 100 - durability);
  const wood = PER_POINT * lost * (1 - Math.min(100, skill.carpentry) / 200);
  const cloth = PER_POINT * lost * (1 - Math.min(100, skill.tailoring) / 200);
  if (have.wood < wood / 10 || have.cloth < cloth / 10)
    return { wanted: { wood: Math.floor(wood / 10), cloth: Math.floor(cloth / 10) } };
  const share = Math.min(1, wood > 0 ? have.wood / wood : 1, cloth > 0 ? have.cloth / cloth : 1);
  return { share, wood: Math.ceil(wood * share), cloth: Math.ceil(cloth * share) };
}

// ---- paint -----------------------------------------------------------------------

/** A galleon's paint: its own colour, and over it a paint's coats, each darker, fading a coat every two weeks. */
export interface Paint {
  /** Its own colour, which permanent paint changes and the remover returns it to. */
  base: number;
  /** The paint over it, and how many coats (none, no paint). */
  paint?: number;
  coats?: number;
  /** When the outer coat fades, in milliseconds since 1970. */
  fades?: number;
}

export const MOST_COATS = 4;
export const FADE_MS = 14 * 24 * 3600 * 1000;

/** The colour a galleon shows for its paint: its own, or its paint's darkened by its coats (two of the paints, made deeper upward in the hues, by adding). */
export function paintedHue(paint: Paint | undefined): number {
  if (!paint) return 0;
  const coats = paint.coats ?? 0;
  if (paint.paint === undefined || coats <= 0) return paint.base;
  return paint.paint === 1900 || paint.paint === 2213 ? paint.paint + coats : paint.paint - coats;
}

/** A galleon's own colour when it is put on the water: a yellow most of the time, otherwise a neutral. */
export const firstPaint = (roll: number, pick: number): number =>
  roll < 0.6 ? 1701 + Math.floor(pick * 54) : 1801 + Math.floor(pick * 108);

// ---- who may do what aboard a galleon -----------------------------------------------

/** How far someone is trusted aboard a galleon: from none to its captain's. Someone with none set is denied, unless something gives them more. */
export const ACCESS_LEVELS = ['none', 'denied', 'passenger', 'crew', 'officer', 'captain'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];
export const accessRank = (level: AccessLevel): number => ACCESS_LEVELS.indexOf(level);
/** Each in the client's words, for the security windows. */
export const ACCESS_WORDS: Readonly<Record<AccessLevel, number>> = {
  none: 1149725,
  denied: 1149726,
  passenger: 1149727,
  crew: 1149728,
  officer: 1149729,
  captain: 1149730,
};

/** Who a galleon's party access counts: nobody, only when its captain leads the party, or every member. */
export type PartyAccess = 'never' | 'leader' | 'members';

export interface Access {
  /** What anyone has; what a member of its captain's party has, and of its captain's guild. */
  public: AccessLevel;
  party: AccessLevel;
  partyCounts: PartyAccess;
  guild: AccessLevel;
  /** Each character given a level of their own, by serial: a denial among them stands against all the rest. */
  list: Record<string, AccessLevel>;
}

export const NEW_ACCESS = (): Access => ({
  public: 'none',
  party: 'none',
  partyCounts: 'never',
  guild: 'none',
  list: {},
});

/**
 * How far someone is trusted aboard a galleon: its captain (and staff)
 * wholly; one denied by name, not at all; otherwise the best of what they
 * are given by name, as anyone, as one of the party its captain is in
 * (counted as the galleon says), and as one of its captain's guild; and for
 * one given nothing, a passenger's if another character on their account is
 * trusted at all (the "implied" access).
 */
export function accessOf(
  access: Access,
  who: {
    serial: number;
    staff: boolean;
    owner: boolean;
    inParty: boolean;
    /** Whether the party they share is led by the galleon's captain. */
    ownerLeads: boolean;
    inGuild: boolean;
    others: readonly number[];
  },
): AccessLevel {
  if (who.staff || who.owner) return 'captain';
  const own = access.list[String(who.serial)];
  if (own === 'denied') return 'denied';
  let best: AccessLevel = own ?? 'none';
  const better = (level: AccessLevel): void => {
    if (accessRank(level) > accessRank(best)) best = level;
  };
  better(access.public);
  const partyCounts =
    access.partyCounts === 'members' || (access.partyCounts === 'leader' && who.ownerLeads);
  if (who.inParty && partyCounts) better(access.party);
  if (who.inGuild) better(access.guild);
  if (accessRank(best) <= accessRank('denied')) {
    const trusted = who.others.some((serial) => {
      const level = access.list[String(serial)];
      return level !== undefined && accessRank(level) > accessRank('denied');
    });
    if (trusted) return 'passenger';
  }
  return best;
}

// ---- a galleon's fittings ----------------------------------------------------------

export type FittingRole =
  'wheel' | 'line' | 'hold' | 'hold piece' | 'cannon pad' | 'mast' | 'deck' | 'rudder';

/** Turns an offset from facing north to facing so many quarters clockwise, as the ship turns. */
export function turned(x: number, y: number, facing: number): [number, number] {
  let [a, b] = [x, y];
  for (let i = 0; i < ((facing % 4) + 4) % 4; i++) [a, b] = [-b, a];
  return [a, b];
}

/** And back, from where it is to where it would be facing north. */
export const unturned = (x: number, y: number, facing: number): [number, number] =>
  turned(x, y, 4 - (((facing % 4) + 4) % 4));

/** The ropes ships are moored by, as the client draws them. */
// Forsaken Foes' pumpkin rowboat's mooring blocks are its ropes too.
export const ROPES: ReadonlySet<number> = new Set([0x14f8, 0x14fa, 42087, 42088]);

/**
 * What a fitting of a ship is, by its graphic and where it lies (from the
 * ship's middle, as it faces): its ropes by their look; a rowboat's every
 * other piece its rudder; a galleon's by its place facing north.
 */
export function roleOf(
  type: BoatType,
  fitting: { graphic: number; x: number; y: number },
  facing: number,
): FittingRole {
  if (ROPES.has(fitting.graphic)) return 'line';
  if (type.sort === 'rowboat') return 'rudder';
  const [x, y] = unturned(fitting.x, fitting.y, facing);
  const wheel = type.wheel;
  if (wheel && x >= wheel[0] && x <= wheel[2] && y >= wheel[1] && y <= wheel[3]) return 'wheel';
  if (type.holdAt && x === type.holdAt[0] && y === type.holdAt[1]) return 'hold';
  const box = type.holdPieces;
  if (box && x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3]) return 'hold piece';
  if (type.cannons?.some(([cx, cy]) => cx === x && cy === y)) return 'cannon pad';
  if (x === 0 && y === 0) return 'mast';
  return 'deck';
}
