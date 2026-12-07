import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { checkClientFolder } from '../world/client-folder.ts';
import { DEFAULT_MAPS } from '../world/definitions.ts';
import { ERAS } from '../world/eras.ts';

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
 * Looks at the folder as the earliest era's client files: that era asks the
 * least of them. What a later era needs beyond that (its own maps, the lands
 * later clients drew) is the shard's own setup's to say, once its era is chosen.
 */
export function checkHostedClient(folder: string | null): HostedClientCheck {
  if (!folder)
    return {
      valid: false,
      problems: ['This service has no folder for client files.'],
      maps: [],
      files: 0,
    };
  const check = checkClientFolder(folder, DEFAULT_MAPS, ERAS[0]!.key);
  let files: string[] = [];
  try {
    files = readdirSync(folder);
  } catch {
    // No such folder: the check has said so.
  }
  const problems = check.exists
    ? [...check.problems]
    : ['No client files have been put there yet.'];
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
  return {
    valid: problems.length === 0,
    problems,
    maps: check.maps.filter((map) => map.present).map((map) => map.name),
    files: files.length,
  };
}
