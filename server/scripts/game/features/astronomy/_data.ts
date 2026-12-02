/**
 * What Endless Journey's astronomy (Publish 101, 20 September 2018) is made
 * of, as data: the four periods of the night and the hours of each, the
 * sky's pictures, the stars and the other things a telescope may show, the
 * coordinates a telescope resolves, the constellations as they are made,
 * the names of the "personal study" a gift telescope or orrery is from, and
 * Willebrord's tent beside the Moonglow Telescope with what stands in it.
 * The system is index.ts.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** "There are 1,000 constellations to discover" (the publish's notes). */
export const CONSTELLATIONS = 1000;

/** Right ascension, in whole hours: "RA can be measured from 0-24 ... increments of 1 hour of RA". */
export const RA_MAX = 24;
/**
 * Declination, kept in tenths of a degree so that it is exact: "DEC can be
 * measured from 0-90 ... increments of ... 0.2 degrees of DEC". So 0 to 900,
 * by twos.
 */
export const DEC_MAX = 900;
export const DEC_STEP = 2;

/** The night's four periods, in the game's order: the primer's "early evening (5pm-8pm), late at night (9pm-11pm), midnight (12am), or the middle of the night (1am-4am)". */
export const PERIODS = ['evening', 'late', 'midnight', 'middle'] as const;
export type Period = (typeof PERIODS)[number];

/** Each period's name, as the client words it (Evening, Late at night, Midnight, Middle of the night). */
export const PERIOD_CLILOC: Readonly<Record<Period, number>> = {
  evening: 1158506,
  late: 1158507,
  midnight: 1158508,
  middle: 1158509,
};

/**
 * The period of the night at an hour of the game's day, or nothing by day:
 * five to eight in the evening, nine to eleven, the hour of midnight, and
 * one to four in the morning ("After 4am daylight will drown out any
 * attempt"). The hour of midnight is the hour from twelve to one: one
 * reference server tests it as "24 or more and below 1", which no hour is,
 * and so has no midnight at all.
 */
export function periodAt(hours: number): Period | undefined {
  if (hours >= 17 && hours <= 20) return 'evening';
  if (hours >= 21 && hours <= 23) return 'late';
  if (hours === 0) return 'midnight';
  if (hours >= 1 && hours <= 4) return 'middle';
  return undefined;
}

/** The sky the telescope shows, by period (one of a few, at random), and by day. */
export const SKY: Readonly<Record<Period | 'day', readonly number[]>> = {
  day: [0x67e],
  evening: [0x67f],
  late: [0x680, 0x681, 0x682],
  midnight: [0x686],
  middle: [0x683, 0x684, 0x685],
};

/** A constellation's stars: four to seven, each one of the client's star pictures, somewhere in the eyepiece. */
export const STAR_ART: readonly [number, number] = [0x668, 0x67d];
export const STARS: readonly [number, number] = [4, 7];
export const STAR_X: readonly [number, number] = [180, 450];
export const STAR_Y: readonly [number, number] = [150, 400];

/**
 * What else is seen where no constellation is, one time in five: a comet, a
 * moon (Felucca or Trammel), a galaxy or a planet, each in one of its
 * pictures, with the words for it.
 */
export const SIGHTING_CHANCE = 0.2;
export const SIGHTINGS: readonly {
  readonly art: readonly [number, number];
  readonly cliloc: number;
}[] = [
  { art: [0x68d, 0x693], cliloc: 1158514 }, // You peer into the heavens and see...a comet!
  { art: [0x69f, 0x6a6], cliloc: 1158734 }, // ...Felucca!
  { art: [0x6a7, 0x6ae], cliloc: 1158735 }, // ...Trammel!
  { art: [0x6af, 0x6bc], cliloc: 1158736 }, // ...a galaxy!
  { art: [0x6bd, 0x6cd], cliloc: 1158737 }, // ...a planet!
];

/** The telescope's eyepiece: its digits (0 to 9 from this picture on), their frames, the buttons and the point. */
export const EYEPIECE = {
  digit: 0x58f,
  frame: 0x694,
  up: [0x697, 0x698],
  down: [0x699, 0x69a],
  view: [0x69b, 0x69c],
  point: 0x696,
} as const;

/** "The telescope is calibrating": one not used for ten minutes takes a moment first. */
export const CALIBRATE_SECONDS = 600;

/** How near one must stand: a telescope or orrery two tiles, the ledger, the primer and Willebrord three. */
export const TELESCOPE_RANGE = 2;
export const READ_RANGE = 3;
/** A chart is made from a telescope within so many tiles. */
export const CHART_RANGE = 10;

/** A constellation's name: unique, of one to thirty-six letters. */
export const NAME_MOST = 36;

/** The star chart's colour while indecipherable, and the look of a telescope and an orrery (off and on). */
export const UNCHARTED_HUE = 2500;
export const TELESCOPE = 0xa12c;
export const ORRERY_OFF = 0xa17c;
export const ORRERY_ON = 0xa17b;

/** One star of a constellation as the eyepiece shows it. */
export interface Star {
  readonly art: number;
  readonly x: number;
  readonly y: number;
}

/** A constellation as kept: where and when it is seen, its stars, and its discovery once it is made. */
export interface Constellation {
  readonly id: number;
  readonly period: Period;
  readonly ra: number;
  /** In tenths of a degree. */
  readonly dec: number;
  readonly stars: readonly Star[];
  name?: string;
  /** Who charted it (their serial and name), and when (milliseconds since 1970). */
  by?: number;
  byName?: string;
  on?: number;
}

const between = (low: number, high: number, roll: () => number): number =>
  low + Math.floor(roll() * (high - low + 1));

/**
 * Makes constellations until there are so many, each at a time and place no
 * other has: the periods taken in turn from the one with fewest, each at a
 * random right ascension and declination (by tenths, in steps of two, up to
 * ninety: one reference server gives declinations up to 90.8, which no
 * telescope can be set to, so some could never be seen).
 */
export function makeConstellations(
  have: readonly Constellation[],
  most: number,
  roll: () => number = Math.random,
): Constellation[] {
  const made = [...have];
  const taken = new Set(made.map((one) => `${one.period} ${one.ra} ${one.dec}`));
  let id = made.reduce((top, one) => Math.max(top, one.id + 1), 0);
  while (made.length < most) {
    const counts = PERIODS.map((period) => made.filter((one) => one.period === period).length);
    const period = PERIODS[counts.indexOf(Math.min(...counts))]!;
    // A place rolled at random; if it is taken, the next free one after it in
    // that period (wrapping round), so the making always ends, whatever the dice.
    const decs = DEC_MAX / DEC_STEP + 1;
    const places = (RA_MAX + 1) * decs;
    const first = between(0, RA_MAX, roll) * decs + between(0, decs - 1, roll);
    let place = -1;
    for (let step = 0; step < places; step++) {
      const at = (first + step) % places;
      if (!taken.has(`${period} ${Math.floor(at / decs)} ${(at % decs) * DEC_STEP}`)) {
        place = at;
        break;
      }
    }
    // The period with fewest is full, so every period is: no room for more.
    if (place < 0) break;
    const ra = Math.floor(place / decs),
      dec = (place % decs) * DEC_STEP;
    taken.add(`${period} ${ra} ${dec}`);
    const stars = Array.from({ length: between(STARS[0], STARS[1], roll) }, () => ({
      art: between(STAR_ART[0], STAR_ART[1], roll),
      x: between(STAR_X[0], STAR_X[1], roll),
      y: between(STAR_Y[0], STAR_Y[1], roll),
    }));
    made.push({ id: id++, period, ra, dec, stars });
  }
  return made;
}

/** A declination in words: 12.4, 90, 0.2. */
export const decText = (tenths: number): string =>
  tenths % 10 === 0 ? String(tenths / 10) : (tenths / 10).toFixed(1);

/**
 * Whose "personal study" a gift telescope or orrery is from ("Collectibles
 * available from the 'Personal Study' of some of Britannia's most notable
 * characters ... and a rare chance from your character's personal study"):
 * one of these, or, one time in a hundred, its owner's own.
 */
export const STUDY_NAMES: readonly string[] = [
  'Adranath',
  'Aeluva the Arcanist',
  'Aesthyron',
  'Anon',
  'Balaki',
  'Clanin',
  'Dexter',
  'Doctor Spector',
  'Dryus Doost',
  'Gilform',
  'Grizelda the Hag',
  'Hawkwind',
  'Heigel of Moonglow',
  'Intanya',
  "Juo'Nar",
  'King Blackthorn',
  'Koole the Arcanist',
  'Kronos',
  'Kyrnia',
  'Lathiari',
  'Leoric Gathenwale',
  'Lysander Gathenwale',
  'Malabelle',
  'Mariah',
  'Melissa',
  'Minax',
  'Mondain',
  'Mordra',
  'Mythran',
  'Neira the Necromancer',
  'Nystul',
  'Queen Zhah',
  'Relvinian',
  'Selsius the Astronomer',
  'Sutek',
  'Uzeraan',
  'Wexton the Apprentice',
];
export const OWN_STUDY_CHANCE = 0.01;

/** Willebrord's tent beside the Moonglow Telescope, on Trammel: where it stands. */
export const TENT_MAP = 1;
export const TENT_AT = { x: 4707, y: 1127, z: 0 } as const;
/** And what stands in and about it: Willebrord, the tent's own telescope and orrery, the ledger and the primer on its table. */
export const WILLEBRORD_AT = { x: 4706, y: 1128, z: 6 } as const;
export const TENT_THINGS: readonly {
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly z: number;
}[] = [
  { kind: 'personal telescope', x: 4705, y: 1128, z: 0 },
  { kind: 'brass orrery', x: 4705, y: 1126, z: 0 },
  { kind: 'constellation ledger', x: 4709, y: 1127, z: 4 },
  { kind: 'primer on britannian astronomy', x: 4709, y: 1126, z: 4 },
];

/** A piece of the tent: its look, where it stands from the tent's spot, and its colour. */
export interface TentPiece {
  readonly graphic: number;
  readonly dx: number;
  readonly dy: number;
  readonly dz: number;
  readonly hue: number;
}

const YELLOW = 2721;
const BLUE = 1156;
const run = (
  graphic: number,
  from: number,
  to: number,
  at: (i: number) => readonly [dx: number, dy: number],
  dz: number,
): TentPiece[] =>
  Array.from({ length: to - from + 1 }, (_, i) => {
    const [dx, dy] = at(from + i);
    return { graphic, dx, dy, dz, hue: BLUE };
  });
const piece = (graphic: number, dx: number, dy: number, dz: number, hue: number): TentPiece => ({
  graphic,
  dx,
  dy,
  dz,
  hue,
});

/** The tent: its walls of yellow and blue, its roof, the table within, and the two lamps without. */
export const TENT: readonly TentPiece[] = [
  piece(0x369, -1, 3, 0, YELLOW),
  piece(0x369, 2, 3, 0, YELLOW),
  piece(0x36a, 5, 1, 0, YELLOW),
  piece(0x36a, 5, -1, 0, YELLOW),
  piece(0x36f, -4, -1, 0, YELLOW),
  piece(0x36f, -4, 1, 0, YELLOW),
  piece(0x36e, -2, -3, 0, YELLOW),
  piece(0x36e, 2, -3, 0, YELLOW),
  piece(0x36c, -4, 3, 0, BLUE),
  piece(0x369, -3, 3, 0, BLUE),
  piece(0x369, -2, 3, 0, BLUE),
  piece(0x369, 3, 3, 0, BLUE),
  piece(0x369, 4, 3, 0, BLUE),
  piece(0x368, 5, 3, 0, BLUE),
  piece(0x36a, 5, 2, 0, BLUE),
  piece(0x36a, 5, 0, 0, BLUE),
  piece(0x36a, 5, -2, 0, BLUE),
  piece(0x36d, 5, -3, 0, BLUE),
  piece(0x36e, 4, -3, 0, BLUE),
  piece(0x36e, 3, -3, 0, BLUE),
  piece(0x36e, -3, -3, 0, BLUE),
  piece(0x36f, -4, -2, 0, BLUE),
  piece(0x36f, -4, 0, 0, BLUE),
  piece(0x36f, -4, 2, 0, BLUE),
  piece(0x36b, -4, -3, 0, 0),
  // The roof's corners and ridge.
  piece(0x663, 5, 3, 18, BLUE),
  piece(0x663, 4, 2, 21, BLUE),
  piece(0x663, 3, 1, 24, BLUE),
  piece(0x664, 5, -3, 18, BLUE),
  piece(0x664, 4, -2, 21, BLUE),
  piece(0x664, 3, -1, 24, BLUE),
  piece(0x666, -4, 3, 18, BLUE),
  piece(0x666, -3, 2, 21, BLUE),
  piece(0x666, -2, 1, 24, BLUE),
  piece(0x665, -4, -3, 18, BLUE),
  piece(0x665, -3, -2, 21, BLUE),
  piece(0x665, -2, -1, 24, BLUE),
  piece(0x668, 2, 0, 27, BLUE),
  piece(0x662, 1, 0, 27, BLUE),
  piece(0x662, 0, 0, 27, BLUE),
  piece(0x669, -1, 0, 27, BLUE),
  // The roof's slopes: south, north, west and east.
  ...run(0x601, -3, 4, (x) => [x, 3], 18),
  ...run(0x601, -2, 3, (x) => [x, 2], 21),
  ...run(0x601, -1, 2, (x) => [x, 1], 24),
  ...run(0x600, -3, 4, (x) => [x, -3], 18),
  ...run(0x600, -2, 3, (x) => [x, -2], 21),
  ...run(0x600, -1, 2, (x) => [x, -1], 24),
  ...run(0x5ff, -2, 2, (y) => [-4, y], 18),
  ...run(0x5ff, -1, 1, (y) => [-3, y], 21),
  piece(0x5ff, -2, 0, 24, BLUE),
  ...run(0x602, -2, 2, (y) => [5, y], 18),
  ...run(0x602, -1, 1, (y) => [4, y], 21),
  piece(0x602, 3, 0, 24, BLUE),
  // The table, and the lamps before the tent.
  piece(0xb6b, 2, 0, 0, 0),
  piece(0xb6c, 2, -1, 0, 0),
  piece(0x9cef, -1, 5, 0, 0),
  piece(0x9cef, 3, 5, 0, 0),
];
