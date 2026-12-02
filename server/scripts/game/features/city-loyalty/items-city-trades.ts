import { item, type Being, type Thing, type TooltipLine } from '@uojs/server/scripting';
import { dressArtifact } from '../../items/_artifacts.ts';

/**
 * The things of City Trades and the trade orders, from High Seas on
 * (game/features/city-loyalty/city-trades.ts does what each does): a Minister of Trade's
 * donation crate and hitching post, the trade order crate, the mysterious
 * note that tells of Slim the Fence, the city books and shop signs the
 * ministers give, and Slim's own rewards.
 */

interface Own {
  crateReceive(crate: Thing, given: Thing, by: Being): boolean;
  crateTooltip(crate: Thing): TooltipLine[];
  crateDonate(crate: Thing, given: Thing, by: Being): boolean;
  usePost(post: Thing, by: Being): void;
  readNote(by: Being): void;
  readBook(book: Thing, by: Being): void;
  bookTooltip(book: Thing): TooltipLine[];
}
const own = (thing: Thing): Own | undefined => thing.engine.service<Own>('city-trades');

/** One of Slim's rarer rewards, named in the client's words. */
const slims = (
  key: string,
  graphic: number,
  cliloc: number,
  hue = 0,
  more: { weight?: number; properties?: Record<string, number> } = {},
) =>
  item(key, {
    graphic,
    since: 'hs',
    onCreate(thing) {
      dressArtifact(thing, {
        key,
        graphic,
        cliloc,
        hues: [hue],
        ...(more.properties ? { properties: more.properties } : {}),
      });
      if (more.weight !== undefined) thing.set('weight', more.weight);
      // The forged artwork is one of five paintings.
      if (key === 'forged artwork')
        thing.engine.setGraphic(thing, graphic + Math.floor(Math.random() * 5));
    },
  });

export default [
  item('city donation crate', {
    name: 'a donation crate',
    graphic: 0x0e3c,
    since: 'hs',
    onUse: (crate, by) => by.tellCliloc(1152928, undefined), // If you wish to donate to the City simply drop the items into the crate.
    onReceive: (crate, given, by) => own(crate)?.crateDonate(crate, given, by) ?? false,
  }),
  item('city hitching post', {
    name: 'a hitching post',
    graphic: 0x14e7,
    since: 'hs',
    onUse: (post, by) => own(post)?.usePost(post, by),
  }),
  item('trade order crate', {
    name: 'a trade order crate',
    graphic: 0x0e3c,
    alsoGraphics: [0x0e3d, 0x0e3e, 0x0e3f],
    since: 'hs',
    onReceive: (crate, given, by) => own(crate)?.crateReceive(crate, given, by) ?? false,
    tooltip: (crate) => own(crate)?.crateTooltip(crate) ?? [],
  }),
  item('mysterious note', {
    graphic: 0x14ed,
    since: 'hs',
    onCreate: (note) => note.set('cliloc', 1151753), // A Mysterious Note
    onUse: (note, by) => own(note)?.readNote(by),
  }),
  item('loyalty book', {
    name: 'a book',
    graphic: 0x0fbe,
    since: 'hs',
    onUse: (book, by) => own(book)?.readBook(book, by),
    tooltip: (book) => own(book)?.bookTooltip(book) ?? [],
  }),
  item('reward sign', {
    name: 'a sign',
    graphic: 0x0bd3,
    since: 'hs',
    // One of the shop signs, facing north or west.
    onCreate: (sign) => sign.engine.setGraphic(sign, 0x0bd3 + Math.floor(Math.random() * 56)),
  }),
  slims('expired voucher', 0x2831, 1151749), // Expired Voucher for a Free Drink at the Fortune's Fire Casino
  slims('forged artwork', 0x1224, 1151750, 0, { weight: 10 }), // Forged Artwork from King Blackthorn's Collection
  slims('little black book', 0x0fbe, 1151751, 1932), // Slim the Fence's little black book
  slims('slims shadow veil', 0x277a, 1154906, 1932, { properties: { castSpeed: 1 } }), // Slim's Shadow Veil
];
