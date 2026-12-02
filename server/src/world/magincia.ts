import { clientFilesRemedy } from './haven.ts';
import { atLeast, eraOf, type EraKey } from './eras.ts';
import type { TileMatrix } from './tile-matrix.ts';

/**
 * Which Magincia the map files have, on Felucca and Trammel alike.
 *
 * Magincia stood as it always had until daemons razed it in the autumn of
 * 2007, in Mondain's Legacy's years; it lay in ruins through Stygian Abyss,
 * and Publish 70 (1 April 2011, High Seas') began New Magincia on the ruins:
 * its south end rebuilt about the bank and the docks, the north end given
 * to the housing lottery's plots and the bazaar's stalls. The client's map
 * statics have each town of its time: the Age of Shadows install disc's
 * Magincia (client 3.0.8), and a current client's New Magincia. Some of
 * what ServUO places there (the regions, decoration and signs) is for one
 * or the other and says which (`place`), and is used only where the map
 * has that town. Each is of its era too: New Magincia's from High Seas
 * (`since: 'hs'`), the town of before until it.
 *
 * The map of the ruins' years (client data of 2007 to 2011) is neither, and
 * is not told apart: what is of one Magincia alone is then left to the era.
 */
export type Magincia = 'old magincia' | 'new magincia';

/**
 * Tiles where the town of before had walls and floors and New Magincia has
 * open ground: the old town's buildings, as the install disc's map has them.
 */
const OLD_TOWN: readonly (readonly [number, number])[] = [
  [3702, 2183],
  [3719, 2095],
  [3735, 2073],
];
/** Tiles of New Magincia's building that were open ground before: its new houses in the north and the inn by the docks. */
const NEW_TOWN: readonly (readonly [number, number])[] = [
  [3716, 2069],
  [3725, 2061],
  [3690, 2246],
];

/** Which Magincia a map has (Felucca's or Trammel's), or undefined where it cannot be told: no map files, a map too small, the ruins, or neither clearly. */
export function maginciaOf(tiles: TileMatrix | undefined): Magincia | undefined {
  const all = [...OLD_TOWN, ...NEW_TOWN];
  if (!tiles || !all.every(([x, y]) => tiles.contains(x, y))) return undefined;
  const built = (spots: typeof OLD_TOWN): number =>
    spots.filter(([x, y]) => tiles.staticsAt(x, y).length > 0).length;
  const [old, now] = [built(OLD_TOWN), built(NEW_TOWN)];
  if (old === OLD_TOWN.length && now === 0) return 'old magincia';
  if (now === NEW_TOWN.length && old === 0) return 'new magincia';
  return undefined;
}

/**
 * What to say where the map's Magincia is not the one of the world's era,
 * or undefined where they agree or the map does not tell. New Magincia is of
 * High Seas' time, in client data from Publish 70 on.
 */
export function maginciaProblem(
  onMap: Magincia | undefined,
  era: EraKey,
  hosted = false,
): string | undefined {
  const newTime = atLeast(era, 'hs');
  if (onMap === 'new magincia' && !newTime)
    return `The map files have New Magincia, which came after ${eraOf(era).name}: what is placed for the Magincia of this era (its shops' signs, its town's bounds) is left out, and New Magincia's is High Seas'. ${clientFilesRemedy(hosted, "Client data from before Publish 70 (April 2011) has the town of before (the ruins' years' data has neither)")}`;
  if (onMap === 'old magincia' && newTime)
    return `The map files have Magincia as it was before it fell, and ${eraOf(era).name} has New Magincia: New Magincia's signs, doors and region are left out, and its housing plots and bazaar stalls stand among the old town's buildings. ${clientFilesRemedy(hosted, 'Client data from Publish 70 (April 2011) on has New Magincia')}`;
  return undefined;
}

/** Whether something that may say which Magincia it is for is for this one: what says nothing, or says a Haven, is for both. */
export const forMagincia = (thing: { place?: string } | undefined, magincia: Magincia): boolean =>
  (thing?.place !== 'old magincia' && thing?.place !== 'new magincia') || thing.place === magincia;
