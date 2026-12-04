/**
 * What a smith, a tailor and a tanner standing on Ter Mur sell and buy, from
 * Stygian Abyss on, in place of their own wares (which they do not keep
 * there): the gargoyles' metal and tools, their plate and stone armour and
 * their weapons; their cloth, robes and cloth armour; their leather armour,
 * bags and leather. Each ware by its graphic: what one costs, then what the
 * shopkeeper pays for one. And what a tinker on Ter Mur, a gargoyle, sells
 * besides its own: the aud-char and "Making valuables with Basket Weaving",
 * each by its kind (the book shares its look with the masonry book). Its
 * statuette engraving tool is every tinker's from Publish 53 (June 2008,
 * Mondain's Legacy): it is on the tinker's list (_tinker-wares.ts).
 *
 * The gargish versions of the human weapons came with Publish 66 (May 2010),
 * within Stygian Abyss's years. The tanner sells the taxidermy kit on Ter Mur
 * too. The smith sells "Mining for Quality Gems" (game/skills/specializations.ts)
 * by its kind, as the tinker its basket weaving book.
 *
 * Not a script itself (files that begin with an underscore are not read as
 * scripts): the shopkeepers beside it add these.
 */

/** Ter Mur's map. */
export const TER_MUR = 5;

const termur = (item: number, price: number, buys?: number) =>
  ({
    item,
    price,
    ...(buys !== undefined ? { buys } : {}),
    since: 'sa',
    map: TER_MUR,
  }) as const;

/** A shopkeeper's own wares, kept off its shelves on Ter Mur, where it sells the gargoyles' in their place. */
export const offTerMur = <W extends object>(wares: readonly W[]): (W & { notOn: number })[] =>
  wares.map((one) => ({ ...one, notOn: TER_MUR }));

/** A ware of Ter Mur's by its kind's name, where a graphic would not say which thing it is. */
const termurKind = (item: string, price: number) =>
  ({ item, price, since: 'sa', map: TER_MUR }) as const;

export const STYGIAN_WARES = {
  /** The gargoyle tinker's, beside its own wares. */
  tinker: [termurKind('aud char', 33), termurKind('basket weaving book', 10625)],
  /** The smith's metal and tongs, and "Mining for Quality Gems". */
  smith: [
    termur(0x1bf2, 9, 4), // iron ingot
    termur(0x0fbb, 13, 7), // tongs
    termurKind('gem mining book', 10625),
  ],
  /** The gargoyles' plate and stone armour, the smith's. */
  armour: [
    termur(0x307, 363, 181), // female gargish plate arms
    termur(0x308, 328, 164), // gargish plate arms
    termur(0x309, 481, 240), // female gargish plate chest
    termur(0x30a, 462, 231), // gargish plate chest
    termur(0x30b, 338, 169), // female gargish plate kilt
    termur(0x30c, 370, 185), // gargish plate kilt
    termur(0x30d, 372, 186), // female gargish plate legs
    termur(0x30e, 355, 177), // gargish plate legs
    termur(0x283, 116, 58), // female gargish stone arms
    termur(0x284, 121, 60), // gargish stone arms
    termur(0x285, 135, 67), // female gargish stone chest
    termur(0x286, 142, 71), // gargish stone chest
    termur(0x287, 135, 67), // female gargish stone kilt
    termur(0x288, 132, 66), // gargish stone kilt
    termur(0x289, 116, 58), // female gargish stone legs
    termur(0x28a, 113, 56), // gargish stone legs
  ],
  /** The gargoyles' weapons, the smith's. */
  weapons: [
    termur(0x8fd, 83, 41), // dual short axes
    termur(0x8fe, 47, 23), // bloodblade
    termur(0x8ff, 28, 14), // boomerang
    termur(0x901, 47, 23), // cyclone
    termur(0x902, 20, 10), // gargish dagger
    termur(0x903, 62, 31), // disc mace
    termur(0x905, 11, 5), // glass staff
    termur(0x906, 30, 15), // serpentstone staff
    termur(0x907, 57, 28), // shortblade
    termur(0x90a, 68, 34), // soul glaive
    termur(0x908, 63, 31), // gargish talwar
    termur(0x90c, 28, 14), // glass sword
    termur(0x48ae, 8, 4), // gargish cleaver
    termur(0x48b0, 22, 11), // gargish battle axe
    termur(0x48b2, 23, 11), // gargish axe
    termur(0x48b4, 47, 23), // gargish bardiche
    termur(0x48b6, 8, 4), // gargish butcher knife
    termur(0x48b8, 11, 5), // gargish gnarled staff
    termur(0x48ba, 17, 8), // gargish katana
    termur(0x48bc, 15, 7), // gargish kryss
    termur(0x48be, 15, 7), // gargish war fork
    termur(0x48c0, 16, 8), // gargish war hammer
    termur(0x48c2, 13, 6), // gargish maul
    termur(0x48c4, 31, 15), // gargish scythe
    termur(0x48c6, 30, 15), // gargish bone harvester
    termur(0x48c8, 31, 15), // gargish pike
    termur(0x48ca, 40, 20), // gargish lance
    termur(0x48cc, 23, 11), // gargish tessen
    termur(0x48ce, 18, 9), // gargish tekagi
    termur(0x48d0, 23, 11), // gargish daisho
  ],
  /** The tailor's: cloth and its tools, the gargoyles' robes and cloth armour. */
  tailor: [
    termur(0x0df9, 102, 51), // cotton
    termur(0x0df8, 62, 31), // wool
    termur(0x1a9c, 102, 51), // flax
    termur(0x0fa0, 18, 9), // spool of thread
    termur(0x0f9d, 3, 1), // sewing kit
    termur(0x0f9f, 11, 6), // scissors
    termur(0x0fab, 8, 4), // dye tub
    termur(0x0fa9, 8, 4), // dyes
    termur(0x4000, 32, 16), // gargish robe
    termur(0x4002, 46, 23), // gargish fancy robe
    termur(0x403, 62, 30), // female gargish cloth arms
    termur(0x404, 61, 30), // gargish cloth arms
    termur(0x405, 83, 40), // female gargish cloth chest
    termur(0x406, 78, 42), // gargish cloth chest
    termur(0x409, 71, 30), // female gargish cloth legs
    termur(0x40a, 66, 32), // gargish cloth legs
    termur(0x407, 57, 30), // female gargish cloth kilt
    termur(0x408, 56, 32), // gargish cloth kilt
  ],
  /** The tanner's: bags and leather, and the gargoyles' leather armour. */
  tanner: [
    termur(0x0e76, 6, 3), // bag
    termur(0x0e79, 6, 3), // pouch
    termur(0x09b2, 15, 7), // backpack
    termur(0x1081, 6, 5), // leather
    termur(0x902, 20, 10), // gargish dagger
    termur(0x301, 73, 42), // female gargish leather arms
    termur(0x302, 80, 41), // gargish leather arms
    termur(0x303, 77, 44), // female gargish leather chest
    termur(0x304, 77, 38), // gargish leather chest
    termur(0x310, 92, 46), // female gargish leather kilt
    termur(0x311, 85, 48), // gargish leather kilt
    termur(0x305, 67, 34), // gargish leather legs
    { ...termurKind('taxidermy kit', 100000), stock: 20 }, // a taxidermy kit (game/items/)
  ],
};
