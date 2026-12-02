import type { Ability, Being } from '@uojs/server/scripting';

/**
 * What a creature's kind may say of the spells cast at it, for the system
 * every spell is cast through to act on (magic.ts):
 *
 * - `reflectsSpells()`, an ability: every harmful spell aimed at it is turned
 *   back on whoever cast it, as a ward of Magic Reflection would, however
 *   many are cast (the Harrower's tentacles, a valorite elemental).
 * - `reflectsMensSpells()`, an ability: the same, but only a man's spell, and
 *   a creature's; a woman's lands, and so does that of a man who has taken
 *   another shape (Semidar).
 * - `takesSpellHarm(self, share)`: from now on it takes only so great a share
 *   of any spell's harm (0.1 for a tenth), until told otherwise (`undefined`,
 *   or 1): for a creature whose protection comes and goes (Lord Oaks while
 *   his queen lives). Call it as often as wanted; the last word holds.
 *
 * A creature's script adds an ability to its `abilities`, beside
 * `castsSpells()` and the rest:
 *
 * ```ts
 * abilities: [castsSpells(), reflectsMensSpells()],
 * ```
 *
 * and calls `takesSpellHarm` from its own hooks (`onThink`, `onSpawn`).
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The name of the ability that turns back every spell. */
export const REFLECTS_SPELLS = 'reflects spells';
/** The name of the ability that turns back a man's spells. */
export const REFLECTS_MENS_SPELLS = "reflects men's spells";
/** Where a creature keeps the share of a spell's harm it takes, in its data. */
const HARM_SHARE = 'spellHarmShare';

/** Every harmful spell aimed at the creature is turned back on its caster. */
export const reflectsSpells = (): Ability => ({ name: REFLECTS_SPELLS });

/** A man's harmful spell aimed at the creature, or a creature's, is turned back on its caster. */
export const reflectsMensSpells = (): Ability => ({ name: REFLECTS_MENS_SPELLS });

/** The bodies a man has while he is in his own shape: a human's, an elf's, a gargoyle's. */
const MENS_BODIES: ReadonlySet<number> = new Set([400, 605, 666]);

/** Whether a creature's own nature turns this caster's spell back on them. */
export function reflectsBack(target: Being, caster: Being): boolean {
  if (target.isPlayer) return false;
  const abilities = target.natural?.abilities ?? [];
  if (abilities.includes(REFLECTS_SPELLS)) return true;
  if (!abilities.includes(REFLECTS_MENS_SPELLS)) return false;
  return caster.isPlayer ? !caster.female && MENS_BODIES.has(caster.body) : !caster.female;
}

/** Sets the share of any spell's harm a creature takes from now on; nothing, or 1, for all of it. */
export function takesSpellHarm(self: Being, share: number | undefined): void {
  if (share === undefined || !(share >= 0) || share === 1) delete self.data[HARM_SHARE];
  else self.data[HARM_SHARE] = share;
}

/** The share of a spell's harm someone takes: all of it, unless a creature has said otherwise of itself. */
export function spellHarmShare(target: Being): number {
  const share = target.isPlayer ? undefined : target.data[HARM_SHARE];
  return typeof share === 'number' && share >= 0 ? share : 1;
}
