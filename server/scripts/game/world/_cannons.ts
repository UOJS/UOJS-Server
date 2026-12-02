import type { ResistKind } from '@uojs/server/scripting';
import { damageLevel, type BoatType } from './_ships.ts';

/**
 * High Seas' ship cannons (Publish 68, October 2010), their ammunition, and
 * the reckonings of a shot: not a script itself (it begins with an
 * underscore), but what the cannons system (cannons.ts) fires by, kept apart
 * so that it can be checked on its own.
 *
 * A galleon's cannons stand on its weapon pads, one to a pad: the light ship
 * cannon reaches eight tiles and the heavy ten, and each takes its own
 * powder charges and ammunition. The one at the bow points the way the ship
 * faces; those along its sides point out to port and to starboard.
 *
 * A shot flies out along the way the cannon points, a tenth of a second to
 * the tile, and spreads as it goes: three tiles wide at first, and a tile
 * more on each side every third tile out, to the tile past its reach. It
 * strikes the first rank where it finds anything to strike: a cannonball
 * (and flame and frost shot) a ship there that is an enemy, or one of the
 * sea's great beasts; grapeshot everyone there.
 *
 * Endless Journey's cannons (Publish 104) are here too: the culverin,
 * carronade and blundercannon, their ammunition of no size, the magazine and
 * PREP's steps, and what High Seas' things become when a world comes to it.
 */

/**
 * A cannon's size: High Seas' light and heavy; Endless Journey's culverin
 * (light), carronade (heavy) and blundercannon (massive).
 */
export type CannonSize = 'light' | 'heavy' | 'massive';
/** High Seas' two sizes. */
export type HsCannonSize = 'light' | 'heavy';

export interface CannonType {
  size: CannonSize;
  /** The kind the cannon is made as, and its deed's. */
  kind: string;
  deed: string;
  /** How many tiles it reaches. */
  range: number;
  /** How many seconds cleaning, charging, loading and priming each take. */
  actionSeconds: number;
  /** Its graphics, pointing north, east, south and west. */
  graphics: readonly [n: number, e: number, s: number, w: number];
  /** The powder charge it takes. */
  charge: string;
}

export const CANNONS: Readonly<Record<HsCannonSize, CannonType>> = {
  light: {
    size: 'light',
    kind: 'light ship cannon',
    deed: 'light ship cannon deed',
    range: 8,
    actionSeconds: 1.5,
    graphics: [16920, 16921, 16918, 16919],
    charge: 'light powder charge',
  },
  heavy: {
    size: 'heavy',
    kind: 'heavy ship cannon',
    deed: 'heavy ship cannon deed',
    range: 10,
    actionSeconds: 2,
    graphics: [16924, 16925, 16922, 16923],
    charge: 'heavy powder charge',
  },
};

/**
 * Endless Journey's cannons (Publish 104, 19 March 2019: "The light cannon is
 * now the culverin, and the heavy cannon is now the carronade"), and the
 * blundercannon of Rising Tide's second month (spring 2019: "Blundercannon,
 * 25,000 doubloons", game/features/rising-tide/index.ts). Each is worked by PREP, which draws its
 * powder charge, shot and fuse from the cannon's own magazine, a step at a
 * time: the culverin's steps a second and a half, the carronade's and the
 * blundercannon's two. The culverin and carronade reach ten tiles, the
 * blundercannon twelve. They take one powder charge and one ammunition, of
 * no size.
 */
export const EJ_CANNONS: Readonly<Record<CannonSize, CannonType>> = {
  light: {
    size: 'light',
    kind: 'culverin',
    deed: 'culverin deed',
    range: 10,
    actionSeconds: 1.5,
    graphics: [16920, 16921, 16918, 16919],
    charge: 'powder charge',
  },
  heavy: {
    size: 'heavy',
    kind: 'carronade',
    deed: 'carronade deed',
    range: 10,
    actionSeconds: 2,
    graphics: [16924, 16925, 16922, 16923],
    charge: 'powder charge',
  },
  massive: {
    size: 'massive',
    kind: 'blundercannon',
    deed: 'blundercannon deed',
    range: 12,
    actionSeconds: 2,
    graphics: [41666, 41667, 41664, 41665],
    charge: 'powder charge',
  },
};

/**
 * Forsaken Foes' Pumpkin Cannon (Publish 106, the Fellowship Shop's, 50,000
 * silver): "A pumpkin-styled blundercannon. Placed on a ship, it fires all
 * ship weapon ammo types": the blundercannon's numbers in its own looks. (A
 * reference server gives it ten tiles; the notes have it a blundercannon.)
 */
export const PUMPKIN_CANNON: CannonType = {
  size: 'massive',
  kind: 'pumpkin cannon',
  deed: 'pumpkin cannon deed',
  range: 12,
  actionSeconds: 2,
  graphics: [41981, 41982, 41979, 41980],
  charge: 'powder charge',
};
/** A cannon's type by what is kept of it: its size, or the pumpkin cannon. */
export const typeOfState = (
  state: { size: CannonSize; pumpkin?: boolean },
  ej: boolean,
): CannonType => (state.pumpkin && ej ? PUMPKIN_CANNON : typeOfSize(state.size, ej));

/** The cannons of an era: High Seas' light and heavy, or Endless Journey's three. */
export const cannonTypes = (ej: boolean): Readonly<Partial<Record<CannonSize, CannonType>>> =>
  ej ? EJ_CANNONS : CANNONS;
/** A cannon's type by its size in an era (a High Seas world has no blundercannon: its light one stands in). */
export const typeOfSize = (size: CannonSize, ej: boolean): CannonType =>
  ej ? EJ_CANNONS[size] : CANNONS[size === 'massive' ? 'heavy' : size];

/** A cannon's kind by the kind of its thing, of either era. */
export const cannonType = (kind: string | undefined): CannonType | undefined =>
  [...Object.values(CANNONS), ...Object.values(EJ_CANNONS), PUMPKIN_CANNON].find(
    (type) => type.kind === kind,
  );

export type AmmoSort = 'cannonball' | 'grapeshot' | 'flame' | 'frost';

export interface Ammo {
  kind: string;
  /** The size of cannon it is for; Endless Journey's, of any. */
  size: CannonSize | 'any';
  sort: AmmoSort;
  /** The harm it does, least and most: to a hull (a seventh of it lands) or to someone. */
  damage: readonly [number, number];
  /** What its harm is made of, in percent. */
  types: Partial<Record<ResistKind, number>>;
  /** What the cannon's tooltip and window call it loaded, in the client's words. */
  name: number;
}

/**
 * The ammunition: the four the notes promise ("4 new ship ammo types":
 * cannonball, grapeshot, and frost and flame cannonballs), each light and
 * heavy. Flame and frost shot harm a hull as a light cannonball does, and
 * those near where they strike as well.
 */
export const AMMO: readonly Ammo[] = [
  {
    kind: 'light cannonball',
    size: 'light',
    sort: 'cannonball',
    damage: [5000, 5000],
    types: { physical: 100 },
    name: 1095804,
  },
  {
    kind: 'heavy cannonball',
    size: 'heavy',
    sort: 'cannonball',
    damage: [6500, 6500],
    types: { physical: 100 },
    name: 1095804,
  },
  {
    kind: 'light grapeshot',
    size: 'light',
    sort: 'grapeshot',
    damage: [40, 50],
    types: { physical: 100 },
    name: 1095741,
  },
  {
    kind: 'heavy grapeshot',
    size: 'heavy',
    sort: 'grapeshot',
    damage: [50, 75],
    types: { physical: 100 },
    name: 1095741,
  },
  {
    kind: 'light flame cannonball',
    size: 'light',
    sort: 'flame',
    damage: [5000, 5000],
    types: { physical: 50, fire: 50 },
    name: 1149633,
  },
  {
    kind: 'heavy flame cannonball',
    size: 'heavy',
    sort: 'flame',
    damage: [5000, 5000],
    types: { physical: 50, fire: 50 },
    name: 1149633,
  },
  {
    kind: 'light frost cannonball',
    size: 'light',
    sort: 'frost',
    damage: [5000, 5000],
    types: { physical: 50, cold: 50 },
    name: 1149634,
  },
  {
    kind: 'heavy frost cannonball',
    size: 'heavy',
    sort: 'frost',
    damage: [5000, 5000],
    types: { physical: 50, cold: 50 },
    name: 1149634,
  },
];

/**
 * Endless Journey's ammunition (Publish 104: "'light' and 'heavy' versions
 * are merged into powder charge, cannonball, grapeshot, frost cannonball, and
 * flame cannonball"), each for any cannon. A cannonball's harm is as before;
 * grapeshot does 100 to 150 to each it strikes. The frost cannonball harms as
 * the flame one does (the reference servers give it 30 to 50 against the
 * flame one's 5,000: a slip, as the two came together and High Seas' were
 * alike).
 */
export const EJ_AMMO: readonly Ammo[] = [
  {
    kind: 'cannonball',
    size: 'any',
    sort: 'cannonball',
    damage: [5000, 5000],
    types: { physical: 100 },
    name: 1095804,
  },
  {
    kind: 'grapeshot',
    size: 'any',
    sort: 'grapeshot',
    damage: [100, 150],
    types: { physical: 100 },
    name: 1095741,
  },
  {
    kind: 'flame cannonball',
    size: 'any',
    sort: 'flame',
    damage: [5000, 5000],
    types: { physical: 50, fire: 50 },
    name: 1149633,
  },
  {
    kind: 'frost cannonball',
    size: 'any',
    sort: 'frost',
    damage: [5000, 5000],
    types: { physical: 50, cold: 50 },
    name: 1149634,
  },
];

/** Ammunition by its kind, of either era. */
export const ammoOf = (kind: string | undefined): Ammo | undefined =>
  AMMO.find((ammo) => ammo.kind === kind) ?? EJ_AMMO.find((ammo) => ammo.kind === kind);

/** The ammunition a staff hand or a ship's crew loads by its sort and the cannon's size (from Endless Journey, of any size). */
export const ammoFor = (size: CannonSize, sort: AmmoSort, ej = false): Ammo =>
  ej
    ? EJ_AMMO.find((ammo) => ammo.sort === sort)!
    : AMMO.find(
        (ammo) => ammo.size === (size === 'massive' ? 'heavy' : size) && ammo.sort === sort,
      )!;

/** Endless Journey's powder charge, the one for every cannon. */
export const EJ_CHARGE = 'powder charge';

/**
 * What High Seas' things become when a world comes to Endless Journey
 * (Publish 104: "All existing cannons must be dismantled and replaced"; here
 * each is replaced where it stands, as it was): the cannons and their deeds,
 * the light and heavy ammunition and powder charges, each pile keeping its
 * amount.
 */
export const REMADE_IN_EJ: Readonly<Record<string, string>> = {
  'light ship cannon': 'culverin',
  'heavy ship cannon': 'carronade',
  'light ship cannon deed': 'culverin deed',
  'heavy ship cannon deed': 'carronade deed',
  'light cannonball': 'cannonball',
  'heavy cannonball': 'cannonball',
  'light grapeshot': 'grapeshot',
  'heavy grapeshot': 'grapeshot',
  'light flame cannonball': 'flame cannonball',
  'heavy flame cannonball': 'flame cannonball',
  'light frost cannonball': 'frost cannonball',
  'heavy frost cannonball': 'frost cannonball',
  'light powder charge': 'powder charge',
  'heavy powder charge': 'powder charge',
};
/** What a kind is in Endless Journey: itself, or what High Seas' became. */
export const inEj = (kind: string): string => REMADE_IN_EJ[kind] ?? kind;

// ---- Endless Journey's magazine and PREP ---------------------------------------------------

/**
 * A cannon's magazine (Publish 104: "Cannons are now containers. Firing
 * supplies go into the magazine"): three piles at most, of three hundred
 * stones, of powder charges, ammunition and fuse cord.
 */
export const MAGAZINE_ITEMS = 3;
export const MAGAZINE_STONES = 300;
export const MAGAZINE_KINDS: ReadonlySet<string> = new Set([
  'powder charge',
  'cannonball',
  'grapeshot',
  'flame cannonball',
  'frost cannonball',
  'fuse cord',
]);
/** The first step of PREP, readying the cannon with a ramrod in the pack, takes four seconds. */
export const PREP_SECONDS = 4;
/** From Endless Journey the fuse burns a second and a half. */
export const EJ_FUSE_SECONDS = 1.5;
/** From Endless Journey a cannon is worked from within two tiles ("The player must be within 2 tiles"), from aboard its ship. */
export const EJ_WORK_RANGE = 2;
/** The steps of PREP, in order. */
export const PREP_STEPS = ['prep', 'charge', 'load', 'prime'] as const;
export type PrepStep = (typeof PREP_STEPS)[number];

/** Whether an Endless Journey cannon may be fired: readied, charged, loaded and primed. */
export const canLightEj = (state: CannonState): boolean =>
  state.prepared === true && state.charged && state.primed && state.ammo !== undefined;

/** The next step of PREP an Endless Journey cannon wants, or none if it is ready. */
export function nextStep(state: CannonState): PrepStep | undefined {
  if (!state.prepared) return 'prep';
  if (!state.charged) return 'charge';
  if (state.ammo === undefined) return 'load';
  if (!state.primed) return 'prime';
  return undefined;
}

/** An Endless Journey cannon fired: empty, to be readied again. */
export function afterShotEj(state: CannonState): CannonState {
  const { ammo: _ammo, paused: _paused, ...rest } = state;
  return { ...rest, prepared: false, charged: false, primed: false };
}

/**
 * A High Seas cannon's state as an Endless Journey one: what it held kept
 * (its ammunition by its new kind), swabbing done with, and readied if it
 * had been charged.
 */
export function ejStateOf(state: CannonState): CannonState {
  const { ammo, paused: _paused, ...rest } = state;
  return {
    ...rest,
    cleaned: true,
    shots: 0,
    prepared: state.prepared ?? (state.charged || ammo !== undefined || state.primed),
    ...(ammo !== undefined ? { ammo: inEj(ammo) } : {}),
  };
}

/** What the ammunition tooltip says of an empty cannon: "None". */
export const NO_AMMO = 1116033;

/** A cannon's most hit points; it is destroyed with none left. */
export const CANNON_HITS = 100;
/** A cannon wears from 0 to 4 points a shot fired by a player. */
export const WEAR_MOST = 4;
/** After so many shots a cannon is dirty, and must be swabbed before it is charged again. */
export const SHOTS_BEFORE_DIRTY = 10;
/** A hull takes a seventh of a cannonball's harm. */
export const HULL_SHARE = 7;
/** Seconds from the fuse being lit to the shot; and a shot's flight, a tile. */
export const FUSE_SECONDS = 2;
export const TILE_SECONDS = 0.1;
/** How far one may stand from a cannon to work it, and from where a deed may place one. */
export const WORK_RANGE = 3;
export const PLACE_RANGE = 2;
/** What flame and frost shot do to each one within a tile of where they strike. */
export const SPLASH_DAMAGE = 35;
/** A lit match burns for an hour. */
export const MATCH_MINUTES = 60;
/** Iron ingots for each point of a cannon's durability mended, less half at the most for Blacksmithy. */
const INGOTS_PER_POINT = 36;

/** What a cannon is, and how far through being made ready. */
export interface CannonState {
  size: CannonSize;
  cleaned: boolean;
  /** Shots since it was last swabbed. */
  shots: number;
  charged: boolean;
  /** The kind of ammunition loaded, if any. */
  ammo?: string;
  primed: boolean;
  hits: number;
  /** From Endless Journey: whether PREP's first step (the ramrod) is done. */
  prepared?: boolean;
  /** From Endless Journey: the step of PREP stopped when its worker left the ship, to be resumed. */
  paused?: PrepStep;
  /** Forsaken Foes' pumpkin cannon, a blundercannon in its own looks. */
  pumpkin?: boolean;
}

export const NEW_CANNON = (size: CannonSize, pumpkin = false): CannonState => ({
  size,
  ...(pumpkin ? { pumpkin: true } : {}),
  cleaned: true,
  shots: 0,
  charged: false,
  primed: false,
  hits: CANNON_HITS,
});

/** Whether a cannon may be fired: swabbed, charged, loaded and primed. */
export const canLight = (state: CannonState): boolean =>
  state.cleaned && state.charged && state.primed && state.ammo !== undefined;

/** A cannon fired: dirty once it has fired too often since it was swabbed, and empty. */
export function afterShot(state: CannonState): CannonState {
  const dirty = state.shots >= SHOTS_BEFORE_DIRTY;
  const { ammo: _ammo, ...rest } = state;
  return {
    ...rest,
    shots: state.shots + 1,
    cleaned: state.cleaned && !dirty,
    charged: false,
    primed: false,
  };
}

/** How damaged a cannon is, as a ship is: 0 pristine to 4 severely. */
export const cannonLevel = (state: CannonState): number => damageLevel(state.hits, CANNON_HITS);

// ---- where a cannon points ---------------------------------------------------------

/**
 * Which way a cannon points, as a quarter (0 north to 3 west), from where it
 * stands on its ship facing north: on the middle line, the way the ship
 * faces; to port, a quarter to its left; to starboard, a quarter right.
 */
export function cannonFacing(northX: number, shipFacing: number): number {
  const facing = ((shipFacing % 4) + 4) % 4;
  if (northX === 0) return facing;
  return northX < 0 ? (facing + 3) % 4 : (facing + 1) % 4;
}

/** A cannon's look pointing a way: the culverin and carronade look as the light and heavy cannons did. */
export const cannonGraphic = (size: CannonSize, quarter: number, pumpkin = false): number =>
  (pumpkin ? PUMPKIN_CANNON : EJ_CANNONS[size]).graphics[((quarter % 4) + 4) % 4]!;

/** The way a graphic points, if it is a cannon's. */
export function graphicFacing(graphic: number): number | undefined {
  for (const type of [...Object.values(EJ_CANNONS), PUMPKIN_CANNON]) {
    const at = type.graphics.indexOf(graphic);
    if (at >= 0) return at;
  }
  return undefined;
}

/**
 * Where on its ship a cannon stands, as the client's words for the cannon's
 * window number them from 1149614: the bow, the bow to port and starboard,
 * amidships to port and starboard, aft to port and starboard, and aft. A
 * side's pads are the bow's at the fore, the stern's at the aft, and
 * amidships between.
 */
export const POSITIONS = [
  'bow',
  'bow port',
  'bow starboard',
  'amidships port',
  'amidships starboard',
  'aft port',
  'aft starboard',
  'aft',
] as const;

export function positionOf(type: BoatType, northX: number, northY: number): number {
  if (northX === 0) return northY <= 0 ? 0 : 7;
  const rows = [...new Set((type.cannons ?? []).filter(([x]) => x !== 0).map(([, y]) => y))].sort(
    (a, b) => a - b,
  );
  const row = rows.indexOf(northY);
  const starboard = northX > 0 ? 1 : 0;
  if (row <= 0) return 1 + starboard;
  if (row === rows.length - 1) return 5 + starboard;
  return 3 + starboard;
}

// ---- a shot's flight ----------------------------------------------------------------

const STEPS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

/**
 * The tiles a shot passes over, rank by rank from the cannon out: at each
 * distance, the tiles across its way, three wide at first and a tile more on
 * each side every third tile, to the tile past its reach.
 */
export function lineOfFire(
  from: { x: number; y: number },
  quarter: number,
  range: number,
): { distance: number; tiles: { x: number; y: number }[] }[] {
  const [dx, dy] = STEPS[((quarter % 4) + 4) % 4]!;
  const ranks: { distance: number; tiles: { x: number; y: number }[] }[] = [];
  let spread = 1;
  for (let distance = 1; distance <= range + 1; distance++) {
    if (distance % 3 === 0) spread++;
    const tiles: { x: number; y: number }[] = [];
    for (let across = -spread; across <= spread; across++)
      tiles.push(
        dx === 0
          ? { x: from.x + across, y: from.y + dy * distance }
          : { x: from.x + dx * distance, y: from.y + across },
      );
    ranks.push({ distance, tiles });
  }
  return ranks;
}

/**
 * Where on a ship a ball is seen to strike, near the tile it was aimed at
 * and further along its way: a tile either side, up to two on (by two rolls
 * from 0 to 1).
 */
export function impactNear(
  at: { x: number; y: number },
  quarter: number,
  across: number,
  along: number,
): { x: number; y: number } {
  const side = Math.min(1, Math.floor(across * 3)) - 1;
  const on = Math.min(2, Math.floor(along * 3));
  const [dx, dy] = STEPS[((quarter % 4) + 4) % 4]!;
  return dx === 0 ? { x: at.x + side, y: at.y + dy * on } : { x: at.x + dx * on, y: at.y + side };
}

/** A roll of harm between its least and most, by a roll from 0 to 1. */
export const rollDamage = ([least, most]: readonly [number, number], roll: number): number =>
  least + Math.floor(roll * (most - least + 1 - 1e-9));

/** What a ball does to a hull: a seventh of its harm. */
export const hullDamage = (harm: number): number => Math.floor(harm / HULL_SHARE);

// ---- who may fire on whom --------------------------------------------------------

/**
 * Whether a ship is an enemy of another (or of someone): anywhere without
 * Trammel's rules, always; under them, unless both are players' (a ship of
 * nobody's, or of a creature's, a pirate's, is anyone's enemy).
 */
export const shipsAreEnemies = (rules: {
  trammel: boolean;
  ownerIsPlayer: boolean;
  otherIsPlayer: boolean;
}): boolean => !rules.trammel || !rules.ownerIsPlayer || !rules.otherIsPlayer;

// ---- repairs -----------------------------------------------------------------------

/**
 * Mending a cannon: 36 iron ingots for each point of durability lost, less
 * half at the most for the mender's Blacksmithy (0 to 100), and at least a
 * tenth of that to begin. Given the ingots there are, the ingots used and
 * the cannon's hit points after, or what is wanted to begin.
 */
export function cannonRepair(
  hits: number,
  blacksmithy: number,
  ingots: number,
): { used: number; hits: number } | { wanted: number } {
  const durability = (hits / CANNON_HITS) * 100;
  const needed = INGOTS_PER_POINT * (100 - durability) * (1 - Math.min(100, blacksmithy) / 200);
  if (ingots < needed / 10) return { wanted: Math.floor(needed / 10) };
  const share = needed <= 0 ? 1 : Math.min(1, ingots / needed);
  return {
    used: Math.ceil(needed * share),
    hits: Math.min(CANNON_HITS, hits + Math.floor((CANNON_HITS - hits) * share)),
  };
}

// ---- niter -----------------------------------------------------------------------

/** The sizes of a niter deposit, by its hit points (forty to a size), and their words: Small to Gigantic. */
export const NITER_SIZES = ['Small', 'Large', 'Huge', 'Massive', 'Gigantic'] as const;
/** Each size's look, Small to Gigantic. */
export const NITER_GRAPHICS = [4965, 4964, 4967, 4961, 4962] as const;
export const NITER_PER_SIZE = 40;
export const niterSize = (hits: number): number =>
  Math.min(4, Math.max(0, Math.ceil(hits / NITER_PER_SIZE) - 1));

/**
 * The chance of uncovering a niter deposit with a dig: a ten-thousandth for
 * each point of Mining and a hundred-and-fifty-thousandth for each of luck,
 * a third less from aboard a ship.
 */
export const niterChance = (mining: number, luck: number, aboard: boolean): number => {
  const chance = mining / 9999 + luck / 150000;
  return aboard ? chance - chance * 0.33 : chance;
};
