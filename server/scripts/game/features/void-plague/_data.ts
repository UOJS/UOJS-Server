/**
 * The Void Plague's numbers, from Stygian Abyss on (index.ts says what
 * is done with them): its three paths, and what its creatures' bodies hold.
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export type Path = 'killing' | 'grouping' | 'survival';
/** Each path's three forms, in order. */
export const PATHS: Readonly<Record<Path, readonly [string, string, string]>> = {
  killing: ['betballem', 'ballem', 'usagralemballem'],
  grouping: ['anlorzen', 'anlorlem', 'anlorvaglem'],
  survival: ['anzuanord', 'relanord', 'vasanord'],
};
export const KORPRE = 'korpre';
export const ORTANORD = 'ortanord';

/** A void creature's path and stage (the korpre 0, the third form 3); nothing for anything else. */
export function voidOf(kind: string): { path?: Path; stage: number } | undefined {
  if (kind === KORPRE) return { stage: 0 };
  for (const [path, forms] of Object.entries(PATHS) as [Path, readonly string[]][]) {
    const i = forms.indexOf(kind);
    if (i >= 0) return { path, stage: i + 1 };
  }
  return undefined;
}

/** What a void creature's body may hold: void orbs, void essence, a void core, by its stage, each with its chance. */
export function voidDrops(stage: number): { item: string; chance: number }[] {
  return [
    { item: 'void orb', chance: 0.05 * (stage + 1) },
    ...(stage > 0 ? [{ item: 'void essence', chance: 0.02 * (stage + 3) }] : []),
    ...(stage === 3 ? [{ item: 'void core', chance: 0.12 }] : []),
  ];
}
