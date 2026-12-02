import type { Engine, Thing } from '@uojs/server/scripting';
import {
  MATERIALS,
  boardKind,
  graniteKind,
  hidesKind,
  ingotKind,
  leatherKind,
  logKind,
  materialOf,
  oreKind,
  type Material,
} from '../crafting/_materials.ts';

/**
 * Whether a thing is what a name means, as a quest asks for "iron ingots" or
 * "spined leather": a scripted kind by that kind alone; a plain item by its
 * graphic, of the material the name says (dull copper ingots for "dull
 * copper ingot", only the plain sort for "iron ingot", "leather" or
 * "boards"), of the colour the name has where it has one, and never a thing
 * of another scripted kind that merely looks like it. Shared by the quest
 * engines (game/quests/ml-quests.ts, and the older one's quests).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

const squash = (text: string): string => text.trim().toLowerCase().replaceAll(' ', '');
const singular = (text: string): string => text.trim().toLowerCase().replace(/s$/, '');

/** The material a name of a plain pile says it is of: "dull copper ingot" is of dull copper; "iron ingot" of none. */
export function materialNamedBy(name: string): Material | undefined {
  const said = singular(name);
  return MATERIALS.find((material) =>
    [oreKind, ingotKind, hidesKind, leatherKind, graniteKind, logKind, boardKind].some(
      (kind) => singular(kind(material.name)) === said,
    ),
  );
}

export function isNamed(engine: Engine, name: string, thing: Thing): boolean {
  const own = [thing.kind, thing.madeAs].filter((k): k is string => k !== undefined);
  if (own.some((k) => squash(k) === squash(name))) return true;
  const named = engine.named(name);
  // A scripted kind is that kind alone.
  if (!named || named.kind !== undefined || named.graphic !== thing.graphic) return false;
  // A thing of a scripted kind of its own is not the plain item it looks like.
  const material = materialOf(thing);
  if (!material && thing.kind !== undefined && engine.named(thing.kind)?.kind !== undefined)
    return false;
  // Of the material the name says, or of none.
  const wanted = materialNamedBy(name);
  if (wanted ? material?.name !== wanted.name : material !== undefined) return false;
  // Of the colour the name has, where it has one.
  return !named.hue || thing.hue === named.hue;
}
