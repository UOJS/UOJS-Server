import type { Being, Weapon } from '@uojs/server/scripting';

/**
 * What fights with Mace Fighting but is no true mace, and how a mace wears out whoever it strikes.
 */

/** The staves, by graphic. */
export const STAVES: ReadonlySet<number> = new Set([
  0x0df0,
  0x0df1, // black staff
  0x0e81,
  0x0e82, // shepherd's crook
  0x0e89,
  0x0e8a, // quarter staff
  0x13f8,
  0x13f9, // gnarled staff
]);
const WANDS: ReadonlySet<number> = new Set([0x0df2, 0x0df3, 0x0df4, 0x0df5]);

/**
 * How much stamina a blow from what the attacker holds costs whoever it
 * strikes: three to five from a mace. In The Second Age that is anything that
 * fights with Mace Fighting (2 February 1999); from Renaissance only a true
 * mace (Publish 5 names them: not wands, staves or smiths' hammers); and from
 * Lord Blackthorn's Revenge's last days a staff again (Publish 16), but not a
 * wand, as in every era since. Nothing from any other weapon.
 */
function maceTires(attacker: Being, era: Being['engine']['era']): number {
  const held = attacker.inHands.find((thing) => thing.arms?.weapon !== undefined);
  if (held?.arms?.weapon?.skill !== 'Mace Fighting') return 0;
  if (era.atLeast('uor')) {
    if (WANDS.has(held.graphic)) return 0;
    if (STAVES.has(held.graphic) && !era.atLeast('lbr')) return 0;
  }
  return 3 + Math.floor(Math.random() * 3);
}

/** A blow has landed: from a mace, it tires whoever it struck, player or beast. */
export function tireWithMace(attacker: Being, target: Being, weapon: Weapon): void {
  if (weapon.ranged || target.dead || target.gone || target.stam <= 0) return;
  const tired = maceTires(attacker, attacker.engine.era);
  if (tired > 0) target.setStam(target.stam - tired);
}
