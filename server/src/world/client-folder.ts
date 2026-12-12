import { closeSync, existsSync, openSync, readSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { missingWindowFiles, type ClientMetrics } from './client-metrics.ts';
import type { MapDefinition } from './definitions.ts';
import { atLeast, type EraKey } from './eras.ts';
import { havenOf, havenProblem, type Haven, type MapTiles } from './haven.ts';
import { maginciaOf, maginciaProblem, type Magincia } from './magincia.ts';
import { loadMultis } from './map-loader.ts';
import type { MultiData } from './multis.ts';

/** The multis of High Seas' ships, each facing north: the Orc, Gargoyle, Tokuno and Britannian galleons, and the rowboat. */
const HIGH_SEAS_MULTIS = [0x18, 0x24, 0x30, 0x40, 0x3c];

/**
 * Time of Legends' Valley of Eodon is drawn in Ter Mur's map (map5) of that
 * expansion's clients, in the facet's west (0 to 1087, 1344 to 2495). The
 * Shadowguard's lobby (501,2192) and the Myrmidex Queen's lair (766,2306)
 * stand on statics of the art drawn for it (0x9B80, 0x9CB6: from 0x7800),
 * which an older Ter Mur lacks.
 */
const EODON_SPOTS: readonly (readonly [number, number])[] = [
  [501, 2192],
  [766, 2306],
];
const TIME_OF_LEGENDS_ART = 0x7800;

/**
 * Endless Journey's Britain Commons (Publish 99: "a new area has been added
 * to Trammel Britain in the area southeast of the First Bank of Britain") is
 * drawn in the Trammel map of the clients from then on: an open, paved square
 * (the floor 0x4AA and 0x750) where the buildings of before stand still in
 * Felucca's map and in an older Trammel. The 8 by 8 block at 1456,1704 holds
 * both of its floors in such a client's Trammel, and neither before.
 */
const BRITAIN_COMMONS_SPOT = [1456, 1704] as const;
const BRITAIN_COMMONS_FLOORS = [0x4aa, 0x750];

/**
 * Endless Journey's contest castles and keeps (Publishes 101 to 107), multis
 * of its clients' files from 0x147E (the first keep) and 0x147F (the first
 * castle) to 0x148F.
 */
const CONTEST_HOUSE_MULTIS = Array.from({ length: 0x148f - 0x147e + 1 }, (_, i) => 0x147e + i);

/**
 * What a folder holds of the UO client's files, as the server reads them
 * (map-loader.ts): for the panel's first setup, to say whether a folder will
 * do for an era before the server is restarted with it.
 */
export interface ClientFolderCheck {
  folder: string;
  exists: boolean;
  /** tiledata.mul: without it, movement is not checked against the terrain. */
  tiledata: boolean;
  /** radarcol.mul: the colours the panel draws its map with. */
  radar: boolean;
  /** MultiCollection.uop or multi.mul: houses and boats. */
  multis: boolean;
  /** Each map, and whether its files are there. */
  maps: { id: number; name: string; present: boolean; since: EraKey | null }[];
  /** For a world of Time of Legends or later whose Ter Mur's files are there: whether its map has the Valley of Eodon. */
  eodon?: boolean;
  /** For a world of Endless Journey or later whose Trammel's files are there: whether its map has Britain Commons. */
  britainCommons?: boolean;
  /** For a world of Endless Journey or later with multi files: whether they have the contest castles and keeps. */
  contestHouses?: boolean;
  /** Whether Trammel has patch files to be read: the client data of before client 6.0.0.0. */
  patched: boolean;
  /** Which Haven its Trammel has, where it can be told: said before the shard is restarted on it, as the shard says after. */
  haven?: Haven;
  /** Which Magincia its maps have, where it can be told. */
  magincia?: Magincia;
  /** What its missing pictures and fonts mean, in words (windowFilesProblem): one of the problems too, but of every era alike. */
  windowProblem?: string;
  /** What is missing for the era, in words; none when it will do. */
  problems: string[];
}

/** What to say of the picture and font files a client folder lacks (missingWindowFiles); nothing where it has them all. */
export function windowFilesProblem(missing: readonly string[]): string | undefined {
  if (missing.length === 0) return undefined;
  return `It lacks pictures or fonts that windows are laid out by, so their buttons and words are out of place: ${inWords(missing)}.`;
}

/** The same of the files the shard read as it started; nothing once it is to read another folder, which says its own when it has. */
export function windowProblemNow(
  metrics: ClientMetrics,
  folder: string | null,
): string | undefined {
  if (folder === null || metrics.folder !== folder) return undefined;
  return windowFilesProblem(metrics.missing);
}

/** The files of a folder with something in them: one sent there but empty is as good as missing. */
function filled(folder: string, files: readonly string[]): string[] {
  return files.filter((name) => {
    try {
      const stat = statSync(join(folder, name));
      return stat.isFile() && stat.size > 0;
    } catch {
      return false;
    }
  });
}

/**
 * The files of a map that a folder lacks, by their names, for its owner to put there: its map file
 * (the .uop of a newer client, else the .mul of an older one), and its statics with their index.
 */
export function missingMapFiles(files: readonly string[], index: number): string[] {
  const missing: string[] = [];
  if (!has(files, `map${index}LegacyMUL.uop`) && !has(files, `map${index}.mul`))
    missing.push(`map${index}LegacyMUL.uop (or map${index}.mul)`);
  for (const name of [`staidx${index}.mul`, `statics${index}.mul`])
    if (!has(files, name)) missing.push(name);
  return missing;
}

/** Names in words: "a", "a and b", "a, b and c". */
export function inWords(names: readonly string[]): string {
  return names.length < 2
    ? (names[0] ?? '')
    : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function has(files: readonly string[], name: string): boolean {
  const wanted = name.toLowerCase();
  return files.some((file) => file.toLowerCase() === wanted);
}

function named(files: readonly string[], name: string): string | undefined {
  const wanted = name.toLowerCase();
  return files.find((file) => file.toLowerCase() === wanted);
}

/**
 * The graphics of the statics in the 8 by 8 block holding a spot, read from a
 * map's staidx and statics files alone (each index entry twelve bytes: where
 * its statics start, how many bytes, and a spare; each static seven: its
 * graphic, its place in the block, its height and its hue). Empty where the
 * files do not reach so far.
 */
export function staticGraphicsInBlock(
  staticIndexFile: string,
  staticsFile: string,
  height: number,
  x: number,
  y: number,
): number[] {
  const block = (x >> 3) * (height >> 3) + (y >> 3);
  const read = (file: string, at: number, length: number): Buffer => {
    const fd = openSync(file, 'r');
    try {
      const out = Buffer.alloc(length);
      const got = readSync(fd, out, 0, length, at);
      return out.subarray(0, got);
    } finally {
      closeSync(fd);
    }
  };
  const entry = read(staticIndexFile, block * 12, 12);
  if (entry.length < 12) return [];
  const [start, length] = [entry.readInt32LE(0), entry.readInt32LE(4)];
  if (start < 0 || length <= 0) return [];
  const data = read(staticsFile, start, length);
  const out: number[] = [];
  for (let at = 0; at + 7 <= data.length; at += 7) out.push(data.readUInt16LE(at));
  return out;
}

/**
 * A map of a client folder read a tile at a time from its statics files,
 * enough to tell a town by a few tiles without loading the map. Undefined
 * where its files are not there.
 */
function folderTiles(
  folder: string,
  files: readonly string[],
  map: MapDefinition | undefined,
): MapTiles | undefined {
  if (!map) return undefined;
  const index = named(files, `staidx${map.fileIndex}.mul`);
  const statics = named(files, `statics${map.fileIndex}.mul`);
  if (index === undefined || statics === undefined) return undefined;
  return {
    contains: (x, y) => x >= 0 && y >= 0 && x < map.width && y < map.height,
    staticsAt: (x, y) => {
      try {
        return staticGraphicsAt(join(folder, index), join(folder, statics), map.height, x, y);
      } catch {
        return [];
      }
    },
  };
}

/** The statics' graphics on one tile, from a client's statics files: those of its block that stand on it. */
export function staticGraphicsAt(
  staticIndexFile: string,
  staticsFile: string,
  height: number,
  x: number,
  y: number,
): number[] {
  const block = (x >> 3) * (height >> 3) + (y >> 3);
  const read = (file: string, at: number, length: number): Buffer => {
    const fd = openSync(file, 'r');
    try {
      const out = Buffer.alloc(length);
      const got = readSync(fd, out, 0, length, at);
      return out.subarray(0, got);
    } finally {
      closeSync(fd);
    }
  };
  const entry = read(staticIndexFile, block * 12, 12);
  if (entry.length < 12) return [];
  const [start, length] = [entry.readInt32LE(0), entry.readInt32LE(4)];
  if (start < 0 || length <= 0) return [];
  const data = read(staticsFile, start, length);
  const out: number[] = [];
  // Each is 7 bytes: its graphic, its place in the block (x, y), its height and its hue.
  for (let at = 0; at + 7 <= data.length; at += 7)
    if (data[at + 2] === (x & 7) && data[at + 3] === (y & 7)) out.push(data.readUInt16LE(at));
  return out;
}

/** A map's patch files, by the map's own number, as map-loader.ts reads them: its land's two and its statics' three. */
function patchFiles(id: number): string[] {
  return [
    `mapdifl${id}.mul`,
    `mapdif${id}.mul`,
    `stadifl${id}.mul`,
    `stadifi${id}.mul`,
    `stadif${id}.mul`,
  ];
}

/**
 * Looks at a folder as the client data folder for a world of an era. `listing` is the folder's
 * files as its caller has already read them, so that all it says is of the one reading.
 */
export function checkClientFolder(
  folder: string,
  maps: readonly MapDefinition[],
  era: EraKey,
  listing?: readonly string[],
): ClientFolderCheck {
  let files: readonly string[] = [];
  let exists = false;
  try {
    exists = statSync(folder).isDirectory();
    if (exists) files = listing ?? readdirSync(folder);
  } catch {
    exists = false;
  }
  const mapPresent = (index: number): boolean =>
    has(files, `staidx${index}.mul`) &&
    has(files, `statics${index}.mul`) &&
    (has(files, `map${index}LegacyMUL.uop`) || has(files, `map${index}.mul`));
  // As map-loader.ts takes them: without a Trammel map of its own, Trammel is drawn from Felucca's
  // files (number 0) with its patches, and any staidx1 or statics1 left beside them is not read.
  const noTrammelMap = !has(files, 'map1.mul') && !has(files, 'map1LegacyMUL.uop');
  // The files the loader reads Trammel from: its own, as its definition numbers them, and without
  // them Felucca's (number 0).
  const trammelDefinition = maps.find((map) => map.id === 1);
  const trammelIndex =
    trammelDefinition !== undefined && mapPresent(trammelDefinition.fileIndex)
      ? trammelDefinition.fileIndex
      : 0;
  // Read from Felucca's files where there is no Trammel map, Trammel has every one of its patch files laid over them.
  const patchedTrammel =
    trammelDefinition !== undefined &&
    noTrammelMap &&
    trammelIndex === 0 &&
    mapPresent(0) &&
    patchFiles(1).every((name) => has(files, name));
  // Trammel's own unpatched files: its Haven, Magincia and Commons are read from these only.
  const ownTrammel =
    !patchedTrammel && trammelDefinition !== undefined && mapPresent(trammelDefinition.fileIndex)
      ? trammelDefinition
      : undefined;
  // What to tell of a Trammel that is not there: an old client's (none of its own files, some
  // patches) is told its patches; a newer client's, with some of its own files, the rest of those.
  const legacy =
    noTrammelMap &&
    !has(files, 'staidx1.mul') &&
    !has(files, 'statics1.mul') &&
    patchFiles(1).some((name) => has(files, name));
  const check: ClientFolderCheck = {
    folder,
    exists,
    tiledata: has(files, 'tiledata.mul'),
    radar: has(files, 'radarcol.mul'),
    multis: has(files, 'MultiCollection.uop') || has(files, 'multi.mul'),
    maps: maps.map((map) => ({
      id: map.id,
      name: map.name,
      // Trammel read from Felucca's files with its patches, as before client 6.0.0.0 (map-loader.ts), is there where Felucca is.
      present: mapPresent(map.fileIndex) || (map.id === 1 && patchedTrammel),
      since: map.since ?? null,
    })),
    // Said patched, and of the Haven of before, only where the patched Trammel is whole.
    patched: patchedTrammel,
    problems: [],
  };
  if (!exists) {
    check.problems.push('There is no such folder.');
    return check;
  }
  if (!check.tiledata)
    check.problems.push(
      'It has no tiledata.mul: it is not a UO client folder, or not the right one inside it.',
    );
  const wanted = check.maps.filter((map) => map.since === null || atLeast(era, map.since));
  const missing = wanted.filter((map) => !map.present);
  // Each map with the files it lacks, by name: what to put there.
  for (const map of missing) {
    // An old client's Trammel, with patch files and none of its own: Felucca's and the patches it lacks.
    if (map.id === 1 && legacy) {
      const lacking = [
        ...missingMapFiles(files, 0),
        ...patchFiles(1).filter((name) => !has(files, name)),
      ];
      check.problems.push(
        `It lacks the files of ${map.name}, which the era has: ${inWords(lacking)} (a client from before 6.0.0.0 draws it from Felucca's with these patches).`,
      );
      continue;
    }
    const index = maps.find((one) => one.id === map.id)?.fileIndex ?? map.id;
    check.problems.push(
      `It lacks the files of ${map.name}, which the era has: ${inWords(missingMapFiles(files, index))}.`,
    );
  }
  if (!check.radar && check.tiledata)
    check.problems.push('It has no radarcol.mul, so the panel cannot draw the map.');
  const windowProblem = windowFilesProblem(missingWindowFiles(filled(folder, files)));
  if (windowProblem && check.tiledata) {
    check.windowProblem = windowProblem;
    check.problems.push(windowProblem);
  }
  // Haven and Magincia are of their times: the folder's are said now, as the shard would say once it ran on them.
  // Trammel read from Felucca's files with patches, as before client 6.0.0.0, has the Haven of before.
  check.haven = check.patched ? 'old haven' : havenOf(folderTiles(folder, files, ownTrammel));
  check.magincia =
    maginciaOf(
      folderTiles(
        folder,
        files,
        maps.find((map) => map.id === 0),
      ),
    ) ?? maginciaOf(folderTiles(folder, files, ownTrammel));
  for (const problem of [havenProblem(check.haven, era), maginciaProblem(check.magincia, era)])
    if (problem) check.problems.push(problem);
  // Time of Legends' Valley of Eodon is in its clients' Ter Mur map: an older one has none of it.
  const terMur = check.maps.find((map) => map.id === 5);
  const terMurDefinition = maps.find((map) => map.id === 5);
  if (atLeast(era, 'tol') && terMur?.present && terMurDefinition) {
    const index = named(files, `staidx${terMurDefinition.fileIndex}.mul`);
    const statics = named(files, `statics${terMurDefinition.fileIndex}.mul`);
    let eodon = false;
    try {
      eodon =
        index !== undefined &&
        statics !== undefined &&
        EODON_SPOTS.some(([x, y]) =>
          staticGraphicsInBlock(
            join(folder, index),
            join(folder, statics),
            terMurDefinition.height,
            x,
            y,
          ).some((graphic) => graphic >= TIME_OF_LEGENDS_ART),
        );
    } catch {
      eodon = false;
    }
    check.eodon = eodon;
    if (!eodon)
      check.problems.push(
        "Its Ter Mur map is older than Time of Legends: it lacks the Valley of Eodon, which the era has. A Time of Legends client's files (from 7.0.45.65) have it.",
      );
  }
  // Endless Journey's Britain Commons is in its clients' Trammel map: an older one has the buildings of before there.
  const trammel = check.maps.find((map) => map.id === 1);
  // A Trammel drawn from Felucca's with patches is an old client's: it has no Commons.
  if (atLeast(era, 'ej') && trammel?.present && trammelDefinition) {
    const index = ownTrammel && named(files, `staidx${trammelDefinition.fileIndex}.mul`);
    const statics = ownTrammel && named(files, `statics${trammelDefinition.fileIndex}.mul`);
    let commons = false;
    try {
      const graphics =
        index && statics
          ? staticGraphicsInBlock(
              join(folder, index),
              join(folder, statics),
              trammelDefinition.height,
              BRITAIN_COMMONS_SPOT[0],
              BRITAIN_COMMONS_SPOT[1],
            )
          : [];
      commons = BRITAIN_COMMONS_FLOORS.every((floor) => graphics.includes(floor));
    } catch {
      commons = false;
    }
    check.britainCommons = commons;
    if (!commons)
      check.problems.push(
        "Its Trammel map is older than Endless Journey: it lacks Britain Commons, south-east of the First Bank of Britain, which the era has. A client of the era's years (2018 to 2021) has it.",
      );
  }
  // High Seas' ships are multis only its clients' files have: the galleons and the rowboat.
  if (check.multis && atLeast(era, 'hs')) {
    let multis: MultiData | undefined;
    try {
      multis = loadMultis(folder, files);
    } catch {
      multis = undefined;
    }
    // Endless Journey's contest castles and keeps are multis of its clients' files too.
    if (atLeast(era, 'ej')) {
      check.contestHouses =
        multis !== undefined && CONTEST_HOUSE_MULTIS.every((id) => multis.get(id) !== undefined);
      if (!check.contestHouses)
        check.problems.push(
          "Its multi files are older than Endless Journey: they lack the contest castles and keeps (from 0x147E), which the era has. A client of the era's years (2018 to 2021) has them.",
        );
    }
    if (!multis || HIGH_SEAS_MULTIS.some((id) => multis.get(id) === undefined))
      check.problems.push(
        "Its multi files are older than High Seas: they lack the galleons and the rowboat, which a High Seas world's ships are. A client from 7.0.9.0 on has them.",
      );
  }
  return check;
}

/** Where a UO client is installed as a rule, and where this one's folder is set to: those that exist. */
export function likelyClientFolders(current: string | null): string[] {
  const names = [
    join('Electronic Arts', 'Ultima Online Classic'),
    join('EA Games', 'Ultima Online Classic'),
    join('EA Games', 'Ultima Online Mondain’s Legacy'),
    join('EA Games', 'Ultima Online Samurai Empire'),
    join('EA Games', 'Ultima Online Age of Shadows'),
    'Ultima Online Classic',
    'Ultima Online',
  ];
  const roots: string[] = [];
  if (process.platform === 'win32') {
    for (const env of ['ProgramFiles(x86)', 'ProgramFiles']) {
      const root = process.env[env];
      if (root) roots.push(root);
    }
    for (const drive of ['C', 'D', 'E', 'F']) {
      roots.push(`${drive}:\\Games`, `${drive}:\\`);
    }
  } else {
    const home = process.env['HOME'];
    if (home)
      roots.push(join(home, 'Games'), join(home, '.wine', 'drive_c', 'Program Files (x86)'));
  }
  const found = new Set<string>();
  if (current && existsSync(current)) found.add(current);
  // Standard read-only client mount inside the Docker container.
  if (process.platform !== 'win32' && existsSync(join('/client', 'tiledata.mul'))) {
    found.add('/client');
  }
  for (const root of roots)
    for (const name of names) {
      const folder = join(root, name);
      try {
        if (existsSync(join(folder, 'tiledata.mul'))) found.add(folder);
      } catch {
        // A drive that is not there is no folder.
      }
    }
  return [...found];
}
