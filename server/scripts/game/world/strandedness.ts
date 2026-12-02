import { system, type Being, type Spot } from '@uojs/server/scripting';
import { WATER_LAND, isWaterStatic } from './_ships.ts';

/**
 * Nobody is left standing in the sea, in every era.
 *
 * A player who comes into the game standing on open water with no ship under
 * them (their ship sank, or sailed on, while they were away) is put on the
 * nearest shore: the nearest of the landing places each sea has, on the open
 * ground there or the nearest to it, looked for further and further out to
 * forty tiles. Only then: a ship does not decay while a player is aboard, and
 * one aboard a ship that goes down otherwise (abandoned at a harbor master's,
 * or sunk by staff) is left in the water where they stood, to recall, to
 * board another ship, or to come into the game again. Staff are left where
 * they are, and so is anyone with something under their feet: a ship, a
 * dock, a bridge.
 *
 * The landing places are Britannia's (Felucca's and Trammel's alike, the Lost
 * Lands' among them, and from High Seas the Sea Market's), Ilshenar's and
 * Tokuno's; the other facets have no sea to be lost in. One that is no shore
 * on the map the world has (the Sea Market's before High Seas) is passed
 * over for the next nearest.
 *
 * Offered as "strandedness": `isStranded(who)`, `rescue(who)`.
 */

export interface Strandedness {
  /** Whether someone stands on open water with no ship under them. */
  isStranded(who: Being): boolean;
  /** Puts one who is stranded on the nearest shore. True if they were moved. */
  rescue(who: Being): boolean;
}

type Point = readonly [x: number, y: number];
const pairs = (flat: readonly number[]): Point[] =>
  Array.from({ length: flat.length / 2 }, (_, i) => [flat[i * 2]!, flat[i * 2 + 1]!] as const);

// prettier-ignore
const BRITANNIA = pairs([
  2528, 3568, 2376, 3400, 2528, 3896, 2168, 3904, 1136, 3416, 1432, 3648, 1416, 4000, 4512, 3936,
  4440, 3120, 4192, 3672, 4720, 3472, 3744, 2768, 3480, 2432, 3560, 2136, 3792, 2112, 2800, 2296,
  2736, 2016, 4576, 1456, 4680, 1152, 4304, 1104, 4496, 984, 4248, 696, 4040, 616, 3896, 248,
  4176, 384, 3672, 1104, 3520, 1152, 3720, 1360, 2184, 2152, 1952, 2088, 2056, 1936, 1720, 1992,
  472, 2064, 656, 2096, 3008, 3592, 2784, 3472, 5456, 2400, 5976, 2424, 5328, 3112, 5792, 3152,
  2120, 3616, 2136, 3128, 1632, 3528, 1328, 3160, 1072, 3136, 1128, 2976, 960, 2576, 752, 1832,
  184, 1488, 592, 1440, 368, 1216, 232, 752, 696, 744, 304, 1000, 840, 376, 1192, 624,
  1200, 192, 1512, 240, 1336, 456, 1536, 648, 1104, 952, 1864, 264, 2136, 200, 2160, 528,
  1904, 512, 2240, 784, 2536, 776, 2488, 216, 2336, 72, 2648, 288, 2680, 576, 2896, 88,
  2840, 344, 3136, 72, 2968, 520, 3192, 328, 3448, 208, 3432, 608, 3184, 752, 2800, 704,
  2768, 1016, 2448, 1232, 2272, 920, 2072, 1080, 2048, 1264, 1808, 1528, 1496, 1880, 1656, 2168,
  2096, 2320, 1816, 2528, 1840, 2640, 1928, 2952, 2120, 2712, 4551, 2345,
]);
// prettier-ignore
const ILSHENAR = pairs([
  1252, 1180, 1562, 1090, 1444, 1016, 1324, 968, 1418, 806, 1722, 874, 1456, 684, 1036, 866,
  612, 476, 1476, 372, 762, 472, 812, 1162, 1422, 1144, 1254, 1066, 1598, 870, 1358, 866,
  510, 302, 510, 392,
]);
// prettier-ignore
const TOKUNO = pairs([
  // Makoto-Jima
  837, 1351, 941, 1241, 959, 1185, 923, 1091, 904, 983, 845, 944, 829, 896, 794, 852,
  766, 821, 695, 814, 576, 835, 518, 840, 519, 902, 502, 950, 503, 1045, 547, 1131,
  518, 1204, 506, 1243, 526, 1271, 562, 1295, 616, 1335, 789, 1347, 712, 1359,
  // Homare-Jima
  202, 498, 116, 600, 107, 699, 162, 799, 158, 889, 169, 989, 194, 1101, 250, 1163,
  295, 1176, 280, 1194, 286, 1102, 250, 1000, 260, 906, 360, 838, 389, 763, 415, 662,
  500, 597, 570, 572, 631, 577, 692, 500, 723, 445, 672, 379, 626, 332, 494, 291,
  371, 336, 324, 334, 270, 362,
  // Isamu-Jima
  1240, 1076, 1189, 1115, 1046, 1039, 1025, 885, 907, 809, 840, 506, 799, 396, 720, 258,
  744, 158, 904, 37, 974, 91, 1020, 187, 1035, 288, 1104, 395, 1215, 462, 1275, 488,
  1348, 611, 1363, 739, 1364, 765, 1364, 876, 1300, 936, 1240, 1003,
]);

/** The landing places of each facet that has a sea, by its map. */
export const SHORES: Readonly<Record<number, readonly Point[]>> = {
  0: BRITANNIA,
  1: BRITANNIA,
  2: ILSHENAR,
  4: TOKUNO,
};

/** A facet's landing places, the nearest to a spot first. */
export function shoresNearest(map: number, x: number, y: number): Point[] {
  return [...(SHORES[map] ?? [])].sort(
    (a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y),
  );
}

/** How far out from a landing place open ground is looked for. */
const REACH = 40;

export default system(
  'strandedness',
  ({ engine, use, provide, onLogin }) => {
    /** Open water: the sea's own ground with nothing built over it, or water laid over other ground. */
    const openWater = (at: Spot): boolean => {
      const ground = engine.groundAt(at);
      if (!ground || !ground.fixtures.every(isWaterStatic)) return false;
      return WATER_LAND.has(ground.land) || ground.fixtures.length > 0;
    };

    function isStranded(who: Being): boolean {
      if (!who.isPlayer || who.isStaff || who.gone) return false;
      if (engine.houseAt(who)) return false;
      if (use<{ shipOf(who: Being): number | undefined }>('boats')?.shipOf(who) !== undefined)
        return false;
      return openWater(who);
    }

    /** Ground someone could stand on at a tile: its height, or nothing for water or what bars the way. */
    const landing = (map: number, x: number, y: number): Required<Spot> | undefined => {
      const at = { map, x, y };
      if (openWater(at) || engine.houseAt(at)) return undefined;
      const z = engine.standableZ(at);
      return z === undefined ? undefined : { ...at, z };
    };

    /** The open ground at a landing place, or the nearest to it: the eight ways out, a tile, three, five and on. */
    function ashoreAt(map: number, [x, y]: Point): Required<Spot> | undefined {
      const here = landing(map, x, y);
      if (here) return here;
      for (let i = 1; i <= REACH; i += 2)
        for (let dx = -1; dx <= 1; dx++)
          for (let dy = -1; dy <= 1; dy++) {
            if (dx === 0 && dy === 0) continue;
            const found = landing(map, x + dx * i, y + dy * i);
            if (found) return found;
          }
      return undefined;
    }

    function rescue(who: Being): boolean {
      if (!isStranded(who)) return false;
      for (const shore of shoresNearest(who.map, who.x, who.y)) {
        const to = ashoreAt(who.map, shore);
        if (to) return engine.teleport(who, to);
      }
      return false;
    }

    onLogin((who) => void rescue(who));

    provide('strandedness', { isStranded, rescue } satisfies Strandedness);
  },
  'Nobody is left standing in the sea: one who comes into the game on open water with no ship under them is put on the nearest shore.',
);
