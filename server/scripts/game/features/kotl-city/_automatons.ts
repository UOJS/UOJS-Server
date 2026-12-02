import type { ResistKind } from '@uojs/server/scripting';
import { METALS, materialNamed, type Material } from '../../crafting/_materials.ts';

/**
 * What the Kotl automaton is made of (automatons.ts brings one to life
 * and mends it; the creatures are game/creatures/monsters/constructs/): the
 * automaton of each metal, and what mending one takes.
 *
 * "Automatons retain the hue of the metal they are crafted from and receive
 * double the bonuses" (Publish 94): an automaton of a coloured metal is that
 * metal's colour, and resists what an iron one does (45 to 50 of each) and
 * twice what armour of the metal adds (as High Seas' Publish 81 set those);
 * its blows are of the metal's kinds of harm as a weapon of it deals, the
 * rest physical. Each metal's is a kind of its own, so that it is the same
 * automaton after a restart or a stay in a stable.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

const keyOf = (kind: string | undefined): string => (kind ?? '').toLowerCase().replace(/ /g, '');

/** The kind of automaton a head of a metal comes to life as: iron's is the plain one. */
export const automatonKindOf = (metal: string | undefined): string =>
  metal && materialNamed(metal)?.sort === 'metal' ? `${metal} kotl automaton` : 'kotl automaton';

/** The coloured metals' automatons, by kind. */
export const METAL_AUTOMATONS: readonly { readonly kind: string; readonly metal: Material }[] =
  METALS.map((metal) => ({ kind: automatonKindOf(metal.name), metal }));

/** Whether a creature is an automaton: the Kotl automaton of any metal, or the blackrock one. */
export const isAutomaton = (kind: string | undefined): boolean =>
  keyOf(kind) === 'blackrockautomaton' || keyOf(kind).endsWith('kotlautomaton');

/** The metal an automaton is of, by its kind: nothing for iron's and the blackrock one. */
export const metalOfAutomaton = (kind: string | undefined): Material | undefined =>
  METAL_AUTOMATONS.find((one) => keyOf(one.kind) === keyOf(kind))?.metal;

/** What an iron automaton resists of each kind. */
export const BASE_RESISTS = [45, 50] as const;
const KINDS: readonly ResistKind[] = ['physical', 'fire', 'cold', 'poison', 'energy'];

/** What an automaton of a metal resists: an iron one's and twice the metal's armour's. */
export function automatonResists(metal: Material): Record<ResistKind, readonly [number, number]> {
  const bonus = metal.armour.hsResists ?? metal.armour.resists;
  return Object.fromEntries(
    KINDS.map((kind) => {
      const more = 2 * (bonus[kind] ?? 0);
      return [kind, [BASE_RESISTS[0] + more, BASE_RESISTS[1] + more] as const];
    }),
  ) as Record<ResistKind, readonly [number, number]>;
}

/** What an automaton of a metal's blows are made of: the metal's kinds as a weapon of it has them, the rest physical. */
export function automatonDamage(metal: Material): Partial<Record<ResistKind, number>> {
  const kinds = metal.weapon.kinds ?? {};
  const other = Object.values(kinds).reduce((sum, share) => sum + (share ?? 0), 0);
  return { physical: Math.max(0, 100 - other), ...kinds };
}

/** How much of its metal mending a broken automaton takes: "75 ingots matching the material type of the Automaton". */
export const REPAIR_AMOUNT = 75;
/** The ingots' looks. */
export const INGOT_GRAPHICS: readonly number[] = [0x1bf2, 0x1bef];
/** The client's words for iron, for an iron automaton's name and its mending. */
export const IRON_CLILOC = 1053109;
/** The client's words for blackrock, for the blackrock automaton's. */
export const BLACKROCK_CLILOC = 1157178;
/** What mends the blackrock automaton: crystalline blackrock, as the reference server has it (no source names it). */
export const BLACKROCK_REPAIR = 'crystalline blackrock';

/** How long a head takes to come to life, in seconds. */
export const ACTIVATE_SECONDS = 3;
/** How often an automaton slain in Kotl City, wild, leaves an inoperative head ("Recovered from Automatons in the Kotl City"): no source gives the number. */
export const HEAD_DROP = 0.1;
