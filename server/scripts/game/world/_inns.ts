import type { EraKey } from '@uojs/server/scripting';

/**
 * The inns, and the other places where nobody lingers on leaving the game:
 * every such region on each facet, with its rectangles ([x, y, width, height])
 * and, where it has them, the heights it covers. Most of them have no name of
 * their own; they are named here by the town they are in. Read by the logout system.
 *
 * Haven's is of its era and its map: the Haven of before's tavern, the
 * Albatross, until Mondain's Legacy; New Haven's inn from it; each only where
 * the map files have that Haven. Magincia's are of its era: the town's two
 * inns of before (RunUO's region) until High Seas, New Magincia's one from it;
 * and from High Seas the Sea Market's Winds Tavern.
 *
 * Not a script itself (files that begin with an underscore are not read as scripts).
 */
export const INNS: readonly {
  map: number;
  name: string;
  rects: readonly (readonly [number, number, number, number])[];
  heights?: readonly [number, number];
  since?: EraKey;
  until?: EraKey;
  place?: 'old haven' | 'new haven';
}[] = [
  {
    map: 0,
    name: 'the inn of Britain',
    rects: [
      [1492, 1602, 8, 19],
      [1500, 1610, 8, 16],
      [1576, 1584, 24, 16],
      [1456, 1512, 16, 16],
      [1472, 1512, 8, 8],
      [1486, 1684, 8, 8],
      [1494, 1676, 8, 24],
      [1424, 1712, 8, 24],
      [1432, 1712, 8, 12],
      [1608, 1584, 24, 8],
      [1616, 1576, 8, 8],
      [1544, 1760, 16, 16],
      [1560, 1760, 8, 8],
    ],
    heights: [0, 127],
  },
  {
    map: 0,
    name: 'the inn of Jhelom',
    rects: [
      [1352, 3800, 16, 32],
      [1368, 3808, 8, 16],
      [1432, 3768, 32, 8],
      [1440, 3776, 24, 8],
    ],
    heights: [-20, 127],
  },
  {
    map: 0,
    name: 'the inn of Minoc',
    rects: [
      [2457, 397, 40, 8],
      [2465, 405, 8, 8],
      [2481, 405, 8, 8],
    ],
  },
  {
    map: 0,
    name: 'the inn of Ocllo',
    rects: [
      [3664, 2608, 16, 16],
      [3664, 2640, 8, 16],
      [3672, 2648, 8, 8],
    ],
  },
  {
    map: 0,
    name: 'the inn of Trinsic',
    rects: [
      [1834, 2728, 22, 16],
      [2024, 2784, 16, 20],
      [2026, 2804, 14, 2],
      [2024, 2806, 16, 7],
      [1923, 2786, 12, 22],
      [1935, 2786, 7, 14],
    ],
  },
  {
    map: 0,
    name: 'the inn of Vesper',
    rects: [
      [2952, 864, 16, 32],
      [2968, 872, 8, 16],
      [2776, 952, 16, 32],
      [2768, 960, 8, 16],
      [2892, 901, 16, 19],
      [2908, 904, 8, 8],
    ],
  },
  { map: 0, name: 'the inn of Yew', rects: [[600, 808, 24, 24]], heights: [0, 39] },
  {
    map: 0,
    name: 'the inn of Wind',
    rects: [
      [5159, 15, 25, 9],
      [5159, 24, 9, 16],
      [5175, 24, 9, 8],
      [5212, 159, 9, 24],
      [5221, 171, 7, 12],
      [5206, 164, 6, 15],
      [5303, 28, 16, 14],
    ],
  },
  {
    map: 0,
    name: "the inn of Serpent's Hold",
    rects: [
      [2960, 3400, 16, 16],
      [2968, 3416, 8, 16],
      [3008, 3450, 14, 14],
    ],
    heights: [0, 127],
  },
  {
    map: 0,
    name: 'the inn of Skara Brae',
    rects: [
      [600, 2232, 16, 24],
      [592, 2240, 8, 16],
      [616, 2240, 8, 16],
      [552, 2168, 16, 24],
      [568, 2168, 8, 8],
    ],
  },
  {
    map: 0,
    name: "the inn of Nujel'm",
    rects: [
      [3736, 1184, 16, 23],
      [3728, 1192, 8, 15],
      [3728, 1288, 23, 15],
      [3728, 1303, 16, 9],
      [3728, 1312, 12, 8],
      [3728, 1320, 16, 23],
      [3744, 1328, 7, 15],
      [3760, 1216, 12, 24],
      [3772, 1220, 4, 16],
      [3776, 1224, 8, 8],
      [3728, 1248, 16, 24],
      [3744, 1264, 8, 8],
      [3744, 1248, 8, 8],
    ],
    heights: [0, 127],
  },
  {
    map: 0,
    name: 'the inn of Moonglow',
    rects: [
      [4384, 1152, 8, 24],
      [4392, 1160, 16, 8],
      [4400, 1152, 8, 8],
      [4480, 1056, 8, 16],
      [4488, 1060, 4, 8],
      [4476, 1060, 4, 8],
    ],
    heights: [0, 127],
  },
  // Magincia's two inns before it fell, and New Magincia's one by the docks from High Seas.
  {
    map: 0,
    name: 'the inn of Magincia',
    rects: [
      [3680, 2152, 24, 8],
      [3720, 2216, 16, 16],
    ],
    until: 'hs',
  },
  { map: 0, name: 'the inn of New Magincia', rects: [[3687, 2246, 12, 16]], since: 'hs' },
  // The Sea Market's Winds Tavern, from Publish 68.3 ("Players now instantly log out at the Winds Tavern"): its building on the map.
  { map: 0, name: 'the Winds Tavern', rects: [[4540, 2298, 9, 12]], since: 'hs' },
  {
    map: 0,
    name: "the inn of Buccaneer's Den",
    rects: [
      [2712, 2080, 16, 16],
      [2712, 2096, 8, 8],
      [2664, 2232, 24, 8],
      [2672, 2240, 16, 8],
    ],
  },
  { map: 0, name: 'the inn of Delucia', rects: [[5194, 4053, 10, 20]] },
  { map: 0, name: 'the inn of Papua', rects: [[5757, 3150, 24, 24]] },
  {
    map: 1,
    name: 'the inn of Britain',
    rects: [
      [1492, 1602, 8, 19],
      [1500, 1610, 8, 16],
      [1576, 1584, 24, 16],
      [1456, 1512, 16, 16],
      [1472, 1512, 8, 8],
      [1424, 1712, 8, 24],
      [1432, 1712, 8, 12],
      [1486, 1684, 8, 8],
      [1494, 1676, 8, 24],
      [1608, 1584, 24, 8],
      [1616, 1576, 8, 8],
      [1544, 1760, 16, 16],
      [1560, 1760, 8, 8],
    ],
    heights: [0, 127],
  },
  {
    map: 1,
    name: 'the inn of Jhelom',
    rects: [
      [1352, 3800, 16, 32],
      [1368, 3808, 8, 16],
      [1432, 3768, 32, 8],
      [1440, 3776, 24, 8],
    ],
    heights: [-20, 127],
  },
  {
    map: 1,
    name: 'the inn of Minoc',
    rects: [
      [2457, 397, 40, 8],
      [2465, 405, 8, 8],
      [2481, 405, 8, 8],
    ],
  },
  {
    map: 1,
    name: 'the New Haven Inn',
    rects: [
      [3493, 2513, 17, 9],
      [3503, 2523, 7, 7],
    ],
    since: 'ml',
    place: 'new haven',
  },
  {
    map: 1,
    name: 'the Albatross Bar and Grill in Haven',
    rects: [
      [3664, 2640, 8, 16],
      [3672, 2648, 8, 8],
    ],
    until: 'ml',
    place: 'old haven',
  },
  {
    map: 1,
    name: 'the inn of Trinsic',
    rects: [
      [1834, 2728, 22, 16],
      [2024, 2784, 16, 20],
      [2026, 2804, 14, 2],
      [2024, 2806, 16, 7],
      [1923, 2786, 12, 22],
      [1935, 2786, 7, 14],
    ],
  },
  {
    map: 1,
    name: 'the inn of Vesper',
    rects: [
      [2952, 864, 16, 32],
      [2968, 872, 8, 16],
      [2776, 952, 16, 32],
      [2768, 960, 8, 16],
      [2892, 901, 16, 19],
      [2908, 904, 8, 8],
    ],
  },
  { map: 1, name: 'the inn of Yew', rects: [[600, 808, 24, 24]], heights: [0, 127] },
  {
    map: 1,
    name: 'the inn of Wind',
    rects: [
      [5159, 15, 25, 9],
      [5159, 24, 9, 16],
      [5175, 24, 9, 8],
      [5212, 159, 9, 24],
      [5221, 171, 7, 12],
      [5206, 164, 6, 15],
      [5303, 28, 16, 14],
    ],
  },
  {
    map: 1,
    name: "the inn of Serpent's Hold",
    rects: [
      [2960, 3400, 16, 16],
      [2968, 3416, 8, 16],
      [3008, 3450, 14, 14],
    ],
    heights: [0, 127],
  },
  {
    map: 1,
    name: 'the inn of Skara Brae',
    rects: [
      [600, 2232, 16, 24],
      [592, 2240, 8, 16],
      [616, 2240, 8, 16],
      [552, 2168, 16, 24],
      [568, 2168, 8, 8],
    ],
  },
  {
    map: 1,
    name: "the inn of Nujel'm",
    rects: [
      [3736, 1184, 16, 23],
      [3728, 1192, 8, 15],
      [3728, 1288, 23, 15],
      [3728, 1303, 16, 9],
      [3728, 1312, 12, 8],
      [3728, 1320, 16, 23],
      [3744, 1328, 7, 15],
      [3760, 1216, 12, 24],
      [3772, 1220, 4, 16],
      [3776, 1224, 8, 8],
      [3728, 1248, 16, 24],
      [3744, 1248, 8, 8],
      [3744, 1264, 8, 8],
    ],
    heights: [0, 127],
  },
  {
    map: 1,
    name: "The Scholar's Inn",
    rects: [
      [4384, 1152, 8, 24],
      [4392, 1160, 16, 8],
      [4400, 1152, 8, 8],
      [4480, 1056, 8, 16],
      [4488, 1060, 4, 8],
      [4476, 1060, 4, 8],
    ],
    heights: [0, 127],
  },
  {
    map: 1,
    name: 'the inn of Magincia',
    rects: [
      [3680, 2152, 24, 8],
      [3720, 2216, 16, 16],
    ],
    until: 'hs',
  },
  { map: 1, name: 'the inn of New Magincia', rects: [[3687, 2246, 12, 16]], since: 'hs' },
  // The Sea Market's Winds Tavern, from Publish 68.3 ("Players now instantly log out at the Winds Tavern"): its building on the map.
  { map: 1, name: 'the Winds Tavern', rects: [[4540, 2298, 9, 12]], since: 'hs' },
  {
    map: 1,
    name: "the inn of Buccaneer's Den",
    rects: [
      [2712, 2080, 16, 16],
      [2712, 2096, 8, 8],
      [2664, 2232, 24, 8],
      [2672, 2240, 16, 8],
    ],
  },
  { map: 1, name: 'the inn of Delucia', rects: [[5194, 4053, 10, 20]] },
  { map: 1, name: 'the inn of Papua', rects: [[5757, 3150, 24, 24]] },
  { map: 2, name: 'the inn of Twin Oaks', rects: [[1546, 1037, 21, 20]] },
  { map: 2, name: 'the inn of Mistas', rects: [[752, 1131, 16, 21]] },
  { map: 2, name: 'the inn of the gypsy camp', rects: [[1617, 546, 12, 8]] },
  { map: 2, name: 'the Vinculum Inn', rects: [[658, 654, 13, 24]] },
  { map: 3, name: 'the inn of Luna', rects: [[986, 509, 18, 21]] },
  { map: 3, name: 'the inn of Umbra', rects: [[2031, 1311, 15, 14]] },
  {
    map: 3,
    name: "Hanse's Hostel",
    rects: [
      [1049, 1420, 13, 25],
      [1062, 1420, 3, 11],
      [1062, 1439, 3, 6],
    ],
  },
  { map: 4, name: 'the inn of Zento', rects: [[674, 1203, 25, 16]] },
  { map: 5, name: 'NPC Encampment', rects: [[1087, 1127, 9, 6]], heights: [-42, 127] },
  {
    map: 5,
    name: 'Royal City Inn',
    rects: [
      [724, 3463, 37, 20],
      [747, 3480, 13, 13],
    ],
  },
];
