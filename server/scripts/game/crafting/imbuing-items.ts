import { item, type ItemKind, type Thing } from '@uojs/server/scripting';

/**
 * Imbuing's ingredients, from Stygian Abyss on (game/crafting/imbuing.ts),
 * each its own kind by the client's words for it:
 *
 * - The basic ingredients a thing unravels into: magical residue, enchanted
 *   essence and relic fragments.
 * - The gargoyles' eleven essences, one look in eleven colours (achievement,
 *   balance, control, diligence, direction, feeling, order, passion,
 *   persistence, precision, singularity): what the Abyss's mini-champions'
 *   creatures carry.
 * - The special ingredients that share a look with something else: a boura's
 *   pelt (a slug's congealed acid looks the same) and a reflective wolf eye
 *   (as a slith's eye does). The rest (seed of renewal, crystal shards, void
 *   orbs and the like) are each the only thing of their look, and are known
 *   by it.
 * - Fey wings (a fairy dragon's in the Abyss) and lodestone (the Cavern of
 *   the Discarded's ratmen's): the expansion's, among its ingredients to
 *   look at, with no use in its years ("Fey Wings, ... Lodestone ... have no
 *   current use", the game's developers, 2012).
 * - The imbuing bags Ter Mur's quests give: a meager one holds one of a
 *   slith's tongue, goblin blood, a reflective wolf eye or raptor teeth; an
 *   average one a spider's carapace or silver snake skin; a valuable one
 *   undying flesh or a daemon's claw. The meager one has no words of its own
 *   in the client (its quest names it in words, and 1112994 is the dusty
 *   museum bag's), so it is named in words.
 */

/** A thing of Imbuing's named by its client's words: its number, look and colour. */
const named = (kind: string, cliloc: number, graphic: number, hue?: number): ItemKind =>
  item(kind, {
    graphic,
    ...(hue !== undefined ? { hue } : {}),
    since: 'sa',
    onCreate(thing) {
      thing.set('cliloc', cliloc);
    },
  });

/** The eleven essences: each its words and colour. */
export const ESSENCES: readonly (readonly [kind: string, cliloc: number, hue: number])[] = [
  ['essence achievement', 1113325, 1724],
  ['essence balance', 1113324, 1268],
  ['essence control', 1113340, 1165],
  ['essence diligence', 1113338, 1166],
  ['essence direction', 1113328, 1156],
  ['essence feeling', 1113339, 455],
  ['essence order', 1113342, 1153],
  ['essence passion', 1113326, 1161],
  ['essence persistence', 1113343, 37],
  ['essence precision', 1113327, 1158],
  ['essence singularity', 1113341, 1109],
];

const ESSENCE_LOOK = 0x571c;

const basics: ItemKind[] = [
  named('magical residue', 1031697, 0x2db1),
  named('enchanted essence', 1031698, 0x2db2),
  named('relic fragment', 1031699, 0x2db3),
];
const essences = ESSENCES.map(([kind, cliloc, hue]) => named(kind, cliloc, ESSENCE_LOOK, hue));
const specials: ItemKind[] = [
  named('boura pelt', 1113355, 0x5742),
  named('reflective wolf eye', 1113362, 0x5749),
  // Of Stygian Abyss's and among its ingredients to look at, but of no use yet in its years.
  named('fey wings', 1113332, 0x5726),
  named('lodestone', 1113348, 0x5739),
];

/** What each imbuing bag may hold, one of them. */
export const IMBUING_BAGS: Readonly<
  Record<string, readonly [name: number | string, holds: readonly string[]]>
> = {
  'meager imbuing bag': [
    'Meager Imbuing Bag',
    ['slith tongue', 'goblin blood', 'reflective wolf eye', 'raptor teeth'],
  ],
  'average imbuing bag': [1113768, ['spider carapace', 'silver snake skin']],
  'valuable imbuing bag': [1113769, ['undying flesh', 'daemon claw']],
};

const bags = Object.entries(IMBUING_BAGS).map(([kind, [name, holds]]) =>
  item(kind, {
    ...(typeof name === 'string' ? { name } : {}),
    graphic: 0x0e76,
    since: 'sa',
    onCreate(bag: Thing) {
      if (typeof name === 'number') bag.set('cliloc', name);
      bag.add(holds[Math.floor(Math.random() * holds.length)]!, 1);
    },
  }),
);

export default [...basics, ...essences, ...specials, ...bags];
