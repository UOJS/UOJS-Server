import { system } from '@uojs/server/scripting';

/**
 * The regions' own spawns, in every era, beside the spawn files' spawners:
 * the farmers' fields outside Britain, Yew, Skara Brae and Moonglow, on
 * Felucca and (from the Second Age's split, when it came to be) on Trammel
 * alike. Wheat, carrots, onions, cabbages, turnips and cotton grow in them, a
 * field of one crop each, five to eight plants to a field, and each plant
 * picked grows again ten to thirty seconds later (game/crafting/cloth.ts
 * keeps them, and has them picked).
 *
 * They are offered to the world's spawns (game/creatures/world-spawns.ts) as
 * points of their own (`spawnPoints()`), raised, counted and taken away with
 * the rest. A field is its region's rectangle (`area`), and its crops are
 * planted anywhere within it.
 *
 * The regions' other spawns are had elsewhere: Prism of Light's crystal
 * field is Mondain's Legacy's dungeons' (game/features/ml-dungeons/index.ts),
 * and the ten sheep each of three of Yew's fields are left out, as the spawn
 * files keep fifteen in each of the same fields already, and both would be
 * twice the flock.
 *
 * Offered as "region-spawns".
 */

/** A region that spawns: its name, its rectangle (west and north edges, width, height), and what it keeps, how many. */
type Field = readonly [
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: string,
  amount: number,
];

const FIELDS: readonly Field[] = [
  ['A Wheatfield in Britain 1', 1120, 1776, 32, 32, 'farmablewheat', 8],
  ['A Wheatfield in Britain 2', 1184, 1808, 32, 32, 'farmablewheat', 8],
  ['A Wheatfield in Britain 3', 1216, 1872, 32, 32, 'farmablewheat', 8],
  ['A Carrot Field in Britain 1', 1208, 1712, 16, 24, 'farmablecarrot', 8],
  ['An Onion Field in Britain 1', 1224, 1712, 16, 24, 'farmableonion', 8],
  ['A Cabbage Field in Britain 1', 1176, 1672, 16, 23, 'farmablecabbage', 8],
  ['A Turnip Field in Britain 1', 1192, 1672, 16, 24, 'farmableturnip', 8],
  ['A Wheatfield in Britain 4', 1104, 1608, 32, 32, 'farmablewheat', 8],
  ['A Wheatfield in Britain 5', 1136, 1560, 32, 32, 'farmablewheat', 8],
  ['A Turnip Field in Britain 2', 1208, 1592, 16, 24, 'farmableturnip', 6],
  ['A Carrot Field in Britain 2', 1224, 1592, 16, 24, 'farmablecarrot', 6],
  ['A Wheatfield in Yew 1', 560, 1232, 16, 16, 'farmablewheat', 5],
  ['A Wheatfield in Yew 2', 368, 1176, 14, 32, 'farmablewheat', 6],
  ['A Cotton Field in Moonglow', 4557, 1471, 20, 10, 'farmablecotton', 8],
  ['A Wheatfield in Skara Brae 1', 796, 2152, 36, 24, 'farmablewheat', 6],
  ['A Carrot Field in Skara Brae', 816, 2251, 16, 8, 'farmablecarrot', 6],
  ['An Onion Field in Skara Brae', 816, 2261, 16, 8, 'farmableonion', 6],
  ['A Cabbage Field in Skara Brae 1', 816, 2271, 16, 8, 'farmablecabbage', 6],
  ['A Cabbage Field in Skara Brae 2', 816, 2281, 16, 8, 'farmablecabbage', 6],
  ['A Wheatfield in Skara Brae 2', 835, 2344, 16, 16, 'farmablewheat', 6],
  ['A Cotton Field in Skara Brae', 816, 2344, 16, 24, 'farmablecotton', 6],
];

/** A region's spawn as a spawn point: about the middle of its rectangle, reaching to its edges, with the rectangle itself (its corners, as every spawn point's area) for what is planted. */
export const REGION_POINTS = [0, 1].flatMap((map) =>
  FIELDS.map(([name, x, y, w, h, kind, amount], i) => ({
    id: `region-${map === 0 ? 'felucca' : 'trammel'}-${i + 1}`,
    name,
    map,
    x: x + Math.floor(w / 2),
    y: y + Math.floor(h / 2),
    z: 0,
    range: Math.floor(Math.max(w, h) / 2),
    max: amount,
    minDelay: 10,
    maxDelay: 30,
    entries: [{ kind, max: amount }],
    area: { x1: x, y1: y, x2: x + w - 1, y2: y + h - 1 },
    // Trammel is of the Second Age's split.
    ...(map === 1 ? { since: 'uor' as const } : {}),
  })),
);

export default system(
  'region-spawns',
  ({ provide }) => {
    provide('region-spawns', { spawnPoints: () => REGION_POINTS });
  },
  "The regions' own spawns: the crops of the farmers' fields outside Britain, Yew, Skara Brae and Moonglow, raised with the world's spawns.",
);
