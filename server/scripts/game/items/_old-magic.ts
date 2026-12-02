import type { Thing } from '@uojs/server/scripting';

/**
 * The magic of weapons and armour before Age of Shadows: each a level from one to five, kept on the thing as
 * `oldMagic` ({ damage, accuracy, durability, protection }), and whether it
 * has been identified (`identified`).
 *
 * A weapon's damage level adds two less one to each blow (ruin one,
 * vanquishing nine); its accuracy five points of its skill a level; its
 * durability, and an armour's, more condition (a fifth, a half, seven
 * tenths, all again, and more). An armour's protection adds ten and five a
 * level to its rating, which is kept as `armourBonus`.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts).
 */
export interface OldMagic {
  damage?: number;
  accuracy?: number;
  durability?: number;
  protection?: number;
}

export const DAMAGE_WORDS = ['ruin', 'might', 'force', 'power', 'vanquishing'] as const;
export const ACCURACY_WORDS = [
  'accurate',
  'surpassingly accurate',
  'eminently accurate',
  'exceedingly accurate',
  'supremely accurate',
] as const;
export const DURABILITY_WORDS = [
  'durable',
  'substantial',
  'massive',
  'fortified',
  'indestructible',
] as const;
export const PROTECTION_WORDS = [
  'defense',
  'guarding',
  'hardening',
  'fortification',
  'invulnerability',
] as const;
/** Per cent more condition, by durability level. */
const DURABILITY_BONUS = [0, 20, 50, 70, 100, 120];

export const oldMagicOf = (thing: Thing | undefined): OldMagic =>
  (thing?.data['oldMagic'] as OldMagic | undefined) ?? {};
/** What a weapon's damage level adds to each blow, before it is scaled. */
export const oldDamageBonus = (thing: Thing | undefined): number => {
  const level = oldMagicOf(thing).damage ?? 0;
  return level > 0 ? level * 2 - 1 : 0;
};
/** What a weapon's accuracy adds to its wielder's skill with it. */
export const oldAccuracyBonus = (thing: Thing | undefined): number =>
  (oldMagicOf(thing).accuracy ?? 0) * 5;
/** Per cent more condition a thing has by its durability. */
export const oldDurabilityBonus = (thing: Thing | undefined): number =>
  DURABILITY_BONUS[oldMagicOf(thing).durability ?? 0] ?? 0;
/** What armour's protection adds to its rating. */
export const oldProtectionBonus = (level: number): number => (level > 0 ? 10 + 5 * level : 0);
