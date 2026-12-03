/**
 * Britain Commons, Endless Journey's (Publish 99, 5 April 2018), as data: "a
 * new area has been added to Trammel Britain in the area southeast of the
 * First Bank of Britain. This open space makes for the perfect meeting place
 * and offers nearby access to essential city services such as a pub, a
 * stable master, and crafting stations."
 *
 * The Commons is drawn in the era's clients' Trammel map: its paving, its
 * flower beds and trees, the statue in the square, the forge and anvil by the
 * ore carts and water tub north of it, the stable's trough, hitching post,
 * hay and barding below the pub, and on the square's west side a pillared
 * hall up a flight of steps with a clerk's desk, the Commons' bank ("The
 * Britain Commons", a bank of Trammel alone on uo.com's map of Britain, at
 * 1471, 1708). Felucca's map keeps the buildings of before. What the server
 * adds is its name, its people and what of the decoration of before it built
 * over (index.ts).
 *
 * Not a script itself. Clean Up Britannia's exchange stone and Britain
 * officer, which Publish 100 put "in the Britain Commons", are Clean Up
 * Britannia's to place: they ask `inCommons`.
 */

/** Trammel's map, the only one with the Commons. */
export const COMMONS_MAP = 1;

/** What the region is called: `being.in(COMMONS_REGION)`. */
export const COMMONS_REGION = 'Britain Commons';

/**
 * Where it is, as rectangles of [x, y, width, height]: every tile of Trammel
 * there whose land the era's map changed from Felucca's (the square, the
 * hall and the forge's yard, 1447 to 1490 by 1692 to 1730), and the stable's
 * terrace under the pub (1491 to 1499 by 1699 to 1701).
 */
export const COMMONS_BOUNDS: readonly (readonly [number, number, number, number])[] = [
  [1447, 1692, 44, 39],
  [1491, 1699, 9, 3],
];

/** Whether a spot is in the Commons (on Trammel). */
export function inCommons(at: { map: number; x: number; y: number }): boolean {
  return (
    at.map === COMMONS_MAP &&
    COMMONS_BOUNDS.some(([x, y, w, h]) => at.x >= x && at.x < x + w && at.y >= y && at.y < y + h)
  );
}

/** One of the Commons' people: their kind, where they stand and the way they face (0 north, round by the east). */
export interface CommonsPerson {
  key: string;
  kind: string;
  x: number;
  y: number;
  z: number;
  facing: number;
}

/**
 * The Commons' people, each kept where it stands: the banker behind the
 * hall's desk (the Commons is a bank of uo.com's map), facing the steps, and
 * the stable master (an animal trainer, who stables) by the hitching post
 * under the pub, facing the square.
 */
export const COMMONS_PEOPLE: readonly CommonsPerson[] = [
  { key: 'banker', kind: 'banker', x: 1460, y: 1706, z: 6, facing: 2 },
  { key: 'stable master', kind: 'animaltrainer', x: 1497, y: 1701, z: 20, facing: 4 },
];

/**
 * The decoration of before that stood where the Commons' hall now stands, in
 * the building there on Felucca still: a drawer, a potted tree, a large
 * candle and three bamboo chairs of Britain's decoration file, all at the old
 * floor's height under the hall's raised one. Gone on Trammel from the era.
 */
export const DECORATION_GONE: readonly { file: string; x: number; y: number }[] = [
  { file: 'Britannia/britain.cfg', x: 1460, y: 1705 },
  { file: 'Britannia/britain.cfg', x: 1464, y: 1704 },
  { file: 'Britannia/britain.cfg', x: 1460, y: 1704 },
  { file: 'Britannia/britain.cfg', x: 1451, y: 1708 },
  { file: 'Britannia/britain.cfg', x: 1455, y: 1708 },
  { file: 'Britannia/britain.cfg', x: 1461, y: 1708 },
];

/** The Commons' status, as the panel and the API read it. */
export interface CommonsStatus {
  /** Whether the world's era has the Commons, and its Trammel is open. */
  era: boolean;
  placed: boolean;
  /** Whether staff took the people away: they are not placed again of themselves (at a start, or as Trammel opens) until staff place them. */
  removed: boolean;
  map: number;
  region: string;
  bounds: readonly (readonly [number, number, number, number])[];
  people: {
    key: string;
    kind: string;
    x: number;
    y: number;
    z: number;
    serial: number | null;
    standing: boolean;
  }[];
  /** How many places of the decoration of before are gone from Trammel. */
  decorationGone: number;
}
