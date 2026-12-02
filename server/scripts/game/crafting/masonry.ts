import { item, type ItemKind, type Thing } from '@uojs/server/scripting';
import { METALS, graniteKind } from './_materials.ts';

/**
 * Masonry's things, from Lord Blackthorn's Revenge's last days (Publish 16)
 * on: granite and what a mason makes of it (the books of stone and of stone
 * mining are game/skills/specialization-books.ts). The mallet
 * and chisel that opens a mason's list is the plain tool of its look
 * (craft-tool.ts).
 *
 * - High quality granite is dug from a vein, as well as its ore, by a
 *   grandmaster miner who has read "Mining For Quality Stone" and set the
 *   pickaxe or shovel to it (game/crafting/gathering.ts): plain from an iron
 *   vein, and of the vein's colour from a coloured one. Ten stones a piece,
 *   and one from Mondain's Legacy on.
 * - What is carved of it takes the granite's colour: the vase and the large
 *   vase, the stone chair, the small statues facing south, north and east
 *   (ten stones each) and the pegasus statuette, and from Samurai Empire on
 *   the small urn and the small tower sculpture. The stone tables are deeds,
 *   placed in a house as its add-ons (game/housing/addons.ts), and so are
 *   Mondain's Legacy's two stone anvils, which are made from their recipe
 *   scrolls.
 */

const GRANITE = 0x1779;
/** A piece of granite weighs ten stones, and one from Mondain's Legacy on. */
const weighGranite = (piece: Thing): void =>
  piece.set('weight', piece.engine.era.atLeast('ml') ? 1 : 10);

const granite: ItemKind[] = [
  item('granite', {
    name: 'high quality granite',
    graphic: GRANITE,
    since: 'lbr',
    onCreate: weighGranite,
  }),
  ...METALS.map((metal) =>
    item(graniteKind(metal.name), {
      name: `${metal.name} high quality granite`,
      graphic: GRANITE,
      hue: metal.hue,
      since: 'lbr',
      onCreate: weighGranite,
    }),
  ),
];

/** What a mason carves: its name, its look and the other ways it may be turned, its weight where its look says otherwise, and the expansion that brought it if it was later. */
const STONEWORK: readonly (readonly [string, number, readonly number[], number?, 'se'?])[] = [
  ['vase', 0x0b46, []],
  ['large vase', 0x0b45, []],
  ['stone chair', 0x1218, [0x1219, 0x121a, 0x121b]],
  ['statue south', 0x139a, [], 10],
  ['statue north', 0x139b, [], 10],
  ['statue east', 0x139c, [], 10],
  ['pegasus statuette', 0x139d, [], 1],
  ['small urn', 0x241c, [], undefined, 'se'],
  ['small tower sculpture', 0x241a, [], undefined, 'se'],
];
/** The client's words for the small statues, which it calls by the way they face. */
const STATUE_NAMES: Readonly<Record<string, string>> = {
  'statue south': 'small statue (south)',
  'statue north': 'small statue (north)',
  'statue east': 'small statue (east)',
};

const stonework: ItemKind[] = STONEWORK.map(([name, graphic, also, weight, since]) =>
  item(name, {
    name: STATUE_NAMES[name] ?? name,
    graphic,
    ...(also.length > 0 ? { alsoGraphics: also } : {}),
    since: since ?? 'lbr',
    ...(weight !== undefined ? { onCreate: (thing) => thing.set('weight', weight) } : {}),
  }),
);

export default [...granite, ...stonework];
