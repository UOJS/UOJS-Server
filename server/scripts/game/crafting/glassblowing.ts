import { item, type ItemKind, type Thing } from '@uojs/server/scripting';
import type { Crafting } from './crafting.ts';

/**
 * Glassblowing's things, from Lord Blackthorn's Revenge's last days
 * (Publish 16) on: the blowpipe, sand and what a glassblower makes of it
 * (the books of glass and of sand are game/skills/specialization-books.ts).
 *
 * - A blowpipe is a quarter staff to look at, in a dark iron's colour:
 *   used, it opens the glassblower's list (game/crafting/crafting.ts), within
 *   two paces of a forge, to one who has learnt the trade from its book. It
 *   is no weapon for its look: one who holds it fights bare-handed.
 * - Sand is dug from the shores and the desert by a grandmaster miner who
 *   has read "Finding Glass-Quality Sand" (game/crafting/gathering.ts): a pile
 *   of it in the look it always had, and from Stygian Abyss on in the look
 *   its client drew for it, pale.
 * - What is blown of it: bottles, as many as there is sand for; small,
 *   medium, curved, long and large flasks, the bubbling blue, purple and red
 *   ones, racks of empty and of full vials and the spinning hourglass; and
 *   from Mondain's Legacy on the hollow prism. Each is only what it looks
 *   like: a thing for a house.
 */

const crafting = (thing: Thing): Crafting | undefined => thing.engine.service<Crafting>('crafting');

const blowpipe = item('blowpipe', {
  name: 'blow pipe',
  graphic: 0x0e8a,
  alsoGraphics: [0x0e89],
  hue: 0x3b9,
  // A tool, not a quarter staff: held, it is bare hands.
  weapon: false,
  since: 'lbr',
  onUse(pipe, by) {
    crafting(pipe)?.open(by, pipe);
  },
});

/** The look sand was drawn again in for Stygian Abyss's client, and its colour. */
const NEW_SAND = 0x423a;
const NEW_SAND_HUE = 2413;

const sand = item('sand', {
  name: 'sand',
  graphic: 0x11ea,
  alsoGraphics: [0x11eb, NEW_SAND],
  since: 'lbr',
  onCreate(pile) {
    if (!pile.engine.era.atLeast('sa')) return;
    pile.engine.setGraphic(pile, NEW_SAND);
    pile.setHue(NEW_SAND_HUE);
    // In its new look it piles, ten to the stone.
    pile.set('weight', 0.1);
  },
});

/** What a glassblower makes: its name, its look and the other ways it may be turned, and the expansion that brought it if it was later. */
const GLASSWARE: readonly (readonly [string, number, readonly number[], 'ml'?])[] = [
  ['small flask', 0x182e, [0x182f, 0x1830, 0x1831]],
  ['medium flask', 0x182a, [0x182b, 0x182c, 0x182d]],
  ['curved flask', 0x1832, [0x1833, 0x1834, 0x1835, 0x1836, 0x1837]],
  ['long flask', 0x1838, [0x1839, 0x183a]],
  ['large flask', 0x183b, [0x183c, 0x183d]],
  ['bubbling blue flask', 0x1844, []],
  ['bubbling purple flask', 0x1841, []],
  ['bubbling red flask', 0x183e, []],
  ['empty vials', 0x185b, [0x185c]],
  ['full vials', 0x185d, [0x185e]],
  ['spinning hourglass', 0x1810, [0x1811]],
  ['hollow prism', 0x2f5d, [], 'ml'],
];

const glassware: ItemKind[] = GLASSWARE.map(([name, graphic, also, since]) =>
  item(name, {
    name,
    graphic,
    ...(also.length > 0 ? { alsoGraphics: also } : {}),
    since: since ?? 'lbr',
  }),
);

export default [blowpipe, sand, ...glassware];
