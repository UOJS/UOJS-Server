import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Which UOJS this is: the commit its files were at when the process started.
 * UOJS has no version numbers; a commit of UOJS-Server is a version.
 *
 * It is found in one of three places, by how UOJS was got:
 * - a Docker image is given its commit as it is built (UOJS_COMMIT);
 * - a zip or tar of the repository has it written into commit.txt by git
 *   (`export-subst` in .gitattributes);
 * - a clone has it in its .git folder, which is read without running git.
 */

/** How UOJS was got, which is how it is updated. */
export type VersionSource = 'git' | 'image' | 'archive';

export interface RunningVersion {
  /** The whole commit, or null where it cannot be told. */
  commit: string | null;
  source: VersionSource | null;
}

const WHOLE_COMMIT = /^[0-9a-f]{40}$/;

/** The folder UOJS is in: the one that holds `server`. */
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** A file's text, trimmed, or undefined where there is none. */
function textOf(path: string): string | undefined {
  try {
    return readFileSync(path, 'utf8').trim();
  } catch {
    return undefined;
  }
}

/** The .git folder of a clone; in a linked worktree .git is a file that says where it is. */
function gitDir(root: string): string | undefined {
  const path = join(root, '.git');
  try {
    if (statSync(path).isDirectory()) return path;
  } catch {
    return undefined;
  }
  const named = /^gitdir: (.+)$/m.exec(textOf(path) ?? '')?.[1];
  return named ? resolve(root, named.trim()) : undefined;
}

/** The commit a clone's files are at now, from its .git folder. */
export function commitOfClone(root: string): string | undefined {
  const dir = gitDir(root);
  if (!dir) return undefined;
  const head = textOf(join(dir, 'HEAD')) ?? '';
  if (WHOLE_COMMIT.test(head)) return head;
  const ref = /^ref: (refs\/\S+)$/.exec(head)?.[1];
  if (!ref || ref.split('/').includes('..')) return undefined;
  // A linked worktree keeps its branches in the clone it was made from.
  const common = textOf(join(dir, 'commondir'));
  const refs = common ? resolve(dir, common) : dir;
  const loose = textOf(join(refs, ref));
  if (loose !== undefined) return WHOLE_COMMIT.test(loose) ? loose : undefined;
  for (const line of (textOf(join(refs, 'packed-refs')) ?? '').split('\n')) {
    const [commit = '', name] = line.trim().split(' ');
    if (name === ref && WHOLE_COMMIT.test(commit)) return commit;
  }
  return undefined;
}

/** The version of the UOJS in a folder, as its files are now. */
export function versionOf(root = ROOT, given = process.env['UOJS_COMMIT']): RunningVersion {
  const image = given?.trim().toLowerCase() ?? '';
  if (WHOLE_COMMIT.test(image)) return { commit: image, source: 'image' };
  const written = textOf(join(root, 'server', 'src', 'commit.txt')) ?? '';
  if (WHOLE_COMMIT.test(written)) return { commit: written, source: 'archive' };
  const clone = commitOfClone(root);
  return clone ? { commit: clone, source: 'git' } : { commit: null, source: null };
}

/**
 * What this process runs: read once, as it starts. An update changes the
 * files under it, and it goes on running what it read until it is started
 * again (a restart within the process is not enough).
 */
export const RUNNING: RunningVersion = versionOf();

/** The commit the files are at now, where it is not the one this process started on: it runs once started again. Or null. */
export function downloadedCommit(): string | null {
  if (RUNNING.source !== 'git') return null;
  const now = commitOfClone(ROOT);
  return now && now !== RUNNING.commit ? now : null;
}
