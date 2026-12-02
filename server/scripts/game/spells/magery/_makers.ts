import type { Being, Casting, ResistKind, SpellScript, Stat } from '@uojs/server/scripting';
import { layField, type FieldKind } from '../../magic/fields.ts';
import { buffIcons } from '../../combat/_buff-icons.ts';

/**
 * What many spells have in common, written once: a bolt thrown at someone, a
 * blessing, a curse, a storm over a spot. Not scripts themselves (files that
 * begin with an underscore are not read as scripts); the spells beside this
 * are made with them.
 *
 * The numbers are the pre-AOS ones, and beside them, where Age of
 * Shadows changed them, that era's. Damage is written as the game writes its
 * dice: `[from, count]` is a whole number starting at `from`, one of `count`
 * in a row, so [10, 7] is 10 to 16. From Age of Shadows on a spell's harm is
 * also of a kind (fire, cold, energy and the like), which the target's
 * resistances reduce.
 */

/** A spell's numbers from Age of Shadows on: its dice, and what its harm is made of. */
export interface AosHarm {
  damage: readonly [from: number, count: number];
  kinds: Partial<Record<ResistKind, number>>;
}

/** Whether a spell is cast in Age of Shadows or after. */
export const aos = (caster: Being): boolean => caster.engine.era.atLeast('aos');
export const dice = (from: number, count: number): number =>
  from + Math.floor(Math.random() * count);

type Cast = SpellScript['cast'];
export const ALL_STATS: readonly Stat[] = ['str', 'dex', 'int'];

/** A spell that throws damage at one target: seen to fly at them, or to burst on them, or as a bolt from the sky. */
export function bolt(
  damage: readonly [from: number, count: number],
  look: { effect: number; speed?: number; sound: number; lightning?: boolean; onTarget?: boolean },
  options: {
    delayed?: boolean;
    resisted?: number;
    scale?: (caster: Being, target: Being) => number;
  } = {},
  later?: AosHarm,
): Cast {
  return (caster, { being, reflectedBy }, magic) => {
    if (!being) return;
    if (look.lightning) magic.lightning(being, look.sound);
    else if (look.onTarget) magic.glow(being, look.effect, 10, 15, look.sound);
    // Turned back by a ward, it is seen to fly from whoever's ward it was.
    else magic.fly(reflectedBy ?? caster, being, look.effect, look.speed ?? 7, look.sound);
    const scale = options.scale?.(caster, being) ?? 1;
    if (later && aos(caster))
      magic.strike(being, dice(later.damage[0], later.damage[1]) * scale, {
        ...(options.delayed ? { delayed: true } : {}),
        kinds: later.kinds,
      });
    else magic.strike(being, dice(damage[0], damage[1]) * scale, options);
  };
}

/** A spell that mends: so much for each point of the caster's Magery, and a little more by luck; from Age of Shadows on, its own numbers if it has them. */
export const heal =
  (
    perMagery: number,
    most: number,
    sound: number,
    later?: { perMagery: number; most: number },
  ): Cast =>
  (caster, { being }, magic) => {
    const [per, luck] = later && aos(caster) ? [later.perMagery, later.most] : [perMagery, most];
    if (being) magic.heal(being, Math.floor(magic.magery * per) + dice(1, luck), sound);
  };

/**
 * Nobody is healed by magic while poison is in them (it must be cured
 * first), nor while mortally wounded; and the raised dead are not alive to
 * be healed. Said before anything is spent.
 */
export const notWhilePoisoned: NonNullable<SpellScript['canTarget']> = (caster, { being }) => {
  if (!being) return undefined;
  if (being.data['animated'] === true) return 'You cannot heal that which is not alive.'; // 1061654
  const wounded =
    caster.engine.service<{ wounded(who: Being): boolean }>('weapon-abilities')?.wounded(being) ===
    true;
  return being.poisoned || wounded
    ? being.is(caster)
      ? 'You cannot heal yourself in your current state.' // 1005000
      : 'You cannot heal that target in their current state.'
    : undefined;
};

export const bless =
  (stats: readonly Stat[], effect: number, sound: number): Cast =>
  (_caster, { being }, magic) => {
    if (being) magic.bless(being, stats, { effect, sound });
  };

export const curse =
  (stats: readonly Stat[], effect: number, sound: number): Cast =>
  (_caster, { being }, magic) => {
    if (being) magic.curse(being, stats, { effect, sound });
  };

/**
 * A spell that strikes everyone around a spot, splitting its force among
 * them. From Age of Shadows on it is 52 to 56 of its kind of harm, and only
 * split when more than two are caught: twice the force, shared out.
 */
export const storm =
  (
    look: (magic: Casting, caster: Being, struck: Being) => void,
    kinds: Partial<Record<ResistKind, number>>,
  ): Cast =>
  (caster, { spot }, magic) => {
    if (!spot) return;
    const caught = magic.around(spot, 2);
    for (const one of caught) {
      const struck = magic.reflected(one);
      look(magic, caster, struck);
      if (aos(caster)) {
        const force = dice(52, 5);
        magic.strike(struck, caught.length > 2 ? (force * 2) / caught.length : force, {
          delayed: true,
          kinds,
        });
      } else
        magic.strike(struck, dice(27, 22) / Math.max(1, caught.length), {
          delayed: true,
          resisted: 0.5,
        });
    }
  };

/** A spell that lays a field across the spot it is cast at. What a field is and does is in game/magic/fields.ts. */
export const field =
  (kind: FieldKind): Cast =>
  (caster, { spot }) => {
    if (spot) layField(caster, spot, kind);
  };

/** A ward is not taken on over another. */
export const noOtherWard: NonNullable<SpellScript['canCast']> = (_caster, magic) =>
  magic.wardProblem();

/**
 * Protection as it is from Age of Shadows on: on until cast again, it lowers
 * physical resistance by fifteen (less a twentieth of the caster's
 * Inscription, up to fifteen) and Resisting Spells by thirty-five (less the
 * same, up to thirty-five), and in return no blow breaks a spell and casting
 * is two steps slower. `onlyOn` is for Arch Protection, which never takes it
 * off. True if it is now on.
 */
export function toggleProtection(
  caster: Being,
  target: Being,
  magic: Casting,
  onlyOn = false,
): boolean {
  if (target.resistMod('protection')) {
    if (onlyOn) return true;
    target.setResistMod('protection', undefined);
    target.setSkillMod('protection', 'Resisting Spells', undefined);
    magic.glow(target, 0x375a, 9, 20, 0x1ed);
    buffIcons(target)?.hide(target, 'protection', 'arch protection');
    return false;
  }
  const inscription = Math.trunc(caster.skill('Inscription') / 20);
  const physical = -15 + Math.min(inscription, 15);
  const resisting = -35 + Math.min(inscription, 35);
  target.setResistMod('protection', { physical });
  target.setSkillMod('protection', 'Resisting Spells', resisting);
  magic.glow(target, 0x375a, 9, 20, 0x1e9);
  // Its icon, from Mondain's Legacy on, Arch Protection's own when that put it on: what it costs in physical resistance and Resisting Spells.
  buffIcons(target)?.show(target, onlyOn ? 'arch protection' : 'protection', {
    args: [physical, resisting],
  });
  return true;
}
