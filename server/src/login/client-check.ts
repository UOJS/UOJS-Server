import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkClientFolder, inWords, missingMapFiles } from '../world/client-folder.ts';
import { DEFAULT_MAPS } from '../world/definitions.ts';
import { ERAS, isEraKey } from '../world/eras.ts';

/**
 * Whether a hosted service's folder of UO client files will do for a shard,
 * as its host asks before letting its owner on: where the owner brings their
 * own files (uploaded, say), the host has no other way to know they are
 * there and whole. See https://uojs.dev/docs/running/login-service#a-hosted-login-service.
 */
export interface HostedClientCheck {
  /** Whether a shard of the earliest era could be run from them. */
  valid: boolean;
  /** What is wrong, in words for the owner; none when valid. */
  problems: string[];
  /** The maps whose files are there. */
  maps: string[];
  /** How many files the folder holds. */
  files: number;
  /** Each era, and what its shards would lack in these files: empty where they will do for it. */
  eras: { key: string; name: string; problems: string[] }[];
  /**
   * Each shard running, by the era its world is in, and what it lacks in the
   * files it reads: its own (`own`), or the service's.
   */
  shards: {
    name: string;
    era: string;
    eraName: string;
    folder: string;
    own: boolean;
    problems: string[];
  }[];
  /** Each folder of a shard's own client files, by its folder's name, and whether it is whole: one that is not is not read. */
  own: { folder: string; valid: boolean; problems: string[]; maps: string[]; files: number }[];
}

/** A shard running, as the check is told of it: its name, its folder and the era its world is in. */
export interface ShardEra {
  name: string;
  folder: string;
  era: string;
  eraName: string;
}

/**
 * The least a file of a real client is, in bytes: one cut short on its way,
 * or an empty one of the right name, is smaller. Felucca's map is 77 MB as a
 * .mul and more as a .uop; the smallest tiledata.mul is over a megabyte.
 */
const LEAST_BYTES: readonly [name: RegExp, bytes: number][] = [
  [/^tiledata\.mul$/i, 1_000_000],
  [/^map0(legacymul\.uop|\.mul)$/i, 70_000_000],
  [/^statics0\.mul$/i, 1_000_000],
  [/^staidx0\.mul$/i, 1_000_000],
  [/^radarcol\.mul$/i, 60_000],
];

/** What a folder of client files holds, and whether a shard could be run from it at all. */
export interface ClientFolderWhole {
  valid: boolean;
  problems: string[];
  /** The maps whose files are there. */
  maps: string[];
  files: number;
}

/**
 * Whether a folder of client files is whole: what no shard runs without
 * (tiledata, Felucca, the panel's map colours), and no file of those cut short.
 * What an era would place differently (its Haven, its Magincia) is that era's
 * to say, not this.
 */
export function wholeClient(folder: string): ClientFolderWhole {
  // One reading of the folder, for all that is said of it.
  let files: string[] = [];
  try {
    files = readdirSync(folder);
  } catch {
    // No such folder: the check says so.
  }
  const check = checkClientFolder(folder, DEFAULT_MAPS, ERAS[0]!.key, files);
  const problems: string[] = [];
  if (!check.exists || files.length === 0)
    problems.push('No client files have been put there yet.');
  else {
    if (!check.tiledata)
      problems.push(
        'It has no tiledata.mul: it is not a UO client folder, or not the right one inside it.',
      );
    if (!check.maps.find((map) => map.id === 0)?.present)
      problems.push(
        `It lacks the files of Felucca, which every shard needs: ${inWords(missingMapFiles(files, 0))}.`,
      );
    if (!check.radar && check.tiledata)
      problems.push('It has no radarcol.mul, so the panel cannot draw the map.');
    for (const file of files) {
      const least = LEAST_BYTES.find(([name]) => name.test(file));
      if (!least) continue;
      let size = 0;
      try {
        size = statSync(join(folder, file)).size;
      } catch {
        size = 0;
      }
      if (size < least[1])
        problems.push(
          `${file} is too small to be whole (${size.toLocaleString('en')} bytes): put it there again.`,
        );
    }
  }
  return {
    valid: problems.length === 0,
    problems,
    maps: check.maps.filter((map) => map.present).map((map) => map.name),
    files: files.length,
  };
}

/**
 * The folder of client files a hosted shard reads: its own, in a folder of
 * its folder's name under `shardClientsDir`, where that is there and whole;
 * else the service's one folder. `fellBack` says what is wrong with its own,
 * where it has one that will not do.
 */
export function shardClientDir(
  clientDir: string | null,
  shardClientsDir: string | null,
  folder: string,
): { dir: string | null; own: boolean; fellBack: string[] | null } {
  if (shardClientsDir) {
    const own = join(shardClientsDir, folder);
    let there = false;
    try {
      there = statSync(own).isDirectory();
    } catch {
      there = false;
    }
    if (there) {
      const whole = wholeClient(own);
      if (whole.valid) return { dir: own, own: true, fellBack: null };
      return { dir: clientDir, own: false, fellBack: whole.problems };
    }
  }
  return { dir: clientDir, own: false, fellBack: null };
}

/**
 * Looks at the service's folder of client files as the earliest era's, which
 * asks the least of them: `valid` is whether a shard could be run from them at
 * all. Then as each era's: what a later era needs beyond that (its own maps,
 * the lands later clients drew), so that its owner may know before choosing an
 * era. Then each shard's own folder, where it has one, and each running shard
 * by its era, held to the folder it reads.
 */
export function checkHostedClient(
  folder: string | null,
  running: readonly ShardEra[] = [],
  shardClientsDir: string | null = null,
): HostedClientCheck {
  if (!folder)
    return {
      valid: false,
      problems: ['This service has no folder for client files.'],
      maps: [],
      files: 0,
      eras: [],
      shards: [],
      own: [],
    };
  const whole = wholeClient(folder);
  // Files too few or cut short fail every era alike: each era's own wants are said only once they are whole.
  const byEra = new Map<string, string[]>();
  const eraProblems = (dir: string, base: ClientFolderWhole, key: string): string[] => {
    if (!base.valid) return base.problems;
    if (!isEraKey(key)) return [];
    let found = byEra.get(`${dir}
${key}`);
    if (!found) {
      found = [...checkClientFolder(dir, DEFAULT_MAPS, key).problems];
      byEra.set(
        `${dir}
${key}`,
        found,
      );
    }
    return found;
  };
  const own: HostedClientCheck['own'] = [];
  if (shardClientsDir) {
    let names: string[] = [];
    try {
      names = readdirSync(shardClientsDir, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort();
    } catch {
      names = [];
    }
    for (const name of names) {
      const ownWhole = wholeClient(join(shardClientsDir, name));
      own.push({ folder: name, ...ownWhole });
    }
  }
  return {
    ...whole,
    eras: ERAS.map((era) => ({
      key: era.key,
      name: era.name,
      problems: eraProblems(folder, whole, era.key),
    })),
    shards: running.map((shard) => {
      const reads = shardClientDir(folder, shardClientsDir, shard.folder);
      const dir = reads.dir ?? folder;
      const base = reads.own ? wholeClient(dir) : whole;
      return {
        name: shard.name,
        era: shard.era,
        eraName: shard.eraName,
        folder: shard.folder,
        own: reads.own,
        problems: eraProblems(dir, base, shard.era),
      };
    }),
    own,
  };
}
