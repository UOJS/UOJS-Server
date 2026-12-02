/**
 * The shapes effects are laid out in: each a list of steps, each step the
 * tiles (as offsets from where the effect is played) that light up together,
 * in the order the steps come. A burst is its rings, nearest first; a line
 * its tiles from one end; a pentagram its five strokes.
 *
 * A shape is worked out when the effect is planned, from the way the effect
 * faces and its own random numbers, so that one aimed east is the same shape
 * as one aimed north, turned; and the same effect planned twice with one
 * seed is the same.
 */

/** A tile of a shape: so far across, down and up from where the effect is played. */
export interface Offset {
  dx: number;
  dy: number;
  /** Height above the ground, where the shape climbs (a funnel, a pillar). */
  dz?: number;
}

/** What a shape is worked out from. */
export interface ShapeContext {
  /** The way the effect faces, 0 north round by the east to 7. */
  facing: number;
  /** A number from 0 to 1, the effect's own, the same each time it is planned with one seed. */
  random(): number;
}

/** The steps of a shape: the tiles of each, in the order they come. */
export type Steps = Offset[][];
export type Shape = (context: ShapeContext) => Steps;

/** The tiles across and down of one step in each of the eight directions, 0 north round by the east. */
export const DIRECTIONS: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, -1],
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
];

/** The direction from the centre to a tile, 0 north round by the east to 7; nothing for the centre itself. */
export function directionOf(dx: number, dy: number): number | undefined {
  if (dx === 0 && dy === 0) return undefined;
  return (((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8) as number;
}

/**
 * How far a tile is from the centre. Round by default, so that a burst's
 * rings are rings; `square` counts as the game counts range, every tile of a
 * square ring as far as the next.
 */
export type Metric = 'round' | 'square';
export const distance = (dx: number, dy: number, metric: Metric = 'round'): number =>
  metric === 'square' ? Math.max(Math.abs(dx), Math.abs(dy)) : Math.round(Math.hypot(dx, dy));

/** The tiles within so far, grouped by how far: nearest first, the centre alone first of all. */
function byDistance(
  radius: number,
  metric: Metric,
  keep: (dx: number, dy: number) => boolean = () => true,
): Steps {
  const r = Math.max(0, Math.floor(radius));
  const steps: Steps = Array.from({ length: r + 1 }, () => []);
  for (let dy = -r; dy <= r; dy++)
    for (let dx = -r; dx <= r; dx++) {
      const far = distance(dx, dy, metric);
      if (far <= r && keep(dx, dy)) steps[far]!.push({ dx, dy });
    }
  return steps.filter((step) => step.length > 0);
}

/** The ground within so far, spreading outward ring by ring: an explosion. */
export const burst =
  (radius: number, options: { metric?: Metric } = {}): Shape =>
  () =>
    byDistance(radius, options.metric ?? 'round');

/** Only the edge, all at once: a ring of so far. */
export const ring =
  (radius: number, options: { metric?: Metric } = {}): Shape =>
  () => {
    const r = Math.max(0, Math.floor(radius));
    const metric = options.metric ?? 'round';
    return [
      byDistance(r, metric)
        .flat()
        .filter((t) => distance(t.dx, t.dy, metric) === r),
    ];
  };

/** All the ground within so far, all at once. */
export const disc =
  (radius: number, options: { metric?: Metric } = {}): Shape =>
  () => [byDistance(radius, options.metric ?? 'round').flat()];

/** The one tile it is played on. */
export const point: Shape = () => [[{ dx: 0, dy: 0 }]];

/** The tiles of a straight line between two offsets, one end to the other (Bresenham's). */
export function lineBetween(a: Offset, b: Offset): Offset[] {
  const tiles: Offset[] = [];
  let [x, y] = [Math.round(a.dx), Math.round(a.dy)];
  const [x1, y1] = [Math.round(b.dx), Math.round(b.dy)];
  const [sx, sy] = [Math.sign(x1 - x), Math.sign(y1 - y)];
  const [ddx, ddy] = [Math.abs(x1 - x), -Math.abs(y1 - y)];
  let err = ddx + ddy;
  for (;;) {
    tiles.push({ dx: x, dy: y });
    if (x === x1 && y === y1) return tiles;
    const e2 = 2 * err;
    if (e2 >= ddy) {
      err += ddy;
      x += sx;
    }
    if (e2 <= ddx) {
      err += ddx;
      y += sy;
    }
  }
}

/** A line so long the way it faces, tile by tile from the one after the centre. */
export const line =
  (length: number): Shape =>
  ({ facing }) => {
    const [x, y] = DIRECTIONS[facing & 7]!;
    return lineBetween({ dx: x, dy: y }, { dx: x * length, dy: y * length }).map((t) => [t]);
  };

/**
 * A wave rolling out the way it faces, so far, as wide as `spread` degrees
 * either side (45 to begin with: a quarter of the round): its arcs nearest
 * first.
 */
export const cone =
  (length: number, options: { spread?: number; metric?: Metric } = {}): Shape =>
  ({ facing }) => {
    const spread = ((options.spread ?? 45) * Math.PI) / 180;
    const aim = ((facing & 7) * Math.PI) / 4 - Math.PI / 2;
    return byDistance(length, options.metric ?? 'round', (dx, dy) => {
      if (dx === 0 && dy === 0) return false;
      const off = Math.atan2(dy, dx) - aim;
      return Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) <= spread + 1e-9;
    });
  };

/**
 * A wall across the way it faces, so many tiles either side of the middle,
 * rising from the middle outward a step at a time: a field of fire cast
 * before someone.
 */
export const wall =
  (half: number, options: { ahead?: number } = {}): Shape =>
  ({ facing }) => {
    const [ax, ay] = DIRECTIONS[facing & 7]!;
    const ahead = options.ahead ?? 0;
    // Across: the way turned a quarter, east of north is east.
    const [cx, cy] = DIRECTIONS[(facing + 2) & 7]!;
    const steps: Steps = [];
    for (let i = 0; i <= Math.max(0, Math.floor(half)); i++) {
      const step = [{ dx: ax * ahead + cx * i, dy: ay * ahead + cy * i }];
      if (i > 0) step.push({ dx: ax * ahead - cx * i, dy: ay * ahead - cy * i });
      steps.push(step);
    }
    return steps;
  };

/** The edge of a square so far out, all at once. */
export const square =
  (radius: number): Shape =>
  () => [
    byDistance(radius, 'square')
      .flat()
      .filter((t) => distance(t.dx, t.dy, 'square') === radius),
  ];

/**
 * A star of so many points so far out, drawn stroke by stroke as a pen
 * would, each stroke one step: five points is a pentagram. `skip` is how
 * many points each stroke passes over (two for a pentagram).
 */
export const star =
  (radius: number, options: { points?: number; skip?: number; turn?: number } = {}): Shape =>
  () => {
    const points = Math.max(3, Math.floor(options.points ?? 5));
    const skip = Math.max(1, Math.floor(options.skip ?? 2));
    const turn = ((options.turn ?? 0) * Math.PI) / 180;
    const corner = (i: number): Offset => {
      const angle = turn + (i * 2 * Math.PI) / points - Math.PI / 2;
      return { dx: Math.round(Math.cos(angle) * radius), dy: Math.round(Math.sin(angle) * radius) };
    };
    const strokes: Steps = [];
    for (let i = 0, at = 0; i < points; i++, at = (at + skip) % points)
      strokes.push(lineBetween(corner(at), corner((at + skip) % points)));
    return strokes;
  };

/** A spiral out to so far, so many times round, a tile at a time. */
export const spiral =
  (radius: number, options: { turns?: number } = {}): Shape =>
  ({ facing }) => {
    const turns = options.turns ?? 2;
    const start = ((facing & 7) * Math.PI) / 4 - Math.PI / 2;
    const seen = new Set<string>();
    const steps: Steps = [];
    const length = Math.ceil(turns * 2 * Math.PI * radius);
    for (let i = 0; i <= length; i++) {
      const along = i / Math.max(1, length);
      const angle = start + along * turns * 2 * Math.PI;
      const dx = Math.round(Math.cos(angle) * radius * along);
      const dy = Math.round(Math.sin(angle) * radius * along);
      const key = `${dx},${dy}`;
      if (seen.has(key)) continue;
      seen.add(key);
      steps.push([{ dx, dy }]);
    }
    return steps;
  };

/** So many tiles picked at random within so far, spread over so many steps: rain, or falling stars. */
export const scatter =
  (count: number, radius: number, options: { steps?: number } = {}): Shape =>
  ({ random }) => {
    const steps = Math.max(1, Math.floor(options.steps ?? count));
    const out: Steps = Array.from({ length: steps }, () => []);
    const r = Math.max(0, radius);
    for (let i = 0; i < count; i++) {
      const angle = random() * 2 * Math.PI;
      const far = Math.sqrt(random()) * r;
      out[Math.floor((i * steps) / count)]!.push({
        dx: Math.round(Math.cos(angle) * far),
        dy: Math.round(Math.sin(angle) * far),
      });
    }
    return out.filter((step) => step.length > 0);
  };

/**
 * A funnel: rings widening as they climb, up to so high, every `climb`
 * units; travelling so far the way it faces, a tile a step (a tornado), or
 * standing where it is with `travel` 0.
 */
export const funnel =
  (options: { travel?: number; height?: number; climb?: number; width?: number } = {}): Shape =>
  ({ facing }) => {
    const travel = Math.max(0, Math.floor(options.travel ?? 10));
    const height = Math.max(1, options.height ?? 80);
    const climb = Math.max(1, options.climb ?? 8);
    const width = Math.max(0, options.width ?? 5);
    const [x, y] = DIRECTIONS[facing & 7]!;
    const path =
      travel > 0
        ? lineBetween({ dx: 0, dy: 0 }, { dx: x * travel, dy: y * travel })
        : [{ dx: 0, dy: 0 }];
    // Each layer a circle of points, more the wider it is, turned a little more as it climbs and as it goes: a whirl.
    return path.map((at, i) => {
      const tiles: Offset[] = [];
      const seen = new Set<string>();
      for (let z = 0; z < height; z += climb) {
        const r = width * (z / height);
        const count = Math.max(1, Math.min(12, Math.round(2 * Math.PI * r)));
        const turn = (z / height) * Math.PI + i * 0.7;
        for (let n = 0; n < count; n++) {
          const angle = turn + (n * 2 * Math.PI) / count;
          const tile = {
            dx: at.dx + Math.round(Math.cos(angle) * r),
            dy: at.dy + Math.round(Math.sin(angle) * r),
            dz: z,
          };
          const key = `${tile.dx},${tile.dy},${z}`;
          if (seen.has(key)) continue;
          seen.add(key);
          tiles.push(tile);
        }
      }
      return tiles;
    });
  };

/** A column of so many tiles stacked up, every `climb` units, from the ground up a step at a time. */
export const pillar =
  (height: number, options: { climb?: number } = {}): Shape =>
  () => {
    const climb = Math.max(1, options.climb ?? 10);
    const steps: Steps = [];
    for (let z = 0; z < height; z += climb) steps.push([{ dx: 0, dy: 0, dz: z }]);
    return steps;
  };

/** Tiles of one's own, step by step. */
export const tiles =
  (steps: readonly (readonly Offset[])[]): Shape =>
  () =>
    steps.map((step) => step.map((t) => ({ ...t })));

/** A shape's steps the other way round: a burst becomes an implosion. */
export const reversed =
  (shape: Shape): Shape =>
  (context) =>
    [...shape(context)].reverse();

/** Several shapes' steps side by side: the first steps of each together, then the second, and so on. */
export const merged =
  (...shapes: Shape[]): Shape =>
  (context) => {
    const all = shapes.map((shape) => shape(context));
    const length = Math.max(0, ...all.map((steps) => steps.length));
    return Array.from({ length }, (_, i) => all.flatMap((steps) => steps[i] ?? []));
  };

/** A shape moved so far across, down and up. */
export const shifted =
  (shape: Shape, by: Offset): Shape =>
  (context) =>
    shape(context).map((step) =>
      step.map((t) => ({
        dx: t.dx + by.dx,
        dy: t.dy + by.dy,
        ...(t.dz !== undefined || by.dz !== undefined ? { dz: (t.dz ?? 0) + (by.dz ?? 0) } : {}),
      })),
    );

/** A shape's tiles all in one step: shown at once. */
export const allAtOnce =
  (shape: Shape): Shape =>
  (context) => {
    const seen = new Set<string>();
    const all: Offset[] = [];
    for (const t of shape(context).flat()) {
      const key = `${t.dx},${t.dy},${t.dz ?? 0}`;
      if (seen.has(key)) continue;
      seen.add(key);
      all.push(t);
    }
    return [all];
  };

const turn = (t: Offset, radians: number): Offset => {
  const [c, s] = [Math.cos(radians), Math.sin(radians)];
  return {
    dx: Math.round(t.dx * c - t.dy * s),
    dy: Math.round(t.dx * s + t.dy * c),
    ...(t.dz !== undefined ? { dz: t.dz } : {}),
  };
};
/** Once each tile of a step is turned, the tiles it lands on more than once kept once. */
const once = (step: Offset[]): Offset[] => {
  const seen = new Set<string>();
  return step.filter((t) => {
    const key = `${t.dx},${t.dy},${t.dz ?? 0}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** A shape turned so many degrees about its centre, clockwise as the map is seen: any angle, not only the eight ways. */
export const rotated =
  (shape: Shape, degrees: number): Shape =>
  (context) =>
    shape(context).map((step) => once(step.map((t) => turn(t, (degrees * Math.PI) / 180))));

/** A shape turning as it plays: each step turned so many degrees more than the one before (a star that spins as it is drawn). */
export const spinning =
  (shape: Shape, degreesEachStep: number): Shape =>
  (context) =>
    shape(context).map((step, i) =>
      once(step.map((t) => turn(t, (i * degreesEachStep * Math.PI) / 180))),
    );

/** A shape made bigger or smaller about its centre, its gaps filled where it grows (each tile becoming a block). */
export const scaled =
  (shape: Shape, factor: number): Shape =>
  (context) =>
    shape(context).map((step) => {
      const f = Math.max(0.1, factor);
      const out: Offset[] = [];
      for (const t of step) {
        const [x0, y0] = [Math.round(t.dx * f), Math.round(t.dy * f)];
        const span = f > 1 ? Math.ceil(f) - 1 : 0;
        for (let dy = 0; dy <= span; dy++)
          for (let dx = 0; dx <= span; dx++)
            out.push({ dx: x0 + dx, dy: y0 + dy, ...(t.dz !== undefined ? { dz: t.dz } : {}) });
      }
      return once(out);
    });

/**
 * A picture drawn on the ground from rows of text: every character but a
 * space or a dot is a tile, the picture's middle where the effect plays.
 * Drawn row by row from the top (north-west on the screen), or all at once
 * with `together`.
 */
export const picture =
  (rows: readonly string[], options: { together?: boolean } = {}): Shape =>
  () => {
    const height = rows.length;
    const width = Math.max(0, ...rows.map((row) => row.length));
    const [cx, cy] = [Math.floor((width - 1) / 2), Math.floor((height - 1) / 2)];
    const steps: Steps = rows.map((row, y) =>
      [...row].flatMap((ch, x) => (ch === ' ' || ch === '.' ? [] : [{ dx: x - cx, dy: y - cy }])),
    );
    const kept = steps.filter((step) => step.length > 0);
    return options.together ? [kept.flat()] : kept;
  };
