import { system, type Being } from '@uojs/server/scripting';

/**
 * The soul forges, from Stygian Abyss on: the gargoyles' forges, at which
 * items are altered into a gargoyle's (crafting.ts) and, with Imbuing, given
 * their properties and unravelled.
 *
 * A soul forge is any of its pieces standing near: the soul forge a
 * carpenter makes (a deed of 100 Carpentry, placed in a house as its
 * add-on, game/housing/addons.ts), the Royal City's and the Queen's (the world's
 * decoration of Ter Mur), each of sixteen pieces, and the small soul forge's
 * four. Which one it is goes by where it stands, as the game had it:
 *
 * - The Queen's, in her palace in the Royal City, is the best of them (six
 *   points in a hundred more for Imbuing), and only for those the Queen
 *   holds a noble ("You must rise to the rank of noble in the eyes of the
 *   Gargoyle Queen before her majesty will allow you to use this
 *   soulforge."), by the loyalty Ter Mur's people bear them (Queen's
 *   Loyalty, asked of the "queens-loyalty" system as `isNoble`). Where that
 *   system is not there, nobody is held a noble, and only staff use it.
 * - The Royal City's, anywhere else in the city, gives two in a hundred more.
 * - Any other gives nothing more.
 *
 * Publish 60's notes: "The soul forge in the Gargoyle City gives a slight
 * bonus, and the Queen's soul forge gives the highest bonus", and using the
 * Queen's "also requires Noble status".
 *
 * Offered to the rest of the game as "soul-forges": `near` (whether one
 * stands within so many paces) and `check` (which, what it adds, and whether
 * it may be used).
 */

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** The pieces of a soul forge: the Royal one's, the plain one's, and the small one's. */
export const SOUL_FORGE_PIECES: readonly number[] = [
  ...range(0x4263, 0x4272),
  ...range(0x4277, 0x4286),
  ...range(0x44c7, 0x44ca),
];

/** The Queen's palace on Ter Mur, where the region names none: the game's own bounds of it. */
const PALACE = { map: 5, x: 717, y: 3339, width: 68, height: 73 } as const;

/** Which soul forge someone stands by, what it adds to Imbuing, and why they may not use it. */
export interface SoulForgeCheck {
  /** Whether one stands near at all. */
  near: boolean;
  /** Which it is: the Queen's, the Royal City's, or any other. */
  forge?: 'queen' | 'royal city' | 'other';
  /** What it adds to the chance of Imbuing, from 0 to 1. */
  bonus: number;
  /** Why it may not be used, in the client's words: the Queen's to one not her noble. */
  refused?: number;
}

/** What this system offers under the name "soul-forges". */
export interface SoulForges {
  /** Whether a soul forge stands within so many paces of someone. */
  near(who: Being, range?: number): boolean;
  /** Which soul forge someone stands by, what it adds, and whether they may use it. */
  check(who: Being, range?: number): SoulForgeCheck;
}

interface QueensLoyalty {
  isNoble?(who: Being): boolean;
}

export default system(
  'soul-forges',
  ({ engine, provide, use }) => {
    const near = (who: Being, within = 2): boolean => {
      const about = new Set(
        engine.fixturesNear({ map: who.map, x: who.x, y: who.y, z: who.z }, within),
      );
      return SOUL_FORGE_PIECES.some((piece) => about.has(piece));
    };

    /** Whether someone stands in the Queen's palace: its region by name, or its bounds. */
    const inPalace = (who: Being): boolean =>
      engine.placeAt(who)?.name === "Queen's Palace" ||
      engine.areasAt(who).some((area) => area.name === "Queen's Palace") ||
      (who.map === PALACE.map &&
        who.x >= PALACE.x &&
        who.x < PALACE.x + PALACE.width &&
        who.y >= PALACE.y &&
        who.y < PALACE.y + PALACE.height);

    function check(who: Being, within = 2): SoulForgeCheck {
      if (!near(who, within)) return { near: false, bonus: 0 };
      if (inPalace(who)) {
        const noble = who.isStaff || use<QueensLoyalty>('queens-loyalty')?.isNoble?.(who) === true;
        return noble
          ? { near: true, forge: 'queen', bonus: 0.06 }
          : // You must rise to the rank of noble in the eyes of the Gargoyle Queen before her majesty will allow you to use this soulforge.
            { near: true, forge: 'queen', bonus: 0, refused: 1113736 };
      }
      if (engine.placeAt(who)?.name === 'Royal City')
        return { near: true, forge: 'royal city', bonus: 0.02 };
      return { near: true, forge: 'other', bonus: 0 };
    }

    provide('soul-forges', { near, check } satisfies SoulForges);
  },
  {
    about:
      "The soul forges: where things are altered into a gargoyle's, with the Queen's for her nobles and the Royal City's adding to Imbuing.",
    since: 'sa',
  },
);
