import type { EraKey } from './eras.ts';

/**
 * What shopkeepers sell and buy.
 *
 * A shop is a list of things by name: a plain item the server knows by that
 * name (item-names.ts), or a scripted kind (scripting/), which comes first
 * where both exist, or a graphic where only one kind of thing has it. Each
 * shopkeeper's list is the game's whole list for its trade, with its prices,
 * less only what this server has no item for; a ware of a later expansion
 * says so (`since`), and one sold only before one (`until`).
 *
 * `buys` is what the vendor pays a player for one, where it buys them at all.
 * It is a price in its own right, not a share of the selling price: the
 * tables set each one by hand, usually near half.
 *
 * A scripted creature keeps a shop by listing `sells` in its script, in the
 * same form.
 */

/** One line of a shop. */
export interface Ware {
  /** What it is, by name ("dagger", "healing potion"), or by graphic as the game's lists have it. */
  item: string | number;
  /** Its colour, for a ware known by its graphic. */
  hue?: number;
  /** What a player pays for one. */
  price: number;
  /** What the vendor pays a player for one; left out if it does not buy them. */
  buys?: number;
  /** How many the vendor has when fully stocked; twenty if not said. */
  stock?: number;
  /** The expansion that brought it: not on the shelves before it. */
  since?: EraKey;
  /** The expansion that took it off the shelves (not including that one). */
  until?: EraKey;
  /** For a creature sold as a pet (an animal trainer's horse): the graphic it is shown by in the shop, its figurine. */
  shows?: number;
  /** Only on the shelves of a vendor standing on this map: Tokuno's wares (map 4) (Tokuno's shopkeepers). */
  map?: number;
  /** Not on the shelves of a vendor standing on this map: a Ter Mur shopkeeper's own wares (map 5), which it sells the gargoyles' in place of */
  notOn?: number;
}

export interface VendorDefinition {
  sells: readonly Ware[];
  /** Things it buys but does not sell, by name, with what it pays for one. */
  alsoBuys?: Readonly<Record<string, number>>;
  /** Things it buys but does not sell, by graphic, as the game's lists have them. */
  alsoBuysGraphics?: readonly { graphic: number; price: number; since?: EraKey; until?: EraKey }[];
}

export const DEFAULT_STOCK = 20;
