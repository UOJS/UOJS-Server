import { plan, type Fx, type Plan } from './fx.ts';

/**
 * Effects with names, for staff to play by name (`[fx fire burst`), for the
 * panel to list and draw, and for scripts to share: each made from a few
 * numbers (how far, how many times, which way) so that one name covers a
 * small spark and a great blast.
 *
 * As with windows' previews, the panel reaches them through an object on
 * `globalThis` (`Symbol.for('uojs.effects')`), since the server's own code
 * does not import scripts.
 */

/** The numbers an effect is made from: each with its least, most and what it is if not said. */
export interface PresetNumber {
  label: string;
  least: number;
  most: number;
  default: number;
}

export interface Preset {
  name: string;
  /** What it looks like, in a few words. */
  description: string;
  /** Kept together on the panel: explosion, wave, special, missile... */
  group: string;
  /** Whether it is aimed: it faces a way (a wave), or flies at a target (a missile). */
  aims?: 'facing' | 'target';
  /** The numbers it is made from, by name: `range`, `repeat`... */
  numbers: Readonly<Record<string, PresetNumber>>;
  make(numbers: Readonly<Record<string, number>>): Fx;
  /** The file it is declared in. */
  file?: string;
  /** For one made on the panel: its definition (definitions.ts), kept with the shard. */
  definition?: unknown;
}

const presets = new Map<string, Preset>();
let version = 0;

const keyOf = (name: string): string => name.trim().toLowerCase().replace(/\s+/g, ' ');

/** Names an effect. A name given again replaces it (the scripts read again). */
export function effectPreset(preset: Preset): Preset {
  presets.set(keyOf(preset.name), preset);
  version++;
  return preset;
}

/** Forgets an effect by name; whether there was one. */
export function removePreset(name: string): boolean {
  const gone = presets.delete(keyOf(name));
  if (gone) version++;
  return gone;
}

/** An effect by its name, if there is one. */
export const presetOf = (name: string): Preset | undefined => presets.get(keyOf(name));

/** Every effect named, by group and name. */
export const allPresets = (): Preset[] =>
  [...presets.values()].sort(
    (a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name),
  );

/** The numbers for one of them: each given one kept within its least and most, the rest as they are if not said. */
export function numbersFor(
  preset: Preset,
  given: Readonly<Record<string, number | undefined>> = {},
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const [key, spec] of Object.entries(preset.numbers)) {
    const value = given[key];
    out[key] =
      typeof value === 'number' && Number.isFinite(value)
        ? Math.max(spec.least, Math.min(spec.most, Math.round(value)))
        : spec.default;
  }
  return out;
}

/** What the panel shows of them. */
export interface EffectCatalogue {
  version: number;
  effects: {
    name: string;
    description: string;
    group: string;
    aims: 'facing' | 'target' | null;
    numbers: (PresetNumber & { key: string })[];
    file: string | null;
    /** For one made on the panel, its definition, to edit. */
    definition: unknown;
  }[];
}

export function effectCatalogue(): EffectCatalogue {
  return {
    version,
    effects: allPresets().map((one) => ({
      name: one.name,
      description: one.description,
      group: one.group,
      aims: one.aims ?? null,
      numbers: Object.entries(one.numbers).map(([key, spec]) => ({ key, ...spec })),
      file: one.file ?? null,
      definition: one.definition ?? null,
    })),
  };
}

/** One of them planned, from its numbers, facing a way, at a target so far off, with a seed. */
export function planPreset(
  name: string,
  options: {
    numbers?: Readonly<Record<string, number | undefined>>;
    facing?: number;
    target?: { dx: number; dy: number; dz?: number };
    seed?: number;
  } = {},
): (Plan & { name: string; numbers: Record<string, number> }) | undefined {
  const preset = presetOf(name);
  if (!preset) return undefined;
  const numbers = numbersFor(preset, options.numbers);
  return {
    name: preset.name,
    numbers,
    ...plan(preset.make(numbers), {
      ...(options.facing !== undefined ? { facing: options.facing } : {}),
      ...(options.target ? { target: options.target } : {}),
      ...(options.seed !== undefined ? { seed: options.seed } : {}),
    }),
  };
}

/** The way to the effects from outside the scripts (the panel's endpoints). */
export interface EffectsBridge {
  catalogue(): EffectCatalogue;
  plan: typeof planPreset;
}

export const EFFECTS_BRIDGE = Symbol.for('uojs.effects');
(globalThis as { [EFFECTS_BRIDGE]?: EffectsBridge })[EFFECTS_BRIDGE] = {
  catalogue: effectCatalogue,
  plan: planPreset,
};
