/**
 * New Magincia's places: the housing lottery's plots, the bazaar's stalls,
 * and where the public may garden. Read by index.ts, bazaar.ts
 * and game/features/plants/index.ts; not a script itself.
 *
 * Publish 70 (1 April 2011): "There are 22 lots each in both Trammel and
 * Felucca. The island is divided up by North and South end. The North end is
 * the area towards the beach area and these plots are 10K per ticket and you
 * are allowed to buy one ticket per account per plot. The South end is
 * towards the bank and these are 2K a ticket and there are no ticket purchase
 * limits." The plots, their stones and which are of the north end are the
 * game's; so are the bazaar's fifty stalls.
 */

type Rect = readonly [x: number, y: number, width: number, height: number];
type Point = readonly [x: number, y: number, z: number];

/** The facets New Magincia is on: Felucca and Trammel, each with every plot and stall. */
export const MAGINCIA_FACETS = [0, 1] as const;
export const FACET_NAMES: Readonly<Record<number, string>> = { 0: 'Felucca', 1: 'Trammel' };

/** A housing plot: its name, its ground, where its stone stands, and whether it is of the north end (10,000 a ticket, one to an account). */
export interface HousingPlot {
  id: string;
  bounds: Rect;
  stone: Point;
  north: boolean;
}

const plot = (id: string, bounds: Rect, stone: Point, north: boolean): HousingPlot => ({
  id,
  bounds,
  stone,
  north,
});

/** The twenty-two plots, the same on both facets. */
export const HOUSING_PLOTS: readonly HousingPlot[] = [
  plot('C-1', [3686, 2125, 18, 18], [3683, 2134, 20], false),
  plot('C-2', [3686, 2086, 18, 18], [3704, 2092, 5], true),
  plot('C-3', [3686, 2063, 18, 18], [3704, 2069, 5], true),
  plot('N-1', [3657, 2036, 18, 18], [3677, 2045, 20], true),
  plot('N-2', [3648, 2058, 18, 18], [3667, 2065, 20], true),
  plot('N-3', [3636, 2081, 18, 18], [3644, 2099, 20], true),
  plot('SE-3', [3712, 2123, 16, 16], [3711, 2131, 20], false),
  plot('SE-2', [3712, 2151, 18, 16], [3711, 2160, 20], false),
  plot('SE-1', [3712, 2172, 18, 16], [3711, 2180, 20], false),
  plot('SE-4', [3729, 2135, 16, 16], [3735, 2133, 20], false),
  plot('SW-1', [3655, 2213, 18, 18], [3676, 2220, 20], false),
  plot('SW-2', [3656, 2191, 18, 16], [3675, 2198, 20], false),
  plot('SW-3', [3628, 2197, 20, 20], [3647, 2205, 22], false),
  plot('SW-4', [3628, 2175, 18, 18], [3647, 2184, 21], false),
  plot('SW-5', [3657, 2165, 18, 18], [3665, 2183, 22], false),
  plot('E-1', [3745, 2122, 16, 18], [3753, 2119, 21], true),
  plot('E-2', [3765, 2122, 18, 18], [3772, 2119, 21], true),
  plot('E-3', [3787, 2130, 18, 18], [3785, 2127, 25], true),
  plot('E-4', [3784, 2108, 18, 17], [3790, 2106, 30], true),
  plot('E-5', [3765, 2086, 18, 18], [3761, 2090, 20], true),
  plot('E-6', [3749, 2065, 18, 18], [3746, 2064, 23], true),
  plot('E-7', [3715, 2090, 18, 18], [3711, 2087, 5], true),
];

/** The ticket prices: the north end's, and the south's. */
export const NORTH_TICKET = 10_000;
export const SOUTH_TICKET = 2_000;

/** A bazaar stall: its name and where its dirt patch lies (its sign at one east and two north, on a post). */
export interface Stall {
  id: string;
  at: Point;
}

/** The fifty stalls, the same on both facets, in rows A to J. */
export const STALLS: readonly Stall[] = (
  [
    [
      'A',
      [
        [3716, 2198],
        [3709, 2198],
        [3700, 2192],
        [3693, 2192],
      ],
    ],
    [
      'B',
      [
        [3686, 2192],
        [3686, 2198],
        [3686, 2204],
        [3686, 2210],
        [3686, 2216],
        [3686, 2222],
      ],
    ],
    [
      'C',
      [
        [3686, 2228],
        [3692, 2228],
        [3698, 2228],
        [3704, 2228],
        [3710, 2228],
      ],
    ],
    [
      'D',
      [
        [3716, 2228],
        [3716, 2222],
        [3716, 2216],
        [3716, 2210],
        [3716, 2204],
      ],
    ],
    [
      'E',
      [
        [3686, 2178],
        [3686, 2171],
        [3686, 2164],
        [3686, 2157],
        [3686, 2150],
      ],
    ],
    [
      'F',
      [
        [3693, 2178],
        [3693, 2171],
        [3693, 2164],
        [3693, 2157],
        [3693, 2150],
      ],
    ],
    [
      'G',
      [
        [3700, 2178],
        [3700, 2171],
        [3700, 2164],
        [3700, 2157],
        [3700, 2150],
      ],
    ],
    [
      'H',
      [
        [3672, 2238],
        [3665, 2238],
        [3658, 2238],
        [3672, 2245],
        [3665, 2245],
        [3658, 2245],
      ],
    ],
    [
      'I',
      [
        [3730, 2249],
        [3730, 2242],
        [3737, 2242],
        [3737, 2249],
        [3737, 2256],
      ],
    ],
    [
      'J',
      [
        [3730, 2220],
        [3737, 2220],
        [3730, 2228],
        [3737, 2228],
      ],
    ],
  ] as const
).flatMap(([row, spots]) =>
  spots.map(([x, y], i): Stall => ({ id: `${row}-${i + 1}`, at: [x, y, 20] })),
);

/** Where a stall's sign hangs: one east and two north of its patch. */
export const signOf = (stall: Stall): Point => [stall.at[0] + 1, stall.at[1] - 2, stall.at[2]];

/** The town, as the lottery's and the gardens' rules have it. */
export const inMagincia = (map: number, x: number, y: number): boolean =>
  (map === 0 || map === 1) && x > 3614 && x < 3817 && y > 2031 && y < 2274;

/** Where nobody gardens: the bazaar, the docks, the bank's square and the moongate. */
export const NO_GARDENS: readonly Rect[] = [
  [3683, 2144, 21, 40],
  [3682, 2189, 39, 44],
  [3654, 2233, 23, 30],
  [3727, 2217, 15, 45],
  [3558, 2134, 8, 8],
  [3679, 2018, 70, 28],
];

/** The public gardens, where the gardeners who sell hoes stand. */
export const PUBLIC_GARDENS: readonly Rect[] = [
  [3663, 2103, 19, 19],
  [3731, 2199, 7, 7],
];

export const within = (rect: Rect, x: number, y: number): boolean =>
  x >= rect[0] && y >= rect[1] && x < rect[0] + rect[2] && y < rect[1] + rect[3];
