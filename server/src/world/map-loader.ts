import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Logger } from '../log.ts';
import { parseMobTypes } from './body-types.ts';
import { MultiData } from './multis.ts';
import { TileData } from './tile-data.ts';
import {
  TileMatrix,
  fileBytes,
  piecedBytes,
  type MapBytes,
  type MapPatchFiles,
} from './tile-matrix.ts';
import { legacyMulPieces, loadLegacyMulUop } from './uop.ts';
import type { World } from './world.ts';

/** Finds a file by name ignoring case, since client installs vary and Linux is case-sensitive. */
function findFile(files: readonly string[], name: string): string | undefined {
  const wanted = name.toLowerCase();
  return files.find((file) => file.toLowerCase() === wanted);
}

/**
 * A map's land, left in its file to be read a block at a time: in the UOP
 * container where its pieces lie there unpacked (as the client's are), or
 * in map{n}.mul. Only a container whose pieces are packed is read whole.
 */
function loadLand(
  dir: string,
  files: readonly string[],
  index: number,
): Buffer | MapBytes | undefined {
  const uop = findFile(files, `map${index}LegacyMUL.uop`);
  if (uop) {
    const chunk = (i: number): string =>
      `build/map${index}legacymul/${String(i).padStart(8, '0')}.dat`;
    const pieces = legacyMulPieces(join(dir, uop), chunk);
    return pieces ? piecedBytes(join(dir, uop), pieces) : loadLegacyMulUop(join(dir, uop), chunk);
  }
  const mul = findFile(files, `map${index}.mul`);
  return mul ? fileBytes(join(dir, mul)) : undefined;
}

/** The three files a map's terrain is read from, or undefined if the folder lacks any of them. */
function mapFiles(
  dir: string,
  files: readonly string[],
  index: number,
): { land: Buffer | MapBytes; staticIndex: string; statics: string } | undefined {
  const staticIndex = findFile(files, `staidx${index}.mul`);
  const statics = findFile(files, `statics${index}.mul`);
  if (!staticIndex || !statics) return undefined;
  const land = loadLand(dir, files, index);
  return land ? { land, staticIndex, statics } : undefined;
}

/**
 * The multis (houses, ships) as the client reads them: from
 * MultiCollection.uop where the folder has one, as later clients do even
 * with an old multi.mul left beside it, and otherwise from multi.idx and
 * multi.mul.
 */
export function loadMultis(
  dir: string,
  files: readonly string[],
  log?: Logger,
): MultiData | undefined {
  const uop = findFile(files, 'MultiCollection.uop');
  if (uop) {
    try {
      return MultiData.loadUop(join(dir, uop));
    } catch (error) {
      log?.warn(`${uop} in ${dir} could not be read (${String(error)}); trying multi.mul`);
    }
  }
  const multiIndex = findFile(files, 'multi.idx');
  const multiData = findFile(files, 'multi.mul');
  if (multiIndex && multiData) return MultiData.load(join(dir, multiIndex), join(dir, multiData));
  log?.warn(
    `neither MultiCollection.uop nor multi.idx and multi.mul found in ${dir}; houses and ships cannot be built`,
  );
  return undefined;
}

/**
 * A map's patch files, if the folder has them, named by the map's own number
 * and not its file's (ServUO's TileMatrixPatch): Trammel drawn from Felucca's
 * files is patched with Trammel's.
 */
function loadPatches(dir: string, files: readonly string[], id: number): MapPatchFiles | undefined {
  const read = (name: string): Buffer | undefined => {
    const file = findFile(files, name);
    return file ? readFileSync(join(dir, file)) : undefined;
  };
  const patch: MapPatchFiles = {};
  const [landList, landData] = [read(`mapdifl${id}.mul`), read(`mapdif${id}.mul`)];
  if (landList && landData) patch.land = { list: landList, data: landData };
  const [list, index, data] = [
    read(`stadifl${id}.mul`),
    read(`stadifi${id}.mul`),
    read(`stadif${id}.mul`),
  ];
  if (list && index && data) patch.statics = { list, index, data };
  return patch.land || patch.statics ? patch : undefined;
}

/**
 * Reads tiledata and each defined map's terrain from the client data folder.
 * Anything missing is logged and left out; movement on a map without terrain
 * is not collision-checked.
 *
 * A folder of client data from before 6.0.0.0 is read as that client read
 * it: Trammel without files of its own is Felucca's (as ClassicUO has it
 * too), and each map's patch files (mapdif, stadif) are laid over it. Client
 * 6.0.0.0 gave Trammel a map of its own and stopped reading the patch files,
 * but later installs still carry old ones: so they are read only from a
 * folder where Trammel has no map of its own, and left alone in any other
 * (as ServUO leaves them, TileMatrixPatch.Enabled being false there). The
 * players' clients are told how many blocks were patched (0xBF 0x18) and do
 * the same with their own files, which must be the same ones.
 */
export function loadClientData(world: World, dir: string, log: Logger): void {
  const files = readdirSync(dir);

  const tiledata = findFile(files, 'tiledata.mul');
  if (!tiledata) {
    log.warn(`tiledata.mul not found in ${dir}; movement will not be collision-checked`);
    return;
  }
  world.tileData = TileData.load(join(dir, tiledata));

  const mobTypes = findFile(files, 'mobtypes.txt');
  if (mobTypes) world.bodyTypes = parseMobTypes(readFileSync(join(dir, mobTypes), 'latin1'));
  else
    log.warn(
      `mobtypes.txt not found in ${dir}; bodies are sorted into animals, monsters and people by their numbers`,
    );

  const radar = findFile(files, 'radarcol.mul');
  if (radar) {
    const raw = readFileSync(join(dir, radar));
    world.radarColors = new Uint16Array(raw.buffer, raw.byteOffset, raw.length >> 1).slice();
  }

  world.multis = loadMultis(dir, files, log);

  // The patch files are of the time when Trammel had no map of its own: beside one, they are leftovers the client no longer reads.
  const patchesRead = !findFile(files, 'map1.mul') && !findFile(files, 'map1LegacyMUL.uop');
  if (!patchesRead && files.some((file) => /^(map|sta)dif\d+\.mul$/i.test(file)))
    log.info(
      `the patch files in ${dir} (mapdif, stadif) are not read: Trammel has a map of its own there, as from client 6.0.0.0 on`,
    );
  for (const map of world.maps.values()) {
    const started = Date.now();
    let found = mapFiles(dir, files, map.fileIndex);
    if (!found && map.id === 1 && map.fileIndex !== 0) {
      found = mapFiles(dir, files, 0);
      if (found)
        log.info(`map ${map.name}: no files of its own in ${dir}; it is drawn from Felucca's`);
    }
    if (!found) {
      // Without its files nobody could walk it rightly: it is left out of this world.
      log.warn(
        `map ${map.name}: map, staidx or statics file ${map.fileIndex} not found in ${dir}; the map is left out`,
      );
      if (map.id !== 0) world.maps.delete(map.id);
      continue;
    }
    // The map's files stay where they are: a block of them is read when a tile in it is first asked about.
    const tiles = new TileMatrix(
      map.height,
      found.land,
      fileBytes(join(dir, found.staticIndex)),
      fileBytes(join(dir, found.statics)),
      patchesRead ? loadPatches(dir, files, map.id) : undefined,
    );
    if (tiles.width !== map.width) {
      log.warn(
        `map ${map.name}: files are ${tiles.width} tiles wide, definition says ${map.width}; using the files`,
      );
      map.width = tiles.width;
    }
    map.tiles?.close();
    map.tiles = tiles;
    const patched =
      tiles.patches.land || tiles.patches.statics
        ? `, with ${tiles.patches.land} land and ${tiles.patches.statics} static blocks patched`
        : '';
    log.info(
      `map ${map.name} loaded (${map.width}x${map.height}${patched}) in ${Date.now() - started} ms`,
    );
  }
}
