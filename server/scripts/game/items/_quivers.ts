import type { ResistKind, Thing } from '@uojs/server/scripting';

/**
 * The quivers of Mondain's Legacy (quivers.ts): each holds 500 arrows or
 * bolts, makes every shot 10 in a hundred harder, and lightens what it holds
 * by its own share; the two artifacts, and the tailors' quivers of fire, ice,
 * blight and lightning (half the harm of their kind, half physical), change
 * what a bow's shots are made of.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

export interface QuiverKind {
  readonly key: string;
  readonly capacity: number;
  readonly damageIncrease: number;
  readonly weightReduction: number;
  /** The chance in a hundred that a shot takes no arrow or bolt (the Quiver of Infinity's). */
  readonly lowerAmmoCost?: number;
  /** What a bow's shots are made of while it is worn, where it changes them. */
  readonly kinds?: Readonly<Partial<Record<ResistKind | 'chaos', number>>>;
}

export const QUIVERS: ReadonlyMap<string, QuiverKind> = new Map(
  (
    [
      { key: 'elven quiver', capacity: 500, damageIncrease: 10, weightReduction: 30 },
      {
        key: 'quiver of rage',
        capacity: 500,
        damageIncrease: 10,
        weightReduction: 25,
        kinds: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
      },
      {
        key: 'quiver of elements',
        capacity: 500,
        damageIncrease: 10,
        weightReduction: 50,
        kinds: { chaos: 100 },
      },
      // The Quiver of Infinity, a heritage item (game/features/heritage-items/index.ts): one shot in five costs nothing.
      {
        key: 'quiver of infinity',
        capacity: 500,
        damageIncrease: 10,
        weightReduction: 30,
        lowerAmmoCost: 20,
      },
      // Feathernock, of the Marksman set (_item-sets.ts): an elven quiver's numbers.
      { key: 'feathernock', capacity: 500, damageIncrease: 10, weightReduction: 30 },
      // The tailors' four of a recipe scroll: an elven quiver whose shots are half harm of their own kind.
      ...(
        [
          ['quiver of fire', 'fire'],
          ['quiver of ice', 'cold'],
          ['quiver of blight', 'poison'],
          ['quiver of lightning', 'energy'],
        ] as const
      ).map(([key, kind]) => ({
        key,
        capacity: 500,
        damageIncrease: 10,
        weightReduction: 30,
        kinds: { physical: 50, [kind]: 50 },
      })),
    ] satisfies QuiverKind[]
  ).map((kind) => [kind.key, kind]),
);

/** Which of the quivers a thing is, if it is one: made as one of them (`quiver`), or by its kind. */
export function quiverKindOf(thing: Thing | undefined): QuiverKind | undefined {
  const key = thing?.data['quiver'] ?? thing?.kind;
  return typeof key === 'string' ? QUIVERS.get(key) : undefined;
}

/** The most a quiver holds, in stones, as any small container does not: fifty. */
export const QUIVER_HOLDS = 50;

/** Makes a thing one of the quivers: which (`quiver`), its weight reduction, and how much it holds. */
export function dressQuiver(thing: Thing, key: string): void {
  const kind = QUIVERS.get(key);
  if (!kind) return;
  thing.set('quiver', key);
  thing.set('weightReduction', kind.weightReduction);
  thing.setHolds(QUIVER_HOLDS);
}
