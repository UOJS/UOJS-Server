import type { Engine, Spot } from '@uojs/server/scripting';

/**
 * The named places [go knows (a dungeon's levels, a town's bank, a shrine),
 * as [go, [places and the Go window use them: where to stand at one, and
 * one in words.
 */

export type NamedPlace = ReturnType<Engine['places']>[number];

/** A place in words: its name, its groups and its map. */
export const placeInWords = (engine: Engine, place: NamedPlace): string =>
  `${place.name} (${[...place.path, engine.mapName(place.map)].join(', ')})`;

/**
 * Where to stand at a place: its own height, or the ground's at it, or failing that at the
 * nearest spot about it where someone can stand; nothing where nobody could (open water).
 */
export function spotAtPlace(engine: Engine, place: NamedPlace): Spot | undefined {
  if (place.z !== undefined) return { map: place.map, x: place.x, y: place.y, z: place.z };
  for (let ring = 0; ring <= 16; ring++)
    for (let dx = -ring; dx <= ring; dx++)
      for (let dy = -ring; dy <= ring; dy++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring) continue;
        const at = { map: place.map, x: place.x + dx, y: place.y + dy };
        const z = engine.standableZ(at);
        if (z !== undefined) return { ...at, z };
      }
  return undefined;
}
