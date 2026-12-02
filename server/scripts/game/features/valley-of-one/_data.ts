/**
 * The Valley of One's places and numbers, from Time of Legends' Publish 92
 * (2 March 2016; features/valley-of-one/index.ts says what is done with them).
 * Where the publish and the guides give none, the reference server's.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TER_MUR = 5;

/** A rectangle: x, y, width and height, as the reference server writes them (its far edges outside it). */
export type Rect = readonly [x: number, y: number, width: number, height: number];
export const within = ([x, y, w, h]: Rect, at: { x: number; y: number }): boolean =>
  at.x >= x && at.x < x + w && at.y >= y && at.y < y + h;

/** The quests, by the names they are kept by. */
export const QUESTS = {
  essence: 'time is of the essence',
  uniting: 'uniting the tribes',
  hunt: 'the great hunt',
  nest: 'empty nest',
  volcano: 'the great volcano',
  ambush: 'pride of the ambush',
  ape: 'the great ape',
} as const;

/** How long King Blackthorn's orders are carried before the quest fails: "nine minutes to leave the castle, mount your steed, and deliver the orders". */
export const ORDERS_SECONDS = 9 * 60;

/** How many hatchlings, lava rocks and cubs each tribe asks for. */
export const RESCUES = 5;

// ---- the Urali's nests ----------------------------------------------------------------

/** A nest's pieces about its spot: graphic, x, y, height and colour; its egg is last. */
export const NEST_PIECES: readonly (readonly [number, number, number, number, number])[] = [
  [3518, 0, 0, 0, 449],
  [3270, 0, 0, 2, 551],
  [3374, 0, 0, 2, 551],
];
export const EGG = { graphic: 16831, dx: 1, dy: 1, dz: 15 } as const;
/** How near a nest one on the quest must come to rouse its poachers. */
export const NEST_RANGE = 3;
/** One who has saved a nest's hatchling rouses that nest again only so rarely as they move about it. */
export const NEST_AGAIN = 0.015;
/** Poachers come three at a time, within two tiles of whom they are after. */
export const POACHERS = 3;
/** Seconds from the poachers' defeat until the egg hatches: fifteen to thirty. */
export const HATCH_SECONDS: readonly [number, number] = [15, 30];
/** Seconds a nest rests once its hatchling is safe: two to six minutes. */
export const NEST_REST: readonly [number, number] = [120, 360];
/** The egg is back a minute after. */
export const EGG_BACK = 60;
/** Five minutes from the first poachers, a nest still fought over is lost (and another is laid later). */
export const NEST_DEADLINE = 5 * 60;

// ---- the Kurak's enclosures ----------------------------------------------------------------

/** An enclosure's fence about its spot: graphic, x, y. Its door is at two and two; its cub at one and one. */
export const PEN_FENCE: readonly (readonly [number, number, number])[] = [
  [2103, 0, 0],
  [2103, 0, 1],
  [2103, 0, 2],
  [2102, 1, 2],
  [2101, 3, 2],
  [2103, 3, 1],
  [2103, 3, 0],
  [2102, 2, -1],
  [2102, 1, -1],
  [2102, 3, -1],
];
export const PEN_DOOR = { graphic: 2086, dx: 2, dy: 2 } as const;
export const PEN_CUB = { dx: 1, dy: 1 } as const;
/** Where a freed cub goes home to: the Kurak village. */
export const CUB_HOME = { x: 354, y: 1894, z: 2 } as const;
/** How near home a freed cub must come to be safe. */
export const CUB_HOME_RANGE = 2;
/** A freed cub that never comes home is gone after half an hour. */
export const CUB_LOST = 30 * 60;

/**
 * The lock's paths through its four by four grid (cells 0 to 15, row by row),
 * each from the top left to the bottom right; one is drawn for each door. The
 * reference server's twelfth path steps from 9 to 1 and from 11 to 12, which
 * no button can do: it is the row 8 to 11 here, as the path plainly means.
 */
export const LOCK_PATHS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 7, 11, 15],
  [0, 4, 8, 12, 13, 9, 5, 1, 2, 6, 10, 14, 15],
  [0, 4, 5, 1, 2, 3, 7, 6, 10, 14, 15],
  [0, 4, 8, 12, 13, 14, 10, 6, 2, 3, 7, 11, 15],
  [0, 4, 5, 9, 13, 14, 10, 11, 15],
  [0, 4, 5, 1, 2, 6, 10, 9, 13, 14, 15],
  [0, 1, 5, 4, 8, 12, 13, 14, 10, 11, 15],
  [0, 1, 2, 6, 5, 4, 8, 12, 13, 9, 10, 11, 15],
  [0, 1, 5, 6, 7, 11, 10, 9, 13, 14, 15],
  [0, 1, 5, 6, 7, 11, 15],
  [0, 1, 5, 6, 10, 9, 13, 14, 15],
  [0, 1, 2, 3, 7, 6, 5, 4, 8, 9, 10, 11, 15],
  [0, 4, 8, 12, 13, 14, 15],
  [0, 4, 5, 9, 8, 12, 13, 14, 10, 6, 2, 3, 7, 11, 15],
];
export type Way = 'up' | 'right' | 'down' | 'left';
/** The cell a way leads to from another, or nothing off the grid. */
export function stepFrom(cell: number, way: Way): number | undefined {
  const row = Math.floor(cell / 4),
    col = cell % 4;
  if (way === 'up') return row > 0 ? cell - 4 : undefined;
  if (way === 'down') return row < 3 ? cell + 4 : undefined;
  if (way === 'left') return col > 0 ? cell - 1 : undefined;
  return col < 3 ? cell + 1 : undefined;
}
/** The base Lockpicking that may see the lock's next step. */
export const PICK_SKILL = 100;
/** A dart's harm, as a wrong turn of the lock half the time fires one. */
export const DART: readonly [number, number] = [20, 40];
/** How many trappers ambush one who turns the lock wrongly, the other half of the time; they last ten minutes. */
export const TRAPPERS = 3;
export const TRAPPER_LIFE = 10 * 60;

// ---- the Jukari's volcano ------------------------------------------------------------------

/** The caldera's floor, where the lava rocks are mined. */
export const VOLCANO_MINE: Rect = [879, 1568, 95, 95];
/** The volcano as a whole, whose lava flows while anyone is in it. */
export const VOLCANO: Rect = [832, 1502, 255, 217];
/** The chance a dig on the quest turns anything up; then, by Mining from 90 to 100, a volcano elemental eight times in a hundred, else a lava rock below 55. */
export const DIG_CHANCE = 0.05;
export const ELEMENTAL_CHANCE = 0.08;
export const ROCK_CHANCE = 0.55;
/** Where the lava begins, and how it spreads: two tiles every half second, seventy times. */
export const LAVA_START: Rect = [927, 1615, 2, 2];
export const LAVA_STAGES = 70;
export const LAVA_STEP = 0.45;
/** Seconds between the lava's flows: twenty to thirty, and looked at every ten. */
export const LAVA_REST: readonly [number, number] = [20, 30];
/** The lava's harm, all fire. */
export const LAVA_HARM: readonly [number, number] = [200, 300];
/** The ends of the sandy passages, where the lava never comes. */
export const SAFE_ZONES: readonly Rect[] = [
  [959, 1704, 15, 14],
  [915, 1696, 15, 15],
  [1056, 1584, 17, 19],
  [884, 1695, 13, 15],
  [1009, 1663, 13, 13],
  [994, 1526, 15, 15],
  [1012, 1541, 15, 14],
  [1032, 1520, 19, 18],
  [1011, 1601, 9, 9],
  [897, 1554, 15, 15],
  [834, 1546, 23, 20],
  [837, 1675, 11, 14],
  [838, 1636, 15, 12],
  [856, 1697, 19, 18],
  [879, 1668, 15, 19],
  [991, 1590, 15, 15],
];
export const inSafeZone = (at: { x: number; y: number }): boolean =>
  SAFE_ZONES.some((zone) => within(zone, at));
/** The lava after so many stages: its outer edge, and the edge within which it has cooled. */
export function lavaAt(stage: number): { outer: Rect; inner: Rect } {
  const [x, y, w, h] = LAVA_START;
  const outer: Rect = [x - 2 * stage, y - 2 * stage, w + 4 * stage, h + 4 * stage];
  const inner: Rect = [outer[0] + 2, outer[1] + 2, outer[2] - 4, outer[3] - 4];
  return { outer, inner };
}
/** Whether a spot is in the lava's moving band now. */
export const inLava = (stage: number, at: { x: number; y: number }): boolean => {
  if (stage <= 0) return false;
  const { outer, inner } = lavaAt(stage);
  return within(outer, at) && !within(inner, at) && !inSafeZone(at);
};

// ---- the Barako's Great Ape -----------------------------------------------------------------

/** Where the Great Ape leaps to about his cave. */
export const APE_SPOTS: readonly (readonly [number, number, number])[] = [
  [874, 1439, 0],
  [847, 1425, 0],
  [847, 1389, 0],
  [866, 1366, 0],
  [887, 1390, 0],
  [889, 1407, 0],
  [882, 1426, 0],
  [858, 1412, 21],
  [868, 1412, 20],
  [869, 1409, 20],
  [869, 1404, 20],
];
/** The two pits he throws his foes into: their one way out is the north-east corner of the southern, the south-east of the northern. */
export const APE_PITS: readonly (readonly [number, number, number])[] = [
  [875, 1380, -20],
  [855, 1442, -20],
];
/** The barrels about the cave he throws. */
export const BARRELS: readonly number[] = [3703, 4014, 5453, 7861, 17650];

// ---- Hawkwind's A Time For Legends ---------------------------------------------------------

/**
 * The foes Hawkwind sets, one a day for everyone, with the client's words
 * for each as his window names it: the champions, the peerless and the
 * Dragon Turtle (which the reference server wrote as a second Corgul).
 */
export const LEGEND_FOES: readonly (readonly [kind: string, cliloc: number])[] = [
  ['semidar', 1156324],
  ['mephitis', 1156325],
  ['rikktor', 1156326],
  ['lordoaks', 1156327],
  ['neira', 1156328],
  ['barracoon', 1156329],
  ['serado', 1156330],
  ['meraktus', 1156331],
  ['ilhenir', 1156332],
  ['twaulo', 1156333],
  ['abyssalinfernal', 1156334],
  ['primevallich', 1156335],
  ['corgulthesoulbinder', 1156336],
  ['dragonturtle', 1156337],
  ['dreadhorn', 1156354],
  ['travesty', 1156355],
  ['chiefparoxysmus', 1156356],
  ['ladymelisande', 1156357],
  ['monstrousinterredgrizzle', 1156358],
  ['shimmeringeffusion', 1156359],
];
/** How long a foe of the day stands: a day. */
export const FOE_DAY = 24 * 60 * 60;
