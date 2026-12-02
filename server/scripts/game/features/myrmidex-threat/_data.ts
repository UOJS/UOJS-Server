import type { Being, Spot } from '@uojs/server/scripting';

/**
 * The Myrmidex Threat, from Time of Legends' Publish 93 (31 May 2016): its
 * places, numbers and words, for index.ts, the quests of
 * features/myrmidex-threat/quests.ts and their things. The reference server's
 * numbers, but where its own make a slip (each noted where it is used).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export const TER_MUR = 5;
export const FELUCCA = 0;
export const TRAMMEL = 1;

export type Rect = readonly [x: number, y: number, width: number, height: number];
export const within = ([x, y, w, h]: Rect, at: { x: number; y: number }): boolean =>
  at.x >= x && at.x < x + w && at.y >= y && at.y < y + h;

// ---- the allegiance --------------------------------------------------------------------------

/** The two sides: the Myrmidex (1156634) and the Eodonians, the tribes and the Britannians (1156635). */
export type Side = 'myrmidex' | 'eodonians';
export const SIDES: readonly Side[] = ['myrmidex', 'eodonians'];
/** Each side by the client's word for it. */
export const SIDE_CLILOC: Readonly<Record<Side, number>> = {
  myrmidex: 1156634,
  eodonians: 1156635,
};
/** How long a pledge holds before it may be changed: two hours. */
export const PLEDGE_HOURS = 2;
/** How near an idol one must stand to pledge at it. */
export const IDOL_REACH = 3;

/** Whether two sides are at war: only the one with the other. Nobody's side is at war with nobody. */
export const atWar = (a: Side | undefined, b: Side | undefined): boolean =>
  a !== undefined && b !== undefined && a !== b;

/** The creatures of the Myrmidex side by kind: the myrmidex themselves. The Barrab tribesmen are theirs too. */
export const MYRMIDEX_KINDS: ReadonlySet<string> = new Set([
  'myrmidexlarvae',
  'myrmidexdrone',
  'myrmidexwarrior',
  'myrmidexqueen',
]);
/** The tribesmen, of either side by their tribe. */
export const TRIBESMAN_KINDS: ReadonlySet<string> = new Set([
  'tribewarrior',
  'tribeshaman',
  'tribechieftan',
]);
export const INFANTRY = 'britannianinfantry';

// ---- the battle in the Myrmidex Pits ----------------------------------------------------------

/** The pits, the battleground region of the content (MyrmidexBattleground). */
export const BATTLEGROUND = 'MyrmidexBattleground';
export const PITS: Rect = [828, 1762, 195, 158];
/** The three legs of the field, west to east: the Eodonians', the middle and the Myrmidex's. */
export const TRIBE_LEG: Rect = [832, 1776, 57, 136];
export const MIDDLE_LEG: Rect = [889, 1776, 60, 136];
export const MYRMIDEX_LEG: Rect = [949, 1776, 59, 136];
/** Where each side's waves come from. */
export const SPAWN_ZONE: Readonly<Record<Side, Rect>> = {
  myrmidex: [971, 1856, 31, 10],
  eodonians: [844, 1800, 42, 10],
};
/** What each side's waves are making for: the other's banner. A side wins with one of its waves there and none of the other's. */
export const OBJECTIVE: Readonly<Record<Side, Rect>> = {
  myrmidex: [909, 1871, 10, 10],
  eodonians: [908, 1782, 10, 10],
};
/** At most two waves of a side on the field at once, each of fifteen, a new one no sooner than three minutes after the last. */
export const MAX_WAVES = 2;
export const WAVE_SIZE = 15;
export const WAVE_SECONDS = 180;
/** The battle looks at itself every ten seconds; empty of players for half an hour, it is cleared. */
export const BATTLE_TICK = 10;
export const EMPTY_RESET = 30 * 60;
/** More than this many points of credit to be counted among the victors. */
export const MIN_CREDIT = 25;
/** A kill is at the front when an enemy of the fallen other than its killer stands within twelve tiles, on the same leg; four points then, one else. */
export const FRONT_RANGE = 12;
export const FRONT_POINTS = 4;

/** What each wave of a side is made of, by its place (the first two; the reference server's third is never sent, as two are the most). */
export const WAVE_KINDS: Readonly<Record<Side, readonly (readonly string[])[]>> = {
  myrmidex: [['myrmidex drone'], ['myrmidex warrior', 'barrab tribe warrior']],
  eodonians: [['britannian infantry'], ['britannian infantry', 'tribe warrior']],
};
/** The tribes the Eodonians' tribe warriors are of. */
export const EODONIAN_TRIBES = ['Jukari', 'Kurak', 'Barako', 'Urali', 'Sakkhra'] as const;

/** Each side's way across the field, by lane (four, west to east), each in two halves by leg; a side walks it from its own end. */
type Lanes = readonly (readonly [
  readonly (readonly [number, number])[],
  readonly (readonly [number, number])[],
])[];
export const EODONIAN_LANES: Lanes = [
  [
    [
      [853, 1785],
      [853, 1800],
      [853, 1815],
      [855, 1830],
      [855, 1845],
      [855, 1860],
      [855, 1875],
      [860, 1883],
      [872, 1887],
      [891, 1887],
    ],
    [
      [903, 1875],
      [903, 1860],
      [903, 1845],
      [903, 1830],
      [903, 1815],
      [903, 1807],
      [905, 1797],
      [906, 1787],
    ],
  ],
  [
    [
      [859, 1785],
      [859, 1800],
      [859, 1815],
      [859, 1830],
      [859, 1845],
      [859, 1860],
      [859, 1875],
      [860, 1883],
      [872, 1887],
      [891, 1887],
    ],
    [
      [909, 1875],
      [909, 1860],
      [909, 1845],
      [909, 1830],
      [909, 1815],
      [909, 1807],
      [910, 1797],
      [912, 1787],
    ],
  ],
  [
    [
      [865, 1785],
      [865, 1800],
      [865, 1815],
      [865, 1830],
      [865, 1845],
      [865, 1860],
      [865, 1875],
      [872, 1880],
      [879, 1887],
      [891, 1887],
      [903, 1885],
    ],
    [
      [915, 1875],
      [915, 1860],
      [915, 1845],
      [915, 1830],
      [915, 1815],
      [915, 1807],
      [915, 1797],
      [915, 1787],
    ],
  ],
  [
    [
      [871, 1785],
      [871, 1800],
      [871, 1815],
      [871, 1830],
      [871, 1845],
      [871, 1860],
      [871, 1875],
      [872, 1880],
      [879, 1887],
      [891, 1887],
      [903, 1885],
      [912, 1882],
    ],
    [
      [921, 1875],
      [921, 1860],
      [921, 1845],
      [921, 1830],
      [921, 1815],
      [921, 1807],
      [921, 1797],
      [921, 1787],
    ],
  ],
];
export const MYRMIDEX_LANES: Lanes = [
  [
    [
      [906, 1877],
      [904, 1860],
      [903, 1845],
      [903, 1830],
      [903, 1815],
      [909, 1807],
      [921, 1807],
      [935, 1801],
      [950, 1797],
      [959, 1798],
      [973, 1802],
    ],
    [
      [973, 1815],
      [973, 1830],
      [973, 1845],
      [973, 1860],
      [973, 1875],
    ],
  ],
  [
    [
      [909, 1877],
      [909, 1860],
      [909, 1845],
      [909, 1830],
      [909, 1815],
      [909, 1807],
      [921, 1807],
      [935, 1801],
      [950, 1797],
      [959, 1798],
      [973, 1802],
      [979, 1805],
    ],
    [
      [979, 1820],
      [979, 1835],
      [979, 1850],
      [979, 1865],
      [979, 1880],
    ],
  ],
  [
    [
      [915, 1877],
      [915, 1860],
      [915, 1845],
      [915, 1830],
      [915, 1815],
      [921, 1807],
      [935, 1801],
      [950, 1797],
      [959, 1798],
      [973, 1802],
      [979, 1805],
      [985, 1809],
    ],
    [
      [985, 1825],
      [985, 1840],
      [985, 1855],
      [985, 1870],
      [985, 1885],
    ],
  ],
  [
    [
      [919, 1877],
      [920, 1860],
      [921, 1845],
      [921, 1830],
      [921, 1815],
      [921, 1807],
      [935, 1801],
      [950, 1797],
      [959, 1798],
      [973, 1802],
      [979, 1805],
      [985, 1809],
      [991, 1813],
    ],
    [
      [991, 1830],
      [991, 1845],
      [991, 1860],
      [991, 1875],
      [991, 1885],
    ],
  ],
];

/** The leg of the field a spot is on (by the side walking: its first leg is its own end), and the lane of four across that leg. Nothing for a leg the side does not walk. */
export function legOf(
  at: { x: number; y: number },
  side: Side,
): { leg: number; lane: number } | undefined {
  const eodonian = side === 'eodonians';
  let leg: number | undefined;
  let rect: Rect;
  if (within(TRIBE_LEG, at)) {
    leg = eodonian ? 0 : undefined;
    rect = TRIBE_LEG;
  } else if (within(MIDDLE_LEG, at)) {
    leg = eodonian ? 1 : 0;
    rect = MIDDLE_LEG;
  } else {
    leg = eodonian ? undefined : 1;
    rect = MYRMIDEX_LEG;
  }
  if (leg === undefined) return undefined;
  const quarter = Math.floor(rect[2] / 4);
  const lane =
    at.x <= rect[0] + quarter
      ? 0
      : at.x <= rect[0] + quarter * 2
        ? 1
        : at.x <= rect[0] + quarter * 3
          ? 2
          : 3;
  return { leg, lane };
}

/** Whether two spots are on the same leg of the field. */
export const sameLeg = (a: { x: number; y: number }, b: { x: number; y: number }): boolean =>
  [TRIBE_LEG, MIDDLE_LEG, MYRMIDEX_LEG].some((leg) => within(leg, a) && within(leg, b));

/**
 * The way one of a side's waves walks from where it stands: its lane's
 * points from its own end to the other's (the Myrmidex walk theirs from the
 * east), each moved up to two tiles aside at random (the outer lanes only
 * inward), and the one it starts at: the nearest within twenty tiles. Nothing
 * if it stands nowhere it may walk from.
 */
export function wayFor(
  at: { x: number; y: number },
  side: Side,
  roll: () => number = Math.random,
): { points: { x: number; y: number }[]; from: number } | undefined {
  const leg = legOf(at, side);
  if (!leg) return undefined;
  const lanes = side === 'myrmidex' ? MYRMIDEX_LANES : EODONIAN_LANES;
  const [first, second] = lanes[leg.lane]!;
  const halves = [first, second] as const;
  let points = [...first, ...second].map(([x, y]) => ({ x, y }));
  if (side === 'myrmidex') points = points.reverse();
  // The nearest point of its own leg, within twenty tiles.
  const own = halves[leg.leg]!.map(([x, y]) => ({ x, y }));
  let nearest: { x: number; y: number } | undefined;
  let best = 20;
  for (const point of own) {
    const distance = Math.hypot(point.x - at.x, point.y - at.y);
    if (distance <= best) {
      nearest = point;
      best = distance;
      if (best <= 2) break;
    }
  }
  if (!nearest) return undefined;
  const from = points.findIndex((p) => p.x === nearest!.x && p.y === nearest!.y);
  const aside = (): number => {
    const r = Math.floor(roll() * 3);
    return leg.lane === 0 ? r : leg.lane === 3 ? -r : Math.floor(roll() * 5) - 2;
  };
  return { points: points.map((p) => ({ x: p.x + aside(), y: p.y })), from };
}

/** The banners: the Eodonians' at the south of the middle leg (the Myrmidex's objective), the Myrmidex's tattered pair at its north (the Eodonians'), each on a lantern post. */
export const FLAGS: Readonly<
  Record<
    Side,
    { graphics: readonly number[]; hue: number; at: { x: number; y: number; z: number } }
  >
> = {
  eodonians: { graphics: [0x42cb], hue: 0, at: { x: 914, y: 1872, z: 5 } },
  myrmidex: { graphics: [0x42c, 0x42d], hue: 2520, at: { x: 914, y: 1793, z: 6 } },
};
export const LANTERN_POSTS: readonly { x: number; y: number; z: number }[] = [
  { x: 913, y: 1871, z: 0 },
  { x: 914, y: 1871, z: 0 },
  { x: 913, y: 1792, z: 0 },
];
/** An enemy wave within eight tiles of a banner (the Myrmidex's watched from where its approach is, 914,1807) brings five defenders about it, once in ten minutes. */
export const FLAG_WATCH: Readonly<Record<Side, { x: number; y: number }>> = {
  eodonians: { x: 914, y: 1872 },
  myrmidex: { x: 914, y: 1807 },
};
export const FLAG_RANGE = 8;
export const FLAG_DEFENDERS = 5;
export const FLAG_REST = 10 * 60;
export const FLAG_DEFENDER_KINDS: Readonly<Record<Side, readonly string[]>> = {
  myrmidex: ['myrmidex drone', 'myrmidex warrior', 'barrab tribe warrior'],
  eodonians: ['britannian infantry'],
};
/** Where a banner's defenders keep: about its post, fifteen tiles. */
export const FLAG_HOME: Readonly<Record<Side, { x: number; y: number; z: number }>> = {
  eodonians: { x: 914, y: 1872, z: 0 },
  myrmidex: { x: 913, y: 1792, z: 0 },
};

/** The idols where one pledges: the Eodonians' banner in Sir Geoffrey's camp, the Myrmidex idol in the Barrab village. */
export const IDOLS: Readonly<
  Record<Side, { graphic: number; hue: number; at: { x: number; y: number; z: number } }>
> = {
  eodonians: { graphic: 17099, hue: 0, at: { x: 267, y: 1741, z: 85 } },
  myrmidex: { graphic: 9730, hue: 2503, at: { x: 176, y: 1813, z: 91 } },
};

/** A teleporter: from a spot to another, on Ter Mur; `side` if only that side's may pass, `quest` if only one on that quest. */
export interface Way {
  readonly from: { x: number; y: number; z: number };
  readonly to: { x: number; y: number; z: number };
  readonly side?: Side;
  readonly quest?: 'queen' | 'zipactriotl';
}
/** The ways into the pits (the Myrmidex's lift in the Barrab village, the Eodonians' excavation west of Sir Geoffrey's camp) and out, and into the Queen's lair and out. */
export const WAYS: readonly Way[] = [
  // The Barrab lift, for the Myrmidex's.
  { from: { x: 176, y: 1835, z: 90 }, to: { x: 985, y: 1883, z: 0 }, side: 'myrmidex' },
  { from: { x: 177, y: 1835, z: 90 }, to: { x: 986, y: 1883, z: 0 }, side: 'myrmidex' },
  { from: { x: 985, y: 1887, z: 0 }, to: { x: 176, y: 1834, z: 90 } },
  { from: { x: 986, y: 1887, z: 0 }, to: { x: 177, y: 1834, z: 90 } },
  // The excavation, for the Eodonians'.
  { from: { x: 224, y: 1724, z: 6 }, to: { x: 853, y: 1777, z: 0 }, side: 'eodonians' },
  { from: { x: 224, y: 1725, z: 6 }, to: { x: 854, y: 1777, z: 0 }, side: 'eodonians' },
  { from: { x: 853, y: 1776, z: 11 }, to: { x: 225, y: 1724, z: 6 } },
  { from: { x: 854, y: 1776, z: 11 }, to: { x: 225, y: 1725, z: 6 } },
  { from: { x: 855, y: 1776, z: 11 }, to: { x: 225, y: 1725, z: 6 } },
  // The Queen's lair, north of the pits, for those on Insecticide and Regicide.
  { from: { x: 121, y: 1682, z: -3 }, to: { x: 711, y: 2302, z: 0 }, quest: 'queen' },
  { from: { x: 121, y: 1683, z: -2 }, to: { x: 711, y: 2303, z: 0 }, quest: 'queen' },
  { from: { x: 121, y: 1684, z: -1 }, to: { x: 711, y: 2304, z: 0 }, quest: 'queen' },
  { from: { x: 711, y: 2302, z: 0 }, to: { x: 120, y: 1682, z: -1 } },
  { from: { x: 711, y: 2303, z: 0 }, to: { x: 120, y: 1683, z: 1 } },
  { from: { x: 711, y: 2304, z: 0 }, to: { x: 120, y: 1684, z: 2 } },
  { from: { x: 711, y: 2305, z: 0 }, to: { x: 120, y: 1684, z: 2 } },
  // Out of the Kotl antechamber, up its steps.
  { from: { x: 896, y: 2304, z: 45 }, to: { x: 487, y: 1857, z: 95 } },
];
/** What bars the way to the unpledged and those not on the quest. */
export const WAY_REFUSED = { myrmidex: 1156838, eodonians: 1156839, queen: 1156840 } as const;
/** The line of sight barred across the Queen's way in. */
export const LOS_BLOCKERS: readonly { x: number; y: number; z: number }[] = [
  { x: 121, y: 1682, z: -3 },
  { x: 121, y: 1683, z: -3 },
  { x: 121, y: 1684, z: -3 },
];

/** The Myrmidex Queen, in her lair, who cannot move; back some minutes after she falls. */
export const QUEEN_AT = { x: 768, y: 2303, z: 0 } as const;
export const QUEEN_RESPAWN = 10 * 60;

// ---- the Kotl antechamber and Zipactriotl ----------------------------------------------------

/** The Idol of Zipactriotl in the Great Pyramid, west of the moongate, and where it takes one on Destruction of Zipactriotl. */
export const ZIP_IDOL = { graphic: 39453, at: { x: 488, y: 1856, z: 111 } } as const;
export const ZIP_IDOL_TO = { x: 899, y: 2307, z: 40 } as const;
/** The middle of the antechamber, and where Zipactriotl wakes. */
export const GROUND_ZERO = { x: 896, y: 2304, z: -19 } as const;
export const ZIPACTRIOTL_AT = { x: 899, y: 2303, z: -20 } as const;
/** The eight stasis chambers about it. */
export const CHAMBERS: readonly { x: number; y: number; z: number }[] = [
  { x: 884, y: 2292, z: -20 },
  { x: 896, y: 2286, z: -20 },
  { x: 909, y: 2291, z: -20 },
  { x: 914, y: 2305, z: -20 },
  { x: 909, y: 2318, z: -20 },
  { x: 896, y: 2323, z: -20 },
  { x: 884, y: 2316, z: -20 },
  { x: 878, y: 2304, z: -20 },
];
/** A chamber's pieces: its eodon floor and corners, its two activators, its stators, regulators, power cores and the generator on top. */
export const CHAMBER_PIECES: readonly (readonly [
  graphic: number,
  dx: number,
  dy: number,
  dz: number,
  cliloc?: number,
])[] = [
  [39759, 0, 0, 0],
  [39759, -1, 0, 0],
  [39759, 1, 0, 0],
  [39759, 0, -1, 0],
  [39759, 0, 1, 0],
  [39818, -1, -1, 0],
  [39818, -1, 1, 0],
  [39818, 1, -1, 0],
  [39818, 1, 1, 0],
  [40155, 1, 0, 5, 1156623],
  [40155, -1, 0, 5, 1156623],
  [40156, -1, 0, 10, 1156628],
  [40156, 1, 0, 10, 1156628],
  [40157, 0, 0, 20, 1124171],
];
export const CHAMBER_HUE = 2955;
/** A chamber's two activators, each lit by a different hand within a second of the other. */
export const ACTIVATORS: readonly (readonly [
  graphic: number,
  lit: number,
  dx: number,
  dy: number,
  dz: number,
])[] = [
  [40158, 40203, 0, -1, 5],
  [40203, 40158, 0, 1, 5],
];
export const ACTIVATOR_CLILOC = 1156624;
export const ACTIVATE_WINDOW = 1;
/** The stasis chamber's statics about ground zero, lit and dark: each dark graphic and its lit one. */
export const STASIS_STATICS: readonly (readonly [
  graphic: number,
  x: number,
  y: number,
  z: number,
])[] = [
  [40142, 888, 2303, -19],
  [40142, 889, 2304, -19],
  [40142, 896, 2295, -19],
  [40142, 897, 2296, -19],
  [40142, 904, 2303, -19],
  [40142, 905, 2304, -19],
  [40142, 896, 2311, -19],
  [40142, 897, 2312, -19],
  [40169, 887, 2304, -19],
  [40169, 888, 2305, -19],
  [40169, 895, 2296, -19],
  [40169, 896, 2297, -19],
  [40169, 903, 2304, -19],
  [40169, 904, 2305, -19],
  [40169, 895, 2312, -19],
  [40169, 896, 2313, -19],
  [40161, 897, 2305, -20],
  [40165, 894, 2306, -20],
];
/** The chamber's statics as they turn once it is awake, and back. */
export const MORPH: ReadonlyMap<number, number> = new Map([
  [40161, 40159],
  [40142, 40173],
  [40169, 40174],
  [40165, 40160],
  [40159, 40161],
  [40173, 40142],
  [40174, 40169],
  [40160, 40165],
]);
/** A generator: 4,600 hit points (the reference server's "average" damageable thing), its look at half and below a tenth. */
export const GENERATOR = {
  graphic: 40147,
  half: 40153,
  low: 40154,
  hits: 4600,
  cliloc: 1156854,
} as const;
/** One time in thirty a blow at a generator zaps its striker: 50 to 100 energy. */
export const ZAP_CHANCE = 0.033;
export const ZAP: readonly [number, number] = [50, 100];
/** While Zipactriotl is awake each standing generator brings forth an Ignis Fatalis two tiles off every thirty seconds a player is within eight, up to seven. */
export const IGNIS_EVERY = 30;
export const IGNIS_MOST = 7;
export const IGNIS_RANGE = 8;
/** Half an hour after Zipactriotl falls the chambers go dark again. */
export const CHAMBER_RESET = 30 * 60;

// ---- the infestations of the villages ---------------------------------------------------------

/** The tribes' villages, by tribe, and how many myrmidex hills each may have at once. The Barrab, the Myrmidex's own, have none. */
export const VILLAGES: readonly { tribe: string; rects: readonly Rect[]; most: number }[] = [
  { tribe: 'Jukari', rects: [[640, 2046, 115, 115]], most: 6 },
  { tribe: 'Kurak', rects: [[291, 1817, 125, 90]], most: 6 },
  {
    tribe: 'Barrab',
    rects: [
      [134, 1767, 33, 20],
      [142, 1786, 57, 80],
      [145, 1750, 20, 20],
    ],
    most: 0,
  },
  { tribe: 'Barako', rects: [[620, 1677, 95, 100]], most: 5 },
  { tribe: 'Urali', rects: [[320, 1551, 160, 72]], most: 5 },
  { tribe: 'Sakkhra', rects: [[482, 1375, 200, 200]], most: 8 },
];
/** Each step a player takes in a village, one time in two hundred a myrmidex hill rises within five tiles. */
export const HILL_CHANCE = 0.005;
export const HILL = { graphic: 8754, range: 7, rounds: 3, size: [6, 9], rest: [120, 300] } as const;
export const HILL_KINDS = ['myrmidex larvae', 'myrmidex drone', 'myrmidex warrior'] as const;

// ---- drops ------------------------------------------------------------------------------------

/** In the pits a fallen drone carries one to five eggsacs, and a warrior one to five moonstone crystal shards, a quarter of the time. */
export const PIT_DROP = { chance: 0.25, amount: [1, 5] } as const;
/** A silverback gorilla of the Great Ape's lair, and from Publish 93 of the Dragon Turtle's spawn, carries perfect bananas so. */
export const BANANA_DROP = { chance: 0.25, amount: [1, 5] } as const;
/** The Myrmidex Queen's eggsacs: five to ten. */
export const QUEEN_EGGSACS: readonly [number, number] = [5, 10];

// ---- the moonstone crystal --------------------------------------------------------------------

/** Where a moonstone crystal takes one, by the client's word for each. */
export const MOONSTONE_PLACES: readonly (readonly [
  cliloc: number,
  x: number,
  y: number,
  z: number,
])[] = [
  [1156705, 715, 1866, 40], // Eodon Moongate
  [1156706, 686, 1762, 40], // Barako Village
  [1156707, 704, 2046, 40], // Jukari Village
  [1156708, 348, 1898, 0], // Kurak Village
  [1156709, 565, 1579, 40], // Sakkhra Village
  [1156710, 439, 1588, 35], // Urali Village
  [1156711, 205, 1764, 80], // Barrab Village
  [1156712, 527, 2191, 25], // Shadowguard
  [1156713, 730, 1604, 40], // The Great Ape Cave
  [1156714, 876, 2105, 40], // The Volcano
  [1156715, 538, 1716, 40], // Dragon Turtle Habitat
  [1156716, 267, 1749, 80], // Britannian Encampment
];

// ---- the potions ------------------------------------------------------------------------------

export type PotionKey = 'barrab' | 'jukari' | 'kurak' | 'barako' | 'urali' | 'sakkhra';
export interface EodonianPotion {
  readonly key: PotionKey;
  readonly kind: string;
  readonly cliloc: number;
  readonly hue: number;
  readonly recipe: number;
  /** The buff icon and its words, and what fills them. */
  readonly icon: number;
  readonly words: number;
  readonly args: string;
  /** How long before another of its kind may be drunk (the Kurak's none: its effect is simply renewed). */
  readonly cooldown: number;
}
/** The six, Publish 93's: "a 20 minute cooldown". */
export const POTIONS: readonly EodonianPotion[] = [
  {
    key: 'barrab',
    kind: 'barrab hemolymph concentrate',
    cliloc: 1156724,
    hue: 1272,
    recipe: 900,
    icon: 0x492,
    words: 1156738,
    args: '100\t10\t10\t5',
    cooldown: 20 * 60,
  },
  {
    key: 'jukari',
    kind: 'jukari burn poiltice',
    cliloc: 1156726,
    hue: 2727,
    recipe: 901,
    icon: 0x493,
    words: 1156739,
    args: '10\t10\t10\t5',
    cooldown: 20 * 60,
  },
  {
    key: 'kurak',
    kind: 'kurak ambushers essence',
    cliloc: 1156728,
    hue: 1260,
    recipe: 902,
    icon: 0x494,
    words: 1156740,
    args: '200',
    cooldown: 0,
  },
  {
    key: 'barako',
    kind: 'barako draft of might',
    cliloc: 1156729,
    hue: 1072,
    recipe: 903,
    icon: 0x495,
    words: 1156741,
    args: '10\t10\t5\t10',
    cooldown: 20 * 60,
  },
  {
    key: 'urali',
    kind: 'urali trance tonic',
    cliloc: 1156734,
    hue: 1098,
    recipe: 904,
    icon: 0x496,
    words: 1156742,
    args: '10\t10\t10\t5',
    cooldown: 20 * 60,
  },
  {
    key: 'sakkhra',
    kind: 'sakkhra prophylaxis potion',
    cliloc: 1156732,
    hue: 2531,
    recipe: 905,
    icon: 0x497,
    words: 1156743,
    args: '10\t10\t5\t10',
    cooldown: 20 * 60,
  },
];
export const POTION_GRAPHIC = 3846;
/** The Kurak's essence: three times the harm to an enemy in the pits ("+200% damage"), for ten minutes. */
export const KURAK_SECONDS = 10 * 60;
export const KURAK_MULTIPLIER = 3;
/** The other effects: a resistance for ten minutes, a vital's most raised for five, a regeneration for ten seconds. */
export const RESIST_SECONDS = 10 * 60;
export const BONUS_SECONDS = 5 * 60;
export const SURGE_SECONDS = 10;

// ---- the reward bags --------------------------------------------------------------------------

/** The tribe titles a reward title token offers, each a deed of its title. */
export const TRIBE_TITLES: readonly (readonly [cliloc: number, title: string])[] = [
  [1156691, 'Defender of Eodon'],
  [1156692, 'Defender of the Myrmidex'],
  [1156693, 'Flame of the Jukari'],
  [1156694, 'Ambusher of the Kurak'],
  [1156695, 'Trooper of the Barako'],
  [1156696, 'Thunder of the Urali'],
  [1156697, 'Herder of the Sakkhra'],
  [1156698, 'Colonizer of the Barrab'],
];
export const titleDeedKind = (title: string): string => `${title.toLowerCase()} title deed`;

/** The quests, by key. */
export const QUESTS = {
  zealotry: 'the zealotry of zipactriotl',
  destruction: 'destruction of zipactriotl',
  treasures: 'hidden treasures',
  saltySea: 'the salty sea',
  tinker: 'a tinkers task',
  infestation: 'exterminating the infestation',
  regicide: 'insecticide and regicide',
  pests: 'pest control',
  gettingEven: 'getting even',
  vorpals: 'of vorpals and lettuces',
} as const;

/** The quest givers and the Collector of Oddities, each where they stand. */
export const PEOPLE: readonly { kind: string; map: number; x: number; y: number; z: number }[] = [
  { kind: 'yar', map: TER_MUR, x: 169, y: 1813, z: 80 },
  { kind: 'ellie rafkin', map: TER_MUR, x: 261, y: 1742, z: 80 },
  { kind: 'foxx', map: TER_MUR, x: 269, y: 1727, z: 80 },
  { kind: 'carroll', map: TRAMMEL, x: 2878, y: 723, z: 0 },
  { kind: 'bront', map: TRAMMEL, x: 1448, y: 3774, z: 0 },
  { kind: 'eriathwen', map: TRAMMEL, x: 1426, y: 1653, z: 0 },
  { kind: 'collector of oddities', map: TRAMMEL, x: 4305, y: 1003, z: 0 },
  { kind: 'yero', map: TRAMMEL, x: 3692, y: 2252, z: 26 },
  { kind: 'alida', map: TRAMMEL, x: 5257, y: 4012, z: 40 },
];

/** The South Britannian Sea, of The Salty Sea: from Jhelom to Valor, on both Britannias. */
export const SOUTH_SEA: Rect = [688, 3700, 1412, 380];
export const SOUTH_SEA_NAME = 'South Britannian Sea';

/** A spot's distance from another, as the game counts tiles. */
export const tiles = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));

/** Someone on Ter Mur in the pits. */
export const inPits = (who: Being | (Spot & { map?: number })): boolean =>
  (who.map ?? 0) === TER_MUR && within(PITS, who);
