import type { Being, EraInfo } from '@uojs/server/scripting';

/**
 * How much Spell Damage Increase counts between players.
 *
 * From Samurai Empire on, no more than 15%. From Publish 71 (21 July 2011, in
 * High Seas' years) a player who keeps to one school of spells may have 30%:
 * one with no more than 30 points (with what is worn) in any of the other
 * main skills, which are Magery, Necromancy, Mysticism, Ninjitsu, Bushido,
 * Animal Taming, Musicianship, Chivalry and Spellweaving. The rest keep 15%.
 *
 * From Time of Legends' Publish 96 (9 February 2017): "Increased PvP spell
 * damage increase cap to 20%", "Focus spec spell damage increase cap reduced
 * from 30% to 25%", and "Added Parry to focus spec restriction list".
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */
export const MAIN_SKILLS = [
  'Magery',
  'Necromancy',
  'Mysticism',
  'Ninjitsu',
  'Bushido',
  'Animal Taming',
  'Musicianship',
  'Chivalry',
  'Spellweaving',
] as const;

/** Time of Legends' main skills: Parrying among them. */
export const TOL_MAIN_SKILLS = [...MAIN_SKILLS, 'Parrying'] as const;

/** Whether someone keeps to the one school: no more than 30 points in any other main skill (Parrying one of them from Time of Legends). */
export const focusedOn = (caster: Being, school: string, era?: EraInfo): boolean =>
  (era?.atLeast('tol') ? TOL_MAIN_SKILLS : MAIN_SKILLS).every(
    (skill) => skill === school || caster.skill(skill) <= 30,
  );

/** The most Spell Damage Increase that counts from one player against another, for a spell of this school. */
export const pvpSpellDamageCap = (era: EraInfo, caster: Being, school: string): number => {
  if (!era.atLeast('hs')) return 15;
  const tol = era.atLeast('tol');
  if (focusedOn(caster, school, era)) return tol ? 25 : 30;
  return tol ? 20 : 15;
};

/** A caster's Spell Damage Increase as it counts against this target: held to the cap between players from Samurai Empire on. */
export function spellDamageAgainst(
  era: EraInfo,
  caster: Being,
  target: Being,
  school: string,
  sdi: number,
): number {
  if (!era.atLeast('se') || !caster.isPlayer || !target.isPlayer) return sdi;
  return Math.min(sdi, pvpSpellDamageCap(era, caster, school));
}
