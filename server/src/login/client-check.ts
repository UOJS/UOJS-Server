import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkClientFolder } from '../world/client-folder.ts';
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
  /** Each shard running, by the era its world is in, and what it lacks in these files. */
  shards: { name: string; era: string; eraName: string; problems: string[] }[];
}

/** A shard running, as the check is told of it: its name and the era its world is in. */
export interface ShardEra {
  name: string;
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

/**
 * Looks at the folder as the earliest era's client files, which ask the least
 * of them: `valid` is whether a shard could be run from them at all. Then as
 * each era's, and each running shard's by its era: what a later era needs
 * beyond that (its own maps, the lands later clients drew), so that its owner
 * may know before choosing an era, or before a shard's next start.
 */
export function checkHostedClient(
  folder: string | null,
  running: readonly ShardEra[] = [],
): HostedClientCheck {
  if (!folder)
    return {
      valid: false,
      problems: ['This service has no folder for client files.'],
      maps: [],
      files: 0,
      eras: [],
      shards: [],
    };
  const check = checkClientFolder(folder, DEFAULT_MAPS, ERAS[0]!.key);
  let files: string[] = [];
  try {
    files = readdirSync(folder);
  } catch {
    // No such folder: the check has said so.
  }
  // Whole is what no shard runs without: what an era would place differently (its Haven, its Magincia) is that era's to say.
  const problems: string[] = [];
  if (!check.exists) problems.push('No client files have been put there yet.');
  else {
    if (!check.tiledata)
      problems.push(
        'It has no tiledata.mul: it is not a UO client folder, or not the right one inside it.',
      );
    if (!check.maps.find((map) => map.id === 0)?.present)
      problems.push('It lacks the files of Felucca, which every shard needs.');
    if (!check.radar && check.tiledata)
      problems.push('It has no radarcol.mul, so the panel cannot draw the map.');
  }
  if (check.exists && files.length === 0) {
    problems.length = 0;
    problems.push('No client files have been put there yet.');
  } else if (check.exists) {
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
  // Files too few or cut short fail every era alike: each era's own wants are said only once they are whole.
  const byEra = new Map<string, string[]>();
  const eraProblems = (key: string): string[] => {
    if (problems.length > 0) return problems;
    if (!isEraKey(key)) return [];
    let found = byEra.get(key);
    if (!found) {
      found = [...checkClientFolder(folder, DEFAULT_MAPS, key).problems];
      byEra.set(key, found);
    }
    return found;
  };
  return {
    valid: problems.length === 0,
    problems,
    maps: check.maps.filter((map) => map.present).map((map) => map.name),
    files: files.length,
    eras: ERAS.map((era) => ({ key: era.key, name: era.name, problems: eraProblems(era.key) })),
    shards: running.map((shard) => ({ ...shard, problems: eraProblems(shard.era) })),
  };
}
