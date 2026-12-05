import { atLeast, eraOf, type EraKey } from './eras.ts';
/** What stands on a tile of a map: a loaded map, or a client folder's files read a tile at a time (client-folder.ts). */
export interface MapTiles {
  contains(x: number, y: number): boolean;
  staticsAt(x: number, y: number): readonly unknown[];
}

/**
 * Which Haven the map files have on Trammel's Ocllo island.
 *
 * Client data from before 6.0.0.0 has Haven as Renaissance built it, with
 * Uzeraan's mansion from Age of Shadows; later data has New Haven in its
 * place, a different town on the west of the island with the old one in
 * ruins. What ServUO's files place there (spawns, decoration, the town's
 * region, teleporters) is for one or the other, and says which (`place`):
 * only what is for the Haven the map has is used. Each is of its era too:
 * New Haven came with Publish 2007, after Mondain's Legacy and before
 * Stygian Abyss, so it is of Mondain's Legacy's era (`since: 'ml'`) and the
 * Haven of before of the eras up to it (`until: 'ml'`); a world keeps what
 * is for both its era and its map, and where they disagree the island has
 * neither.
 */
export type Haven = 'old haven' | 'new haven';

/** Tiles inside Uzeraan's mansion (3573-3611 x 2568-2606): floored where the mansion stands, bare ground in New Haven's time. */
const MANSION: readonly (readonly [number, number])[] = [
  [3594, 2585],
  [3600, 2575],
  [3590, 2600],
];

/** Which Haven a Trammel map has, or undefined where it cannot be told: no map files, a map too small, or neither one clearly. */
export function havenOf(tiles: MapTiles | undefined): Haven | undefined {
  if (!tiles || !MANSION.every(([x, y]) => tiles.contains(x, y))) return undefined;
  const floored = MANSION.filter(([x, y]) => tiles.staticsAt(x, y).length > 0).length;
  if (floored === MANSION.length) return 'old haven';
  return floored === 0 ? 'new haven' : undefined;
}

/** Whether something that may say which Haven it is for is for this one: what says nothing (or names another place, a Magincia) is for both. */
export const forHaven = (thing: { place?: string } | undefined, haven: Haven): boolean =>
  (thing?.place !== 'old haven' && thing?.place !== 'new haven') || thing.place === haven;

/**
 * What to do about client files that do not fit a world's era: its owner
 * gives a folder of files that do (`has` says which files those are); a shard
 * run for them by a host reads its service's one set of client files, which
 * its owner changes where the host has them kept, or chooses an era they fit.
 */
export function clientFilesRemedy(hosted: boolean, has: string): string {
  return hosted
    ? "These are your service's client files: choose an era they fit, or put a client's files of this era in their place."
    : `${has}: give its folder as the client data folder, or as this era's own`;
}

/**
 * What to say where the map's Haven is not the one of the world's era, or
 * undefined where they agree or the map does not tell. New Haven is of
 * Mondain's Legacy's time, in client data from 6.0.0.0 on.
 */
export function havenProblem(
  onMap: Haven | undefined,
  era: EraKey,
  hosted = false,
): string | undefined {
  const newTime = atLeast(era, 'ml');
  if (onMap === 'new haven' && !newTime) {
    return `Trammel's map files have New Haven, which came after ${eraOf(era).name}: what is placed for the Haven of this era (its decoration, spawns, moongate, Uzeraan's mansion and his quest) is left out, New Haven's being of Mondain's Legacy's era, and those who start in Haven stand where it was. ${clientFilesRemedy(hosted, 'Client data from before client 6.0.0.0 has that Haven')}`;
  }
  if (onMap === 'old haven' && newTime) {
    return `Trammel's map files have Haven as it was before New Haven, and ${eraOf(era).name} has New Haven: what is placed for New Haven (its decoration, spawns, moongate, its skill trainers and their quests) is left out, the Haven of before's being of the eras before Mondain's Legacy, and those who start in New Haven stand where it would be. ${clientFilesRemedy(hosted, 'Client data from client 6.0.0.0 on has New Haven')}`;
  }
  return undefined;
}
