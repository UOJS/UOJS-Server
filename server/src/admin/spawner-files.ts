import { checkSpawnerSpec, type SpawnEntry } from '../world/spawner-spec.ts';

/**
 * The spawn groups a spawner file carries beside its spawners: those its
 * spawners use, so that a file read on another shard makes what it needs.
 * Reading a file back makes the groups the shard has not, leaves those it has
 * the same, and for one it has that differs (a clash) does what it is told:
 * keeps the shard's or replaces it with the file's. Told nothing, a clash
 * refuses the import, so nothing a shard was tuned to is changed unasked.
 */

/** A spawn group as a file keeps it. */
export interface FileGroup {
  name: string;
  notes?: string;
  entries: SpawnEntry[];
}

/** What to do with a group the shard has that the file says otherwise. */
export type GroupClash = 'keep' | 'replace';

/** What reading a file's groups would do. */
export interface GroupPlan {
  /** Groups the shard has not: made. */
  made: FileGroup[];
  /** Groups the shard has as the file says. */
  same: string[];
  /** Groups the shard has otherwise: the shard's and the file's. */
  clashes: { name: string; here: FileGroup; file: FileGroup }[];
  /** Groups of the file that will not do: left out. */
  problems: { at: string; problem: string }[];
}

/** The most groups a file may carry, as the most a shard keeps. */
const MOST_GROUPS = 500;

/** Values as words to compare, the keys of records in order. */
const stable = (value: unknown): string =>
  JSON.stringify(value ?? null, (_key, one: unknown) =>
    one && typeof one === 'object' && !Array.isArray(one)
      ? Object.fromEntries(
          Object.entries(one as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : one,
  );

/** Whether two groups make the same and say the same of themselves. */
export const sameGroup = (a: FileGroup, b: FileGroup): boolean =>
  (a.notes ?? '') === (b.notes ?? '') && stable(a.entries) === stable(b.entries);

/** The groups that spawners use, as a file keeps them: those the shard has, by name, each once. */
export function groupsForFile(
  used: Iterable<string | undefined>,
  groupOf: (name: string) => FileGroup | undefined,
): FileGroup[] {
  const names = [...new Set([...used].filter((name): name is string => Boolean(name)))].sort();
  const found: FileGroup[] = [];
  for (const name of names) {
    const group = groupOf(name);
    if (group)
      found.push({
        name: group.name,
        ...(group.notes ? { notes: group.notes } : {}),
        entries: group.entries,
      });
  }
  return found;
}

/**
 * What a file's groups would do here: each read and checked as the shard
 * checks a group it is given, then sorted into made, the same, and clashes.
 * `given` is the file's `groups`: nothing (an older file), or a list.
 */
export function planGroups(
  given: unknown,
  here: (name: string) => FileGroup | undefined,
  known: (kind: string, item: boolean) => boolean,
): GroupPlan {
  const plan: GroupPlan = { made: [], same: [], clashes: [], problems: [] };
  if (given === undefined || given === null) return plan;
  if (!Array.isArray(given)) {
    plan.problems.push({ at: 'Spawn groups', problem: 'A file\'s "groups" must be a list.' });
    return plan;
  }
  if (given.length > MOST_GROUPS) {
    plan.problems.push({
      at: 'Spawn groups',
      problem: `A file may carry at most ${MOST_GROUPS} spawn groups.`,
    });
    return plan;
  }
  const seen = new Set<string>();
  for (const [i, one] of given.entries()) {
    const o = (one ?? {}) as Record<string, unknown>;
    const name = typeof o['name'] === 'string' ? o['name'].trim() : '';
    const at = name ? `Spawn group "${name}"` : `Spawn group ${i + 1} of the file`;
    const problem = (words: string): void => void plan.problems.push({ at, problem: words });
    if (!one || typeof one !== 'object' || Array.isArray(one)) {
      problem('It must be a record.');
      continue;
    }
    if (!name || name.length > 80) {
      problem('A spawn group needs a name of at most 80 letters.');
      continue;
    }
    if (seen.has(name)) {
      problem('It is in the file twice.');
      continue;
    }
    seen.add(name);
    const notes = typeof o['notes'] === 'string' ? o['notes'].trim() : '';
    if (notes.length > 2000) {
      problem('Its notes may be at most 2000 letters.');
      continue;
    }
    if (!Array.isArray(o['entries']) || o['entries'].length === 0) {
      problem('A spawn group needs at least one entry.');
      continue;
    }
    const checked = checkSpawnerSpec({ entries: o['entries'] }, known);
    if ('problem' in checked) {
      problem(checked.problem);
      continue;
    }
    const group: FileGroup = {
      name,
      ...(notes ? { notes } : {}),
      entries: checked.spec.entries ?? [],
    };
    const there = here(name);
    if (!there) plan.made.push(group);
    else if (sameGroup(there, group)) plan.same.push(name);
    else plan.clashes.push({ name, here: there, file: group });
  }
  return plan;
}
