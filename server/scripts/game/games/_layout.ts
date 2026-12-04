import type { ApiRead, Engine, Spot, Thing } from '@uojs/server/scripting';
import type { Instance } from '../instances/_api.ts';
import type { Game, GameHolder, GameRun } from './_api.ts';

/**
 * A field's layout: what lies on every tile of a game's field (open grass, a road, rock, water, a
 * wall, a gate), the things laid on it to show it so, where anyone may walk and where a defence may
 * be built, and the way a horde finds from anywhere on it to where it is going.
 *
 * A layout is plain data. It may be drawn as rows of characters with a legend (`#` a wall, `~`
 * water, `R` rock, `G` a gate, `.` open ground), with a floor, a ring of things round its edge,
 * things strewn about at random (the same for the same seed) and pieces set at their spots; or it
 * may be given as it is, a ground worked out tile by tile and a list of the things to lay, as a game
 * that draws its fields its own way has them already.
 *
 * `plan` works it out without touching the world, so tests and the panel can read it; `lay` lays
 * what it says on a field, each thing at the ground's own height, with a blocker nobody sees under
 * whatever must stand in the way but does not of itself (water). Things are laid as the run's
 * instance's own: they are taken away as the instance ends, and as the scripts are read again
 * (every run's instance is ended then), and are not saved over a restart.
 *
 * A game takes it up as a part (`layouts(g, spec)`): its field laid as each run begins, a line and
 * numbers for the panel's Games page, a `layout` read that draws any of its layouts for staff, and
 * a check that every tile anyone may walk on can be reached from where the party comes in.
 */

// ---- what a layout is made of -------------------------------------------------------------------

/** A graphic, or a few to choose among (by the place, or at random by the seed). */
export type Art = number | readonly number[];

/** What a tile is. The library knows these; a game may name its own (`Layout.kinds`). */
export type TileKind =
  'open' | 'road' | 'bridge' | 'yard' | 'gate' | 'wall' | 'rock' | 'water' | (string & {});

/** What a kind of tile means. */
export interface KindRule {
  /** Anyone may stand and walk on it. */
  walk: boolean;
  /** The horde's way may go over it (`flow`): as `walk` if not said. A keep's yard is walked, and not the horde's. */
  path?: boolean;
  /** What a straight step onto it costs the horde: 14 if not said; a road's 10 is quicker going. */
  cost?: number;
  /** A defence may be built on it. */
  build?: boolean;
  /** Its art stands in the way of itself (a wall, a rock): else a tile nobody may walk on is given a blocker nobody sees. */
  solid?: boolean;
  /** One of the field's gates: where the horde is going. */
  gate?: boolean;
  /** Its character in a preview. */
  mark: string;
  /** What it is, in words, for the preview's key. */
  words: string;
}

/** The kinds every layout knows. */
export const KINDS: Readonly<Record<string, KindRule>> = {
  open: { walk: true, build: true, mark: '.', words: 'open ground' },
  road: { walk: true, build: true, cost: 10, mark: ':', words: 'road, quicker going' },
  bridge: { walk: true, build: true, cost: 10, mark: '=', words: 'a bridge, quicker going' },
  yard: { walk: true, path: false, mark: ',', words: "walked, but not the horde's way" },
  gate: { walk: true, gate: true, mark: 'G', words: 'a gate' },
  wall: { walk: false, solid: true, mark: '#', words: 'a wall' },
  rock: { walk: false, solid: true, mark: 'R', words: 'rock' },
  water: { walk: false, mark: '~', words: 'water' },
};

/** A thing laid on the field, from its north-west tile (the edge's are at -1 and the width). */
export interface LayoutItem {
  x: number;
  y: number;
  art: number;
  /** Laid so high over the ground's own height: 0 if not said. */
  z?: number;
  hue?: number;
  /** It stands in the way: its tile is walked by nobody, as the plan reckons it. */
  blocks?: boolean;
  /** A blocker nobody sees laid under it, for art that does not stand in anyone's way by itself (water). It blocks. */
  blocker?: boolean;
  /** Seen by nobody (a blocker of its own). */
  hidden?: boolean;
  /** Put down as the shard puts things down, at no height said (on the map's own ground or what stands there). */
  rest?: boolean;
  /** Which of the game's own layers it is of (ground, surface, prop, canopy): for the game, not laid any differently. */
  layer?: string;
}

/** Things laid together, from a corner: a cart, a well, a camp. */
export interface Piece {
  items: readonly LayoutItem[];
  /** Every thing of it stands in the way. */
  blocks?: boolean;
}

/** What a character of a layout's rows is. */
export interface LegendEntry {
  kind: TileKind;
  /** Laid on each tile of it: none if not said (the map's own ground shows, or the floor where it is walked). */
  art?: Art;
  hue?: number;
  z?: number;
  /** Whether a blocker nobody sees is laid there: where nobody may walk, unless its art stands in the way itself. */
  blocker?: boolean;
}

/** The characters every layout's rows know. */
export const LEGEND: Readonly<Record<string, LegendEntry>> = {
  '.': { kind: 'open' },
  ' ': { kind: 'open' },
  '#': { kind: 'wall' },
  '~': { kind: 'water' },
  R: { kind: 'rock' },
  G: { kind: 'gate' },
  ':': { kind: 'road' },
  '=': { kind: 'bridge' },
  ',': { kind: 'yard' },
};

/** Things strewn about the open ground: the same for the same seed. */
export interface Scatter {
  /** What is strewn: one of these at random for each, or a piece by name. */
  art?: Art;
  piece?: string;
  count: number;
  hue?: number;
  /** They stand in the way: never laid where they would shut any walked tile off from the start. */
  blocks?: boolean;
  /** A blocker nobody sees under each, for art that does not stand in the way by itself. */
  blocker?: boolean;
  /** So many tiles round the start and every gate kept clear of them: 0 if not said. */
  keepClear?: number;
  /** The kinds of tile they are strewn on: open ground if not said. */
  on?: readonly TileKind[];
}

export interface Layout {
  /** Its name, for staff: "the Ford". */
  name?: string;
  /** The field's size, from its north-west tile that anyone may walk on. */
  width: number;
  height: number;
  /** Where the party comes in: every walked tile must be reachable from it. */
  start: { x: number; y: number };
  /** Kinds of the game's own, or the library's changed. */
  kinds?: Readonly<Record<string, KindRule>>;
  /** Laid on every walked tile that has nothing else of its own: one of a list chosen by the place and seed. */
  floor?: Art | { art: Art; hue?: number };
  /** Round the outside of the field, on its edge (-1 and the width): one of a list by the place and seed. */
  edge?: { art: Art; hue?: number; blocker?: boolean };
  /** The field drawn in rows of characters, from its north-west tile; tiles past a row's end are open. */
  grid?: readonly string[];
  /** What the rows' characters are, besides (or in place of) the library's own. */
  legend?: Readonly<Record<string, LegendEntry>>;
  /** Or each tile's kind worked out (a ground drawn the game's own way): open where it gives nothing. */
  tiles?(x: number, y: number): TileKind | undefined;
  /** Where a defence may be built, if not as each kind says: nowhere a thing laid stands in the way, either way. */
  build?(x: number, y: number, kind: TileKind): boolean;
  scatter?: readonly Scatter[];
  pieces?: Readonly<Record<string, Piece>>;
  place?: readonly { piece: string; x: number; y: number }[];
  /** Things laid as they are, after the rest, in this order: a game's own dressing. */
  items?: readonly LayoutItem[];
  /** Things laid round the outside as they are, after the edge, last of all. */
  rim?: readonly LayoutItem[];
}

// ---- the plan -----------------------------------------------------------------------------------

/** The eight ways, as the client numbers them: north, then round clockwise. */
export const WAYS: readonly (readonly [dx: number, dy: number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** How far a tile with no way to the goal is. */
export const FAR = 0x3fffffff;

/** The blocker laid, unseen, under what must stand in the way but does not of itself. */
export const BLOCKER = 0x21a4;

/** How many tiles at fault a check or a view names. */
const NAMED = 8;

/** What the panel is given to draw a plan. */
export interface PlanView {
  name: string | null;
  width: number;
  height: number;
  seed: number;
  start: { x: number; y: number };
  gates: { x: number; y: number }[];
  /** The preview, a row of characters for each row of tiles, and what each character is. */
  rows: string[];
  key: Record<string, string>;
  /** Things laid on the field, and round its outside. */
  things: number;
  rim: number;
  /** Tiles anyone may walk on, and how many of them cannot be reached from the start (a few named). */
  walked: number;
  unreachable: number;
  faults: { x: number; y: number }[];
}

/** A layout worked out: touching nothing in the world. Tiles are numbered row by row from the north-west. */
export interface Plan {
  readonly layout: Layout;
  readonly name: string | undefined;
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly start: { readonly x: number; readonly y: number };
  /** A tile's number, and its place. */
  tile(x: number, y: number): number;
  xOf(tile: number): number;
  yOf(tile: number): number;
  on(x: number, y: number): boolean;
  /** What a tile is: nothing off the field. */
  kind(x: number, y: number): TileKind | undefined;
  /** Something laid there stands in the way. */
  blocked(x: number, y: number): boolean;
  /** Anyone may stand there: its kind is walked, and nothing laid stands in the way. */
  walkable(x: number, y: number): boolean;
  /** The horde's way may go there (`flow`). */
  paths(x: number, y: number): boolean;
  buildable(x: number, y: number): boolean;
  /** The gates' tiles, west to east and north to south: where the horde goes if not said. */
  readonly gates: readonly number[];
  /** What is laid on the field, in order; and round its outside, after. */
  readonly items: readonly LayoutItem[];
  readonly rim: readonly LayoutItem[];
  /** Which walked tiles cannot be reached from a tile (the start if not said), walking. */
  reach(from?: { x: number; y: number }): { walked: number; unreachable: number[] };
  /**
   * How far every tile is from the nearest goal (the gates if not said), for the horde: the least
   * cost of the steps to it, going round whatever stands in the way (`blocked`: defences built). A
   * road is quicker going. A step on the slant is taken only where neither tile beside it is shut,
   * as nobody squeezes between two corners. FAR where there is no way at all.
   */
  flow(goals?: readonly number[], blocked?: (tile: number) => boolean): Int32Array;
  /** The ways (0 to 7, as WAYS) one of the horde may step from a tile, the best first: each to a tile nearer. None at the goal, or shut in. */
  steps(distance: Int32Array, tile: number, blocked?: (tile: number) => boolean): number[];
  /** The tile of the best step from a tile, if there is one. */
  next(distance: Int32Array, tile: number, blocked?: (tile: number) => boolean): number | undefined;
  /** The field in rows of characters, for staff: each kind's mark, `*` where a thing laid stands in the way, `S` the start, `!` a walked tile not reached from it. */
  preview(): string[];
  /** What each preview character is. */
  key(): Record<string, string>;
  /** What the panel draws. */
  view(): PlanView;
}

/**
 * A number from a place and a seed, well scattered, the same every time: for what is strewn about
 * a field, where `placeMix` would lay it in rows. Whole, from 0 to 2^32 - 1.
 */
export function placeHash(x: number, y: number, salt: number): number {
  let h = Math.imul(x + 0x9e37 * salt, 0x27d4eb2d) ^ Math.imul(y + 0x85eb, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/**
 * A number from a place, the same every time, quick and plain: for choosing among pieces of the same
 * shape (`pieces[placeMix(x, y) % pieces.length]`). Not well scattered: neighbours follow a pattern.
 * Never below 0 for any place on the maps; a game wanting to be sure takes its `Math.abs`.
 */
export const placeMix = (x: number, y: number): number => (x * 73) ^ (y * 257) ^ (x * y * 17);

/** Numbers at random from a seed, the same run of them every time. */
function randomFrom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (art: Art, n: number): number =>
  typeof art === 'number' ? art : art[Math.abs(n) % art.length]!;

/** Plans of the same layout and seed, worked out once. */
const planned = new WeakMap<Layout, Map<number, Plan>>();
/** How many seeds of one layout are kept. */
const KEPT_SEEDS = 8;

/** A layout worked out for a seed: the same every time for the same layout and seed. */
export function plan(layout: Layout, seed = 0): Plan {
  let bySeed = planned.get(layout);
  const known = bySeed?.get(seed);
  if (known) return known;
  const made = work(layout, seed);
  if (!bySeed) planned.set(layout, (bySeed = new Map()));
  if (bySeed.size >= KEPT_SEEDS) bySeed.delete(bySeed.keys().next().value!);
  bySeed.set(seed, made);
  return made;
}

function work(layout: Layout, seed: number): Plan {
  const { width, height, start } = layout;
  if (!(width > 0 && height > 0)) throw new Error('A layout needs a width and a height.');
  const kinds = { ...KINDS, ...layout.kinds };
  const legend = { ...LEGEND, ...layout.legend };
  const size = width * height;
  const tileOf = (x: number, y: number): number => y * width + x;
  const on = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < width && y < height;
  const ruleOf = (kind: TileKind): KindRule => {
    const rule = kinds[kind];
    if (!rule) throw new Error(`A layout names a kind of tile it does not say: ${kind}.`);
    return rule;
  };

  // Each tile's kind: from the rows, or worked out, or open.
  const kind: TileKind[] = new Array<TileKind>(size).fill('open');
  const marks: (LegendEntry | undefined)[] = new Array<LegendEntry | undefined>(size);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const tile = tileOf(x, y);
      if (layout.tiles) kind[tile] = layout.tiles(x, y) ?? 'open';
      else if (layout.grid) {
        const symbol = layout.grid[y]?.[x];
        if (symbol === undefined) continue;
        const entry = legend[symbol];
        if (!entry)
          throw new Error(
            `A layout's rows have a character its legend does not: "${symbol}" at ${x}, ${y}.`,
          );
        kind[tile] = entry.kind;
        marks[tile] = entry;
      }
      ruleOf(kind[tile]!);
    }
  const rules = kind.map(ruleOf);

  const blockedBy = new Uint8Array(size);
  /** Tiles something has been set on (a piece, a thing strewn): nothing more is strewn there. */
  const taken = new Uint8Array(size);
  const items: LayoutItem[] = [];
  const add = (item: LayoutItem): void => {
    items.push(item);
    if (on(item.x, item.y) && (item.blocks || item.blocker)) blockedBy[tileOf(item.x, item.y)] = 1;
  };

  // The ground: each tile's own art from the legend, or the floor where it is walked.
  const floor =
    layout.floor === undefined
      ? undefined
      : typeof layout.floor === 'object' && 'art' in layout.floor
        ? layout.floor
        : { art: layout.floor as Art };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const tile = tileOf(x, y);
      const rule = rules[tile]!;
      const entry = marks[tile];
      const n = placeHash(x, y, seed);
      if (entry?.art !== undefined) {
        const shut = !rule.walk && (entry.blocker ?? !rule.solid);
        add({
          x,
          y,
          art: pick(entry.art, n),
          ...(entry.z ? { z: entry.z } : {}),
          ...(entry.hue !== undefined ? { hue: entry.hue } : {}),
          ...(shut ? { blocker: true } : {}),
        });
      } else if (!rule.walk) {
        // Drawn in the rows with nothing laid to show it: a blocker nobody sees keeps everyone off.
        // (A ground worked out the game's own way lays its own things.)
        if (entry && entry.blocker !== false)
          add({ x, y, art: BLOCKER, hidden: true, blocks: true });
      } else if (floor)
        add({
          x,
          y,
          art: pick(floor.art, n),
          ...(floor.hue !== undefined ? { hue: floor.hue } : {}),
        });
    }

  // Pieces at their spots.
  const pieceItems = (name: string, x0: number, y0: number): LayoutItem[] => {
    const piece = layout.pieces?.[name];
    if (!piece) throw new Error(`A layout places a piece it does not say: ${name}.`);
    return piece.items.map((one) => ({
      ...one,
      x: x0 + one.x,
      y: y0 + one.y,
      ...(piece.blocks ? { blocks: true } : {}),
    }));
  };
  for (const { piece, x, y } of layout.place ?? [])
    for (const one of pieceItems(piece, x, y)) {
      add(one);
      if (on(one.x, one.y)) taken[tileOf(one.x, one.y)] = 1;
    }

  const walkAt = (tile: number): boolean => rules[tile]!.walk && blockedBy[tile] === 0;
  /** How many walked tiles reach a tile, walking. */
  const reaching = (from: number, open: (tile: number) => boolean): Uint8Array => {
    const seen = new Uint8Array(size);
    if (!open(from)) return seen;
    const queue = [from];
    seen[from] = 1;
    for (let i = 0; i < queue.length; i++) {
      const tile = queue[i]!;
      const x = tile % width;
      const y = (tile - x) / width;
      for (const [dx, dy] of WAYS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!on(nx, ny)) continue;
        const next = tileOf(nx, ny);
        if (seen[next] || !open(next)) continue;
        if (dx !== 0 && dy !== 0 && (!open(tileOf(nx, y)) || !open(tileOf(x, ny)))) continue;
        seen[next] = 1;
        queue.push(next);
      }
    }
    return seen;
  };
  const count = (seen: Uint8Array): number => seen.reduce((sum, one) => sum + one, 0);

  const gates: number[] = [];
  for (let tile = 0; tile < size; tile++) if (rules[tile]!.gate) gates.push(tile);

  // Things strewn about: each at a tile at random, clear of the start and the gates, and never
  // where one that stands in the way would shut any walked tile off from the start.
  const startTile = on(start.x, start.y) ? tileOf(start.x, start.y) : -1;
  (layout.scatter ?? []).forEach((strewn, index) => {
    const random = randomFrom(Math.imul(seed + 1, 0x9e3779b1) ^ placeHash(index, 7, 11));
    const onKinds = new Set<TileKind>(strewn.on ?? ['open']);
    const clear = strewn.keepClear ?? 0;
    const near = (x: number, y: number, tile: number): boolean =>
      Math.max(Math.abs(x - (tile % width)), Math.abs(y - Math.floor(tile / width))) <= clear;
    if (strewn.art === undefined && strewn.piece === undefined)
      throw new Error('Things strewn about need their art or a piece.');
    let seen = startTile >= 0 && strewn.blocks ? reaching(startTile, walkAt) : undefined;
    let reached = seen ? count(seen) : 0;
    let laid = 0;
    for (let tries = 0; laid < strewn.count && tries < strewn.count * 30 + 100; tries++) {
      const x = Math.floor(random() * width);
      const y = Math.floor(random() * height);
      const tile = tileOf(x, y);
      if (taken[tile] || blockedBy[tile] || !onKinds.has(kind[tile]!) || !rules[tile]!.walk)
        continue;
      if (
        clear > 0 &&
        ((startTile >= 0 && near(x, y, startTile)) || gates.some((g) => near(x, y, g)))
      )
        continue;
      const what: LayoutItem[] =
        strewn.piece !== undefined
          ? pieceItems(strewn.piece, x, y)
          : [{ x, y, art: pick(strewn.art!, Math.floor(random() * 0x10000)) }];
      const blocks = strewn.blocks === true;
      if (blocks && seen) {
        // Would it shut anything off? Tried with its tiles shut: only those tiles may be lost.
        const shut = new Set(
          what.filter((one) => on(one.x, one.y)).map((one) => tileOf(one.x, one.y)),
        );
        if (shut.has(startTile)) continue;
        const after = reaching(startTile, (t) => walkAt(t) && !shut.has(t));
        const now = count(after);
        if (now < reached - [...shut].filter((t) => seen![t] === 1).length) continue;
        seen = after;
        reached = now;
      }
      for (const one of what) {
        add({
          ...one,
          ...(strewn.hue !== undefined ? { hue: strewn.hue } : {}),
          ...(blocks ? { blocks: true } : {}),
          ...(strewn.blocker ? { blocker: true } : {}),
        });
        if (on(one.x, one.y)) taken[tileOf(one.x, one.y)] = 1;
      }
      laid++;
    }
  });

  // The game's own things, as they are.
  for (const one of layout.items ?? []) add(one);

  // Round the outside: the edge, then the game's own rim.
  const rim: LayoutItem[] = [];
  if (layout.edge) {
    const { art, hue, blocker } = layout.edge;
    const ring = (x: number, y: number): void => {
      rim.push({
        x,
        y,
        art: pick(art, placeHash(x, y, seed + 3)),
        ...(hue !== undefined ? { hue } : {}),
        ...(blocker ? { blocker: true } : {}),
      });
    };
    for (let x = -1; x <= width; x++) {
      ring(x, -1);
      ring(x, height);
    }
    for (let y = 0; y < height; y++) {
      ring(-1, y);
      ring(width, y);
    }
  }
  rim.push(...(layout.rim ?? []));

  const pathAt = (tile: number): boolean =>
    (rules[tile]!.path ?? rules[tile]!.walk) && blockedBy[tile] === 0;
  const costAt = (tile: number): number => rules[tile]!.cost ?? 14;
  const buildAt = (x: number, y: number): boolean => {
    const tile = tileOf(x, y);
    if (blockedBy[tile]) return false;
    return layout.build ? layout.build(x, y, kind[tile]!) : rules[tile]!.build === true;
  };

  function flow(goals: readonly number[] = gates, blocked?: (tile: number) => boolean): Int32Array {
    const distance = new Int32Array(size).fill(FAR);
    const open = (tile: number): boolean => pathAt(tile) && !blocked?.(tile);
    // A heap of tiles by distance: the nearest out first.
    const heap: number[] = [];
    const push = (tile: number): void => {
      heap.push(tile);
      let i = heap.length - 1;
      while (i > 0) {
        const parent = (i - 1) >> 1;
        if (distance[heap[parent]!]! <= distance[tile]!) break;
        heap[i] = heap[parent]!;
        i = parent;
      }
      heap[i] = tile;
    };
    const pop = (): number => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length > 0) {
        let i = 0;
        for (;;) {
          const left = 2 * i + 1;
          if (left >= heap.length) break;
          const right = left + 1;
          const child =
            right < heap.length && distance[heap[right]!]! < distance[heap[left]!]! ? right : left;
          if (distance[heap[child]!]! >= distance[last]!) break;
          heap[i] = heap[child]!;
          i = child;
        }
        heap[i] = last;
      }
      return top;
    };
    for (const goal of goals) {
      distance[goal] = 0;
      push(goal);
    }
    const done = new Uint8Array(size);
    while (heap.length > 0) {
      const tile = pop();
      if (done[tile]) continue;
      done[tile] = 1;
      const x = tile % width;
      const y = (tile - x) / width;
      // Stepping from a neighbour onto this tile: the cost is this tile's ground.
      const base = costAt(tile);
      for (const [dx, dy] of WAYS) {
        const nx = x + dx;
        const ny = y + dy;
        if (!on(nx, ny)) continue;
        const next = tileOf(nx, ny);
        if (done[next] || !open(next)) continue;
        if (dx !== 0 && dy !== 0 && (!open(tileOf(nx, y)) || !open(tileOf(x, ny)))) continue;
        const cost = distance[tile]! + (dx !== 0 && dy !== 0 ? Math.round(base * 1.41) : base);
        if (cost < distance[next]!) {
          distance[next] = cost;
          push(next);
        }
      }
    }
    return distance;
  }

  function steps(
    distance: Int32Array,
    tile: number,
    blocked?: (tile: number) => boolean,
  ): number[] {
    const x = tile % width;
    const y = (tile - x) / width;
    const here = distance[tile]!;
    const open = (t: number): boolean => pathAt(t) && !blocked?.(t);
    const ways: { way: number; to: number }[] = [];
    for (let way = 0; way < 8; way++) {
      const [dx, dy] = WAYS[way]!;
      const nx = x + dx;
      const ny = y + dy;
      if (!on(nx, ny)) continue;
      const next = tileOf(nx, ny);
      if (!open(next) || distance[next]! >= here) continue;
      if (dx !== 0 && dy !== 0 && (!open(tileOf(nx, y)) || !open(tileOf(x, ny)))) continue;
      ways.push({ way, to: distance[next]! });
    }
    return ways.sort((a, b) => a.to - b.to).map((one) => one.way);
  }

  const reach = (from = start): { walked: number; unreachable: number[] } => {
    const seen = on(from.x, from.y)
      ? reaching(tileOf(from.x, from.y), walkAt)
      : new Uint8Array(size);
    const unreachable: number[] = [];
    let walked = 0;
    for (let tile = 0; tile < size; tile++) {
      if (!walkAt(tile)) continue;
      walked++;
      if (!seen[tile]) unreachable.push(tile);
    }
    return { walked, unreachable };
  };

  /** Worked out once: a plan does not change. */
  let reached: { walked: number; unreachable: number[] } | undefined;
  const reachOnce = () => (reached ??= reach());

  const preview = (): string[] => {
    const lost = new Set(reachOnce().unreachable);
    const rows: string[] = [];
    for (let y = 0; y < height; y++) {
      let row = '';
      for (let x = 0; x < width; x++) {
        const tile = tileOf(x, y);
        if (tile === startTile) row += 'S';
        else if (lost.has(tile)) row += '!';
        else if (blockedBy[tile] && rules[tile]!.walk) row += '*';
        else row += rules[tile]!.mark;
      }
      rows.push(row);
    }
    return rows;
  };
  const key = (): Record<string, string> => {
    const said: Record<string, string> = {};
    const used = new Set(kind);
    for (const one of used) said[kinds[one]!.mark] = kinds[one]!.words;
    said['*'] = 'something laid there stands in the way';
    said.S = 'the start, where the party comes in';
    if (reachOnce().unreachable.length > 0) said['!'] = 'walked, but not reached from the start';
    return said;
  };

  const xOf = (tile: number): number => tile % width;
  const yOf = (tile: number): number => Math.floor(tile / width);

  const self: Plan = {
    layout,
    name: layout.name,
    width,
    height,
    seed,
    start,
    tile: tileOf,
    xOf,
    yOf,
    on,
    kind: (x, y) => (on(x, y) ? kind[tileOf(x, y)] : undefined),
    blocked: (x, y) => on(x, y) && blockedBy[tileOf(x, y)] === 1,
    walkable: (x, y) => on(x, y) && walkAt(tileOf(x, y)),
    paths: (x, y) => on(x, y) && pathAt(tileOf(x, y)),
    buildable: (x, y) => on(x, y) && buildAt(x, y),
    gates,
    items,
    rim,
    reach: (from) => (from === undefined ? reachOnce() : reach(from)),
    flow,
    steps,
    next(distance, tile, blocked) {
      const way = steps(distance, tile, blocked)[0];
      if (way === undefined) return undefined;
      const [dx, dy] = WAYS[way]!;
      return tileOf(xOf(tile) + dx, yOf(tile) + dy);
    },
    preview,
    key,
    view() {
      const { walked, unreachable } = reachOnce();
      return {
        name: layout.name ?? null,
        width,
        height,
        seed,
        start: { x: start.x, y: start.y },
        gates: gates.map((tile) => ({ x: xOf(tile), y: yOf(tile) })),
        rows: preview(),
        key: key(),
        things: items.length,
        rim: rim.length,
        walked,
        unreachable: unreachable.length,
        faults: unreachable.slice(0, NAMED).map((tile) => ({ x: xOf(tile), y: yOf(tile) })),
      };
    },
  };
  return self;
}

// ---- laying it in the world ---------------------------------------------------------------------

/** What was laid on a field. */
export interface Laid {
  /** Everything laid, blockers too, in the order laid. */
  readonly things: readonly Thing[];
  /** Lays more, from the same corner (a game's own, laid between the field and its rim). */
  put(items: Iterable<LayoutItem>): void;
  /** Takes it all away now (the instance takes it away as it ends, if not before). */
  clear(): void;
}

/**
 * Lays things on a field, from its north-west tile, as the instance's own: each at the ground's own
 * height there (what the map lets anyone stand on, worked out once a tile), so high over it as it
 * says; with a blocker nobody sees under each that asks for one, at the ground's height.
 */
export function lay(
  engine: Pick<Engine, 'standableZ'>,
  instance: Pick<Instance, 'create'>,
  origin: { map: number; x: number; y: number },
  items: Iterable<LayoutItem>,
): Laid {
  const things: Thing[] = [];
  const heights = new Map<number, number>();
  const groundAt = (spot: Spot): number => {
    const at = spot.y * 0x10000 + spot.x;
    let z = heights.get(at);
    if (z === undefined) {
      z = engine.standableZ(spot) ?? 0;
      heights.set(at, z);
    }
    return z;
  };
  const put = (list: Iterable<LayoutItem>): void => {
    for (const one of list) {
      const spot = { map: origin.map, x: origin.x + one.x, y: origin.y + one.y };
      const options = one.hue === undefined ? {} : { hue: one.hue };
      const thing = one.rest
        ? instance.create(one.art, spot, options)
        : instance.create(one.art, { ...spot, z: groundAt(spot) + (one.z ?? 0) }, options);
      if (thing) {
        if (one.hidden) thing.setHidden(true);
        things.push(thing);
      }
      if (one.blocker) {
        const blocker = instance.create(BLOCKER, { ...spot, z: groundAt(spot) });
        if (blocker) {
          blocker.setHidden(true);
          things.push(blocker);
        }
      }
    }
  };
  put(items);
  return {
    things,
    put,
    clear() {
      // Each taken away once: one gone already (slain, or the instance ended) is let be.
      for (const thing of things.splice(0)) thing.remove();
    },
  };
}

// ---- the part a game takes up -------------------------------------------------------------------

export interface LayoutsSpec<R> {
  /** The layout of a run's field. */
  layout(run: R): Layout;
  /** The seed of a run's things strewn about: the run's number if not said. */
  seed?(run: R): number;
  /** The field's north-west tile anyone may walk on: the room's corner within its edge (`fields.edge`) if not said. */
  origin?(run: R): { map: number; x: number; y: number };
  /** The game's own laying, after the field's things and before its rim, from the same corner: what reads the map as it is laid. */
  around?(run: R, laid: Laid, origin: { map: number; x: number; y: number }): void;
  /** Every layout the game has, by name: what staff may draw on the panel, and what the ground check looks over. */
  named?(): Readonly<Record<string, Layout>>;
}

/** What a check of the game's layouts found of each: tiles walked but not reached from the start. */
export interface LayoutCheck {
  /** The layout's key among the game's own: what the `layout` read takes as its `name`. */
  key: string;
  /** Its name for staff ("The Meadow"), or its key where it has none. */
  name: string;
  walked: number;
  unreachable: number;
  faults: { x: number; y: number }[];
}

export interface Layouts<R> {
  /** Works out a run's field and lays it: as the run begins. */
  build(run: R): Plan;
  /** A run's field, once built. */
  plan(run: R): Plan | undefined;
  /** What was laid on a run's field. */
  laid(run: R): Laid | undefined;
  /** Takes a run's field away now, and forgets it. */
  clear(run: R): void;
  /** A named layout worked out (seed 0). */
  named(name: string): Plan | undefined;
  /** Each named layout checked: every walked tile reached from its start. */
  check(): LayoutCheck[];
  /** Faults for the ground check of a field (by its number from 1), at their places on the map. */
  ground(field: number): { x: number; y: number; why: string }[];
  /** The `layout` read: a layout drawn for staff, a run's or a named one. */
  readonly read: ApiRead;
}

/** A field's layout for a game: laid as each run begins, shown to staff, checked. */
export function layouts<R extends GameRun<H>, H extends GameHolder, O extends string = string>(
  g: Game<R, H, O>,
  spec: LayoutsSpec<R>,
): Layouts<R> {
  const { engine } = g.tools;
  const held = new WeakMap<R, { plan: Plan; laid: Laid }>();
  const edge = (): number => g.spec.fields.edge ?? 0;
  const originOf = (run: R): { map: number; x: number; y: number } => {
    if (spec.origin) return spec.origin(run);
    const room = run.instance.room;
    return { map: room.map, x: room.x + edge(), y: room.y + edge() };
  };
  const named = (): Readonly<Record<string, Layout>> => spec.named?.() ?? {};

  function build(run: R): Plan {
    held.get(run)?.laid.clear();
    const made = plan(spec.layout(run), spec.seed?.(run) ?? run.id);
    const origin = originOf(run);
    const laid = lay(engine, run.instance, origin, made.items);
    spec.around?.(run, laid, origin);
    laid.put(made.rim);
    held.set(run, { plan: made, laid });
    return made;
  }

  function check(): LayoutCheck[] {
    return Object.entries(named()).map(([key, layout]) => {
      const one = plan(layout, 0);
      const { walked, unreachable } = one.reach();
      return {
        key,
        name: layout.name ?? key,
        walked,
        unreachable: unreachable.length,
        faults: unreachable.slice(0, NAMED).map((tile) => ({ x: one.xOf(tile), y: one.yOf(tile) })),
      };
    });
  }

  /** Faults for the ground check of a field: a layout's walked tiles not reached from its start, where they lie on the map. */
  function groundFaults(field: number): { x: number; y: number; why: string }[] {
    const room = g.spec.fields.rooms[field - 1];
    if (!room) return [];
    const [x0, y0] = room;
    return check().flatMap((one) =>
      one.faults.map((fault) => ({
        x: x0 + edge() + fault.x,
        y: y0 + edge() + fault.y,
        why: `${one.name}: walked, but not reached from the start`,
      })),
    );
  }

  g.part({
    name: 'layout',
    line(run) {
      const one = held.get(run);
      if (!one) return null;
      return `${one.plan.name ?? 'Field'}: ${one.laid.things.length} things laid`;
    },
    view(run) {
      const one = held.get(run);
      if (!one) return null;
      return {
        name: one.plan.name ?? null,
        width: one.plan.width,
        height: one.plan.height,
        seed: one.plan.seed,
        things: one.laid.things.length,
      };
    },
    // What was laid is the instance's own, taken away as it ends: only the plan is let go here.
    ended: (run) => void held.delete(run),
    // The game's ground check counts the tiles of its layouts cut off from their start.
    ground: groundFaults,
  });

  const names = Object.keys(named());
  const read: ApiRead = {
    summary:
      "A field's layout drawn for staff, a row of characters for each row of its tiles, and what each character is: a run's (by its number), or one of the game's own by name, or, with neither, the list of the game's layouts with the tiles walked on each and how many of those cannot be reached from where the party comes in. Each drawn layout gives its size, its seed, the start, the gates, how many things it lays on the field and round it, and a few of the tiles not reached.",
    params: {
      run: { label: 'Run', type: 'number', min: 1, optional: true },
      ...(names.length > 0
        ? { name: { label: 'Layout', type: 'choice' as const, options: names, optional: true } }
        : {}),
    },
    read: (values) => {
      if (typeof values.run === 'number') {
        const run = g.run(values.run);
        const one = run && held.get(run);
        return one ? { run: values.run, ...one.plan.view() } : null;
      }
      if (typeof values.name === 'string') {
        const layout = named()[values.name];
        return layout ? plan(layout, 0).view() : null;
      }
      return {
        layouts: check(),
        runs: [...g.runs.values()].flatMap((run) => {
          const one = held.get(run);
          return one ? [{ run: run.id, field: run.field.number, name: one.plan.name ?? null }] : [];
        }),
      };
    },
  };

  return {
    build,
    plan: (run) => held.get(run)?.plan,
    laid: (run) => held.get(run)?.laid,
    clear(run) {
      held.get(run)?.laid.clear();
      held.delete(run);
    },
    named(name) {
      const layout = named()[name];
      return layout ? plan(layout, 0) : undefined;
    },
    check,
    ground: groundFaults,
    read,
  };
}
