/**
 * The kinds of window scripts claim. A player has one window of a kind open
 * at a time, so two scripts whose windows share a kind take each other's
 * away: a window that may stay open beside others needs a kind no other
 * script's has. A script claims its kinds here as it is read, and a kind
 * claimed by two scripts is a clash, which `kindClashes` lists (the tests
 * fail on one).
 *
 * ```ts
 * const LOCK_WINDOW = windowKind(0x7c40, import.meta.url, 'the lock');
 * ```
 *
 * Kinds already set by hand keep their numbers: players' client positions
 * and macros may depend on them.
 */

/** One kind claimed: its number, the script that claims it, and what its window is. */
export interface KindClaim {
  kind: number;
  owner: string;
  name?: string;
}

/** The kinds a script may give (the client is told each 0x5000 more). */
export const KIND_RANGE: readonly [least: number, most: number] = [1, 0xffff];

const claims = new Map<number, KindClaim[]>();

/** The script a claim is from, without what may differ between readings of it (a query, a hash). */
const ownerOf = (owner: string): string => owner.replace(/[?#].*$/, '');

/**
 * Claims a kind of window for a script (its `import.meta.url`), with a name
 * for what its window is: the kind, to give the window. Claimed again by the
 * same script (read again), it is the same claim; by another, it is a clash.
 */
export function windowKind(kind: number, owner: string, name?: string): number {
  if (!Number.isInteger(kind) || kind < KIND_RANGE[0] || kind > KIND_RANGE[1])
    throw new Error(
      `a window's kind is a whole number from ${KIND_RANGE[0]} to ${KIND_RANGE[1]}: not ${kind}`,
    );
  const from = ownerOf(owner);
  const had = claims.get(kind) ?? [];
  const claim: KindClaim = { kind, owner: from, ...(name !== undefined ? { name } : {}) };
  claims.set(kind, [...had.filter((one) => one.owner !== from), claim]);
  return kind;
}

/** Every kind claimed, by number, each with its claims. */
export function windowKinds(): readonly KindClaim[] {
  return [...claims.values()].flat().sort((a, b) => a.kind - b.kind);
}

/** The kinds claimed by more than one script, and by whom. */
export function kindClashes(): readonly { kind: number; owners: readonly string[] }[] {
  return [...claims.entries()]
    .filter(([, of]) => of.length > 1)
    .map(([kind, of]) => ({ kind, owners: of.map((one) => one.owner) }))
    .sort((a, b) => a.kind - b.kind);
}

/** The lowest kind from `from` on that no script has claimed: for a new window. */
export function freeKind(from: number = KIND_RANGE[0]): number {
  let kind = Math.max(KIND_RANGE[0], Math.trunc(from));
  while (claims.has(kind) && kind <= KIND_RANGE[1]) kind++;
  if (kind > KIND_RANGE[1]) throw new Error('every kind of window is claimed');
  return kind;
}
