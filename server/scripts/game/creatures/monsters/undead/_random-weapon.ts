import type { Creature, Thing } from '@uojs/server/scripting';

/**
 * A plain weapon of any sort the world knows (not a bow or crossbow), at random, put in a body:
 * what bogles, ghouls and spectral spellbinders carry.
 *
 * Not a script itself: a file whose name begins with an underscore is a helper for the scripts
 * beside it.
 */
export function randomWeapon(self: Creature, corpse: Thing | undefined): void {
  const weapons = self.engine.armsGraphics().weapons;
  if (!corpse || weapons.length === 0) return;
  corpse.add(weapons[Math.floor(Math.random() * weapons.length)]!, 1);
}
