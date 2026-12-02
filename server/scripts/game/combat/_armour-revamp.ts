import type { Being } from '@uojs/server/scripting';
import { propertiesOf, propertyOf } from '../items/_properties.ts';

/**
 * What armour does of itself, beside its rating and properties, from High
 * Seas' Publish 81 (16 April 2013), which revamped armour:
 *
 * - Up to five pieces worn lessen the stamina lost to a wound, those that
 *   lessen it most first: plate, ring, chain and dragon armour by a whole
 *   share each, studded leather, stone, bone and woodland armour by half a
 *   share, leather by a tenth. The stamina a wound costs is divided by one
 *   and the shares.
 * - Up to five pieces of armour that gets in the way of meditation lower the
 *   mana everything costs, beyond Lower Mana Cost's cap of forty: plate,
 *   ring, chain and dragon armour by 1% a piece, studded leather, stone and
 *   bone armour by 3%. Not a piece with Mage Armor, woodland armour, nor a
 *   shield.
 *
 * Left out, as the notes give no numbers for them: what jewellery gives
 * ("the same as Publish 80") and the human's Tough.
 *
 * Not a script itself: a file whose name begins with an underscore is a
 * helper for the scripts beside it.
 */

/** The shield's layer (the second hand), which is no piece of armour here. */
const SHIELD_LAYER = 2;

const STAMINA: Readonly<Record<string, number>> = {
  Plate: 1,
  Ringmail: 1,
  Chainmail: 1,
  Dragon: 1,
  Studded: 0.5,
  Stone: 0.5,
  Bone: 0.5,
  Wood: 0.5,
  Leather: 0.1,
};

const MANA: Readonly<Record<string, number>> = {
  Plate: 1,
  Ringmail: 1,
  Chainmail: 1,
  Dragon: 1,
  Studded: 3,
  Stone: 3,
  Bone: 3,
};

/** The pieces of armour someone wears, by material, and whether each has Mage Armor. */
function piecesOf(who: Being): { material: string; mage: boolean }[] {
  const pieces: { material: string; mage: boolean }[] = [];
  for (const { thing, layer } of who.worn()) {
    if (layer === SHIELD_LAYER) continue;
    const material = who.engine.armourMaterial(thing.graphic);
    if (material) pieces.push({ material, mage: (propertiesOf(thing)['mageArmour'] ?? 0) > 0 });
  }
  return pieces;
}

/** The five greatest of some shares, summed. */
const bestFive = (shares: number[]): number =>
  shares
    .sort((a, b) => b - a)
    .slice(0, 5)
    .reduce((sum, share) => sum + share, 0);

/** What someone's armour lessens a wound's cost in stamina by: the cost is divided by one and this. Nothing before High Seas. */
export function staminaLossReduction(who: Being): number {
  if (!who.engine.era.atLeast('hs')) return 0;
  return bestFive(piecesOf(who).map((piece) => STAMINA[piece.material] ?? 0));
}

/** What someone's armour takes off the mana everything costs, in per cent, beyond Lower Mana Cost's cap. Nothing before High Seas. */
export function armourLowerManaCost(who: Being): number {
  if (!who.engine.era.atLeast('hs')) return 0;
  return bestFive(
    piecesOf(who)
      .filter((piece) => !piece.mage)
      .map((piece) => MANA[piece.material] ?? 0),
  );
}

/** Someone's Lower Mana Cost in all, in per cent: what is worn, at most forty, and from High Seas what their armour gives beyond it. */
export const lowerManaCostOf = (who: Being): number =>
  Math.max(0, Math.min(40, propertyOf(who, 'lowerManaCost'))) + armourLowerManaCost(who);
