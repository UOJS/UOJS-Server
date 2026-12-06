import type { SpawnRect, SpawnerSpec } from './spawner-spec.ts';

/** What finding a spawner near a spot needs of one: where it stands, how far it places, its rectangles. */
export interface PlacedSpawner {
  map: number;
  x: number;
  y: number;
  range: number;
  spec?: Pick<SpawnerSpec, 'rects'>;
}

/** A spawner found near a spot: how far its area is (0 where it covers the spot), and how far the spawner itself is. */
export interface SpawnerNear<S> {
  spawner: S;
  /** Tiles from the spot to the nearest edge of where it places: 0 where the spot is inside. */
  area: number;
  /** Tiles from the spot to where the spawner stands. */
  distance: number;
  /** Whether the spot is inside where it places. */
  covers: boolean;
}

/** How far a spot is from a rectangle, as the game counts tiles (the greater of the two ways): 0 inside it. */
const fromRect = (r: SpawnRect, x: number, y: number): number =>
  Math.max(
    Math.min(r.x1, r.x2) - x,
    x - Math.max(r.x1, r.x2),
    Math.min(r.y1, r.y2) - y,
    y - Math.max(r.y1, r.y2),
    0,
  );

/** Where a spawner places: its own rectangles, or the square of its range around it. */
export function placesIn(spawner: PlacedSpawner): SpawnRect[] {
  const rects = spawner.spec?.rects;
  if (rects && rects.length > 0) return rects;
  return [
    {
      x1: spawner.x - spawner.range,
      y1: spawner.y - spawner.range,
      x2: spawner.x + spawner.range,
      y2: spawner.y + spawner.range,
    },
  ];
}

/**
 * The spawners near a spot on a map: those whose area covers it, or whose
 * area or own spot is within so many tiles of it. Those covering it come
 * first, then the nearer area, then the nearer spawner: a click inside a
 * graveyard's area finds the graveyard, not a hen house standing beside it.
 */
export function spawnersNear<S extends PlacedSpawner>(
  spawners: Iterable<S>,
  at: { map: number; x: number; y: number },
  within: number,
): SpawnerNear<S>[] {
  const found: SpawnerNear<S>[] = [];
  for (const spawner of spawners) {
    if (spawner.map !== at.map) continue;
    const distance = Math.max(Math.abs(spawner.x - at.x), Math.abs(spawner.y - at.y));
    const area = Math.min(...placesIn(spawner).map((r) => fromRect(r, at.x, at.y)));
    if (Math.min(area, distance) > within) continue;
    found.push({ spawner, area, distance, covers: area === 0 });
  }
  return found.sort((a, b) => a.area - b.area || a.distance - b.distance);
}
