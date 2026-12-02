import type { Engine } from '@uojs/server/scripting';

/**
 * Definitions made on the panel: things the game would otherwise need a
 * script for, written instead as plain data (JSON) by staff, checked as they
 * are saved, kept with the shard, and made live at once. Each kind of thing
 * is a kind of definition, declared by the system that knows it
 * (`declareDefinitionKind`): an effect (effects.ts), a boss's encounter
 * (encounters/definitions.ts), and whatever a shard's own scripts add. The
 * `definitions` system (definitions/index.ts) keeps them, makes them live as
 * the scripts start or are read again, and offers them to the panel's
 * editor and the API.
 *
 * Every definition has a name, words of what it is, a group to be listed
 * in, the numbers it is made from (each with a label, least, most and
 * default, used in it as `"$key"`), and the definition itself.
 *
 * The game's own scripts import this as `../definitions/_api.ts`; a shard's
 * own as `@uojs/server/definitions`.
 */

/** A number a definition is made from. */
export interface DefinitionNumber {
  label: string;
  least: number;
  most: number;
  default: number;
}

/** A definition as staff write it, and as it is kept. */
export interface SavedDefinition {
  kind: string;
  name: string;
  description: string;
  group: string;
  numbers: Record<string, DefinitionNumber>;
  definition: unknown;
  /** Who saved it last, and when (ISO). */
  by: string;
  at: string;
}

/** What a definition is, before it is saved. */
export type Draft = Omit<SavedDefinition, 'by' | 'at'>;

export interface DefinitionKind {
  /** Its name, as the API and the panel know it: "effect", "encounter". */
  kind: string;
  /** What it is called on the panel. */
  title: string;
  /** What it makes, in a sentence or two, and where the rest is told. */
  description: string;
  /** What is wrong with one, with its numbers at a set of values (each least, default and most in turn); nothing if it is right. */
  check(draft: Draft, numbers: Readonly<Record<string, number>>): string | undefined;
  /** Makes one live: registers it where the game finds it. Asked again for one changed. */
  apply(saved: SavedDefinition): void;
  /** Takes one away. */
  remove(name: string): void;
  /** Whether a name is the game's own (or a script's), not to be taken by one made on the panel. */
  taken?(name: string): boolean;
  /** What one comes to, in a few lines, for the panel (its phases and abilities, how many effects). */
  summary?(draft: Draft, numbers: Readonly<Record<string, number>>): string[];
  /** Ones to start from, by name. */
  examples?: Readonly<
    Record<
      string,
      { description?: string; numbers?: Record<string, DefinitionNumber>; definition: unknown }
    >
  >;
  /** Where its whole language is told. */
  guide?: string;
  /** The file it is declared in. */
  file?: string;
}

/** What the `definitions` system offers, as `engine.service<Definitions>('definitions')`. */
export interface Definitions {
  kinds(): DefinitionKind[];
  /** Every one made on the panel, or those of a kind. */
  list(kind?: string): SavedDefinition[];
  /** What is wrong with one (its numbers at their least, default and most); nothing if it is right. */
  check(draft: Draft): string | undefined;
  /** What one comes to, for the panel. */
  summary(draft: Draft): string[];
  /** Saves one, new or changed, and makes it live; or what is wrong with it. */
  save(
    draft: Draft,
    by: string,
    options?: { renamedFrom?: string },
  ): { saved: string; new: boolean } | { error: string };
  /** Deletes one. */
  remove(kind: string, name: string, by: string): string | { error: string };
}

const kinds = new Map<string, DefinitionKind>();
let version = 0;

/** Names a kind of definition. A kind given again replaces it (the scripts read again). */
export function declareDefinitionKind(kind: DefinitionKind): DefinitionKind {
  kinds.set(kind.kind.toLowerCase(), kind);
  version++;
  return kind;
}
export const definitionKind = (kind: string): DefinitionKind | undefined =>
  kinds.get(kind.toLowerCase());
export const definitionKinds = (): DefinitionKind[] => [...kinds.values()];
/** Goes up as kinds are declared: the system makes the saved ones of a new kind live. */
export const definitionKindsVersion = (): number => version;

/** A draft's numbers at their least, default or most. */
export const numbersAt = (
  draft: Pick<Draft, 'numbers'>,
  which: 'least' | 'default' | 'most',
): Record<string, number> =>
  Object.fromEntries(Object.entries(draft.numbers ?? {}).map(([key, one]) => [key, one[which]]));

/** The `definitions` system's service, from any engine. */
export const definitionsOf = (engine: Engine): Definitions | undefined =>
  engine.service<Definitions>('definitions');
