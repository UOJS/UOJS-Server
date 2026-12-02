import { item, type ItemScript, type Thing, type TooltipLine } from '@uojs/server/scripting';

/**
 * The Community Collections' donation boxes, from Mondain's Legacy on: the
 * Vesper Museum's in the museum's cellar ("Please Contribute to the public
 * Museum of Vesper.") and the Moonglow Zoo's at the zoo's gate ("Donation
 * Box"), placed from the world's decoration on Felucca and Trammel
 * (game/world/decoration.ts). Double-clicked, a box opens its collection's
 * window; its tooltip says its tier, its points and the points still wanted
 * for its next tier (game/features/collections/index.ts does it all). It takes
 * nothing dropped on it: gifts go through its window, and the zoo's pets by
 * "transfer".
 */

interface Collections {
  open(who: unknown, keeper: Thing): void;
  tooltip(thing: Thing): TooltipLine[];
  boxMade(box: Thing): void;
}
const collections = (thing: Thing): Collections | undefined =>
  thing.engine.service<Collections>('collections');

const box = (graphic: number, cliloc: number): ItemScript => ({
  graphic,
  hue: 0x48d,
  since: 'ml',
  onCreate(thing) {
    thing.set('cliloc', cliloc);
    collections(thing)?.boxMade(thing);
  },
  onUse: (thing, by) => collections(thing)?.open(by, thing),
  onReceive: () => false,
  tooltip: (thing) => collections(thing)?.tooltip(thing) ?? [],
});

export default [
  item('vesper donation box', box(0xe7d, 1073407)),
  item('moonglow donation box', box(0x9aa, 1073436)),
];
